import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/setupTests.ts"],
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    globals: true,
    deps: {
      optimizer: {
        web: {
          include: ["@tanstack/react-query", "@tanstack/react-router"],
        },
      },
    },
  },
});
