import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { docxBuffer } from "../shared/docx.ts";
import { FORMATS } from "../shared/formats.ts";
import { checkPaper, paperFromFormat, paperSet, progress, totalMarks } from "../shared/paper.ts";
import { extractJson, fillPaper, openJobs, parseReply } from "../shared/parse.ts";
import { buildPrompt } from "../shared/prompts.ts";
import { latexToOmml } from "../shared/omml.ts";
import { splitRich } from "../shared/richtext.ts";
import { samplePapers } from "../shared/samples.ts";
import { FormatSchema, PaperSchema } from "../shared/types.ts";

const format = (id: string) => FORMATS.find((f) => f.id === id)!;

describe("formats", () => {
  it("add up to the marks they promise", () => {
    const marks = Object.fromEntries(FORMATS.map((f) => [f.id, totalMarks(FormatSchema.parse(f))]));
    expect(marks).toMatchObject({ "ca-test": 50, semester: 100, "unit-test": 25, "term-exam": 80, tutorial: 40, quiz: 20, lab: 50 });
  });
});

describe("samples", () => {
  it("are complete and pass their own check", () => {
    for (const p of samplePapers()) {
      expect(() => PaperSchema.parse(p)).not.toThrow();
      expect(progress(p).written).toBe(progress(p).needed);
      expect(checkPaper(p).issues).toEqual([]);
    }
  });
});

describe("reading AI replies", () => {
  it("rescues LaTeX whose backslashes were not doubled", () => {
    const v = extractJson(String.raw`{"text":"$\frac{a}{b} \times \theta \nu \beta \sqrt{2}$\nNew line \"q\" $\\rho$"}`) as { text: string };
    expect(v.text).toBe(String.raw`$\frac{a}{b} \times \theta \nu \beta \sqrt{2}$` + "\nNew line \"q\" $\\rho$");
  });
  it("keeps real line breaks before ordinary words", () => {
    expect((extractJson(String.raw`{"text":"a\nto\nuse\nFind\tx"}`) as { text: string }).text).toBe("a\nto\nuse\nFind\tx");
  });
  it("finds JSON inside chat text and code fences", () => {
    expect(extractJson('Here {you} go:\n```json\n{"a":"}{"}\n``` Bye')).toEqual({ a: "}{" });
  });
  it("says so when the reply is cut off or has nothing", () => {
    expect(() => extractJson('{"sections":[{"section":"A"')).toThrow(/incomplete/);
    expect(() => extractJson("Sorry, I cannot.")).toThrow(/no questions/);
  });
  it("matches sections by name, turns a letter answer into the option, and strips option letters", () => {
    const p = paperFromFormat(format("unit-test"), {});
    const [a] = parseReply(JSON.stringify({ sections: [{ section: "section a", questions: [{ question: "Pick", options: ["A) one", "B) two"], answer: "B", bloom: "L2", co: "co 1" }] }] }), p.sections);
    expect(a.section).toBe(p.sections[0].id);
    expect(a.questions[0]).toMatchObject({ text: "Pick", type: "mcq", options: ["one", "two"], answer: "two", bloom: "K2", co: "CO1" });
  });
});

describe("filling a paper", () => {
  it("never replaces what is there, and never overfills", () => {
    const p = paperFromFormat(format("ca-test"), {});
    const q = (text: string) => ({ text, answer: "x", alt: { text: `${text} alt`, answer: "y" } });
    const reply = JSON.stringify({ sections: [{ section: "Part B", questions: [q("one"), q("two"), q("three")] }] });
    const first = fillPaper(p, parseReply(reply, p.sections));
    expect(first.added).toBe(2);
    expect(first.paper.sections[1].questions.map((x) => x.text)).toEqual(["one", "two"]);
    expect(openJobs(first.paper).map((j) => j.section.name)).toEqual(["Part A", "Part C"]);
    expect(fillPaper(first.paper, parseReply(reply, p.sections)).added).toBe(0);
  });
});

describe("checks", () => {
  it("reports gaps, repeats and missing choices", () => {
    const [sample] = samplePapers();
    const again = { ...structuredClone(sample), id: "other", title: "New" };
    again.sections[1].questions[0].alt = null;
    again.sections[0].questions.pop();
    again.outcomes.push("CO3: Something else");
    const text = checkPaper(again, [sample]).issues.map((i) => i.text).join("\n");
    expect(text).toMatch(/Part A: 1 of 5/);
    expect(text).toMatch(/OR choice is missing/);
    expect(text).toMatch(/already used in "Continuous Assessment Test 1"/);
    expect(text).toMatch(/No question covers CO3/);
  });
});

describe("sets", () => {
  it("reorder within a section, the same way every time", () => {
    const [p] = samplePapers();
    const ids = (x: typeof p) => x.sections.map((s) => s.questions.map((q) => q.id));
    expect(ids(paperSet(p, "A"))).toEqual(ids(p));
    expect(ids(paperSet(p, "B"))).toEqual(ids(paperSet(p, "B")));
    expect(["B", "C", "D"].some((s) => ids(paperSet(p, s))[0].join() !== ids(p)[0].join())).toBe(true);
    expect(ids(paperSet(p, "B")).map((x) => x.toSorted())).toEqual(ids(p).map((x) => x.toSorted()));
  });
});

describe("rich text", () => {
  it("separates maths and code from prose, and leaves prices alone", () => {
    expect(splitRich("A pen costs $5 and a book $12.")).toHaveLength(1);
    expect(splitRich("Find $x^2$ now").map((p) => p.kind)).toEqual(["text", "math", "text"]);
    expect(splitRich("```c\nint a;\n```")).toEqual([{ kind: "code", value: "int a;" }]);
  });
});

describe("prompt", () => {
  it("asks only for what is missing and carries the teacher's details", () => {
    const p = paperFromFormat(format("ca-test"), { subject: "DBMS", language: "Tamil", outcomes: ["CO1: x"] });
    const text = buildPrompt({ paper: p, materials: [{ name: "n", kind: "notes", text: "ER model" }], jobs: openJobs(p, p.sections[1].id) });
    expect(text).toContain('Section "Part B": write exactly 2');
    expect(text).not.toContain('Section "Part A"');
    expect(text).toContain("Tamil");
    expect(text).toContain("ER model");
  });
});

describe("Word export", () => {
  it("writes real equations and keeps answers out of the student copy", async () => {
    const maths = samplePapers()[2];
    const xml = async (key: boolean) => (await JSZip.loadAsync(await docxBuffer(maths, { logo: null }, { key }))).file("word/document.xml")!.async("string");
    const student = await xml(false), teacher = await xml(true);
    expect(student).toContain("<m:oMath");
    expect(student).toContain("<m:f>");
    expect(student).not.toContain("\\frac");
    expect(student).not.toContain("Answer: ");
    expect(teacher).toContain("Answer: ");
  });
});

describe("Word equations", () => {
  const bare = (tex: string) => latexToOmml(tex).replace(/ xmlns:m="[^"]+"/, "");
  /** Word calls a file damaged if text sits outside m:t, or tags do not match. */
  function sound(xml: string) {
    const open: string[] = [];
    for (const [, close, tag, self, text] of xml.matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>|([^<]+)/g)) {
      if (text) { if (open.at(-1) !== "m:t") return false; }
      else if (close) { if (open.pop() !== tag) return false; }
      else if (!self) open.push(tag);
    }
    return open.length === 0;
  }
  it("are well formed for the maths teachers write", () => {
    for (const tex of ["= \\int_0^1 (x - x^2) \\, dx = \\frac{1}{6}", "\\lim_{x \\to 0} \\frac{\\sin x}{x}", "\\sum_{i=1}^{n} \\prod_j a_{ij}^2", "\\begin{pmatrix} 2 & 3 \\\\ 1 & 4 \\end{pmatrix}", "f(x) = \\begin{cases} x & x < 0 \\\\ 1 & x \\ge 0 \\end{cases}", "\\vec{F} = m\\hat{a} \\cdot \\overline{AB}", "\\sqrt[3]{8} + \\sqrt{x}", "{}^{14}_{6}C \\rightarrow N", "\\left| \\frac{a}{b} \\right|", "x \\text{ if } a<b", "\\binom{n}{r}", "\\underbrace{a+b}_{n}", "A \\xrightarrow{\\Delta} B", "90^\\circ", "\\boxed{x}", "\\oint E \\, dA", "\\nabla \\times \\mathbf{B}", "\\int_0^\\infty"]) {
      expect(sound(bare(tex)), tex).toBe(true);
    }
  });
  it("put the body inside a sum or integral, and stop at the equals sign", () => {
    expect(bare("\\int_0^1 (x) = 2")).toMatch(/<m:e><m:r><m:t xml:space="preserve">\(.*\)<\/m:t><\/m:r><\/m:e><\/m:nary><m:r><m:t xml:space="preserve">=/);
  });
  it("use growing brackets and upright function names", () => {
    expect(bare("\\begin{pmatrix} 1 \\end{pmatrix}")).toContain('<m:d><m:dPr><m:begChr m:val="("/><m:endChr m:val=")"/>');
    expect(bare("2\\cos x")).toContain('<m:rPr><m:sty m:val="p"/></m:rPr><m:t xml:space="preserve">cos');
  });
});
