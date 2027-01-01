"""Local image file storage for product images.

Deliberately simple and development-friendly: files are written under
`settings.UPLOAD_DIR` and served by the `/uploads` static mount. No cloud
credentials required. Metadata lives in PostgreSQL (product_images.url).
Includes strict magic byte signature checks, dimension limits to mitigate
decompression bombs, SVG/HTML/executable rejection, and secure UUID-based naming.
"""
from __future__ import annotations

import struct
import uuid
from pathlib import Path
from typing import Optional, Tuple

from fastapi import UploadFile

from app.core.config import settings
from app.core.exceptions import BadRequestException

# Approved extensions -> accepted MIME types declared by the client.
# SVG is strictly excluded per project media rules.
_ALLOWED_TYPES = {
    "jpg": {"image/jpeg"},
    "jpeg": {"image/jpeg"},
    "png": {"image/png"},
    "webp": {"image/webp"},
    "avif": {"image/avif"},
}

MAX_SIZE_BYTES = settings.MAX_IMAGE_SIZE_MB * 1024 * 1024

# Decompression bomb mitigation: max dimension in pixels and max megapixels
MAX_DIMENSION_PX = 8192
MAX_TOTAL_PIXELS = 32_000_000  # 32 Megapixels


def _inspect_image_header(header: bytes) -> Tuple[str, Optional[int], Optional[int]]:
    """Inspect binary header to detect format and image dimensions (w, h).

    Returns (detected_format, width, height).
    Raises BadRequestException on unrecognized or prohibited formats (e.g. SVG/HTML).
    """
    # Prohibited format quick check: SVG or XML or HTML
    lower_header = header[:256].lower()
    if (
        b"<svg" in lower_header
        or b"<?xml" in lower_header
        or b"<!doctype html" in lower_header
        or b"<html" in lower_header
    ):
        raise BadRequestException("SVG and HTML files are strictly prohibited as image uploads")

    # Executable signatures (MZ / PE / ELF / Mach-O / Shebang)
    if header.startswith(b"MZ") or header.startswith(b"\x7fELF") or header.startswith(b"#!"):
        raise BadRequestException("Executable scripts or binaries are strictly prohibited")

    # PNG
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        if len(header) >= 24:
            w, h = struct.unpack(">II", header[16:24])
            return "png", w, h
        return "png", None, None

    # JPEG
    if header.startswith(b"\xff\xd8\xff"):
        i = 2
        while i < len(header) - 8:
            if header[i] != 0xFF:
                break
            marker = header[i + 1]
            # Baseline, progressive, or extended SOF markers
            if marker in (
                0xC0, 0xC1, 0xC2, 0xC3,
                0xC5, 0xC6, 0xC7,
                0xC9, 0xCA, 0xCB,
                0xCD, 0xCE, 0xCF,
            ):
                h, w = struct.unpack(">HH", header[i + 5 : i + 9])
                return "jpeg", w, h
            if marker in (0xD8, 0xD9, 0x00) or (0xD0 <= marker <= 0xD7):
                i += 2
                continue
            length = struct.unpack(">H", header[i + 2 : i + 4])[0]
            i += 2 + length
        return "jpeg", None, None

    # WEBP (RIFF .... WEBP)
    if header.startswith(b"RIFF") and len(header) >= 16 and header[8:12] == b"WEBP":
        subtype = header[12:16]
        if subtype == b"VP8 ":
            if len(header) >= 30:
                w = (header[26] | (header[27] << 8)) & 0x3FFF
                h = (header[28] | (header[29] << 8)) & 0x3FFF
                return "webp", w, h
        elif subtype == b"VP8L":
            if len(header) >= 25 and header[20] == 0x2F:
                b0, b1, b2, b3 = header[21:25]
                w = 1 + (((b1 & 0x3F) << 8) | b0)
                h = 1 + (((b3 & 0x0F) << 10) | (b2 << 2) | ((b1 & 0xC0) >> 6))
                return "webp", w, h
        elif subtype == b"VP8X":
            if len(header) >= 30:
                w = 1 + (header[24] | (header[25] << 8) | (header[26] << 16))
                h = 1 + (header[27] | (header[28] << 8) | (header[29] << 16))
                return "webp", w, h
        return "webp", None, None

    # AVIF (ftyp avif/avis/mif1)
    if len(header) >= 12 and header[4:8] == b"ftyp":
        major_brand = header[8:12].lower()
        if major_brand in (b"avif", b"avis", b"mif1"):
            return "avif", None, None

    raise BadRequestException("File signature does not match any approved image format (JPEG, PNG, WebP, AVIF)")


class ImageStorage:
    def __init__(self, upload_dir: Path | None = None):
        self.upload_dir = upload_dir or settings.UPLOAD_DIR
        self.upload_dir.mkdir(parents=True, exist_ok=True)

    def save(self, file: UploadFile) -> str:
        """Validate and persist an uploaded image. Returns the public URL."""
        upload = _validate_upload(file)

        # Generate a strictly server-controlled UUID filename to avoid collisions,
        # path traversal, or injection.
        filename = f"{uuid.uuid4().hex}.{upload['ext']}"
        dest = (self.upload_dir / filename).resolve()

        # Prevent directory traversal: verify dest stays within upload_dir
        if not str(dest).startswith(str(self.upload_dir.resolve())):
            raise BadRequestException("Invalid storage destination")

        size = 0
        too_large = False
        first_chunk = True
        try:
            with dest.open("wb") as out:
                while True:
                    chunk = file.file.read(1024 * 1024)
                    if not chunk:
                        break
                    if first_chunk:
                        # Inspect initial magic bytes and detect dimensions
                        detected_fmt, w, h = _inspect_image_header(chunk)
                        expected_fmt = upload["ext"]
                        if expected_fmt == "jpg":
                            expected_fmt = "jpeg"

                        # Ensure detected format aligns with declared extension
                        if detected_fmt != expected_fmt:
                            raise BadRequestException(
                                f"Image signature '{detected_fmt}' does not match expected format '{upload['ext']}'"
                            )

                        # Enforce dimension limits if dimensions could be parsed
                        if w is not None and h is not None:
                            if w > MAX_DIMENSION_PX or h > MAX_DIMENSION_PX:
                                raise BadRequestException(
                                    f"Image dimensions ({w}x{h}) exceed maximum allowed {MAX_DIMENSION_PX}px"
                                )
                            if (w * h) > MAX_TOTAL_PIXELS:
                                raise BadRequestException(
                                    f"Image resolution ({w}x{h}) exceeds maximum allowed pixel count"
                                )
                        first_chunk = False

                    size += len(chunk)
                    if size > MAX_SIZE_BYTES:
                        too_large = True
                        break
                    out.write(chunk)
        except Exception:
            # Abort mid-write: remove the partial file safely
            dest.unlink(missing_ok=True)
            raise

        if too_large:
            dest.unlink(missing_ok=True)
            raise BadRequestException(
                f"Image exceeds the {settings.MAX_IMAGE_SIZE_MB} MB size limit"
            )

        return f"/uploads/{filename}"

    def delete(self, url: str) -> None:
        """Best-effort removal of an uploaded file (ignored for external URLs)."""
        if not url or not url.startswith("/uploads/"):
            return
        filename = Path(url).name
        # Securely resolve target to ensure no path traversal on delete
        target = (self.upload_dir / filename).resolve()
        if str(target).startswith(str(self.upload_dir.resolve())):
            try:
                target.unlink(missing_ok=True)
            except (FileNotFoundError, OSError):
                pass


def _validate_upload(file: UploadFile) -> dict:
    """Validate content type, extension, and filename safety before saving."""
    raw_filename = file.filename or ""
    if not raw_filename:
        raise BadRequestException("Uploaded file must have a filename")

    # Prohibit path separators and null bytes in client filename
    if "/" in raw_filename or "\\" in raw_filename or "\x00" in raw_filename:
        raise BadRequestException("Invalid filename: path separators are not allowed")

    cleaned = Path(raw_filename).name
    if cleaned != raw_filename:
        raise BadRequestException("Invalid filename: path traversal is not allowed")

    ext = cleaned.rsplit(".", 1)[-1].lower() if "." in cleaned else ""
    if ext not in _ALLOWED_TYPES:
        raise BadRequestException(
            f"Unsupported file type '.{ext or '?'}'. Allowed: "
            + ", ".join(sorted(_ALLOWED_TYPES))
        )

    content_type = (file.content_type or "").lower()
    if content_type not in _ALLOWED_TYPES[ext]:
        raise BadRequestException(
            f"File content type '{content_type or 'unknown'}' does not match extension '.{ext}'"
        )

    return {"ext": ext}


# content_type/ext table used by consumers (tests, docs).
ALLOWED_CONTENT_TYPES = sorted({ct for types in _ALLOWED_TYPES.values() for ct in types})
