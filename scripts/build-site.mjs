// The only part meant for public hosting: the landing page plus the browser-only demo.
import { spawnSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
rmSync("dist-site", { recursive: true, force: true });
cpSync("site", "dist-site", { recursive: true });
const r = spawnSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--logLevel", "warn"], { stdio: "inherit", env: { ...process.env, VITE_DEMO: "1" } });
if (r.status !== 0) process.exit(r.status ?? 1);
console.log("Ready in dist-site/. It is static: any web host can serve it.");
