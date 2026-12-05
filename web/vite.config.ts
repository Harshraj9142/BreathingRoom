import { defineConfig, type Plugin } from "vite";
import { fileURLToPath } from "node:url";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Absolute site URL for social previews. On Vercel it comes from the production domain;
// set SITE_URL yourself for any other host.
function siteUrl(): Plugin {
  const prod = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const url = (process.env.SITE_URL ?? (prod ? `https://${prod}` : "")).replace(/\/$/, "");
  return {
    name: "site-url",
    transformIndexHtml: (html) => html.replaceAll("%SITE_URL%", url),
  };
}

export default defineConfig({
  plugins: [siteUrl()],
  resolve: {
    alias: {
      // The Lens's own TypeScript, shared with this site (no copies).
      "@lens": here("../Assets/Scripts"),
      "@sfx": here("../Assets/GeneratedSFX"),
      "@shots": here("../docs/screenshots"),
    },
  },
  server: { fs: { allow: [here("..")] } },
  build: { target: "es2022", chunkSizeWarningLimit: 1000 },
});
