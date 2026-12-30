// @ts-check
import { defineConfig, envField, fontProviders } from "astro/config";
import netlify from "@astrojs/netlify";

const isBuild = process.argv.includes("build");

/**
 * Add the photo page to the dev server only.
 *
 * An injected route, instead of a page that checks for development, keeps the
 * code out of the production build.
 *
 * @returns the integration
 */
function devPhotos() {
  return {
    name: "dev-photos",
    hooks: {
      /** @param {import("astro").HookParameters<"astro:config:setup">} options */
      "astro:config:setup": ({ command, injectRoute }) => {
        if (command !== "dev") {
          return;
        }
        injectRoute({
          pattern: "/dev/photos",
          entrypoint: "./src/dev/photos.astro",
        });
        injectRoute({
          pattern: "/dev/photos/[name].jpg",
          entrypoint: "./src/dev/photo.ts",
        });
      },
    },
  };
}

// https://astro.build/config
export default defineConfig({
  site: "https://cellar.derk-jan.com",
  output: "server",
  adapter: netlify({
    imageCDN: false,
    onDemandRendering: { type: "functions", region: "fra" },
    devFeatures: {
      environmentVariables: false,
      images: false,
      edgeFunctions: false,
    },
  }),
  server: { port: 4322 },
  session: false,
  devToolbar: { enabled: false },
  integrations: [devPhotos()],
  env: {
    validateSecrets: true,
    schema: {
      OWNER_EMAIL: envField.string({ context: "server", access: "secret" }),
      SMTP_URL: envField.string({
        context: "server",
        access: "secret",
        optional: !isBuild,
      }),
      MAIL_FROM: envField.string({
        context: "server",
        access: "secret",
        optional: !isBuild,
      }),
      CELLAR_DATA: envField.string({
        context: "server",
        access: "secret",
        optional: true,
      }),
    },
  },
  fonts: [
    {
      provider: fontProviders.fontsource(),
      name: "Figtree",
      cssVariable: "--font-text",
      weights: ["400 600"],
      styles: ["normal"],
      subsets: ["latin", "latin-ext"],
      fallbacks: ["system-ui", "sans-serif"],
    },
    {
      provider: fontProviders.fontsource(),
      name: "Gloock",
      cssVariable: "--font-title",
      weights: [400],
      styles: ["normal"],
      subsets: ["latin", "latin-ext"],
      fallbacks: ["Georgia", "serif"],
    },
  ],
  vite: {
    // The content security policy blocks inline scripts.
    build: { assetsInlineLimit: 0 },
    // Without this, Vite finds these on the first visit and has to reload.
    optimizeDeps: {
      include: ["three", "astro/actions/runtime/entrypoints/client.js"],
    },
  },
});
