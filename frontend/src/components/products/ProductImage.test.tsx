import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ProductImage } from "./ProductImage";

describe("ProductImage", () => {
  it("renders with a valid image src and alt text", () => {
    render(<ProductImage src="/images/products/phone.jpg" alt="Wireless Phone" />);
    const img = screen.getByRole("img") as HTMLImageElement;
    expect(img).not.toBeNull();
    expect(img.getAttribute("src")).toBe("/images/products/phone.jpg");
    expect(img.getAttribute("alt")).toBe("Wireless Phone");
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("decoding")).toBe("async");
  });

  it("renders priority image with eager loading and sync decoding", () => {
    render(<ProductImage src="/images/products/phone.jpg" alt="Wireless Phone" priority />);
    const img = screen.getByRole("img") as HTMLImageElement;
    expect(img.getAttribute("loading")).toBe("eager");
    expect(img.getAttribute("decoding")).toBe("sync");
  });

  it("falls back to default neutral placeholder when src is missing", () => {
    render(<ProductImage alt="Placeholder Item" />);
    const img = screen.getByRole("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/images/placeholders/product.jpg");
  });

  it("switches to placeholder on error without infinite loop", () => {
    render(<ProductImage src="/images/broken.jpg" alt="Broken Item" />);
    const img = screen.getByRole("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/images/broken.jpg");

    // Fire error event to trigger fallback
    fireEvent.error(img);
    expect(img.getAttribute("src")).toBe("/images/placeholders/product.jpg");

    // Firing error again should not loop or change
    fireEvent.error(img);
    expect(img.getAttribute("src")).toBe("/images/placeholders/product.jpg");
  });
});
