"""True PostgreSQL concurrency integration tests using independent database sessions.

Validates:
A. Overselling: One unit remaining, two simultaneous transactions, exactly one succeeds, final stock 0.
B. Concurrent cart updates: Concurrent additions of same variant, no lost updates, no duplicate rows.
C. Lock ordering: Overlapping variants in reversed cart order, deterministic locking, zero deadlocks.
D. Concurrent cancellation: Simultaneous cancellation attempts, exactly one succeeds, stock restored once.
"""
import threading
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal

from app.core.exceptions import BadRequestException
from app.models.order import Order
from app.models.product import Category, Product, ProductVariant
from app.models.user import User
from app.repositories.address_repo import AddressRepository
from app.repositories.cart_repo import CartRepository
from app.repositories.coupon_repo import CouponRepository
from app.repositories.inventory_repo import InventoryRepository
from app.repositories.order_repo import OrderRepository
from app.repositories.payment_repo import PaymentRepository
from app.repositories.product_repo import ProductRepository
from app.schemas.order import CheckoutQuoteRequest, OrderCreate
from app.services.cart_service import CartService
from app.services.order_service import OrderService
from tests.conftest import TestingSessionLocal


def _create_test_user(db, email: str, role: str = "customer") -> User:
    user = User(
        email=email,
        full_name=f"User {email}",
        hashed_password="hash",
        role=role,
        status="active",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _create_test_catalog(db, seller: User, initial_stock: int = 1) -> tuple[Product, ProductVariant]:
    cat = db.query(Category).first()
    if not cat:
        cat = Category(name=f"Cat-{seller.id[:6]}", description="Test Category")
        db.add(cat)
        db.commit()
        db.refresh(cat)

    prod = Product(
        name=f"Concurrent Product {seller.id[:6]}",
        description="Testing true concurrency",
        price=Decimal("100.00"),
        stock=initial_stock,
        category_id=cat.id,
        seller_id=seller.id,
        is_active=True,
    )
    db.add(prod)
    db.commit()
    db.refresh(prod)

    var = ProductVariant(
        product_id=prod.id,
        name="Size M / Blue",
        sku=f"CONCUR-M-{prod.id[:6]}",
        price_override=Decimal("120.00"),
        stock=initial_stock,
        is_active=True,
    )
    db.add(var)
    db.commit()
    db.refresh(var)

    # Initialize inventory row
    inv_repo = InventoryRepository(db)
    inv_repo.create_for_product(prod.id, initial_stock=initial_stock)
    db.commit()

    return prod, var


class TestTruePostgreSqlConcurrency:
    def test_concurrent_overselling_one_unit_two_independent_sessions(self, db_engine):
        """A variant with 1 unit in stock cannot be bought by two simultaneous customers."""
        setup_db = TestingSessionLocal()
        seller = _create_test_user(setup_db, f"seller_{threading.get_ident()}@test.com", "seller")
        cust1 = _create_test_user(setup_db, f"cust1_{threading.get_ident()}@test.com", "customer")
        cust2 = _create_test_user(setup_db, f"cust2_{threading.get_ident()}@test.com", "customer")
        prod, var = _create_test_catalog(setup_db, seller, initial_stock=1)

        # Pre-populate carts for both customers
        cart_repo = CartRepository(setup_db)
        cart1 = cart_repo.get_cart_by_user(cust1.id)
        cart2 = cart_repo.get_cart_by_user(cust2.id)
        cart_repo.add_item(cart1.id, prod, 1, variant_id=var.id, variant_name=var.name, unit_price=var.price_override)
        cart_repo.add_item(cart2.id, prod, 1, variant_id=var.id, variant_name=var.name, unit_price=var.price_override)
        cust1_id = cust1.id
        cust2_id = cust2.id
        var_id = var.id
        prod_id = prod.id
        setup_db.commit()
        setup_db.close()

        barrier = threading.Barrier(2)
        results = []

        def attempt_checkout(user_id):
            thread_db = TestingSessionLocal()
            try:
                order_repo = OrderRepository(thread_db)
                c_repo = CartRepository(thread_db)
                inv_repo = InventoryRepository(thread_db)
                coup_repo = CouponRepository(thread_db)
                svc = OrderService(order_repo, c_repo, inv_repo, coup_repo)

                user = thread_db.query(User).filter(User.id == user_id).first()
                addr = "123 Concurrency Rd, City, 560001, India"
                quote = svc.quote_checkout(
                    "standard",
                    user,
                    CheckoutQuoteRequest(shipping_method="standard", shipping_address=addr),
                )
                order_in = OrderCreate(
                    shipping_address=addr,
                    shipping_method="standard",
                    payment_method="card",
                    quote_id=quote["quote_id"],
                )

                barrier.wait(timeout=5)
                order = svc.create_order(order_in, user)
                results.append(("SUCCESS", order.id))
            except BadRequestException as e:
                results.append(("FAILED", str(e)))
            except Exception as e:
                results.append(("ERROR", str(e)))
            finally:
                thread_db.close()

        with ThreadPoolExecutor(max_workers=2) as executor:
            f1 = executor.submit(attempt_checkout, cust1_id)
            f2 = executor.submit(attempt_checkout, cust2_id)
            f1.result()
            f2.result()

        # Exactly one order succeeded and one failed
        successes = [r for r in results if r[0] == "SUCCESS"]
        failures = [r for r in results if r[0] == "FAILED"]
        assert len(successes) == 1, f"Expected 1 success, got {results}"
        assert len(failures) == 1, f"Expected 1 failure, got {results}"
        assert "insufficient stock" in failures[0][1].lower()

        # Final stock in database must be 0, never negative
        verify_db = TestingSessionLocal()
        final_var = verify_db.query(ProductVariant).filter(ProductVariant.id == var_id).first()
        assert final_var.stock == 0
        final_prod = verify_db.query(Product).filter(Product.id == prod_id).first()
        assert final_prod.stock == 0
        verify_db.close()

    def test_concurrent_cart_updates_no_lost_updates_or_duplicates(self, db_engine):
        """Concurrent additions of the same variant merge quantity without duplicate rows."""
        setup_db = TestingSessionLocal()
        seller = _create_test_user(setup_db, f"seller_cart_{threading.get_ident()}@test.com", "seller")
        cust = _create_test_user(setup_db, f"cust_cart_{threading.get_ident()}@test.com", "customer")
        prod, var = _create_test_catalog(setup_db, seller, initial_stock=10)
        c_repo = CartRepository(setup_db)
        c_repo.get_cart_by_user(cust.id)
        cust_id = cust.id
        prod_id = prod.id
        var_id = var.id
        var_name = var.name
        setup_db.commit()
        setup_db.close()

        barrier = threading.Barrier(2)

        def add_to_cart(user_id):
            thread_db = TestingSessionLocal()
            try:
                c_repo = CartRepository(thread_db)
                p_repo = ProductRepository(thread_db)
                inv_repo = InventoryRepository(thread_db)
                coup_repo = CouponRepository(thread_db)
                svc = CartService(c_repo, p_repo, inv_repo, coup_repo)

                user = thread_db.query(User).filter(User.id == user_id).first()
                barrier.wait(timeout=5)
                svc.add_item(prod_id, 1, user, variant_id=var_id)
            finally:
                thread_db.close()

        with ThreadPoolExecutor(max_workers=2) as executor:
            f1 = executor.submit(add_to_cart, cust_id)
            f2 = executor.submit(add_to_cart, cust_id)
            f1.result()
            f2.result()

        # Verify cart in fresh session
        verify_db = TestingSessionLocal()
        c_repo = CartRepository(verify_db)
        cart = c_repo.get_cart_by_user(cust_id)
        assert len(cart.items) == 1, f"Expected 1 item row, got {len(cart.items)}"
        assert cart.items[0].quantity == 2
        assert cart.items[0].variant_id == var_id
        assert cart.items[0].variant_name == var_name
        verify_db.close()

    def test_concurrent_lock_ordering_deadlock_free(self, db_engine):
        """Two customers buying overlapping variants in reverse order do not deadlock."""
        setup_db = TestingSessionLocal()
        seller = _create_test_user(setup_db, f"seller_lock_{threading.get_ident()}@test.com", "seller")
        cust1 = _create_test_user(setup_db, f"cust1_lock_{threading.get_ident()}@test.com", "customer")
        cust2 = _create_test_user(setup_db, f"cust2_lock_{threading.get_ident()}@test.com", "customer")
        prod, var1 = _create_test_catalog(setup_db, seller, initial_stock=10)

        var2 = ProductVariant(
            product_id=prod.id,
            name="Size L / Red",
            sku=f"CONCUR-L-{prod.id[:6]}",
            price_override=Decimal("130.00"),
            stock=10,
            is_active=True,
        )
        setup_db.add(var2)
        setup_db.commit()
        setup_db.refresh(var2)

        # Cust 1 has [Var1, Var2]
        cart_repo = CartRepository(setup_db)
        cart1 = cart_repo.get_cart_by_user(cust1.id)
        cart_repo.add_item(cart1.id, prod, 1, variant_id=var1.id, variant_name=var1.name, unit_price=var1.price_override)
        cart_repo.add_item(cart1.id, prod, 1, variant_id=var2.id, variant_name=var2.name, unit_price=var2.price_override)

        # Cust 2 has [Var2, Var1] (reverse order)
        cart2 = cart_repo.get_cart_by_user(cust2.id)
        cart_repo.add_item(cart2.id, prod, 1, variant_id=var2.id, variant_name=var2.name, unit_price=var2.price_override)
        cart_repo.add_item(cart2.id, prod, 1, variant_id=var1.id, variant_name=var1.name, unit_price=var1.price_override)
        cust1_id = cust1.id
        cust2_id = cust2.id
        var1_id = var1.id
        var2_id = var2.id
        setup_db.commit()
        setup_db.close()

        barrier = threading.Barrier(2)
        results = []

        def checkout(user_id):
            thread_db = TestingSessionLocal()
            try:
                order_repo = OrderRepository(thread_db)
                c_repo = CartRepository(thread_db)
                inv_repo = InventoryRepository(thread_db)
                coup_repo = CouponRepository(thread_db)
                svc = OrderService(order_repo, c_repo, inv_repo, coup_repo)

                user = thread_db.query(User).filter(User.id == user_id).first()
                addr = "456 Deadlock St, City, 560001, India"
                quote = svc.quote_checkout(
                    "standard",
                    user,
                    CheckoutQuoteRequest(shipping_method="standard", shipping_address=addr),
                )
                order_in = OrderCreate(
                    shipping_address=addr,
                    shipping_method="standard",
                    payment_method="card",
                    quote_id=quote["quote_id"],
                )

                barrier.wait(timeout=5)
                order = svc.create_order(order_in, user)
                results.append(("SUCCESS", order.id))
            except Exception as e:
                results.append(("ERROR", str(e)))
            finally:
                thread_db.close()

        with ThreadPoolExecutor(max_workers=2) as executor:
            f1 = executor.submit(checkout, cust1_id)
            f2 = executor.submit(checkout, cust2_id)
            f1.result()
            f2.result()

        # Both succeeded without any deadlock errors
        assert all(r[0] == "SUCCESS" for r in results), f"Expected both to succeed, got {results}"

        verify_db = TestingSessionLocal()
        v1 = verify_db.query(ProductVariant).filter(ProductVariant.id == var1_id).first()
        v2 = verify_db.query(ProductVariant).filter(ProductVariant.id == var2_id).first()
        assert v1.stock == 8
        assert v2.stock == 8
        verify_db.close()

    def test_concurrent_cancellation_restores_stock_exactly_once(self, db_engine):
        """Simultaneous cancellations of the same order restore stock exactly once."""
        setup_db = TestingSessionLocal()
        seller = _create_test_user(setup_db, f"seller_cancel_{threading.get_ident()}@test.com", "seller")
        cust = _create_test_user(setup_db, f"cust_cancel_{threading.get_ident()}@test.com", "customer")
        prod, var = _create_test_catalog(setup_db, seller, initial_stock=10)

        # Place order for 2 units
        cart_repo = CartRepository(setup_db)
        cart = cart_repo.get_cart_by_user(cust.id)
        cart_repo.add_item(cart.id, prod, 2, variant_id=var.id, variant_name=var.name, unit_price=var.price_override)
        setup_db.commit()

        order_repo = OrderRepository(setup_db)
        inv_repo = InventoryRepository(setup_db)
        coup_repo = CouponRepository(setup_db)
        svc = OrderService(order_repo, cart_repo, inv_repo, coup_repo)

        addr = "789 Cancel Ave, City, 560001, India"
        quote = svc.quote_checkout(
            "standard",
            cust,
            CheckoutQuoteRequest(shipping_method="standard", shipping_address=addr),
        )
        order_in = OrderCreate(
            shipping_address=addr,
            shipping_method="standard",
            payment_method="card",
            quote_id=quote["quote_id"],
        )
        order = svc.create_order(order_in, cust)
        order_id = order.id

        # Verify stock decremented to 8
        setup_db.refresh(var)
        assert var.stock == 8
        cust_id = cust.id
        var_id = var.id
        prod_id = prod.id
        setup_db.close()

        barrier = threading.Barrier(2)
        results = []

        def cancel(order_id, user_id):
            thread_db = TestingSessionLocal()
            try:
                o_repo = OrderRepository(thread_db)
                c_repo = CartRepository(thread_db)
                i_repo = InventoryRepository(thread_db)
                coup_repo = CouponRepository(thread_db)
                pay_repo = PaymentRepository(thread_db)
                addr_repo = AddressRepository(thread_db)
                svc = OrderService(o_repo, c_repo, i_repo, coup_repo, pay_repo, addr_repo)

                user = thread_db.query(User).filter(User.id == user_id).first()
                barrier.wait(timeout=5)
                svc.cancel_order(order_id, user, reason="change_of_mind")
                results.append(("SUCCESS", None))
            except BadRequestException as e:
                results.append(("FAILED", str(e)))
            except Exception as e:
                results.append(("ERROR", str(e)))
            finally:
                thread_db.close()

        with ThreadPoolExecutor(max_workers=2) as executor:
            f1 = executor.submit(cancel, order_id, cust_id)
            f2 = executor.submit(cancel, order_id, cust_id)
            f1.result()
            f2.result()

        successes = [r for r in results if r[0] == "SUCCESS"]
        failures = [r for r in results if r[0] == "FAILED"]
        assert len(successes) == 1, f"Expected 1 success, got {results}"
        assert len(failures) == 1, f"Expected 1 failure, got {results}"

        # Stock restored once to 10 (never 12)
        verify_db = TestingSessionLocal()
        v = verify_db.query(ProductVariant).filter(ProductVariant.id == var_id).first()
        assert v.stock == 10
        p = verify_db.query(Product).filter(Product.id == prod_id).first()
        assert p.stock == 10
        o = verify_db.query(Order).filter(Order.id == order_id).first()
        assert o.order_status == "cancelled"
        verify_db.close()
