from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.dependencies.auth import get_current_active_user
from app.models.user import User
from app.services.invoice_service import InvoiceService

router = APIRouter(prefix="/orders", tags=["invoices"])


def get_invoice_service(db: Session = Depends(get_db)) -> InvoiceService:
    return InvoiceService(db)


@router.get("/{order_id}/invoice.html")
def invoice_html(order_id: str, current_user: User = Depends(get_current_active_user),
                 svc: InvoiceService = Depends(get_invoice_service)):
    data = svc.generate_invoice_data(order_id, current_user=current_user)
    html = svc._generate_html(data)
    return Response(content=html, media_type="text/html")


@router.get("/{order_id}/invoice.pdf")
def invoice_pdf(order_id: str, current_user: User = Depends(get_current_active_user),
                svc: InvoiceService = Depends(get_invoice_service)):
    """Return a genuine downloadable PDF receipt generated from historical order snapshots."""
    pdf_bytes = svc.generate_pdf(order_id, current_user=current_user)
    short_id = order_id[:8].upper()
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="shopsphere_receipt_{short_id}.pdf"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
