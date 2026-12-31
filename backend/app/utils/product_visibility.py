"""Centralized public product image visibility helpers."""
from __future__ import annotations

from pathlib import Path
from typing import Optional

from app.core.config import BACKEND_DIR, settings

REPO_ROOT = BACKEND_DIR.parent
PUBLIC_ROOT = REPO_ROOT / "frontend" / "public"
ALLOWED_RASTER_EXTS = (".webp", ".jpg", ".jpeg", ".png")


def _has_valid_raster_magic(path: Path) -> bool:
    try:
        head = path.read_bytes()[:16]
    except OSError:
        return False
    if len(head) < 12:
        return False
    ext = path.suffix.lower()
    if head.startswith(b"\x89PNG\r\n\x1a\n") and ext == ".png":
        return True
    if head.startswith(b"\xff\xd8\xff") and ext in (".jpg", ".jpeg"):
        return True
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP" and ext == ".webp":
        return True
    return False


def _public_images_root() -> Path:
    if settings.PUBLIC_IMAGES_DIR:
        return Path(settings.PUBLIC_IMAGES_DIR).resolve()
    return (PUBLIC_ROOT / "images").resolve()


def resolve_local_image_path(url: str) -> Optional[Path]:
    """Return local filesystem Path for `/images/...` or `/uploads/...`, else None."""
    cleaned = url.strip()
    if cleaned.startswith("/images/"):
        rel = cleaned.removeprefix("/images/")
        images_root = _public_images_root()
        candidate = (images_root / rel).resolve()
        if str(candidate).startswith(str(images_root)):
            return candidate
        return None
    if cleaned.startswith("/uploads/"):
        rel = cleaned.removeprefix("/uploads/")
        upload_root = Path(settings.UPLOAD_DIR).resolve()
        candidate = (upload_root / rel).resolve()
        if str(candidate).startswith(str(upload_root)):
            return candidate
        return None
    return None


def is_valid_main_image_url(url: Optional[str], verify_file_on_disk: bool = True) -> bool:
    """Validate that a product's main image URL is non-empty and points to a valid raster image."""
    if not url:
        return False
    cleaned = url.strip()
    if not cleaned:
        return False
    if cleaned.startswith(("http://", "https://")):
        lower = cleaned.split("?", 1)[0].lower()
        return lower.endswith(ALLOWED_RASTER_EXTS)
    local_path = resolve_local_image_path(cleaned)
    if local_path is None:
        return False
    if local_path.suffix.lower() not in ALLOWED_RASTER_EXTS:
        return False
    if verify_file_on_disk:
        return local_path.is_file() and _has_valid_raster_magic(local_path)
    return True
