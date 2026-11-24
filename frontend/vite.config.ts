import { defineConfig } from "vite";

const backend = "http://127.0.0.1:18080";

export default defineConfig({
  server: {
    host: "127.0.0.1",
    proxy: { "/api": backend, "/login": backend, "/logout": backend }
  }
});
