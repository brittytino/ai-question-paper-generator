import { build } from "esbuild";
await build({ entryPoints: ["server/index.ts", "server/stdio.ts"], outdir: "dist-server", bundle: true, platform: "node", format: "esm", target: "node20", packages: "external", splitting: true, chunkNames: "[name]-[hash]", logLevel: "warning" });
