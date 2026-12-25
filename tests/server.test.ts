import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, request as rawRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FORMATS } from "../shared/formats.ts";
import { paperFromFormat } from "../shared/paper.ts";
import type { Paper, PublicSettings } from "../shared/types.ts";

const data = mkdtempSync(join(tmpdir(), "qp-test-"));
const PORT = 20_000 + (process.pid % 20_000), base = `http://localhost:${PORT}`;
let app: ChildProcess, ai: Server, aiUrl = "";
const seen: { auth?: string; body: { model: string; messages: { content: string }[] } }[] = [];
let reply: () => { status?: number; text: string } = () => ({ text: "" });

async function start(env: Record<string, string>, port = PORT) {
  const child = spawn(process.execPath, ["dist-server/index.js"], { env: { ...process.env, QP_DATA_DIR: data, PORT: String(port), ...env }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise<void>((ok, no) => { child.stdout!.on("data", (d) => String(d).includes("is ready") && ok()); child.on("exit", (c) => no(new Error(`exit ${c}`))); });
  return child;
}
const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const r = await fetch(base + path, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
/** fetch() will not let a test choose the Host header. */
const withHost = (port: number, host: string, path: string, headers = {}) => new Promise<number>((ok, no) => rawRequest({ port, host: "127.0.0.1", path, headers: { ...headers, host } }, (r) => { r.resume(); ok(r.statusCode!); }).on("error", no).end());
const lines = async (path: string, body: unknown = {}) => (await (await fetch(base + path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).text()).trim().split("\n").map((l) => JSON.parse(l)).at(-1);

beforeAll(async () => {
  expect(spawnSync(process.execPath, ["scripts/build-server.mjs"], { stdio: "inherit" }).status).toBe(0);
  ai = createServer((req, res) => {
    let raw = "";
    req.on("data", (d) => (raw += d)).on("end", () => {
      if (req.url === "/v1/models") return void res.end(JSON.stringify({ data: [{ id: "models/test-model" }] }));
      seen.push({ auth: req.headers.authorization, body: JSON.parse(raw) });
      const { status = 200, text } = reply();
      if (status !== 200) { res.statusCode = status; return void res.end(JSON.stringify({ error: { message: text } })); }
      res.setHeader("content-type", "text/event-stream");
      for (let i = 0; i < text.length; i += 37) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text.slice(i, i + 37) } }] })}\n\n`);
      res.end(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise<void>((ok) => ai.listen(0, "127.0.0.1", ok));
  aiUrl = `http://127.0.0.1:${(ai.address() as AddressInfo).port}/v1`;
  app = await start({});
}, 30_000);
afterAll(() => { app?.kill(); ai?.close(); rmSync(data, { recursive: true, force: true }); });

const newPaper = async (id = "ca-test") => (await call("POST", "/api/papers", paperFromFormat(FORMATS.find((f) => f.id === id)!, { title: "Test: 1/2", subject: "Physics" }))).body as Paper;

describe("AI writing", () => {
  it("keeps the key on the server and never sends it to a changed address", async () => {
    const s = (await call("PUT", "/api/settings/providers/custom", { apiKey: "secret-key-123456", baseUrl: aiUrl, model: "test-model", active: true })).body as PublicSettings;
    expect(JSON.stringify(s)).not.toContain("secret-key");
    expect(s.providers.custom).toMatchObject({ hasKey: true, keyHint: "…3456" });
    expect((await call("GET", "/api/settings/providers/custom/models")).body).toEqual(["test-model"]);
    const moved = (await call("PUT", "/api/settings/providers/custom", { baseUrl: "http://127.0.0.1:9/v1" })).body as PublicSettings;
    expect(moved.providers.custom.hasKey).toBe(false);
    await call("PUT", "/api/settings/providers/custom", { apiKey: "secret-key-123456", baseUrl: aiUrl });
  });

  it("writes a section, asks again after a bad reply, and saves", async () => {
    const p = await newPaper();
    const good = JSON.stringify({ sections: [{ section: "Part A", questions: Array.from({ length: 5 }, (_, i) => ({ text: `Question number ${i}`, answer: "a" })) }] });
    const replies = ["Sure! Here it is", "```json\n" + good + "\n```"];
    reply = () => ({ text: replies.shift()! });
    seen.length = 0;
    const { result } = await lines(`/api/papers/${p.id}/sections/${p.sections[0].id}/write`);
    expect(result.added).toBe(5);
    expect(seen).toHaveLength(2);
    expect(seen[0]).toMatchObject({ auth: "Bearer secret-key-123456", body: { model: "test-model" } });
    expect((await call("GET", `/api/papers/${p.id}`)).body.sections[0].questions).toHaveLength(5);
  });

  it("explains failures in plain words", async () => {
    const p = await newPaper();
    reply = () => ({ status: 401, text: "bad key" });
    expect((await lines(`/api/papers/${p.id}/sections/${p.sections[0].id}/write`)).error).toMatch(/did not accept the key/);
  });
});

describe("papers", () => {
  it("refuses to overwrite a newer copy", async () => {
    const p = await newPaper();
    expect((await call("PUT", `/api/papers/${p.id}`, { ...p, title: "One" })).status).toBe(200);
    expect((await call("PUT", `/api/papers/${p.id}`, { ...p, title: "Two" })).status).toBe(409);
    expect((await call("GET", `/api/papers/${p.id}`)).body.title).toBe("One");
  });
  it("cannot be tricked out of its folder", async () => {
    expect((await call("GET", "/api/papers/..%2Fsettings")).status).toBe(404);
  });
  it("reads an uploaded text file", async () => {
    const r = await fetch(`${base}/api/extract?name=a.txt`, { method: "POST", headers: { "content-type": "application/x-qp-file" }, body: "Unit 1: motion in one dimension" });
    expect((await r.json()).text).toContain("motion");
  });
});

describe("MCP", () => {
  async function makePaper(client: Client) {
    const tool = async (name: string, args = {}) => { const r = (await client.callTool({ name, arguments: args })) as { content: { text: string }[]; isError?: boolean }; return { error: !!r.isError, text: r.content[0].text, json: () => JSON.parse(r.content[0].text) }; };
    const made = (await tool("create_paper", { format_id: "unit-test", title: "Unit: Test?", subject: "Science" })).json();
    const mcq = { text: "Pick one", options: ["w", "x", "y", "z"], answer: "x" };
    const over = await tool("write_questions", { paper_id: made.id, section: "Section A", questions: Array(6).fill(mcq) });
    expect(over.error).toBe(true);
    const noAlt = await tool("write_questions", { paper_id: made.id, section: "Section D", questions: [{ text: "Explain", answer: "b" }] });
    expect(noAlt.text).toMatch(/either\/or/);
    expect((await tool("write_questions", { paper_id: made.id, section: "section a", questions: [mcq] })).json().saved).toBe(1);
    await tool("replace_question", { paper_id: made.id, number: 1, question: { ...mcq, text: "Pick another" } });
    expect((await call("GET", `/api/papers/${made.id}`)).body.sections[0].questions[0]).toMatchObject({ text: "Pick another", answer: "x", type: "mcq" });
    expect((await tool("check_paper", { paper_id: made.id })).text).toMatch(/Section A: 4 of 5/);
    const files = (await tool("export_paper", { paper_id: made.id, sets: ["A", "B"] })).json().files as string[];
    expect(files).toHaveLength(4);
    for (const f of files) { expect(existsSync(f)).toBe(true); expect(readFileSync(f).subarray(0, 2).toString()).toBe("PK"); }
  }
  it("works over stdio, as Claude Desktop starts it", async () => {
    const { mcp } = (await call("GET", "/api/settings")).body as PublicSettings;
    const client = new Client({ name: "t", version: "1" });
    await client.connect(new StdioClientTransport({ command: mcp.command, args: mcp.args, env: mcp.env }));
    expect((await client.listTools()).tools.length).toBeGreaterThan(9);
    await makePaper(client);
    await client.close();
  });
  it("works over HTTP with the key, and not without it", async () => {
    const { mcp } = (await call("GET", "/api/settings")).body as PublicSettings;
    const client = new Client({ name: "t", version: "1" });
    await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp?key=${mcp.token}`)));
    await makePaper(client);
    await client.close();
    expect((await call("POST", "/mcp", {})).status).toBe(401);
    expect((await call("POST", "/mcp?key=wrong", {})).status).toBe(401);
  });
});

describe("access", () => {
  it("without a password, answers only this computer", async () => {
    expect(await withHost(PORT, `localhost:${PORT}`, "/api/papers")).toBe(200);
    expect(await withHost(PORT, "evil.example", "/api/papers")).toBe(403);
    expect(await withHost(PORT, `localhost:${PORT}`, "/api/papers", { "x-forwarded-for": "1.2.3.4" })).toBe(403);
    expect((await call("POST", "/api/bank", [], { origin: "https://evil.example" })).status).toBe(403);
  });
  it("will not open to a network without a password", async () => {
    await expect(start({ QP_HOST: "0.0.0.0", APP_PASSWORD: "" }, PORT + 1)).rejects.toThrow(/exit/);
  });
  it("with a password, asks for it", async () => {
    const child = await start({ APP_PASSWORD: "correct horse" }, PORT + 2);
    try {
      const url = `http://localhost:${PORT + 2}/api`;
      const post = (password: string) => fetch(`${url}/login`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
      expect((await fetch(`${url}/papers`)).status).toBe(401);
      expect((await post("wrong")).status).toBe(403);
      const cookie = (await post("correct horse")).headers.get("set-cookie")!;
      expect(cookie).toMatch(/HttpOnly; SameSite=Strict/);
      expect((await fetch(`${url}/papers`, { headers: { cookie: cookie.split(";")[0] } })).status).toBe(200);
      expect((await fetch(`${url}/papers`, { headers: { cookie: "qp_session=99999999999999.forged" } })).status).toBe(401);
    } finally { child.kill(); }
  });
});
