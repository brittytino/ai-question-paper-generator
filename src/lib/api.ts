import type { Check } from "../../shared/paper.ts";
import type { BankQuestion, BaseQuestion, Format, Material, MaterialSummary, Paper, PaperSummary, Profile, PublicSettings, Question } from "../../shared/types.ts";

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly login = false) { super(message); }
}
export type Run = { signal: AbortSignal; onProgress: (chars: number) => void };
export type ProviderChange = { apiKey?: string; baseUrl?: string; model?: string; active?: boolean };

export interface Api {
  login(password: string): Promise<void>;
  settings(): Promise<PublicSettings>;
  saveProfile(p: Profile): Promise<PublicSettings>;
  saveProvider(id: string, c: ProviderChange): Promise<PublicSettings>;
  models(id: string): Promise<string[]>;
  formats(): Promise<Format[]>;
  addFormat(f: Format): Promise<Format>;
  deleteFormat(id: string): Promise<void>;
  papers(): Promise<PaperSummary[]>;
  paper(id: string): Promise<Paper>;
  createPaper(p: Paper): Promise<Paper>;
  savePaper(p: Paper): Promise<Paper>;
  deletePaper(id: string): Promise<void>;
  rev(id: string): Promise<number>;
  check(id: string): Promise<Check>;
  prompt(id: string): Promise<string>;
  word(p: Paper, key: boolean, set: string): Promise<void>;
  writeSection(id: string, section: string, run: Run): Promise<{ paper: Paper; added: number }>;
  rewrite(id: string, section: string, question: BaseQuestion, request: string, run: Run): Promise<Question>;
  materials(): Promise<MaterialSummary[]>;
  material(id: string): Promise<Material>;
  addMaterial(m: Pick<Material, "name" | "kind" | "subject" | "text">): Promise<Material>;
  deleteMaterial(id: string): Promise<void>;
  extract(file: File): Promise<string>;
  bank(): Promise<BankQuestion[]>;
  saveBank(q: BankQuestion[]): Promise<void>;
  deleteBank(id: string): Promise<void>;
}

async function request(path: string, init?: RequestInit) {
  let res: Response;
  try { res = await fetch(`/api${path}`, init); }
  catch (e) {
    if (init?.signal?.aborted) throw e;
    throw new ApiError("The app is not running. Start it again on your computer, then retry.", 0);
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    if (body.login) window.dispatchEvent(new Event("qp-login"));
    throw new ApiError(body.error ?? "Something went wrong.", res.status, !!body.login);
  }
  return res;
}
const get = async <T>(path: string): Promise<T> => (await request(path)).json();
const send = async <T>(method: string, path: string, body?: unknown): Promise<T> =>
  (await request(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) })).json();

async function stream<T>(path: string, body: unknown, run: Run): Promise<T> {
  const res = await request(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: run.signal });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    pending += value;
    const lines = pending.split("\n");
    pending = lines.pop()!;
    for (const line of lines) {
      const m = JSON.parse(line);
      if (m.error) throw new ApiError(m.error, 400);
      if ("result" in m) return m.result;
      run.onProgress(m.progress);
    }
  }
  throw new ApiError("The connection to the app was lost.", 0);
}

const e = encodeURIComponent;
export const serverApi: Api = {
  login: (password) => send("POST", "/login", { password }),
  settings: () => get("/settings"),
  saveProfile: (p) => send("PUT", "/settings/profile", p),
  saveProvider: (id, c) => send("PUT", `/settings/providers/${e(id)}`, c),
  models: (id) => get(`/settings/providers/${e(id)}/models`),
  formats: () => get("/formats"),
  addFormat: (f) => send("POST", "/formats", f),
  deleteFormat: (id) => send("DELETE", `/formats/${e(id)}`),
  papers: () => get("/papers"),
  paper: (id) => get(`/papers/${e(id)}`),
  createPaper: (p) => send("POST", "/papers", p),
  savePaper: (p) => send("PUT", `/papers/${e(p.id)}`, p),
  deletePaper: (id) => send("DELETE", `/papers/${e(id)}`),
  rev: async (id) => (await get<{ rev: number }>(`/papers/${e(id)}/rev`)).rev,
  check: (id) => get(`/papers/${e(id)}/check`),
  prompt: async (id) => (await get<{ prompt: string }>(`/papers/${e(id)}/prompt`)).prompt,
  async word(p, key, set) {
    const res = await request(`/papers/${e(p.id)}/docx?key=${key ? 1 : 0}&set=${set}`);
    const name = decodeURIComponent(res.headers.get("content-disposition")?.split("UTF-8''")[1] ?? "question-paper.docx");
    download(await res.blob(), name);
  },
  writeSection: (id, s, run) => stream(`/papers/${e(id)}/sections/${e(s)}/write`, {}, run),
  rewrite: (id, s, question, request, run) => stream(`/papers/${e(id)}/sections/${e(s)}/rewrite`, { question, request }, run),
  materials: () => get("/materials"),
  material: (id) => get(`/materials/${e(id)}`),
  addMaterial: (m) => send("POST", "/materials", m),
  deleteMaterial: (id) => send("DELETE", `/materials/${e(id)}`),
  extract: async (file) => (await (await request(`/extract?name=${e(file.name)}`, { method: "POST", headers: { "content-type": "application/x-qp-file" }, body: file })).json()).text,
  bank: () => get("/bank"),
  saveBank: (q) => send("POST", "/bank", q),
  deleteBank: (id) => send("DELETE", `/bank/${e(id)}`),
};

export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
