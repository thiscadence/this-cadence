// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Cloudflare Pages build only (Cloudflare sets CF_PAGES there). The SBHS Client ID and return
// address are hardcoded in src/lib/sbhs/config.ts, so no variables are needed here.
const onCloudflarePages = process.env["CF_PAGES"] === "1" || process.env["NITRO_PRESET"] === "cloudflare-pages";
const pagesNitro = { preset: "cloudflare-pages", cloudflare: { nodeCompat: true } };

export default defineConfig({
  ...(onCloudflarePages ? { nitro: pagesNitro } : {}),
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
