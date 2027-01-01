import hashlib
import hmac
from pathlib import Path
from typing import List, Optional

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

# backend/ directory (parent of app/core)
BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    PROJECT_NAME: str = "ShopSphere API"
    API_V1_STR: str = "/api"
    ENVIRONMENT: str = "development"

    # Database — PostgreSQL only. No SQLite fallback: the URL must be provided
    # via .env (copy .env.example) or the environment.
    DATABASE_URL: str

    # Security
    SECRET_KEY: str = "shopsphere-secret-key"
    QUOTE_SIGNING_KEY: Optional[str] = None
    QUOTE_KEY_ID: str = "v1"
    QUOTE_KEY_RING: dict[str, str] = Field(default_factory=dict)

    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    BACKEND_CORS_ORIGINS: List[str] | str = [
        "http://localhost:5173",
        "http://localhost:3000",
    ]

    # Local file storage for uploaded product images (development-friendly).
    # No S3/cloud credentials are required.
    UPLOAD_DIR: Path = BACKEND_DIR / "uploads"
    # Private non-static storage for sensitive seller KYC verification documents.
    # NEVER mount this directory with StaticFiles.
    PRIVATE_UPLOAD_DIR: Path = BACKEND_DIR / "private_uploads"
    MAX_IMAGE_SIZE_MB: int = 5
    # Public storefront rule: only products with a valid uploaded main image
    # are visible to anonymous/customer endpoints (admins & owning sellers keep full access).
    REQUIRE_MAIN_IMAGE_FOR_PUBLIC: bool = True
    # Optional override for frontend/public/images path (used inside Docker container)
    PUBLIC_IMAGES_DIR: Optional[str] = None

    # Checkout pricing: simple, configurable demo tax (no external tax API) and
    # the currency stamped on every demo payment transaction.
    TAX_RATE: float = 0.10  # applied to (subtotal - coupon discount); goods only
    CURRENCY: str = "INR"

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v):
        if isinstance(v, str):
            return [i.strip() for i in v.split(",")]
        return v

    @model_validator(mode="after")
    def _reject_weak_secret_in_production(self):
        weak = {
            "",
            "shopsphere-secret-key",
            "change-me-to-a-long-random-string",
            "dev-secret-key-change-in-production",
            "dev-secret-key-change-in-prod",
            "test-secret-key",
            "dev-secret",
            "test-key",
            "secret",
            "password",
            "123456",
            "default",
        }
        if not self.QUOTE_KEY_ID or not self.QUOTE_KEY_ID.strip():
            raise ValueError("QUOTE_KEY_ID must not be empty")

        if self.QUOTE_KEY_RING:
            for k_id, k_val in self.QUOTE_KEY_RING.items():
                if not k_id or not str(k_id).strip():
                    raise ValueError("QUOTE_KEY_RING key IDs must not be empty")
                if not k_val or not str(k_val).strip():
                    raise ValueError(f"QUOTE_KEY_RING key '{k_id}' must not be empty")

        if self.ENVIRONMENT.lower() == "production":
            if (
                not self.SECRET_KEY
                or not self.SECRET_KEY.strip()
                or self.SECRET_KEY.strip().lower() in weak
                or len(self.SECRET_KEY.strip()) < 32
            ):
                raise ValueError(
                    "SECRET_KEY must be set to a strong random value (at least 32 characters) in production"
                )
            if self.QUOTE_SIGNING_KEY is not None:
                if (
                    not self.QUOTE_SIGNING_KEY.strip()
                    or self.QUOTE_SIGNING_KEY.strip().lower() in weak
                    or len(self.QUOTE_SIGNING_KEY.strip()) < 32
                ):
                    raise ValueError(
                        "QUOTE_SIGNING_KEY must be set to a strong random value (at least 32 characters) in production"
                    )
            if self.QUOTE_KEY_RING:
                for k_id, k_val in self.QUOTE_KEY_RING.items():
                    if (
                        not k_val.strip()
                        or k_val.strip().lower() in weak
                        or len(k_val.strip()) < 32
                    ):
                        raise ValueError(
                            f"QUOTE_KEY_RING key '{k_id}' must be set to a strong random value (at least 32 characters) in production"
                        )
            origins = (
                self.BACKEND_CORS_ORIGINS
                if isinstance(self.BACKEND_CORS_ORIGINS, list)
                else [self.BACKEND_CORS_ORIGINS]
            )
            if any(str(o).strip() == "*" for o in origins):
                raise ValueError(
                    "BACKEND_CORS_ORIGINS must not contain wildcard '*' in production when credentials are enabled"
                )
        return self

    def get_supported_quote_key_ids(self) -> set[str]:
        keys = {self.QUOTE_KEY_ID}
        if self.QUOTE_KEY_RING:
            keys.update(self.QUOTE_KEY_RING.keys())
        return keys

    def get_quote_signing_key(self, key_id: str | None = None) -> bytes:
        """Derives a domain-separated cryptographic signing key for checkout quotes.
        Supports seamless key rotation (Policy A) by querying the active key or key ring."""
        if not key_id:
            key_id = self.QUOTE_KEY_ID

        if self.QUOTE_KEY_RING and key_id in self.QUOTE_KEY_RING:
            raw = self.QUOTE_KEY_RING[key_id]
        else:
            raw = self.QUOTE_SIGNING_KEY or self.SECRET_KEY

        return hmac.new(
            raw.encode("utf-8"),
            f"shopsphere:checkout-quote:{key_id}".encode("utf-8"),
            hashlib.sha256,
        ).digest()

    model_config = SettingsConfigDict(
        env_file=".env",
        extra="ignore"
    )


settings = Settings()
