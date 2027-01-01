import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const BOOT_MANIFEST_ID = "virtual:openhakka-boot-manifest";
const BOOT_MANIFEST_FILE = fileURLToPath(new URL("./public/data/manifest.json", import.meta.url));

function bootManifestPlugin(): Plugin {
  return {
    name: "openhakka-boot-manifest",
    resolveId(id) {
      return id === BOOT_MANIFEST_ID ? `\0${BOOT_MANIFEST_ID}` : null;
    },
    load(id) {
      if (id !== `\0${BOOT_MANIFEST_ID}`) return null;
      try {
        const manifest = JSON.parse(fs.readFileSync(BOOT_MANIFEST_FILE, "utf8"));
        return `export default ${JSON.stringify(manifest)};`;
      } catch {
        // The data build has not run yet (fresh checkout); fall back to the
        // network loader so the app remains usable.
        return "export default null;";
      }
    },
    configureServer(server) {
      const refresh = (file: string) => {
        if (file !== BOOT_MANIFEST_FILE) return;
        const mod = server.moduleGraph.getModuleById(`\0${BOOT_MANIFEST_ID}`);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: "full-reload" });
      };
      server.watcher.add(BOOT_MANIFEST_FILE);
      server.watcher.on("change", refresh);
      server.watcher.on("add", refresh);
    },
  };
}

export default defineConfig({
  plugins: [react(), bootManifestPlugin()],
  base: "/",
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom"],
          icons: ["lucide-react"],
          epub: ["fflate"],
          maplibre: ["maplibre-gl"],
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/__tests__/*.test.ts"],
  },
});
