import { z } from "zod";
import { cleanOption } from "./paper.ts";
import { QUESTION_TYPES, uid, type BaseQuestion, type Paper, type Question, type Section } from "./types.ts";

/**
 * Models often forget to double LaTeX backslashes, and JSON then reads \frac as a form feed
 * plus "rac". These are the commands whose first letter is also a JSON escape (b f n r t u).
 */
const LATEX = /^(?:b(?:ar|ecause|egin|eta|eth|ig|igcap|igcup|inom|mod|ot|owtie|oxed|ullet|oldsymbol|mathbf)|f(?:rac|orall|lat|rown)|n(?:abla|atural|e|earrow|eg|eq|exists|i|ewline|leq|geq|mid|ot|otin|parallel|rightarrow|subseteq|u|warrow)|r(?:angle|brace|brack|ceil|e|floor|ho|ight|ightarrow|ightleftharpoons|m|oot)|t(?:an|anh|au|binom|ext|extbf|extit|extrm|frac|herefore|heta|ilde|imes|o|op|riangle|riangleq)|u(?:nderbrace|nderline|nderset|parrow|plus|psilon))(?![A-Za-z])/;

export function repairJson(raw: string) {
  return raw.replace(/\\(\\|["/]|u[0-9a-fA-F]{4}|[\s\S])/g, (m, next: string, at: number) => {
    if (next === "\\" || next === '"' || next === "/" || next.length > 1) return m;
    if (!/[bfnrtu]/.test(next)) return "\\\\" + next;
    return LATEX.test(raw.slice(at + 1, at + 20)) ? "\\\\" + next : next === "u" ? "\\\\u" : m;
  });
}

/** Finds the first balanced JSON object or array in a reply that may have chat around it. */
export function extractJson(reply: string): unknown {
  let failure: unknown;
  for (let start = 0; start < reply.length; start++) {
    if (reply[start] !== "{" && reply[start] !== "[") continue;
    let depth = 0, quoted = false;
    for (let i = start; i < reply.length; i++) {
      const c = reply[i];
      if (quoted) {
        if (c === "\\") i++;
        else if (c === '"') quoted = false;
      } else if (c === '"') quoted = true;
      else if (c === "{" || c === "[") depth++;
      else if ((c === "}" || c === "]") && --depth === 0) {
        try {
          const value: unknown = JSON.parse(repairJson(reply.slice(start, i + 1)));
          if (value && typeof value === "object" && (Array.isArray(value) ? typeof value[0] === "object" : true)) return value;
        } catch (e) { failure = e; }
        break;
      }
    }
    if (depth > 0 && !failure) failure = new Error("cut off");
  }
  throw new Error(failure ? "The AI's answer was incomplete or not in the expected form. Please try again." : "There are no questions in that text. Copy the AI's whole reply, including the { } parts.");
}

const str = z.union([z.string(), z.number(), z.array(z.union([z.string(), z.number()]))]).nullish().transform((v) => (Array.isArray(v) ? v.join("\n") : v == null ? "" : String(v)).trim());
const rawBase = z.object({
  text: str, question: str, type: str, answer: str, bloom: str, co: str, difficulty: str,
  options: z.union([z.array(z.union([z.string(), z.number()])), z.record(z.string(), z.union([z.string(), z.number()]))]).nullish()
    .transform((o) => (o ? Object.values(o).map((x) => cleanOption(String(x))) : [])),
});
const rawQuestion = rawBase.extend({ alt: rawBase.nullish() });
const rawSection = z.object({ section: str, name: str, questions: z.array(rawQuestion) });

const TYPE_WORDS: [RegExp, BaseQuestion["type"]][] = [[/mcq|multiple|choice/, "mcq"], [/fill|blank/, "fill"], [/true/, "truefalse"], [/match/, "match"], [/assert/, "assertion"], [/program|code/, "program"], [/case|passage/, "case"], [/problem|numeric/, "problem"], [/long|essay/, "long"]];

function toBase(r: z.output<typeof rawBase>, s?: Section): BaseQuestion {
  const word = r.type.toLowerCase();
  let type = (word in QUESTION_TYPES ? word : TYPE_WORDS.find(([re]) => re.test(word))?.[1] ?? s?.types[0] ?? "short") as BaseQuestion["type"];
  if (r.options.length >= 2 && type !== "assertion") type = "mcq";
  const difficulty = (["easy", "medium", "hard"] as const).find((d) => r.difficulty.toLowerCase().startsWith(d)) ?? "medium";
  const answer = r.options.length ? resolveOption(r.answer, r.options) : r.answer;
  return {
    id: uid(), text: (r.text || r.question).slice(0, 20_000), type, options: r.options.slice(0, 10), answer: answer.slice(0, 20_000), difficulty,
    bloom: r.bloom.toUpperCase().match(/[KL]?\s*([1-6])/)?.[1].replace(/^/, "K") ?? "", co: r.co.toUpperCase().match(/CO\s*\d+/)?.[0].replace(/\s+/g, "") ?? "",
  };
}

/** "B" or "b)" as an answer becomes the text of option B. */
function resolveOption(answer: string, options: string[]) {
  const only = answer.match(/^\(?([A-Ha-h])\)?[.):]?$/);
  return (only && options[only[1].toUpperCase().charCodeAt(0) - 65]) || cleanOption(answer);
}

export function toQuestion(input: unknown, s?: Section): Question {
  const r = rawQuestion.parse(input);
  return { ...toBase(r, s), alt: r.alt && (r.alt.text || r.alt.question) ? toBase(r.alt, s) : null };
}

export type Parsed = { section: string; questions: Question[] }[];

export function parseReply(reply: string, sections: Section[]): Parsed {
  let value = extractJson(reply) as Record<string, unknown> | unknown[];
  if (!Array.isArray(value) && Array.isArray(value.sections)) value = value.sections;
  else if (!Array.isArray(value) && Array.isArray(value.questions)) value = [value];
  const list = Array.isArray(value) ? value : [value];
  const grouped = list.every((x) => x && typeof x === "object" && "questions" in x) ? list : [{ section: sections[0]?.name, questions: list }];
  const norm = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const out: Parsed = [];
  grouped.forEach((g, i) => {
    const checked = rawSection.safeParse(g);
    if (!checked.success) throw new Error("The AI's answer was not in the expected form. Please try again.");
    const name = checked.data.section || checked.data.name;
    const target = sections.find((s) => norm(s.name) === norm(name)) ?? (grouped.length === sections.length ? sections[i] : grouped.length === 1 && sections.length === 1 ? sections[0] : undefined);
    if (!target) return;
    const questions = checked.data.questions.map((q) => toQuestion(q, target)).filter((q) => q.text);
    if (questions.length) out.push({ section: target.id, questions });
  });
  if (!out.length) throw new Error("No questions in that reply matched the sections of this paper.");
  return out;
}

/** Adds questions to empty places only. Nothing the teacher already has is replaced. */
export function fillPaper(p: Paper, parsed: Parsed): { paper: Paper; added: number } {
  const paper = structuredClone(p);
  let added = 0;
  for (const { section, questions } of parsed) {
    const s = paper.sections.find((x) => x.id === section);
    if (!s) continue;
    const queue = [...questions];
    for (let i = 0; i < s.count && queue.length; i++) {
      const here = s.questions[i];
      if (!here) { s.questions.push(queue.shift()!); added++; }
      else if (!here.text.trim()) { s.questions[i] = queue.shift()!; added++; }
      else if (s.choice && !here.alt?.text.trim()) { const q = queue.shift()!; const { alt: _alt, ...half } = q; here.alt = half; added++; }
    }
  }
  return { paper, added };
}

/** How many questions each section still needs. */
export const openJobs = (p: Paper, only?: string) =>
  p.sections.filter((s) => !only || s.id === only).map((section) => {
    const done = section.questions.slice(0, section.count).filter((q) => q.text.trim() && (!section.choice || q.alt?.text.trim())).length;
    return { section, count: section.count - done };
  }).filter((j) => j.count > 0);
