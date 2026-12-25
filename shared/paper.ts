import { uid, type BankQuestion, type BaseQuestion, type Format, type Paper, type PaperSummary, type Question, type Section, type SectionPattern } from "./types.ts";

export const sectionMarks = (s: SectionPattern) => Math.min(s.attempt, s.count) * s.marks;
export const totalMarks = (p: { sections: SectionPattern[] }) => p.sections.reduce((n, s) => n + sectionMarks(s), 0);

export function newSection(p: SectionPattern): Section {
  return { ...structuredClone(p), attempt: Math.min(p.attempt, p.count), id: uid(), questions: [] };
}

export function paperFromFormat(format: Format, details: Partial<Paper>): Paper {
  return {
    title: format.name, institution: "", department: "", subject: "", subjectCode: "", classLabel: "", date: "",
    language: "English", difficulty: "balanced", syllabus: "", outcomes: [], notes: "", materialIds: [],
    duration: format.duration, instructions: [...format.instructions], showCO: format.showCO, showBloom: format.showBloom,
    ...details,
    id: uid(), level: format.level, formatName: format.name, sections: format.sections.map(newSection), createdAt: "", updatedAt: "", rev: 0,
  };
}

export const blankQuestion = (): Question => ({ id: uid(), text: "", type: "short", options: [], answer: "", bloom: "", co: "", difficulty: "medium", alt: null });

export function fromBank(q: BankQuestion): BaseQuestion {
  const { subject: _s, topic: _t, marks: _m, createdAt: _c, ...rest } = q;
  return { ...rest, id: uid() };
}

/** Every question in the paper, counting both halves of an either/or. */
export function allQuestions(p: Paper) {
  return p.sections.flatMap((section) =>
    section.questions.flatMap((q) => [{ section, q: q as BaseQuestion }, ...(q.alt ? [{ section, q: q.alt }] : [])]),
  );
}

export function progress(p: Paper) {
  let written = 0, needed = 0;
  for (const s of p.sections) {
    const per = s.choice ? 2 : 1;
    needed += s.count * per;
    for (const q of s.questions.slice(0, s.count)) written += (q.text.trim() ? 1 : 0) + (s.choice && q.alt?.text.trim() ? 1 : 0);
  }
  return { written, needed };
}

export function summarise(p: Paper): PaperSummary {
  const { id, title, subject, classLabel, formatName, updatedAt, level } = p;
  return { id, title, subject, classLabel, formatName, updatedAt, level, marks: totalMarks(p), ...progress(p) };
}

const words = (t: string) => new Set(t.toLowerCase().normalize("NFKC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? []);
/** 0 to 1: how many words two questions share. */
export function similarity(a: string, b: string) {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return 0;
  let both = 0;
  for (const w of x) if (y.has(w)) both++;
  return both / (x.size + y.size - both);
}

export type Issue = { level: "error" | "warn"; text: string };
export type Check = { issues: Issue[]; marks: number; byBloom: Record<string, number>; byCO: Record<string, number> };

/** Mechanical checks only. Whether a question is correct and fair is for the teacher to judge. */
export function checkPaper(p: Paper, earlier: Paper[] = []): Check {
  const issues: Issue[] = [];
  const byBloom: Record<string, number> = {}, byCO: Record<string, number> = {};
  const add = (level: Issue["level"], text: string) => issues.push({ level, text });
  const old = earlier.filter((o) => o.id !== p.id).flatMap((o) => allQuestions(o).map(({ q }) => ({ text: q.text, title: o.title })));

  let number = 0;
  const seen: { label: string; text: string }[] = [];
  for (const s of p.sections) {
    const missing = s.count - s.questions.slice(0, s.count).filter((q) => q.text.trim()).length;
    if (missing > 0) add("error", `${s.name}: ${missing} of ${s.count} questions still to write.`);
    if (s.questions.length > s.count) add("error", `${s.name}: has ${s.questions.length} questions but the pattern says ${s.count}.`);
    if (s.attempt < s.count && !s.instruction.trim()) add("warn", `${s.name}: tell students to answer any ${s.attempt} of ${s.count}.`);
    s.questions.forEach((q) => {
      number++;
      if (s.choice && q.text.trim() && !q.alt?.text.trim()) add("error", `Question ${number}: the OR choice is missing.`);
      const halves: [string, BaseQuestion][] = s.choice && q.alt ? [[`${number}(a)`, q], [`${number}(b)`, q.alt]] : [[`${number}`, q]];
      for (const [label, h] of halves) {
        if (!h.text.trim()) continue;
        if (h.type === "mcq" && h.options.length < 2) add("error", `Question ${label}: multiple choice needs options.`);
        if (h.type === "mcq" && new Set(h.options.map((o) => o.trim().toLowerCase())).size < h.options.length) add("error", `Question ${label}: two options are the same.`);
        if (!h.answer.trim()) add("warn", `Question ${label}: no answer in the answer key.`);
        if (p.showCO && !h.co) add("warn", `Question ${label}: no course outcome (CO).`);
        if (p.showBloom && !h.bloom) add("warn", `Question ${label}: no Bloom's level.`);
        const twin = seen.find((x) => similarity(x.text, h.text) > 0.75);
        if (twin) add("warn", `Question ${label} looks the same as question ${twin.label}.`);
        const repeat = old.find((x) => similarity(x.text, h.text) > 0.75);
        if (repeat) add("warn", `Question ${label} was already used in "${repeat.title}".`);
        seen.push({ label, text: h.text });
        if (h.bloom) byBloom[h.bloom] = (byBloom[h.bloom] ?? 0) + s.marks;
        if (h.co) byCO[h.co] = (byCO[h.co] ?? 0) + s.marks;
      }
    });
  }
  if (p.showCO && seen.length) {
    p.outcomes.forEach((o, i) => {
      const code = outcomeCode(o, i);
      if (!byCO[code]) add("warn", `No question covers ${code}.`);
    });
  }
  return { issues, marks: totalMarks(p), byBloom, byCO };
}

export const outcomeCode = (line: string, i: number) => line.match(/^\s*(CO\s*\d+)/i)?.[1].replace(/\s+/g, "").toUpperCase() ?? `CO${i + 1}`;

/** Set A is the paper as written. B, C and D reorder questions inside each section, the same way every time. */
export function paperSet(p: Paper, set: string): Paper {
  if (!set || set === "A") return p;
  let seed = [...(p.id + set)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const rand = () => { // mulberry32
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const copy = structuredClone(p);
  for (const s of copy.sections) {
    for (let i = s.questions.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [s.questions[i], s.questions[j]] = [s.questions[j], s.questions[i]];
    }
  }
  return copy;
}

export const markText = (s: SectionPattern) => `${Math.min(s.attempt, s.count)} × ${s.marks} = ${sectionMarks(s)} marks`;
export const letter = (i: number) => String.fromCharCode(65 + i);
/** Options sometimes arrive as "A) text". Print adds its own letters. */
export const cleanOption = (o: string) => o.replace(/^\s*(?:\([A-Ha-h1-8]\)|[A-Ha-h1-8][).:])\s+/, "").trim();
export const fileName = (p: Paper, suffix = "") => ([p.title, p.subject, suffix].filter(Boolean).join(" - ").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "Question paper");
