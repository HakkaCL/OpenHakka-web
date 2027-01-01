/// <reference types="vite/client" />

declare module "virtual:openhakka-boot-manifest" {
  import type { Manifest } from "./types";

  const manifest: Manifest | null;
  export default manifest;
}
