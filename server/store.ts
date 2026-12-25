import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { fileName, summarise } from "../shared/paper.ts";
import { BankQuestionSchema, FormatSchema, MaterialSchema, PaperSchema, ProfileSchema, type Material, type MaterialSummary, type Paper } from "../shared/types.ts";

/**
 * Everything is a readable JSON file in one folder, so a backup is a folder copy. Files are read
 * fresh each time because the web app and a Claude Desktop (stdio) process can share the folder.
 */
export const dataDir = process.env.QP_DATA_DIR || join(homedir(), "qp-generator-data");
const dir = (name: string) => {
  const d = join(dataDir, name);
  mkdirSync(d, { recursive: true, mode: 0o700 });
  return d;
};

export class NotFound extends Error {}
export class Conflict extends Error {}

function pathOf(folder: string, id: string) {
  if (!/^[\w-]{1,64}$/.test(id)) throw new NotFound("Not found.");
  return join(dir(folder), `${id}.json`);
}
function write(path: string, value: unknown) {
  const tmp = `${path}.${randomBytes(4).toString("hex")}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 2), { mode: 0o600 });
  renameSync(tmp, path);
}
function read<T>(path: string, schema: z.ZodType<T>): T {
  if (!existsSync(path)) throw new NotFound("Not found.");
  return schema.parse(JSON.parse(readFileSync(path, "utf8")));
}
function readAll<T>(folder: string, schema: z.ZodType<T>): T[] {
  return readdirSync(dir(folder)).filter((f) => f.endsWith(".json")).flatMap((f) => {
    try { return [read(join(dir(folder), f), schema)]; }
    catch (e) { console.error(`Skipped a file that could not be read: ${join(folder, f)}: ${(e as Error).message}`); return []; }
  });
}

export const papers = {
  all: () => readAll("papers", PaperSchema).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  list: () => papers.all().map(summarise),
  get: (id: string) => read(pathOf("papers", id), PaperSchema),
  create(input: Paper) {
    const now = new Date().toISOString();
    const p = PaperSchema.parse({ ...input, createdAt: now, updatedAt: now, rev: 1 });
    if (existsSync(pathOf("papers", p.id))) throw new Conflict("A paper with this id already exists.");
    write(pathOf("papers", p.id), p);
    return p;
  },
  /** `input.rev` must be the revision the caller last saw. */
  save(id: string, input: Paper) {
    const current = papers.get(id);
    if (input.rev !== current.rev) throw new Conflict("This paper was changed somewhere else.");
    const p = PaperSchema.parse({ ...input, id, createdAt: current.createdAt, updatedAt: new Date().toISOString(), rev: current.rev + 1 });
    write(pathOf("papers", id), p);
    return p;
  },
  remove: (id: string) => { papers.get(id); rmSync(pathOf("papers", id)); },
};

export const materials = {
  list: (): MaterialSummary[] => readAll("materials", MaterialSchema).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(({ text, ...m }) => ({ ...m, chars: text.length })),
  get: (id: string) => read(pathOf("materials", id), MaterialSchema),
  save(m: Material) { const v = MaterialSchema.parse(m); write(pathOf("materials", v.id), v); return v; },
  remove: (id: string) => { materials.get(id); rmSync(pathOf("materials", id)); },
};

function listFile<T extends { id: string }>(name: string, schema: z.ZodType<T>) {
  const path = () => join(dir("."), name);
  return {
    all: (): T[] => (existsSync(path()) ? read(path(), z.array(schema)) : []),
    put(items: T[]) {
      const next = new Map(this.all().map((x) => [x.id, x]));
      for (const i of items) next.set(i.id, schema.parse(i));
      write(path(), [...next.values()]);
    },
    remove(id: string) { write(path(), this.all().filter((x) => x.id !== id)); },
  };
}
export const bank = listFile("question-bank.json", BankQuestionSchema);
export const formats = listFile("formats.json", FormatSchema);

const SettingsSchema = z.object({
  profile: ProfileSchema.default(ProfileSchema.parse({})),
  activeProvider: z.string().default(""),
  providers: z.record(z.string(), z.object({ apiKey: z.string().default(""), baseUrl: z.string().default(""), model: z.string().default("") })).default({}),
  mcpToken: z.string().default(""),
});
export type Settings = z.infer<typeof SettingsSchema>;
export const settings = {
  get(): Settings {
    const path = join(dir("."), "settings.json");
    const s = existsSync(path) ? read(path, SettingsSchema) : SettingsSchema.parse({});
    if (!s.mcpToken) { s.mcpToken = randomBytes(24).toString("base64url"); settings.save(s); }
    return s;
  },
  save: (s: Settings) => write(join(dir("."), "settings.json"), SettingsSchema.parse(s)),
};

export function exportPath(p: Paper, suffix: string) {
  return join(dir("exports"), `${fileName(p, suffix)}.docx`);
}
