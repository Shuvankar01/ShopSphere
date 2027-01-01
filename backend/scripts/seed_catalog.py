import json
import os
import sys
from decimal import Decimal

from sqlalchemy.orm import Session

sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from app.core.security import get_password_hash, verify_password
from app.database.session import SessionLocal
from app.models.coupon import Coupon
from app.models.product import Brand, Category, Product, ProductImage
from app.models.role import Role, UserRole
from app.models.user import User
from app.repositories.inventory_repo import InventoryRepository


ROLE_DESCRIPTIONS = {
    "customer": "Shop and place orders",
    "seller": "Manage own products and inventory",
    "admin": "Full administrative access",
}


def ensure_role_assignment(db: Session, user: User) -> None:
    role = db.query(Role).filter(Role.name == user.role).first()
    if role is None:
        role = Role(name=user.role, description=ROLE_DESCRIPTIONS.get(user.role))
        db.add(role)
        db.flush()
    link = (
        db.query(UserRole)
        .filter(UserRole.user_id == user.id, UserRole.role_id == role.id)
        .first()
    )
    if link is None:
        db.add(UserRole(user_id=user.id, role_id=role.id))


def slugify(name: str) -> str:
    import re
    s = name.lower().strip()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    s = re.sub(r"-+", "-", s).strip("-")
    return s


def get_or_create_category(db: Session, name: str, parent: Category | None = None, description: str = "") -> Category:
    cat = db.query(Category).filter(Category.name == name).first()
    if not cat:
        cat = Category(name=name, description=description, parent_id=parent.id if parent else None)
        db.add(cat)
        db.flush()
    return cat


def get_or_create_brand(db: Session, name: str, description: str = "") -> Brand:
    brand = db.query(Brand).filter(Brand.name == name).first()
    if not brand:
        brand = Brand(name=name, description=description, is_active=True)
        db.add(brand)
        db.flush()
    return brand


def seed():
    db: Session = SessionLocal()
    inv_repo = InventoryRepository(db)
    try:
        # Ensure admin and seller
        admin = db.query(User).filter(User.email == "admin@shopsphere.com").first()
        if not admin:
            admin = User(full_name="Admin User", email="admin@shopsphere.com", hashed_password=get_password_hash("admin123"), role="admin")
            db.add(admin)
            db.flush()
        ensure_role_assignment(db, admin)
        db.flush()

        seller = db.query(User).filter(User.email == "seller@shopsphere.com").first()
        if not seller:
            seller = User(full_name="Demo Seller", email="seller@shopsphere.com", hashed_password=get_password_hash("seller123"), role="seller")
            db.add(seller)
            db.flush()
        ensure_role_assignment(db, seller)
        db.flush()

        # Deterministic local developer/owner account. Created when absent and
        # repaired when present so repeated runs always leave a usable local
        # admin (role, active flag, and the documented demo password). These
        # credentials are for local demo use only and are never exposed by the
        # frontend.
        dev_admin_email = "admin@shopsphere.local"
        dev_admin_password = "Admin@12345"
        dev_admin = db.query(User).filter(User.email == dev_admin_email).first()
        if not dev_admin:
            dev_admin = User(
                full_name="Developer Admin",
                email=dev_admin_email,
                hashed_password=get_password_hash(dev_admin_password),
                role="admin",
                is_active=True,
            )
            db.add(dev_admin)
            db.flush()
        else:
            dev_admin.role = "admin"
            dev_admin.is_active = True
            if not verify_password(dev_admin_password, dev_admin.hashed_password):
                dev_admin.hashed_password = get_password_hash(dev_admin_password)
        ensure_role_assignment(db, dev_admin)
        db.flush()

        # Categories
        electronics = get_or_create_category(db, "Electronics", None, "Gadgets and devices")
        smartphones = get_or_create_category(db, "Smartphones", electronics, "Mobile phones")
        audio = get_or_create_category(db, "Audio", electronics, "Headphones and speakers")
        smartwatches = get_or_create_category(db, "Smartwatches", electronics, "Wearables")
        acc_elec = get_or_create_category(db, "Accessories", electronics, "Electronic accessories")

        computers = get_or_create_category(db, "Computers", None, "Laptops, desktops and peripherals")
        laptops = get_or_create_category(db, "Laptops", computers, "Portable computers")
        monitors = get_or_create_category(db, "Monitors", computers, "Displays")
        storage = get_or_create_category(db, "Storage", computers, "Drives and SSDs")
        networking = get_or_create_category(db, "Networking", computers, "Routers and networking gear")
        comp_acc = get_or_create_category(db, "Computer Accessories", computers, "Keyboards, mice and more")

        fashion = get_or_create_category(db, "Fashion", None, "Apparel and clothing")
        mens = get_or_create_category(db, "Men's Clothing", fashion, "Clothing for men")
        womens = get_or_create_category(db, "Women's Clothing", fashion, "Clothing for women")
        tshirts = get_or_create_category(db, "T-Shirts", fashion, "Casual tees")
        shirts = get_or_create_category(db, "Shirts", fashion, "Formal and casual shirts")
        jeans = get_or_create_category(db, "Jeans", fashion, "Denim wear")
        hoodies = get_or_create_category(db, "Hoodies", fashion, "Sweatshirts and hoodies")

        footwear = get_or_create_category(db, "Footwear", None, "Shoes and sandals")
        sneakers = get_or_create_category(db, "Sneakers", footwear, "Casual sneakers")
        running = get_or_create_category(db, "Running Shoes", footwear, "Performance running shoes")
        casual = get_or_create_category(db, "Casual Shoes", footwear, "Everyday shoes")
        sandals = get_or_create_category(db, "Sandals", footwear, "Open footwear")

        home = get_or_create_category(db, "Home & Kitchen", None, "Home essentials")
        kitchen_app = get_or_create_category(db, "Kitchen Appliances", home, "Appliances")
        cookware = get_or_create_category(db, "Cookware", home, "Pots and pans")
        storage_home = get_or_create_category(db, "Storage", home, "Organization")
        home_acc = get_or_create_category(db, "Home Accessories", home, "Decor and accessories")

        beauty = get_or_create_category(db, "Beauty & Personal Care", None, "Beauty products")
        skincare = get_or_create_category(db, "Skincare", beauty, "Skin care")
        haircare = get_or_create_category(db, "Hair Care", beauty, "Hair care")
        personal = get_or_create_category(db, "Personal Care", beauty, "Personal hygiene")

        books = get_or_create_category(db, "Books", None, "Books and reading")
        programming = get_or_create_category(db, "Programming", books, "Programming books")
        techbooks = get_or_create_category(db, "Technology", books, "Tech books")
        fiction = get_or_create_category(db, "Fiction", books, "Fiction books")
        education = get_or_create_category(db, "Education", books, "Educational books")

        sports = get_or_create_category(db, "Sports & Fitness", None, "Sports gear")
        fitness = get_or_create_category(db, "Fitness Equipment", sports, "Gym equipment")
        outdoor = get_or_create_category(db, "Outdoor", sports, "Outdoor gear")
        cricket = get_or_create_category(db, "Cricket", sports, "Cricket equipment")
        football = get_or_create_category(db, "Football", sports, "Football gear")

        grocery = get_or_create_category(db, "Grocery", None, "Food and beverages")
        beverages = get_or_create_category(db, "Beverages", grocery, "Drinks")
        snacks = get_or_create_category(db, "Snacks", grocery, "Snacks")
        staples = get_or_create_category(db, "Staples", grocery, "Daily staples")

        bags = get_or_create_category(db, "Bags & Accessories", None, "Bags and accessories")
        backpacks = get_or_create_category(db, "Backpacks", bags, "Backpacks")
        wallets = get_or_create_category(db, "Wallets", bags, "Wallets")
        sunglasses = get_or_create_category(db, "Sunglasses", bags, "Eyewear")
        travel = get_or_create_category(db, "Travel Accessories", bags, "Travel gear")

        db.flush()

        # Brands
        brands_data = [
            ("NovaTech", "Consumer electronics brand"),
            ("Aureon", "Audio and wearables"),
            ("Vertex", "Computing solutions"),
            ("Forma", "Apparel and fashion"),
            ("Stride", "Footwear"),
            ("Hearthly", "Home and kitchen"),
            ("Bloomly", "Beauty and personal care"),
            ("PageCraft", "Books and publishing"),
            ("FitForge", "Sports and fitness"),
            ("PantryPro", "Grocery essentials"),
            ("AtlasGear", "Bags and travel"),
        ]
        brands = {}
        for name, desc in brands_data:
            brands[name] = get_or_create_brand(db, name, desc)
        db.flush()

        # Coupon
        if not db.query(Coupon).filter(Coupon.code == "WELCOME10").first():
            db.add(Coupon(code="WELCOME10", discount_type="percent", discount_value=10, max_uses=1000, is_active=True))
        if not db.query(Coupon).filter(Coupon.code == "SAVE15").first():
            db.add(Coupon(code="SAVE15", discount_type="fixed", discount_value=15, min_order_amount=100, max_uses=500, is_active=True))
        db.flush()

        # Local product illustrations live in frontend/public/images/products.
        base_img = "/images/products"

        products_to_create = [
            # Electronics
            {"name": "NovaTech Nova X Smartphone", "cat": smartphones, "brand": brands["NovaTech"], "price": 49800, "mrp": 58100, "discount_percentage": 14.29, "stock": 80, "desc": "Smooth performance smartphone with crisp display and long battery life.", "short": "Mid-range smartphone with all-day battery.", "specs": {"Display": "6.5 inch AMOLED", "Storage": "128GB", "RAM": "6GB", "Camera": "48MP"}, "highlights": ["AMOLED Display", "Long Battery Life", "Fast Charging"], "img": f"{base_img}/electronics/smartphone-novax.svg"},
            {"name": "Aureon SoundWave Wireless Earbuds", "cat": audio, "brand": brands["Aureon"], "price": 7500, "mrp": 10800, "discount_percentage": 30.56, "stock": 150, "desc": "True wireless earbuds with clear sound and comfortable fit.", "short": "Wireless earbuds with balanced audio.", "specs": {"Connectivity": "Bluetooth 5.3", "Battery": "24h total", "Noise Control": "Passive"}, "highlights": ["True Wireless", "Long Battery", "Secure Fit"], "img": f"{base_img}/electronics/earbuds-soundwave.svg"},
            {"name": "Aureon Pulse Smartwatch", "cat": smartwatches, "brand": brands["Aureon"], "price": 12400, "mrp": 16600, "discount_percentage": 25.3, "stock": 90, "desc": "Fitness-focused smartwatch with health tracking and notifications.", "short": "Track fitness and stay connected.", "specs": {"Display": "1.9 inch", "Battery": "7 days", "Water Resistant": "IP68"}, "highlights": ["Health Tracking", "Notifications", "Water Resistant"], "img": f"{base_img}/electronics/smartwatch-pulse.svg"},
            {"name": "NovaTech USB-C Multiport Adapter", "cat": acc_elec, "brand": brands["NovaTech"], "price": 4100, "stock": 200, "desc": "Compact multiport adapter for laptops and tablets.", "short": "Expand your connectivity.", "specs": {"Ports": "USB-A, HDMI, USB-C", "Power Delivery": "65W"}, "highlights": ["Compact", "Versatile Ports", "Fast Charging"], "img": f"{base_img}/electronics/adapter-multiport.svg"},
            # Computers
            {"name": "Vertex ProBook 14 Laptop", "cat": laptops, "brand": brands["Vertex"], "price": 66400, "mrp": 74700, "discount_percentage": 11.11, "stock": 40, "desc": "Reliable laptop for work and study with solid performance.", "short": "Thin and light for everyday productivity.", "specs": {"CPU": "Ryzen 5", "RAM": "16GB", "Storage": "512GB SSD", "Display": "14 inch FHD"}, "highlights": ["Fast SSD", "Long Battery", "Lightweight"], "img": f"{base_img}/computers/laptop-probook14.svg"},
            {"name": "Vertex ViewMax 27 Monitor", "cat": monitors, "brand": brands["Vertex"], "price": 20700, "mrp": 24900, "discount_percentage": 16.87, "stock": 60, "desc": "27-inch IPS monitor with crisp visuals for work and entertainment.", "short": "Sharp IPS display with wide viewing angles.", "specs": {"Size": "27 inch", "Panel": "IPS", "Resolution": "2560x1440", "Refresh Rate": "75Hz"}, "highlights": ["IPS Panel", "QHD Resolution", "Slim Design"], "img": f"{base_img}/computers/monitor-viewmax27.svg"},
            {"name": "Vertex SwiftDrive 1TB SSD", "cat": storage, "brand": brands["Vertex"], "price": 6200, "mrp": 7500, "discount_percentage": 17.33, "stock": 120, "desc": "Fast NVMe SSD for quick boot and load times.", "short": "Boost performance with NVMe storage.", "specs": {"Capacity": "1TB", "Interface": "NVMe PCIe", "Read Speed": "3500 MB/s"}, "highlights": ["High Speed", "Reliable", "Easy Upgrade"], "img": f"{base_img}/computers/ssd-swiftdrive1tb.svg"},
            {"name": "Vertex MeshRouter AX3000", "cat": networking, "brand": brands["Vertex"], "price": 10800, "stock": 70, "desc": "Wi-Fi 6 router for stable coverage across your home.", "short": "Fast, reliable whole-home Wi-Fi.", "specs": {"Standard": "Wi-Fi 6", "Speed": "AX3000", "Coverage": "Large Homes"}, "highlights": ["Wi-Fi 6", "Mesh Ready", "Easy Setup"], "img": f"{base_img}/computers/router-meshax3000.svg"},
            {"name": "Vertex ErgoKeyboard Mechanical", "cat": comp_acc, "brand": brands["Vertex"], "price": 6600, "stock": 110, "desc": "Comfortable mechanical keyboard for typing and gaming.", "short": "Tactile typing with durable switches.", "specs": {"Switches": "Tactile", "Connectivity": "Wired/BT", "Layout": "Full Size"}, "highlights": ["Mechanical", "Ergonomic", "Durable"], "img": f"{base_img}/computers/keyboard-ergomech.svg"},
            {"name": "Vertex PrecisionMouse Wireless", "cat": comp_acc, "brand": brands["Vertex"], "price": 4100, "mrp": 5000, "discount_percentage": 18.0, "stock": 130, "desc": "Ergonomic wireless mouse with precise tracking.", "short": "Comfortable control for all tasks.", "specs": {"DPI": "16000", "Connectivity": "Wireless", "Battery": "70 days"}, "highlights": ["High Precision", "Long Battery", "Ergonomic"], "img": f"{base_img}/computers/mouse-precision.svg"},
            # Fashion
            {"name": "Forma Classic Cotton Tee", "cat": tshirts, "brand": brands["Forma"], "price": 2100, "stock": 300, "desc": "Soft cotton t-shirt perfect for everyday wear.", "short": "Comfortable staple tee.", "specs": {"Material": "100% Cotton", "Fit": "Regular", "Care": "Machine Wash"}, "highlights": ["Soft Fabric", "Breathable", "Versatile"], "img": f"{base_img}/fashion/tee-classiccotton.svg"},
            {"name": "Forma Oxford Button Shirt", "cat": shirts, "brand": brands["Forma"], "price": 3300, "mrp": 4100, "discount_percentage": 19.51, "stock": 160, "desc": "Crisp button-up shirt suitable for work and casual.", "short": "Smart look for any occasion.", "specs": {"Material": "Cotton Blend", "Fit": "Slim", "Collar": "Button Down"}, "highlights": ["Crisp Look", "Easy Care", "Versatile"], "img": f"{base_img}/fashion/shirt-oxford.svg"},
            {"name": "Forma Slim Fit Jeans", "cat": jeans, "brand": brands["Forma"], "price": 4100, "mrp": 5000, "discount_percentage": 18.0, "stock": 180, "desc": "Classic slim fit jeans with stretch for comfort.", "short": "Timeless denim with stretch.", "specs": {"Material": "Denim Stretch", "Fit": "Slim", "Rise": "Mid Rise"}, "highlights": ["Stretch Comfort", "Durable", "Classic Fit"], "img": f"{base_img}/fashion/jeans-slimfit.svg"},
            {"name": "Forma Pullover Hoodie", "cat": hoodies, "brand": brands["Forma"], "price": 4600, "stock": 140, "desc": "Cozy pullover hoodie for casual layering.", "short": "Warm and comfortable.", "specs": {"Material": "Fleece", "Fit": "Regular", "Hood": "Drawstring"}, "highlights": ["Soft Fleece", "Warm", "Everyday Style"], "img": f"{base_img}/fashion/hoodie-pullover.svg"},
            {"name": "Forma Everyday Polo", "cat": mens, "brand": brands["Forma"], "price": 3300, "stock": 170, "desc": "Clean polo shirt for smart casual looks.", "short": "Smart casual essential.", "specs": {"Material": "Pique Cotton", "Fit": "Regular", "Sleeve": "Short"}, "highlights": ["Breathable", "Durable", "Polished Look"], "img": f"{base_img}/fashion/polo-everyday.svg"},
            {"name": "Forma Flowy Blouse", "cat": womens, "brand": brands["Forma"], "price": 2900, "mrp": 3700, "discount_percentage": 21.62, "stock": 150, "desc": "Light and flowy blouse for effortless style.", "short": "Elegant and breezy.", "specs": {"Material": "Viscose Blend", "Fit": "Relaxed", "Sleeve": "3/4"}, "highlights": ["Lightweight", "Elegant", "Easy Care"], "img": f"{base_img}/fashion/blouse-flowy.svg"},
            # Footwear
            {"name": "Stride Urban Sneakers", "cat": sneakers, "brand": brands["Stride"], "price": 5400, "mrp": 6600, "discount_percentage": 18.18, "stock": 190, "desc": "Versatile sneakers for daily wear and light activity.", "short": "All-day comfort sneakers.", "specs": {"Upper": "Mesh", "Sole": "Rubber", "Closure": "Lace Up"}, "highlights": ["Cushioned Sole", "Breathable", "Stylish"], "img": f"{base_img}/footwear/sneakers-urban.svg"},
            {"name": "Stride Rush Running Shoes", "cat": running, "brand": brands["Stride"], "price": 7100, "mrp": 8300, "discount_percentage": 14.46, "stock": 120, "desc": "Lightweight running shoes with responsive cushioning.", "short": "Built for distance and pace.", "specs": {"Type": "Neutral", "Cushioning": "Responsive", "Weight": "Light"}, "highlights": ["Lightweight", "Responsive", "Breathable"], "img": f"{base_img}/footwear/running-rush.svg"},
            {"name": "Stride Wayfarer Casual Shoes", "cat": casual, "brand": brands["Stride"], "price": 5800, "stock": 150, "desc": "Clean casual shoes for versatile everyday style.", "short": "Effortless everyday footwear.", "specs": {"Upper": "Canvas/Leather", "Sole": "Rubber", "Closure": "Lace Up"}, "highlights": ["Versatile", "Comfortable", "Durable"], "img": f"{base_img}/footwear/casual-wayfarer.svg"},
            {"name": "Stride Breeze Sandals", "cat": sandals, "brand": brands["Stride"], "price": 2900, "stock": 200, "desc": "Comfortable sandals for warm weather.", "short": "Easy, breezy footwear.", "specs": {"Straps": "Adjustable", "Sole": "Cushioned", "Water Friendly": "Yes"}, "highlights": ["Comfortable", "Adjustable", "Lightweight"], "img": f"{base_img}/footwear/sandals-breeze.svg"},
            # Home & Kitchen
            {"name": "Hearthly QuickBlend Mixer", "cat": kitchen_app, "brand": brands["Hearthly"], "price": 6200, "mrp": 7500, "discount_percentage": 17.33, "stock": 80, "desc": "Multi-purpose blender for smoothies and mixing.", "short": "Versatile kitchen blender.", "specs": {"Power": "600W", "Capacity": "1.5L", "Speeds": "3"}, "highlights": ["Powerful", "Easy Clean", "Multi-Purpose"], "img": f"{base_img}/home/blender-quickblend.svg"},
            {"name": "Hearthly ChefPan 3-Piece Set", "cat": cookware, "brand": brands["Hearthly"], "price": 6600, "stock": 90, "desc": "Durable non-stick cookware set for everyday cooking.", "short": "Non-stick essentials.", "specs": {"Material": "Aluminum", "Coating": "Non-Stick", "Pieces": "3"}, "highlights": ["Non-Stick", "Even Heating", "Easy Clean"], "img": f"{base_img}/home/cookware-chefpan.svg"},
            {"name": "Hearthly StackBox Storage Set", "cat": storage_home, "brand": brands["Hearthly"], "price": 3300, "stock": 160, "desc": "Modular storage containers to keep things organized.", "short": "Smart kitchen storage.", "specs": {"Pieces": "5", "Material": "BPA-Free Plastic", "Stackable": "Yes"}, "highlights": ["Stackable", "Airtight", "Durable"], "img": f"{base_img}/home/storage-stackbox.svg"},
            {"name": "Hearthly Aroma Diffuser", "cat": home_acc, "brand": brands["Hearthly"], "price": 2300, "mrp": 2900, "discount_percentage": 20.69, "stock": 140, "desc": "Ultrasonic diffuser for a calming atmosphere.", "short": "Relax with gentle mist.", "specs": {"Capacity": "300ml", "Runtime": "8h", "LED": "Yes"}, "highlights": ["Quiet", "Auto Shutoff", "Ambient Light"], "img": f"{base_img}/home/diffuser-aroma.svg"},
            # Beauty
            {"name": "Bloomly HydraGlow Serum", "cat": skincare, "brand": brands["Bloomly"], "price": 2500, "stock": 220, "desc": "Hydrating serum for fresh, glowing skin.", "short": "Boost hydration daily.", "specs": {"Type": "Serum", "Skin Type": "All", "Volume": "30ml"}, "highlights": ["Hydrating", "Lightweight", "Absorbs Fast"], "img": f"{base_img}/beauty/serum-hydraglow.svg"},
            {"name": "Bloomly SilkShine Shampoo", "cat": haircare, "brand": brands["Bloomly"], "price": 1400, "stock": 250, "desc": "Gentle shampoo for smooth, shiny hair.", "short": "Clean and nourish.", "specs": {"Type": "Shampoo", "Hair Type": "All", "Volume": "400ml"}, "highlights": ["Gentle", "Adds Shine", "Fresh Scent"], "img": f"{base_img}/beauty/shampoo-silkshine.svg"},
            {"name": "Bloomly CleanFresh Body Wash", "cat": personal, "brand": brands["Bloomly"], "price": 1100, "stock": 280, "desc": "Refreshing body wash for daily use.", "short": "Clean and revitalizing.", "specs": {"Type": "Body Wash", "Skin Type": "All", "Volume": "500ml"}, "highlights": ["Refreshing", "Gentle", "Long Lasting"], "img": f"{base_img}/beauty/bodywash-cleanfresh.svg"},
            # Books
            {"name": "PageCraft Python Essentials", "cat": programming, "brand": brands["PageCraft"], "price": 3300, "stock": 90, "desc": "Practical guide to Python programming fundamentals.", "short": "Learn Python step by step.", "specs": {"Pages": "420", "Format": "Paperback", "Level": "Beginner"}, "highlights": ["Practical Examples", "Clear Explanations", "Hands-On"], "img": f"{base_img}/books/book-pythonessentials.svg"},
            {"name": "PageCraft Web Tech Fundamentals", "cat": techbooks, "brand": brands["PageCraft"], "price": 3600, "stock": 80, "desc": "Overview of modern web technologies and concepts.", "short": "Core web concepts covered.", "specs": {"Pages": "380", "Format": "Paperback", "Level": "Beginner-Intermediate"}, "highlights": ["Up to Date", "Comprehensive", "Accessible"], "img": f"{base_img}/books/book-webtech.svg"},
            {"name": "PageCraft Coastal Tales", "cat": fiction, "brand": brands["PageCraft"], "price": 1400, "stock": 120, "desc": "Collection of short stories set by the coast.", "short": "Engaging fictional tales.", "specs": {"Pages": "256", "Format": "Paperback", "Genre": "Fiction"}, "highlights": ["Engaging", "Well Written", "Relaxing Read"], "img": f"{base_img}/books/book-coastaltales.svg"},
            {"name": "PageCraft Study Smarter", "cat": education, "brand": brands["PageCraft"], "price": 1700, "stock": 110, "desc": "Practical strategies for effective learning.", "short": "Improve study habits.", "specs": {"Pages": "224", "Format": "Paperback", "Level": "All"}, "highlights": ["Pragmatic Tips", "Easy to Apply", "Actionable"], "img": f"{base_img}/books/book-studysmarter.svg"},
            # Sports
            {"name": "FitForge Adjustable Dumbbells Set", "cat": fitness, "brand": brands["FitForge"], "price": 10800, "mrp": 12400, "discount_percentage": 12.9, "stock": 60, "desc": "Space-saving adjustable dumbbells for home workouts.", "short": "Versatile home gym solution.", "specs": {"Range": "5-25kg", "Type": "Adjustable", "Material": "Steel"}, "highlights": ["Space Saving", "Durable", "Versatile"], "img": f"{base_img}/sports/dumbbells-adjustable.svg"},
            {"name": "FitForge Yoga Mat Pro", "cat": fitness, "brand": brands["FitForge"], "price": 2500, "stock": 180, "desc": "Cushioned yoga mat for comfort and stability.", "short": "Grippy and comfortable.", "specs": {"Thickness": "6mm", "Material": "TPE", "Size": "183x61cm"}, "highlights": ["Non-Slip", "Cushioned", "Eco-Friendly"], "img": f"{base_img}/sports/yogamat-pro.svg"},
            {"name": "FitForge Trail Backpack 30L", "cat": outdoor, "brand": brands["FitForge"], "price": 5000, "stock": 90, "desc": "Durable backpack for hiking and outdoor trips.", "short": "Carry essentials with ease.", "specs": {"Capacity": "30L", "Material": "Ripstop", "Water Resistant": "Yes"}, "highlights": ["Durable", "Comfortable Straps", "Multiple Pockets"], "img": f"{base_img}/sports/backpack-trail30l.svg"},
            {"name": "FitForge Cricket Bat Light", "cat": cricket, "brand": brands["FitForge"], "price": 6600, "stock": 50, "desc": "Balanced cricket bat for practice and play.", "short": "Great for casual play.", "specs": {"Material": "Willow Blend", "Weight": "Light", "Size": "Short Handle"}, "highlights": ["Balanced", "Durable", "Comfortable Grip"], "img": f"{base_img}/sports/cricketbat-light.svg"},
            {"name": "FitForge Match Football", "cat": football, "brand": brands["FitForge"], "price": 2100, "stock": 130, "desc": "Standard size football for training and matches.", "short": "Durable for regular play.", "specs": {"Size": "5", "Material": "Synthetic Leather", "Bladder": "Butyl"}, "highlights": ["Durable", "Good Grip", "Consistent Flight"], "img": f"{base_img}/sports/football-match.svg"},
            # Grocery
            {"name": "PantryPro Cold Brew Coffee", "cat": beverages, "brand": brands["PantryPro"], "price": 700, "stock": 200, "desc": "Smooth ready-to-drink cold brew coffee.", "short": "Refreshing pick-me-up.", "specs": {"Volume": "1L", "Type": "Cold Brew", "Caffeine": "Medium"}, "highlights": ["Smooth", "Ready to Drink", "Bold Flavor"], "img": f"{base_img}/grocery/coffeecoldbrew.svg"},
            {"name": "PantryPro Crunch Mix Snacks", "cat": snacks, "brand": brands["PantryPro"], "price": 400, "stock": 300, "desc": "Tasty mix of crunchy snacks for anytime enjoyment.", "short": "Perfect for snacking.", "specs": {"Weight": "200g", "Type": "Mixed", "Flavour": "Savory"}, "highlights": ["Crunchy", "Tasty", "Shareable"], "img": f"{base_img}/grocery/snackmix-crunch.svg"},
            {"name": "PantryPro Basmati Rice 5kg", "cat": staples, "brand": brands["PantryPro"], "price": 1700, "stock": 150, "desc": "Aromatic long grain basmati rice.", "short": "Staple for everyday meals.", "specs": {"Weight": "5kg", "Type": "Basmati", "Grain": "Long Grain"}, "highlights": ["Aromatic", "Fluffy", "Versatile"], "img": f"{base_img}/grocery/rice-basmati5kg.svg"},
            # Bags
            {"name": "AtlasGear Urban Backpack", "cat": backpacks, "brand": brands["AtlasGear"], "price": 3300, "mrp": 4100, "discount_percentage": 19.51, "stock": 140, "desc": "Stylish backpack with padded laptop compartment.", "short": "Daily carry with room to spare.", "specs": {"Capacity": "25L", "Laptop": "Up to 15.6 inch", "Material": "Polyester"}, "highlights": ["Padded Laptop Sleeve", "Water Resistant", "Multiple Pockets"], "img": f"{base_img}/accessories/backpack-urban.svg"},
            {"name": "AtlasGear Slim Wallet", "cat": wallets, "brand": brands["AtlasGear"], "price": 2100, "stock": 190, "desc": "Minimal slim wallet with card slots.", "short": "Compact everyday wallet.", "specs": {"Material": "Genuine Look Leather", "Slots": "6 Cards", "RFID": "Basic"}, "highlights": ["Slim", "Durable", "Organized"], "img": f"{base_img}/accessories/wallet-slim.svg"},
            {"name": "AtlasGear Aviator Sunglasses", "cat": sunglasses, "brand": brands["AtlasGear"], "price": 2500, "mrp": 3300, "discount_percentage": 24.24, "stock": 160, "desc": "Classic aviator sunglasses with UV protection.", "short": "Timeless style with protection.", "specs": {"UV Protection": "UV400", "Frame": "Metal", "Lens": "Polarized Option"}, "highlights": ["UV400", "Stylish", "Lightweight"], "img": f"{base_img}/accessories/sunglasses-aviator.svg"},
            {"name": "AtlasGear Tech Organizer", "cat": travel, "brand": brands["AtlasGear"], "price": 1700, "stock": 210, "desc": "Compact organizer for cables and travel essentials.", "short": "Stay organized on the go.", "specs": {"Pockets": "Multiple", "Material": "Nylon", "Size": "Compact"}, "highlights": ["Compact", "Durable", "Versatile"], "img": f"{base_img}/accessories/organizer-tech.svg"},
        ]

        created = 0
        for p in products_to_create:
            slug = slugify(p["name"])
            existing = db.query(Product).filter(Product.slug == slug).first()
            if existing:
                continue
            prod = Product(
                name=p["name"],
                slug=slug,
                description=p["desc"],
                short_description=p["short"],
                # INR money contract: price = selling price, mrp = list price.
                price=Decimal(str(p["price"])),
                mrp=Decimal(str(p["mrp"])) if p.get("mrp") else None,
                discount_percentage=(
                    Decimal(str(p["discount_percentage"]))
                    if p.get("discount_percentage") is not None
                    else None
                ),
                discount_price=None,
                stock=p["stock"],
                image_url=p["img"],
                specifications=json.dumps(p["specs"]),
                highlights=json.dumps(p["highlights"]),
                category_id=p["cat"].id,
                brand_id=p["brand"].id,
                seller_id=seller.id if p["brand"].name != "NovaTech" else admin.id,
                is_active=True,
            )
            db.add(prod)
            db.flush()
            # Add a couple of gallery images
            if not db.query(ProductImage).filter(ProductImage.product_id == prod.id).first():
                db.add(ProductImage(product_id=prod.id, url=p["img"], alt_text=p["name"], sort_order=0))
                db.add(ProductImage(product_id=prod.id, url=p["img"].replace(".svg", "-alt.svg"), alt_text=f"{p['name']} alternate view", sort_order=1))
                db.add(ProductImage(product_id=prod.id, url=p["img"].replace(".svg", "-detail.svg"), alt_text=f"{p['name']} detail view", sort_order=2))
            inv_repo.create_for_product(prod.id, initial_stock=p["stock"])
            created += 1

        db.commit()
        print(f"Seeded catalog: {created} products created/updated context. Total products: {db.query(Product).count()}")
    except Exception as e:
        print(f"Error: {e}")
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    print("Starting catalog seeder...")
    try:
        seed()
    except Exception:
        sys.exit(1)
    print("Done")
