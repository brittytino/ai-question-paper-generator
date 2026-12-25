import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import express, { type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { FORMATS } from "../shared/formats.ts";
import { checkPaper, fileName } from "../shared/paper.ts";
import { PROVIDERS, findProvider } from "../shared/providers.ts";
import { BankQuestionSchema, FormatSchema, MaterialSchema, PaperSchema, ProfileSchema, QuestionSchema, uid, type PublicSettings } from "../shared/types.ts";
import { listModels, UserError } from "./ai.ts";
import { textFromFile } from "./extract.ts";
import { createMcpServer } from "./mcp.ts";
import { checkStart, guard, login, requireLogin, same } from "./security.ts";
import { allFormats, promptFor, rewriteQuestion, wordFile, writeSection } from "./service.ts";
import { bank, Conflict, dataDir, formats, materials, NotFound, papers, settings } from "./store.ts";

const PORT = Number(process.env.PORT || 4310);
const HOST = process.env.QP_HOST || "127.0.0.1";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
checkStart(HOST);

const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  next();
});

// MCP for apps that connect by address. It has its own secret, so it is the one path that may be reached through a tunnel.
app.post("/mcp", express.json({ limit: "5mb" }), async (req, res) => {
  const given = req.headers.authorization?.replace(/^Bearer\s+/i, "") || String(req.query.key ?? "");
  if (!given || !same(given, settings.get().mcpToken)) return void res.status(401).json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Wrong or missing MCP key. Copy the address again from Settings." } });
  const server = createMcpServer(process.env.QP_PUBLIC_URL || `http://localhost:${PORT}`);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => { void transport.close(); void server.close(); });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});
app.all("/mcp", (_req, res) => void res.status(405).set("Allow", "POST").json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Method not allowed." } }));

app.use(guard);
const api = express.Router();
app.use("/api", api);
api.use(express.json({ limit: "20mb" }));
api.post("/login", login);
api.use(requireLogin);

const id = (req: Request) => String(req.params.id);
const flag = (v: unknown) => v === "1";
const setOf = (v: unknown) => (/^[A-D]$/.test(String(v ?? "")) ? String(v) : "");

function publicSettings(): PublicSettings {
  const s = settings.get();
  const docker = process.env.QP_DOCKER === "1";
  return {
    profile: s.profile, activeProvider: s.activeProvider, dataDir, demo: false,
    providers: Object.fromEntries(PROVIDERS.map((p) => {
      const c = s.providers[p.id];
      return [p.id, { hasKey: !!c?.apiKey, keyHint: c?.apiKey && c.apiKey.length > 12 ? `…${c.apiKey.slice(-4)}` : "", baseUrl: c?.baseUrl ?? "", model: c?.model ?? "" }];
    })),
    mcp: docker
      ? { token: s.mcpToken, command: "docker", args: ["exec", "-i", "qp-generator", "node", "dist-server/stdio.js"], env: {}, docker }
      : { token: s.mcpToken, command: process.execPath, args: [join(root, "dist-server", "stdio.js")], env: { QP_DATA_DIR: dataDir, PORT: String(PORT) }, docker },
  };
}

api.get("/settings", (_q, res) => void res.json(publicSettings()));
api.put("/settings/profile", (req, res) => { const s = settings.get(); s.profile = ProfileSchema.parse(req.body); settings.save(s); res.json(publicSettings()); });
const ProviderInput = z.object({ apiKey: z.string().trim().max(500).optional(), baseUrl: z.string().trim().max(500).optional(), model: z.string().trim().max(200).optional(), active: z.boolean().optional() });
api.put("/settings/providers/:id", (req, res) => {
  const p = findProvider(id(req));
  if (!p) throw new NotFound("Not found.");
  const { active, ...change } = ProviderInput.parse(req.body);
  const s = settings.get();
  const old = s.providers[p.id] ?? { apiKey: "", baseUrl: "", model: "" };
  // A saved key must not be sent to a newly typed address.
  if (change.baseUrl !== undefined && change.baseUrl !== old.baseUrl && change.apiKey === undefined) change.apiKey = "";
  s.providers[p.id] = { ...old, ...change };
  if (active) s.activeProvider = p.id;
  settings.save(s);
  res.json(publicSettings());
});
api.get("/settings/providers/:id/models", async (req, res) => void res.json(await listModels(id(req))));

api.get("/formats", (_q, res) => void res.json(allFormats()));
api.post("/formats", (req, res) => { const f = FormatSchema.parse({ ...req.body, id: uid(), builtin: false }); formats.put([f]); res.json(f); });
api.delete("/formats/:id", (req, res) => { if (FORMATS.some((f) => f.id === id(req))) throw new UserError("Built-in formats cannot be deleted."); formats.remove(id(req)); res.json({ ok: true }); });

api.get("/papers", (_q, res) => void res.json(papers.list()));
api.post("/papers", (req, res) => void res.json(papers.create(PaperSchema.parse(req.body))));
api.get("/papers/:id", (req, res) => void res.json(papers.get(id(req))));
api.put("/papers/:id", (req, res) => void res.json(papers.save(id(req), PaperSchema.parse(req.body))));
api.delete("/papers/:id", (req, res) => { papers.remove(id(req)); res.json({ ok: true }); });
api.get("/papers/:id/rev", (req, res) => void res.json({ rev: papers.get(id(req)).rev }));
api.get("/papers/:id/check", (req, res) => void res.json(checkPaper(papers.get(id(req)), papers.all())));
api.get("/papers/:id/prompt", (req, res) => void res.json({ prompt: promptFor(papers.get(id(req)), req.query.section ? String(req.query.section) : undefined) }));
api.get("/papers/:id/docx", async (req, res) => {
  const p = papers.get(id(req)), key = flag(req.query.key), set = setOf(req.query.set);
  const name = `${fileName(p, [set && `Set ${set}`, key && "Answer key"].filter(Boolean).join(" "))}.docx`;
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  res.setHeader("Content-Disposition", `attachment; filename="question-paper.docx"; filename*=UTF-8''${encodeURIComponent(name)}`);
  res.send(await wordFile(p, key, set));
});

/** Long AI work answers with one JSON object per line: progress, then the result or an error. */
function stream(work: (req: Request, run: { signal: AbortSignal; onProgress: (n: number) => void }) => Promise<unknown>) {
  return async (req: Request, res: Response) => {
    const stop = new AbortController();
    res.on("close", () => stop.abort());
    res.setHeader("Content-Type", "application/x-ndjson");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Accel-Buffering", "no");
    const send = (o: unknown) => { if (!res.writableEnded && !res.destroyed) res.write(JSON.stringify(o) + "\n"); };
    send({ progress: 0 });
    let last = 0;
    try { send({ result: await work(req, { signal: stop.signal, onProgress: (n) => { if (Date.now() - last > 250) { last = Date.now(); send({ progress: n }); } } }) }); }
    catch (e) { if (!stop.signal.aborted) send({ error: message(e) }); }
    res.end();
  };
}
api.post("/papers/:id/sections/:section/write", stream((req, run) => writeSection(id(req), String(req.params.section), run)));
api.post("/papers/:id/sections/:section/rewrite", stream((req, run) => {
  const { question, request } = z.object({ question: QuestionSchema.omit({ alt: true }), request: z.string().max(2000) }).parse(req.body);
  return rewriteQuestion(papers.get(id(req)), String(req.params.section), question, request, run);
}));

api.get("/materials", (_q, res) => void res.json(materials.list()));
api.get("/materials/:id", (req, res) => void res.json(materials.get(id(req))));
api.post("/materials", (req, res) => void res.json(materials.save(MaterialSchema.parse({ ...req.body, id: uid(), createdAt: new Date().toISOString() }))));
api.delete("/materials/:id", (req, res) => { materials.remove(id(req)); res.json({ ok: true }); });
// The body is the file itself. A custom content type keeps other websites from posting here without a preflight.
api.post("/extract", express.raw({ type: "application/x-qp-file", limit: "60mb" }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw new UserError("The file is empty.");
  res.json({ text: await textFromFile(String(req.query.name ?? ""), req.body) });
});

api.get("/bank", (_q, res) => void res.json(bank.all()));
api.post("/bank", (req, res) => { const items = z.array(BankQuestionSchema).max(2000).parse(req.body).map((q) => ({ ...q, id: q.id || uid(), createdAt: q.createdAt || new Date().toISOString() })); bank.put(items); res.json({ saved: items.length }); });
api.delete("/bank/:id", (req, res) => { bank.remove(id(req)); res.json({ ok: true }); });
api.use((_q, res) => void res.status(404).json({ error: "Not found." }));

const web = join(root, "dist");
if (existsSync(web)) {
  app.use(express.static(web));
  app.get("/{*path}", (_q, res) => void res.sendFile(join(web, "index.html")));
}

function message(e: unknown) {
  if (e instanceof UserError || e instanceof NotFound || e instanceof Conflict) return e.message;
  if (e instanceof z.ZodError) return `Something in the form is not valid: ${e.issues[0]?.path.join(" ")} ${e.issues[0]?.message ?? ""}`.trim();
  console.error(e);
  return "Something went wrong. The details are in the window where the app was started.";
}
app.use((e: unknown, _q: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) return next(e);
  const status = (e as { status?: number }).status;
  if (status && status >= 400 && status < 500 && !(e instanceof UserError)) return void res.status(status).json({ error: status === 413 ? "That file is too big (60 MB at most)." : "The request could not be read." });
  res.status(e instanceof NotFound ? 404 : e instanceof Conflict ? 409 : e instanceof UserError || e instanceof z.ZodError ? 400 : 500).json({ error: message(e) });
});

app.listen(PORT, HOST, (error?: Error) => {
  if (error) {
    console.error((error as NodeJS.ErrnoException).code === "EADDRINUSE" ? `Port ${PORT} is already in use. The app may be running already: open http://localhost:${PORT}` : error.message);
    process.exit(1);
  }
  console.log(`\n  QP Generator is ready:  http://localhost:${PORT}\n  Your papers are kept in: ${dataDir}\n  Press Ctrl+C to stop.\n`);
});
