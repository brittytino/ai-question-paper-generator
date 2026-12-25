import { writeFileSync } from "node:fs";
import { FORMATS } from "../shared/formats.ts";
import { docxBuffer } from "../shared/docx.ts";
import { allQuestions, paperSet } from "../shared/paper.ts";
import { fillPaper, openJobs, parseReply } from "../shared/parse.ts";
import { buildPrompt, SYSTEM } from "../shared/prompts.ts";
import type { BaseQuestion, Paper, Question } from "../shared/types.ts";
import { ask, UserError } from "./ai.ts";
import { exportPath, formats, materials, NotFound, papers, settings } from "./store.ts";

export const allFormats = () => [...formats.all(), ...FORMATS];

/** Materials the paper points at. One that was deleted since is skipped. */
export const materialsFor = (p: Paper) => p.materialIds.flatMap((id) => {
  try { return [materials.get(id)]; } catch (e) { if (e instanceof NotFound) return []; throw e; }
});

/** Questions this paper has, plus those in other papers on the same subject. */
function usedQuestions(p: Paper) {
  const same = p.subject.trim() ? papers.all().filter((o) => o.id !== p.id && o.subject.trim().toLowerCase() === p.subject.trim().toLowerCase()) : [];
  return [p, ...same].flatMap((x) => allQuestions(x).map(({ q }) => q.text)).filter((t) => t.trim());
}

export function promptFor(p: Paper, sectionId?: string) {
  const jobs = openJobs(p, sectionId);
  if (!jobs.length) throw new UserError("Every question is already written.");
  return buildPrompt({ paper: p, materials: materialsFor(p), jobs, avoid: usedQuestions(p) });
}

type Run = { signal?: AbortSignal; onProgress?: (chars: number) => void };

async function askForQuestions(p: Paper, prompt: string, sectionId: string, run: Run) {
  const sections = p.sections.filter((s) => s.id === sectionId);
  const reply = await ask({ system: SYSTEM, prompt, ...run });
  try { return parseReply(reply, sections); }
  catch (first) {
    // One more try. Small local models in particular slip out of the format.
    run.onProgress?.(0);
    const again = await ask({ system: SYSTEM, prompt: `${prompt}\n\nYour last reply could not be read as JSON (${(first as Error).message}). Reply again with valid JSON only.`, ...run });
    return parseReply(again, sections);
  }
}

/** Writes the empty places of one section. Saves onto the newest copy, so edits made meanwhile are kept. */
export async function writeSection(id: string, sectionId: string, run: Run) {
  const p = papers.get(id);
  const parsed = await askForQuestions(p, promptFor(p, sectionId), sectionId, run);
  const latest = papers.get(id);
  const { paper, added } = fillPaper(latest, parsed);
  return { paper: added ? papers.save(id, paper) : latest, added };
}

/** A replacement for one question. Not saved: the teacher sees it first. */
export async function rewriteQuestion(p: Paper, sectionId: string, question: BaseQuestion, request: string, run: Run): Promise<Question> {
  const section = p.sections.find((s) => s.id === sectionId);
  if (!section) throw new NotFound("Not found.");
  const prompt = buildPrompt({ paper: p, materials: materialsFor(p), jobs: [{ section, count: 1 }], avoid: usedQuestions(p), replace: { question, request } });
  const [first] = await askForQuestions(p, prompt, sectionId, run);
  return first.questions[0];
}

export async function wordFile(p: Paper, key: boolean, set: string) {
  return docxBuffer(paperSet(p, set), settings.get().profile, { key, set });
}

export async function exportToFolder(p: Paper, key: boolean, set: string) {
  const path = exportPath(p, [set && `Set ${set}`, key && "Answer key"].filter(Boolean).join(" "));
  writeFileSync(path, await wordFile(p, key, set), { mode: 0o600 });
  return path;
}
