import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    name: "web",
    environment: "jsdom",
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["test/setup.ts"],
    css: false,
    // An absolute base URL: Node cannot fetch a relative one, and MSW matches on it.
    env: { VITE_API_URL: "http://api.test" },
  },
});
