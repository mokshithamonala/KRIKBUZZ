
// @lovable.dev/vite-tanstack-config already includes:
// - TanStack Start
// - React and Tailwind plugins
// - TypeScript path aliases
// - Nitro deployment integration
// - VITE_* environment variable injection
// - React/TanStack dependency deduplication
// - Lovable sandbox detection
//
// Do NOT add these plugins manually.
// Do NOT manually override the Nitro preset.

import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  tanstackStart: {
    // Preserve the existing SSR error wrapper.
    server: {
      entry: "server",
    },
  },

  vite: {
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
    },
  },
});
