from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


def _validate_safe_url(url: Optional[str]) -> Optional[str]:
    if url is None:
        return None
    url_stripped = url.strip()
    if not url_stripped:
        return None
    # Block unsafe protocol schemes (prevent javascript: data: vbscript: etc.)
    lower = url_stripped.lower()
    if lower.startswith(("javascript:", "data:", "vbscript:", "file:")):
        raise ValueError("URL cannot use unsafe script or local file schemes")
    # Must be either an internal path (/categories/...) or http/https
    if not (url_stripped.startswith("/") or lower.startswith(("http://", "https://"))):
        raise ValueError("URL must be a relative path (e.g. '/products') or an absolute HTTP/HTTPS URL")
    return url_stripped


def _validate_image_asset(url: Optional[str]) -> Optional[str]:
    if url is None:
        return None
    cleaned = _validate_safe_url(url)
    if cleaned is None:
        return None
    lower = cleaned.lower().split("?")[0]
    # SVG and video files prohibited under asset rules
    if lower.endswith((".svg", ".mp4", ".webm", ".avi", ".mov", ".mkv")):
        raise ValueError("SVG artwork and video files are not permitted as banner images")
    return cleaned


class BannerCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    image_url: Optional[str] = Field(default=None, max_length=2000)
    link_url: Optional[str] = Field(default=None, max_length=2000)
    is_active: bool = True
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: str) -> str:
        s = v.strip()
        if not s:
            raise ValueError("Title cannot be empty")
        # Prevent inline script tags
        if "<script" in s.lower() or "</script" in s.lower():
            raise ValueError("Title contains prohibited HTML script tags")
        return s

    @field_validator("image_url")
    @classmethod
    def validate_img(cls, v: Optional[str]) -> Optional[str]:
        return _validate_image_asset(v)

    @field_validator("link_url")
    @classmethod
    def validate_link(cls, v: Optional[str]) -> Optional[str]:
        return _validate_safe_url(v)

    @model_validator(mode="after")
    def validate_schedule(self):
        if (
            self.starts_at is not None
            and self.ends_at is not None
            and self.ends_at <= self.starts_at
        ):
            raise ValueError("ends_at must be strictly after starts_at")
        return self


class BannerUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    image_url: Optional[str] = Field(default=None, max_length=2000)
    link_url: Optional[str] = Field(default=None, max_length=2000)
    is_active: Optional[bool] = None
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None

    @field_validator("title")
    @classmethod
    def clean_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        s = v.strip()
        if not s:
            raise ValueError("Title cannot be empty")
        if "<script" in s.lower() or "</script" in s.lower():
            raise ValueError("Title contains prohibited HTML script tags")
        return s

    @field_validator("image_url")
    @classmethod
    def validate_img(cls, v: Optional[str]) -> Optional[str]:
        return _validate_image_asset(v)

    @field_validator("link_url")
    @classmethod
    def validate_link(cls, v: Optional[str]) -> Optional[str]:
        return _validate_safe_url(v)

    @model_validator(mode="after")
    def validate_schedule(self):
        if (
            self.starts_at is not None
            and self.ends_at is not None
            and self.ends_at <= self.starts_at
        ):
            raise ValueError("ends_at must be strictly after starts_at")
        return self


class BannerResponse(BaseModel):
    id: str
    title: str
    image_url: Optional[str] = None
    link_url: Optional[str] = None
    is_active: bool
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    created_at: datetime
    updated_at: Optional[datetime] = None
    is_currently_active: bool

    model_config = ConfigDict(from_attributes=True)
