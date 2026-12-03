import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * A unique id for every build: the git commit (Render sets RENDER_GIT_COMMIT, GitHub Actions GITHUB_SHA) plus the
 * build time. It is compiled into the page AND written to dist/version.json, so an open tab can notice that a newer
 * website version has been deployed and offer "Update Now" (reload).
 */
const commit = (process.env.RENDER_GIT_COMMIT || process.env.GITHUB_SHA || process.env.COMMIT_SHA || "").trim().slice(0, 40);
const builtAt = new Date().toISOString();
const buildId = `${commit ? commit.slice(0, 12) : "local"}-${Date.parse(builtAt).toString(36)}`;

const versionFile = () => ({
  name: "app-version-file",
  apply: "build",
  generateBundle() {
    this.emitFile({
      type: "asset",
      fileName: "version.json",
      source: `${JSON.stringify({ build: buildId, commit: commit || null, built_at: builtAt }, null, 2)}\n`,
    });
  },
});

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiTarget = (env.VITE_API_BASE_URL || "http://localhost:4800").trim().replace(/\/+$/, "");
  const port = Number(env.VITE_DEV_PORT || 5175);

  return {
    plugins: [react(), tailwindcss(), versionFile()],
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
    },
    server: {
      port,
      strictPort: true,
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true },
      },
    },
    preview: {
      port,
      strictPort: true,
    },
    build: {
      outDir: "dist",
      sourcemap: false,
    },
  };
});
