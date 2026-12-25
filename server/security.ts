import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

const password = process.env.APP_PASSWORD ?? "";
export const hasPassword = password.length > 0;
const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;
const isLoopbackAddress = (h: string) => ["localhost", "127.0.0.1", "::1"].includes(h);

/** Refuses to open the app to a network unless there is a password. */
export function checkStart(host: string) {
  if (hasPassword && password.length < 8) throw new Error("APP_PASSWORD must have at least 8 characters.");
  if (!hasPassword && !isLoopbackAddress(host) && process.env.QP_LOCAL_ONLY !== "1")
    throw new Error("To share this app on a network, set APP_PASSWORD first. Without it, anyone who can reach this computer could use your papers and AI keys.");
}

export function same(a: string, b: string) {
  const x = createHmac("sha256", "compare").update(a).digest(), y = createHmac("sha256", "compare").update(b).digest();
  return timingSafeEqual(x, y);
}

// Derived from the password, so changing it signs everyone out and a restart does not.
const secret = hasPassword ? scryptSync(password, "qp-generator-session", 32) : randomBytes(32);
const DAYS = 14;
const sign = (until: string) => createHmac("sha256", secret).update(until).digest("base64url");
const COOKIE = "qp_session";

function signedIn(req: Request) {
  const raw = req.headers.cookie?.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [until, mac] = raw?.split(".") ?? [];
  return !!until && !!mac && Number(until) > Date.now() && same(mac, sign(until));
}

/**
 * Two dangers for an app on localhost: other websites calling it from the same browser, and a
 * tunnel or proxy exposing it by accident. Without a password we therefore answer only requests
 * addressed to this computer that did not pass through a proxy.
 */
export function guard(req: Request, res: Response, next: NextFunction) {
  const host = req.headers.host ?? "";
  if (!hasPassword && (!LOOPBACK.test(host) || req.headers["x-forwarded-for"] || req.headers.forwarded || req.headers["cf-connecting-ip"]))
    return void res.status(403).json({ error: "This app only answers on this computer. To share it, set APP_PASSWORD." });
  const origin = req.headers.origin;
  if (req.method !== "GET" && req.method !== "HEAD" && origin) {
    let from = "";
    try { from = new URL(origin).host; } catch { /* "null" */ }
    if (from !== host) return void res.status(403).json({ error: "Request from another site was blocked." });
  }
  next();
}

export function requireLogin(req: Request, res: Response, next: NextFunction) {
  if (!hasPassword || signedIn(req)) return next();
  res.status(401).json({ error: "Please sign in.", login: true });
}

let failures = 0, blockedUntil = 0;
export function login(req: Request, res: Response) {
  if (!hasPassword) return void res.json({ ok: true });
  if (Date.now() < blockedUntil) return void res.status(429).json({ error: "Too many tries. Wait a minute." });
  if (!same(String(req.body?.password ?? ""), password)) {
    if (++failures >= 10) { failures = 0; blockedUntil = Date.now() + 60_000; }
    return void res.status(403).json({ error: "That password is not right." });
  }
  failures = 0;
  const until = String(Date.now() + DAYS * 86_400_000);
  const https = req.secure || req.headers["x-forwarded-proto"] === "https";
  res.setHeader("set-cookie", `${COOKIE}=${until}.${sign(until)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DAYS * 86_400}${https ? "; Secure" : ""}`);
  res.json({ ok: true });
}
