"""Part 2 tests: local product image uploads (validation, storage, ownership)."""
import pytest
import struct
import zlib

from app.core.config import settings


@pytest.fixture()
def upload_dir(monkeypatch, tmp_path):
    monkeypatch.setattr(settings, "UPLOAD_DIR", tmp_path)
    return tmp_path


def make_valid_png(w=10, h=10):
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
    header = b"\x89PNG\r\n\x1a\n"
    ihdr = chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
    raw = (b"\x00" + b"\xf0\xf0\xf0" * w) * h
    idat = chunk(b"IDAT", zlib.compress(raw))
    iend = chunk(b"IEND", b"")
    return header + ihdr + idat + iend


VALID_PNG = make_valid_png(10, 10)


def _upload(client, product_id, headers, filename="photo.png", content=None, content_type="image/png"):
    if content is None:
        content = VALID_PNG
    return client.post(
        f"/api/products/{product_id}/images/upload",
        files={"file": (filename, content, content_type)},
        headers=headers,
    )


class TestImageUpload:
    def test_upload_valid_image(self, client, seller_token, product, upload_dir):
        r = _upload(client, product["id"], {"Authorization": f"Bearer {seller_token}"})
        assert r.status_code == 201, r.text
        body = r.json()
        assert body["url"].startswith("/uploads/")
        assert body["url"].endswith(".png")
        # File actually landed on disk under the upload directory.
        filename = body["url"].split("/")[-1]
        assert (upload_dir / filename).exists()
        # Product image gallery reflects the new image.
        detail = client.get(f"/api/products/{product['id']}").json()
        assert any(img["url"] == body["url"] for img in detail["images"])

    def test_upload_rejects_non_image_extension(self, client, seller_token, product):
        r = _upload(client, product["id"], {"Authorization": f"Bearer {seller_token}"},
                    filename="virus.exe", content=b"MZ", content_type="application/x-msdownload")
        assert r.status_code == 400
        assert "Unsupported file type" in r.json()["detail"]

    def test_upload_rejects_content_type_mismatch(self, client, seller_token, product):
        r = _upload(client, product["id"], {"Authorization": f"Bearer {seller_token}"},
                    filename="photo.png", content=VALID_PNG, content_type="text/plain")
        assert r.status_code == 400

    def test_upload_rejects_path_traversal_filename(self, client, seller_token, product):
        r = _upload(client, product["id"], {"Authorization": f"Bearer {seller_token}"},
                    filename="../../etc/passwd.png", content=VALID_PNG, content_type="image/png")
        assert r.status_code == 400

    def test_upload_rejects_oversize_file(self, client, seller_token, product, monkeypatch):
        # Shrink the limit so we don't allocate real megabytes.
        monkeypatch.setattr(settings, "MAX_IMAGE_SIZE_MB", 1)
        import app.services.image_service as img_svc
        img_svc.MAX_SIZE_BYTES = 1000
        # Valid PNG header but padded with data to exceed limit
        padded_png = VALID_PNG + b"x" * 2000
        r = _upload(client, product["id"], {"Authorization": f"Bearer {seller_token}"},
                    content=padded_png)
        assert r.status_code == 400
        assert "size limit" in r.json()["detail"]

    def test_upload_rejects_svg_file(self, client, seller_token, product):
        svg_content = b'<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'
        # Try disguising as PNG
        r = _upload(client, product["id"], {"Authorization": f"Bearer {seller_token}"},
                    filename="vector.png", content=svg_content, content_type="image/png")
        assert r.status_code == 400
        assert "prohibited" in r.json()["detail"].lower()

    def test_upload_rejects_html_file(self, client, seller_token, product):
        html_content = b'<!doctype html><html><body><h1>test</h1></body></html>'
        r = _upload(client, product["id"], {"Authorization": f"Bearer {seller_token}"},
                    filename="doc.png", content=html_content, content_type="image/png")
        assert r.status_code == 400

    def test_upload_rejects_excessive_dimensions(self, client, seller_token, product):
        # 10000 x 10000 exceeds MAX_DIMENSION_PX (8192)
        large_png = make_valid_png(10000, 10000)
        r = _upload(client, product["id"], {"Authorization": f"Bearer {seller_token}"},
                    content=large_png)
        assert r.status_code == 400
        assert "exceed" in r.json()["detail"].lower()

    def test_upload_requires_ownership(self, client, seller_token, product):
        # A second seller cannot upload to someone else's product.
        from tests.conftest import promote_user_for_client

        r = client.post(
            "/api/auth/register",
            json={"full_name": "Other Seller", "email": "other.seller.p2@test.com",
                  "password": "Password123!"},
        )
        promote_user_for_client("other.seller.p2@test.com", "seller")
        other = {"Authorization": f"Bearer {r.json()['access_token']}"}
        r = _upload(client, product["id"], other)
        assert r.status_code == 403

    def test_upload_requires_auth(self, client, product):
        r = _upload(client, product["id"], {})
        assert r.status_code == 401

    def test_delete_image_removes_from_gallery(self, client, seller_token, product):
        h = {"Authorization": f"Bearer {seller_token}"}
        resp = _upload(client, product["id"], h)
        assert resp.status_code == 201, resp.text
        img = resp.json()
        r = client.delete(
            f"/api/products/{product['id']}/images/{img['id']}", headers=h
        )
        assert r.status_code == 204
        detail = client.get(f"/api/products/{product['id']}").json()
        assert not any(i["id"] == img["id"] for i in detail["images"])
