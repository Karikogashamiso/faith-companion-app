import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { NATIVE_AUTH_RETURN_BASE, NATIVE_BUILD_MODE } from "./src/lib/app-scheme";

// The Supabase address and key are baked into the bundle; without them the app cannot
// start, so a build stops here instead of shipping a bundle that fails on launch.
const REQUIRED_BUILD_ENV = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"];

export default defineConfig(({ command, mode }) => {
  // The iOS and Android apps return from email links and sign-in through the app's own
  // scheme unless the build environment names another address (a universal / app link).
  if (mode === NATIVE_BUILD_MODE) {
    process.env.VITE_AUTH_RETURN_BASE ||= NATIVE_AUTH_RETURN_BASE;
  }

  if (command === "build") {
    const env = loadEnv(mode, process.cwd(), "VITE_");
    const missing = REQUIRED_BUILD_ENV.filter((name) => !env[name]);
    if (missing.length) {
      throw new Error(
        `Missing ${missing.join(", ")}: set them in the build environment or in a ` +
          "git-ignored .env.local / .env.production.local (see .env.example).",
      );
    }
  }

  return {
    server: { host: "localhost", port: 8080 },
    resolve: {
      dedupe: ["react", "react-dom", "@tanstack/react-query", "@tanstack/query-core"],
    },
    plugins: [
      tailwindcss(),
      tsConfigPaths({ projects: ["./tsconfig.json"] }),
      tanstackStart({
        importProtection: {
          behavior: "error",
          client: { files: ["**/server/**"], specifiers: ["server-only"] },
        },
        // Client-only build: the shell is prerendered once at build time and written
        // as index.html so a Capacitor webDir or any static host can serve it.
        spa: {
          enabled: true,
          prerender: { outputPath: "/index.html", crawlLinks: false },
        },
      }),
      viteReact(),
    ],
  };
});
