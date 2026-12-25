import { FORMATS } from "../../shared/formats.ts";
import { allQuestions, checkPaper, fileName, summarise } from "../../shared/paper.ts";
import { fillPaper, openJobs } from "../../shared/parse.ts";
import { buildPrompt } from "../../shared/prompts.ts";
import { samplePapers, STARTER_BANK } from "../../shared/samples.ts";
import { PaperSchema, ProfileSchema, uid, type BankQuestion, type BaseQuestion, type Format, type Material, type Paper, type PublicSettings, type Question } from "../../shared/types.ts";
import { ApiError, download, type Api } from "./api.ts";

/** The public demo. Same screens, but data stays in this browser and "AI" picks from ready-made questions. */
type Data = { papers: Paper[]; formats: Format[]; materials: Material[]; bank: BankQuestion[]; profile: PublicSettings["profile"] };
const KEY = "qp-demo-1";
const now = () => new Date().toISOString();
const starter = (): Data => ({
  papers: samplePapers().map((p) => ({ ...p, rev: 1, createdAt: now(), updatedAt: now() })), formats: [], materials: [],
  bank: STARTER_BANK.map((q) => ({ ...q, id: uid(), createdAt: now() })), profile: ProfileSchema.parse({}),
});
let data: Data | undefined;
const db = () => {
  if (!data) { try { data = JSON.parse(localStorage.getItem(KEY)!) ?? starter(); } catch { data = starter(); } }
  return data!;
};
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage is full or blocked: keep going in memory */ } };
const find = (id: string) => { const p = db().papers.find((x) => x.id === id); if (!p) throw new ApiError("Not found.", 404); return p; };
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((ok, no) => { const t = setTimeout(ok, ms); signal.addEventListener("abort", () => { clearTimeout(t); no(signal.reason); }); });
const settings = (): PublicSettings => ({ profile: db().profile, activeProvider: "demo", providers: {}, dataDir: "this browser", demo: true, mcp: { token: "", command: "node", args: ["/path/to/qp-generator/dist-server/stdio.js"], env: {}, docker: false } });
const onlyInApp = () => { throw new ApiError("This works in the installed app. The demo has no AI behind it.", 400); };

/** Ready-made questions, best match for the section first. */
function pick(p: Paper, sectionId: string, count: number): Question[] {
  const s = p.sections.find((x) => x.id === sectionId)!;
  const used = new Set(allQuestions(p).map(({ q }) => q.text));
  const pool = [...samplePapers().flatMap((x) => x.sections.flatMap((y) => y.questions.flatMap((q) => [q as BaseQuestion, ...(q.alt ? [q.alt] : [])].map((q) => ({ q, marks: y.marks, subject: x.subject }))))),
    ...STARTER_BANK.map(({ subject, marks, topic: _t, createdAt: _c, ...q }) => ({ q: q as BaseQuestion, marks, subject }))].filter((x) => !used.has(x.q.text));
  const near = (a: string, b: string) => (a && b && (a.toLowerCase().includes(b.toLowerCase()) || b.toLowerCase().includes(a.toLowerCase())) ? 0 : 20);
  pool.sort((a, b) => near(p.subject, a.subject) + Math.abs(a.marks - s.marks) + (s.types.includes(a.q.type) ? 0 : 5) - (near(p.subject, b.subject) + Math.abs(b.marks - s.marks) + (s.types.includes(b.q.type) ? 0 : 5)));
  const take = () => { const x = pool.shift(); return x && { ...x.q, id: uid() }; };
  return Array.from({ length: count }, () => { const q = take(); return q && { ...q, alt: s.choice ? take() ?? null : null }; }).filter((q): q is Question => !!q);
}

export const demoApi: Api = {
  login: async () => {},
  settings: async () => settings(),
  saveProfile: async (p) => { db().profile = p; keep(); return settings(); },
  saveProvider: async () => onlyInApp(),
  models: async () => onlyInApp(),
  formats: async () => [...db().formats, ...FORMATS],
  addFormat: async (f) => { const x = { ...f, id: uid(), builtin: false }; db().formats.push(x); keep(); return x; },
  deleteFormat: async (id) => { db().formats = db().formats.filter((f) => f.id !== id); keep(); },
  papers: async () => db().papers.map(summarise).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  paper: async (id) => structuredClone(find(id)),
  createPaper: async (p) => { const x = PaperSchema.parse({ ...p, rev: 1, createdAt: now(), updatedAt: now() }); db().papers.push(x); keep(); return structuredClone(x); },
  savePaper: async (p) => { const old = find(p.id); if (old.rev !== p.rev) throw new ApiError("Changed elsewhere.", 409); const x = { ...structuredClone(p), rev: p.rev + 1, updatedAt: now() }; db().papers[db().papers.indexOf(old)] = x; keep(); return structuredClone(x); },
  deletePaper: async (id) => { db().papers = db().papers.filter((p) => p.id !== id); keep(); },
  rev: async (id) => find(id).rev,
  check: async (id) => checkPaper(find(id), db().papers),
  prompt: async (id) => { const p = find(id), jobs = openJobs(p); if (!jobs.length) throw new ApiError("Every question is already written.", 400); return buildPrompt({ paper: p, jobs, materials: db().materials.filter((m) => p.materialIds.includes(m.id)), avoid: allQuestions(p).map(({ q }) => q.text) }); },
  async word(p, key, set) {
    const [{ docxBlob }, { paperSet }] = await Promise.all([import("../../shared/docx.ts"), import("../../shared/paper.ts")]);
    download(await docxBlob(paperSet(p, set), db().profile, { key, set }), `${fileName(p, [set && `Set ${set}`, key && "Answer key"].filter(Boolean).join(" "))}.docx`);
  },
  async writeSection(id, sectionId, run) {
    for (let i = 1; i <= 6; i++) { await wait(130, run.signal); run.onProgress(i * 180); }
    const p = find(id), [job] = openJobs(p, sectionId);
    const { paper, added } = fillPaper(p, job ? [{ section: sectionId, questions: pick(p, sectionId, job.count) }] : []);
    return { paper: added ? await demoApi.savePaper(paper) : structuredClone(p), added };
  },
  async rewrite(id, sectionId, _q, _r, run) { await wait(700, run.signal); const [q] = pick(find(id), sectionId, 1); return q ?? onlyInApp(); },
  materials: async () => db().materials.map(({ text, ...m }) => ({ ...m, chars: text.length })),
  material: async (id) => { const m = db().materials.find((x) => x.id === id); if (!m) throw new ApiError("Not found.", 404); return m; },
  addMaterial: async (m) => { const x = { ...m, id: uid(), createdAt: now() }; db().materials.unshift(x); keep(); return x; },
  deleteMaterial: async (id) => { db().materials = db().materials.filter((m) => m.id !== id); keep(); },
  extract: async (file) => { if (/\.(txt|md|csv|tex)$/i.test(file.name)) return file.text(); throw new ApiError("The demo reads text files only. The installed app also reads PDF, Word, PowerPoint and pictures.", 400); },
  bank: async () => db().bank,
  saveBank: async (q) => { const next = new Map(db().bank.map((x) => [x.id, x])); q.forEach((x) => { const id = x.id || uid(); next.set(id, { ...x, id, createdAt: x.createdAt || now() }); }); db().bank = [...next.values()]; keep(); },
  deleteBank: async (id) => { db().bank = db().bank.filter((q) => q.id !== id); keep(); },
};
