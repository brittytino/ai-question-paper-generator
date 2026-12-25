// Vite on :5173 for the screen, the API on :4310, both restarting on change.
import { spawn } from "node:child_process";
import { context } from "esbuild";
const env = { ...process.env, QP_DATA_DIR: process.env.QP_DATA_DIR || "dev-data" };
let api;
const restart = { name: "restart", setup(b) { b.onEnd((r) => { if (r.errors.length) return; api?.kill(); api = spawn(process.execPath, ["dist-server/index.js"], { stdio: "inherit", env }); }); } };
const ctx = await context({ entryPoints: ["server/index.ts", "server/stdio.ts"], outdir: "dist-server", bundle: true, platform: "node", format: "esm", target: "node20", packages: "external", plugins: [restart] });
await ctx.watch();
const web = spawn(process.execPath, ["node_modules/vite/bin/vite.js"], { stdio: "inherit", env });
web.on("exit", (c) => { api?.kill(); process.exit(c ?? 0); });
