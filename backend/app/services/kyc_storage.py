"""Private, non-public file storage for sensitive seller KYC verification documents.

Files are stored under `settings.PRIVATE_UPLOAD_DIR` (NEVER mounted by FastAPI
StaticFiles) and are served solely through authenticated, owner-or-admin
endpoints with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
"""
from __future__ import annotations

import uuid
from pathlib import Path
from typing import Tuple

from fastapi import UploadFile

from app.core.config import settings
from app.core.exceptions import BadRequestException, NotFoundException
from app.services.image_service import (
    MAX_DIMENSION_PX,
    MAX_TOTAL_PIXELS,
    _inspect_image_header,
)

# Restrict KYC verification photos strictly to safe raster image formats.
_ALLOWED_KYC_TYPES = {
    "jpg": {"image/jpeg"},
    "jpeg": {"image/jpeg"},
    "png": {"image/png"},
    "webp": {"image/webp"},
}
_EXT_TO_MIME = {
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
}
KYC_MAX_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB


class PrivateKycStorage:
    def __init__(self, base_dir: Path | None = None):
        self.base_dir = (base_dir or settings.PRIVATE_UPLOAD_DIR) / "kyc"
        self.base_dir.mkdir(parents=True, exist_ok=True)

    def save(self, file: UploadFile) -> str:
        """Validate and persist a KYC image. Returns an opaque reference `kyc:<uuid>.<ext>`."""
        raw_filename = file.filename or ""
        if not raw_filename:
            raise BadRequestException("Verification document must have a filename")
        if "/" in raw_filename or "\\" in raw_filename or "\x00" in raw_filename:
            raise BadRequestException("Invalid filename: path separators are not allowed")

        ext = raw_filename.rsplit(".", 1)[-1].lower() if "." in raw_filename else ""
        if ext not in _ALLOWED_KYC_TYPES:
            raise BadRequestException(
                "Only JPEG, PNG, or WebP verification document photos are supported"
            )

        content_type = (file.content_type or "").lower()
        if content_type not in _ALLOWED_KYC_TYPES[ext]:
            raise BadRequestException(
                f"Document content type '{content_type or 'unknown'}' does not match '.{ext}'"
            )

        filename = f"{uuid.uuid4().hex}.{ext}"
        dest = (self.base_dir / filename).resolve()
        if not str(dest).startswith(str(self.base_dir.resolve())):
            raise BadRequestException("Invalid storage destination")

        size = 0
        first_chunk = True
        try:
            with dest.open("wb") as out:
                while True:
                    chunk = file.file.read(1024 * 1024)
                    if not chunk:
                        break
                    if first_chunk:
                        detected_fmt, w, h = _inspect_image_header(chunk)
                        expected_fmt = "jpeg" if ext == "jpg" else ext
                        if detected_fmt != expected_fmt:
                            raise BadRequestException(
                                f"Document signature '{detected_fmt}' does not match '.{ext}'"
                            )
                        if w is not None and h is not None:
                            if w > MAX_DIMENSION_PX or h > MAX_DIMENSION_PX or (w * h) > MAX_TOTAL_PIXELS:
                                raise BadRequestException("Document image resolution exceeds allowed limits")
                        first_chunk = False
                    size += len(chunk)
                    if size > KYC_MAX_SIZE_BYTES:
                        raise BadRequestException("Verification document must be under 5 MB")
                    out.write(chunk)
            if size == 0:
                raise BadRequestException("Verification document file is empty")
        except Exception:
            dest.unlink(missing_ok=True)
            raise

        return f"kyc:{filename}"

    def resolve_path(self, ref: str | None) -> Tuple[Path, str]:
        """Resolve an opaque `kyc:<uuid>.<ext>` (or legacy `/uploads/...`) to (path, media_type)."""
        if not ref:
            raise NotFoundException("Verification document not found")

        if ref.startswith("kyc:"):
            filename = Path(ref[4:]).name
            target = (self.base_dir / filename).resolve()
            if not str(target).startswith(str(self.base_dir.resolve())) or not target.is_file():
                raise NotFoundException("Verification document not found")
            ext = target.suffix.lstrip(".").lower()
            return target, _EXT_TO_MIME.get(ext, "application/octet-stream")

        if ref.startswith("/uploads/"):
            filename = Path(ref).name
            upload_root = settings.UPLOAD_DIR.resolve()
            target = (upload_root / filename).resolve()
            if not str(target).startswith(str(upload_root)) or not target.is_file():
                raise NotFoundException("Verification document not found")
            ext = target.suffix.lstrip(".").lower()
            return target, _EXT_TO_MIME.get(ext, "application/octet-stream")

        raise NotFoundException("Verification document not found")

    def delete(self, ref: str | None) -> None:
        if not ref or not ref.startswith("kyc:"):
            return
        filename = Path(ref[4:]).name
        target = (self.base_dir / filename).resolve()
        if str(target).startswith(str(self.base_dir.resolve())):
            try:
                target.unlink(missing_ok=True)
            except OSError:
                pass
