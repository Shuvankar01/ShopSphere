import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Button } from "./button";
import { Input } from "./input";

describe("Button component enhancements", () => {
  it("renders spinner and disables button when loading is true", () => {
    render(<Button loading>Submit</Button>);
    const button = screen.getByRole("button") as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    const spinner = button.querySelector(".animate-spin");
    expect(spinner).not.toBeNull();
  });

  it("renders as child without nested button when asChild is true", () => {
    render(
      <Button asChild>
        <a href="/catalog">Go to Catalog</a>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Go to Catalog" });
    expect(link).not.toBeNull();
    expect(link.getAttribute("href")).toBe("/catalog");
    // Verify no button element wraps it
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("Input component enhancements", () => {
  it("renders with aria-invalid when error is true", () => {
    render(<Input error placeholder="Email" />);
    const input = screen.getByPlaceholderText("Email");
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });
});
