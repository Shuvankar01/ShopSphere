import html

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundException
from app.models.order import Order
from app.models.product import Product


class InvoiceService:
    def __init__(self, db: Session):
        self.db = db

    def generate_invoice_data(self, order_id: str, current_user=None) -> dict:
        order = self.db.query(Order).filter(Order.id == order_id).first()
        if not order:
            raise NotFoundException("Order not found")

        visible_items = list(order.items)
        is_seller_scoped = False

        if current_user and current_user.role != "admin" and order.user_id != current_user.id:
            if current_user.role == "seller":
                # Sellers may only view their own authorized line items on an order.
                seller_items = []
                for item in order.items:
                    prod = self.db.query(Product.seller_id).filter(Product.id == item.product_id).first()
                    if prod and prod.seller_id == current_user.id:
                        seller_items.append(item)
                if not seller_items:
                    raise NotFoundException("Order not found")
                visible_items = seller_items
                is_seller_scoped = True
            else:
                raise NotFoundException("Order not found")

        items = []
        for item in visible_items:
            price_val = float(item.price) if item.price is not None else 0.0
            qty = item.quantity or 1
            items.append({
                "product_name": item.product_name or "",
                "variant_name": item.variant_name or "",
                "variant_sku": item.variant_sku or "",
                "quantity": qty,
                "price": price_val,
                "subtotal": float(qty * price_val),
                "image_url": item.image_url or "",
            })

        items_subtotal = sum(i["subtotal"] for i in items)
        receipt_number = (
            f"DEMO-RCPT-{order.id[:8].upper()}-"
            f"{int(order.created_at.timestamp()) if order.created_at else '0000'}"
        )

        return {
            "invoice_number": receipt_number,
            "order_id": order.id,
            "customer_name": order.customer_name or "",
            "customer_email": "",
            "shipping_address": order.shipping_address or "",
            "products": items,
            "quantity_total": sum(i["quantity"] for i in items),
            "subtotal": items_subtotal if is_seller_scoped else float(order.subtotal or 0),
            "discount": 0.0 if is_seller_scoped else float(order.discount_amount or 0),
            "tax": 0.0 if is_seller_scoped else float(order.tax_amount or 0),
            "shipping": 0.0 if is_seller_scoped else float(order.shipping_cost or 0),
            "grand_total": items_subtotal if is_seller_scoped else float(order.total_amount or 0),
            "payment_method": order.payment_method or "",
            "payment_status": order.payment_status or "",
            "order_status": order.order_status,
            "created_at": order.created_at,
            "currency": "INR",
            "seller_scoped": is_seller_scoped,
        }

    def generate_pdf(self, order_id: str, current_user=None) -> bytes:
        """Render a genuine binary PDF receipt from persisted historical order snapshots."""
        from fpdf import FPDF

        data = self.generate_invoice_data(order_id, current_user)

        def clean(value: object) -> str:
            text = str(value if value is not None else "")
            replacements = {
                "₹": "INR ",
                "–": "-",
                "—": "-",
                "−": "-",
                "·": "|",
                "•": "-",
                "\u2018": "'",
                "\u2019": "'",
                "\u201c": '"',
                "\u201d": '"',
                "\u00a0": " ",
            }
            for src, dst in replacements.items():
                text = text.replace(src, dst)
            return text.encode("latin-1", "replace").decode("latin-1")

        pdf = FPDF(orientation="P", unit="mm", format="A4")
        pdf.set_auto_page_break(auto=True, margin=15)
        pdf.add_page()
        pdf.set_margins(15, 14, 15)

        # Amber DEMO / SIMULATED disclosure banner
        pdf.set_fill_color(254, 243, 199)
        pdf.set_draw_color(245, 158, 11)
        pdf.set_text_color(146, 64, 14)
        pdf.set_font("Helvetica", "B", 8.5)
        pdf.multi_cell(
            0,
            5,
            clean(
                "DEMO / SIMULATED ORDER RECEIPT: Generated from persisted ShopSphere records "
                "for demonstration purposes only. This is not a legally valid GST/tax invoice "
                "and no real payment was collected."
            ),
            border=1,
            fill=True,
        )
        pdf.ln(5)

        # Brand Header
        pdf.set_text_color(15, 23, 42)
        pdf.set_font("Helvetica", "B", 18)
        pdf.cell(100, 8, "ShopSphere", new_x="RIGHT", new_y="TOP")
        pdf.set_font("Helvetica", "B", 9.5)
        pdf.set_text_color(71, 85, 105)
        pdf.cell(0, 8, clean(data["invoice_number"]), align="R", new_x="LMARGIN", new_y="NEXT")

        pdf.set_font("Helvetica", "", 9)
        subtitle = "MARKETPLACE - SELLER LINE-ITEM SUMMARY" if data.get("seller_scoped") else "MARKETPLACE - ORDER RECEIPT"
        pdf.set_text_color(37, 99, 235)
        pdf.cell(100, 5, subtitle, new_x="RIGHT", new_y="TOP")
        pdf.set_text_color(100, 116, 139)
        placed_str = data["created_at"].strftime("%Y-%m-%d %H:%M UTC") if data.get("created_at") else "N/A"
        pdf.cell(0, 5, clean(f"Placed: {placed_str}"), align="R", new_x="LMARGIN", new_y="NEXT")

        pdf.ln(3)
        pdf.set_draw_color(203, 213, 225)
        pdf.line(15, pdf.get_y(), 195, pdf.get_y())
        pdf.ln(4)

        # Metadata two columns
        top_y = pdf.get_y()
        pdf.set_text_color(100, 116, 139)
        pdf.set_font("Helvetica", "B", 8)
        pdf.cell(90, 5, "ORDER INFORMATION", new_x="RIGHT", new_y="TOP")
        pdf.cell(0, 5, "DELIVERY ADDRESS", new_x="LMARGIN", new_y="NEXT")

        left_y = pdf.get_y()
        pdf.set_text_color(15, 23, 42)
        pdf.set_font("Helvetica", "", 8.5)
        order_meta_lines = [
            f"Order ID: {data['order_id']}",
            f"Order Status: {str(data['order_status']).replace('_', ' ').title()}",
        ]
        if data.get("payment_method"):
            pm = str(data["payment_method"]).replace("_", " ")
            pm_label = pm.upper() if pm.lower() == "cod" else pm.title()
            order_meta_lines.append(f"Payment Method: {pm_label} (Demo)")
        order_meta_lines.append(f"Payment Status: Simulated - {str(data['payment_status']).replace('_', ' ').title()}")
        order_meta_lines.append(f"Currency: {data['currency']}")
        pdf.set_xy(15, left_y)
        pdf.multi_cell(88, 4.8, clean("\n".join(order_meta_lines)))
        end_left = pdf.get_y()

        addr_lines = []
        ship_addr = str(data.get("shipping_address") or "Not provided").strip()
        cust_name = str(data.get("customer_name") or "").strip()
        if cust_name and not ship_addr.lower().startswith(cust_name.lower()):
            addr_lines.append(cust_name)
        addr_lines.append(ship_addr)
        pdf.set_xy(107, left_y)
        pdf.multi_cell(88, 4.8, clean("\n".join(addr_lines)))
        end_right = pdf.get_y()

        pdf.set_y(max(end_left, end_right, top_y + 20) + 4)
        pdf.line(15, pdf.get_y(), 195, pdf.get_y())
        pdf.ln(5)

        # Items table header
        pdf.set_font("Helvetica", "B", 8.5)
        pdf.set_fill_color(248, 250, 252)
        pdf.set_text_color(51, 65, 85)
        pdf.cell(96, 7.5, "Item", border=1, fill=True)
        pdf.cell(16, 7.5, "Qty", border=1, align="C", fill=True)
        pdf.cell(34, 7.5, "Unit Price", border=1, align="R", fill=True)
        pdf.cell(34, 7.5, "Line Total", border=1, align="R", fill=True, new_x="LMARGIN", new_y="NEXT")

        pdf.set_text_color(15, 23, 42)
        pdf.set_font("Helvetica", "", 8.5)
        currency = clean(data["currency"])
        for item in data["products"]:
            label = clean(item["product_name"])
            extras = []
            if item.get("variant_name"):
                extras.append(clean(item["variant_name"]))
            if item.get("variant_sku"):
                extras.append(f"SKU: {clean(item['variant_sku'])}")
            full_label = f"{label}\n{' | '.join(extras)}" if extras else label

            row_y = pdf.get_y()
            if row_y > 255:
                pdf.add_page()
                row_y = pdf.get_y()
            x_start = pdf.get_x()
            # Measure exact wrapped height so all 4 columns share identical border height
            wrapped_lines = pdf.multi_cell(96, 5.2, full_label, dry_run=True, output="LINES")
            row_h = max(len(wrapped_lines) * 5.2 + 2.0, 7.2)
            if row_y + row_h > 272:
                pdf.add_page()
                row_y = pdf.get_y()
            pdf.rect(x_start, row_y, 96, row_h)
            pdf.set_xy(x_start, row_y + 1.0)
            pdf.multi_cell(96, 5.2, full_label, border=0)
            pdf.set_xy(x_start + 96, row_y)
            pdf.cell(16, row_h, str(int(item["quantity"])), border=1, align="C")
            pdf.cell(34, row_h, f"{currency} {item['price']:,.2f}", border=1, align="R")
            pdf.cell(34, row_h, f"{currency} {item['subtotal']:,.2f}", border=1, align="R", new_x="LMARGIN", new_y="NEXT")

        pdf.ln(6)

        # Totals block (right-aligned)
        def total_row(label_text: str, value_text: str, bold: bool = False):
            pdf.set_x(115)
            pdf.set_font("Helvetica", "B" if bold else "", 10 if bold else 8.8)
            pdf.set_text_color(15, 23, 42) if bold else pdf.set_text_color(71, 85, 105)
            pdf.cell(42, 6.2 if bold else 5.4, clean(label_text), align="L")
            pdf.set_text_color(15, 23, 42)
            pdf.cell(38, 6.2 if bold else 5.4, clean(value_text), align="R", new_x="LMARGIN", new_y="NEXT")

        total_row(
            "Seller Items Subtotal" if data.get("seller_scoped") else "Items Subtotal",
            f"{currency} {data['subtotal']:,.2f}",
        )
        if not data.get("seller_scoped"):
            if data.get("discount", 0) > 0:
                total_row("Coupon Discount", f"-{currency} {data['discount']:,.2f}")
            total_row("Estimated Tax", f"{currency} {data['tax']:,.2f}")
            total_row("Shipping", f"{currency} {data['shipping']:,.2f}")

        pdf.set_draw_color(148, 163, 184)
        pdf.line(115, pdf.get_y() + 1, 195, pdf.get_y() + 1)
        pdf.ln(2.5)
        total_row(
            "Seller Subtotal" if data.get("seller_scoped") else "Order Total",
            f"{currency} {data['grand_total']:,.2f}",
            bold=True,
        )

        pdf.ln(10)
        pdf.set_draw_color(226, 232, 240)
        pdf.line(15, pdf.get_y(), 195, pdf.get_y())
        pdf.ln(3)
        pdf.set_font("Helvetica", "", 7.8)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(
            0,
            4.5,
            clean("ShopSphere Marketplace | Historical persisted snapshot | Not a legally valid tax invoice | No real payment collected."),
            align="C",
        )

        return bytes(pdf.output())

    def _generate_html(self, data: dict) -> str:
        e = html.escape
        items_html = ""
        for i in data["products"]:
            variant_line = ""
            if i.get("variant_name") or i.get("variant_sku"):
                parts = [p for p in [i.get("variant_name"), f"SKU: {i['variant_sku']}" if i.get("variant_sku") else ""] if p]
                variant_line = f"<div style='color:#64748b;font-size:11px'>{e(' · '.join(parts))}</div>"
            items_html += (
                f"<tr><td>{e(str(i['product_name']))}{variant_line}</td>"
                f"<td>{int(i['quantity'])}</td>"
                f"<td class='right'>{e(data['currency'])} {i['price']:.2f}</td>"
                f"<td class='right'>{e(data['currency'])} {i['subtotal']:.2f}</td></tr>"
            )

        return (
            f"<!DOCTYPE html><html><head><meta charset='utf-8'>"
            f"<title>DEMO Receipt {e(str(data['invoice_number']))}</title>"
            "<style>body{font-family:system-ui,sans-serif;font-size:12px;margin:24px;color:#1e293b}"
            "table{width:100%;border-collapse:collapse;margin-top:16px}"
            "td,th{border:1px solid #cbd5e1;padding:8px;text-align:left}"
            ".right{text-align:right}"
            ".watermark{background:#fef3c7;border:1px dashed #f59e0b;padding:8px 12px;border-radius:6px;margin-bottom:16px;font-size:11px;color:#92400e}"
            "@media print{.no-print{display:none}}</style></head><body>"
            "<div class='watermark'><strong>DEMO / SIMULATED RECEIPT:</strong> Generated for demonstration "
            "purposes only. Not a legally valid tax invoice; no real payment was collected.</div>"
            f"<h2>ShopSphere Order Receipt #{e(str(data['invoice_number']))}</h2>"
            f"<p><strong>Order ID:</strong> {e(str(data['order_id']))}<br/>"
            f"<strong>Date:</strong> {e(str(data['created_at']))}<br/>"
            f"<strong>Payment Method:</strong> {e(str(data.get('payment_method', 'demo')))}<br/>"
            f"<strong>Payment Status:</strong> {e(str(data['payment_status']))} (DEMO / SIMULATED)<br/>"
            f"<strong>Order Status:</strong> {e(str(data['order_status']))}</p>"
            f"<p><strong>Delivery Address:</strong><br/>{e(str(data['shipping_address']))}</p>"
            "<table><thead><tr style='background:#f8fafc'><th>Product</th><th>Qty</th>"
            f"<th class='right'>Price</th><th class='right'>Subtotal</th></tr></thead><tbody>{items_html}</tbody></table>"
            f"<p class='right' style='line-height:1.6'>"
            f"Subtotal: {e(data['currency'])} {data['subtotal']:.2f}<br/>"
            f"Coupon Discount: -{e(data['currency'])} {data['discount']:.2f}<br/>"
            f"Estimated Tax: {e(data['currency'])} {data['tax']:.2f}<br/>"
            f"Shipping: {e(data['currency'])} {data['shipping']:.2f}<br/>"
            f"<strong style='font-size:14px'>Grand Total: {e(data['currency'])} {data['grand_total']:.2f}</strong></p>"
            "<div class='no-print' style='margin-top:24px'><button onclick='window.print()'>Print / Save as PDF</button></div>"
            "</body></html>"
        )
