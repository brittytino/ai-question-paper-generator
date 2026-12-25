// One command for teachers: builds the app the first time (or after an update), starts it and opens the browser.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(join(dirname(fileURLToPath(import.meta.url)), ".."));
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 19)) {
  console.error(`Node.js 20.19 or newer is needed (you have ${process.versions.node}). Get it from https://nodejs.org`);
  process.exit(1);
}
const newest = (p) => (statSync(p).isDirectory() ? Math.max(0, ...readdirSync(p).map((f) => newest(join(p, f)))) : statSync(p).mtimeMs);
const built = "dist-server/index.js";
if (!existsSync(built) || !existsSync("dist/index.html") || Math.max(...["src", "shared", "server", "package.json"].map(newest)) > statSync(built).mtimeMs) {
  console.log("Preparing the app. This happens once after each update...");
  for (const args of [["node_modules/vite/bin/vite.js", "build", "--logLevel", "warn"], ["scripts/build-server.mjs"]]) {
    const r = spawnSync(process.execPath, args, { stdio: "inherit" });
    if (r.status !== 0) process.exit(r.status ?? 1);
  }
}
const url = `http://localhost:${process.env.PORT || 4310}`;
const app = spawn(process.execPath, [built], { stdio: "inherit" });
app.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => app.kill(signal));

if (!process.env.QP_NO_BROWSER) {
  for (let i = 0; i < 50; i++) {
    await new Promise((r) => setTimeout(r, 200));
    if (await fetch(url).then(() => true, () => false)) {
      const [cmd, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]] : [process.platform === "darwin" ? "open" : "xdg-open", [url]];
      spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
      break;
    }
  }
}
