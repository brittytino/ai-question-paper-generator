import { AlignmentType, BorderStyle, Document, Footer, ImageRun, ImportedXmlComponent, Packer, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, VerticalAlign, WidthType, type ParagraphChild } from "docx";
import { latexToOmml } from "./omml.ts";
import { letter, markText, totalMarks } from "./paper.ts";
import { splitRich } from "./richtext.ts";
import { BLOOM, type BaseQuestion, type Paper, type Profile } from "./types.ts";

const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
const TEXT_WIDTH = 9638; // A4 minus 2 cm margins, in twentieths of a point

/** A LaTeX formula as a real, editable Word equation. Falls back to the source text. */
function equation(tex: string): ParagraphChild {
  try {
    const root = ImportedXmlComponent.fromXmlString(latexToOmml(tex)) as unknown as { root: unknown[]; rootKey?: string };
    // fromXmlString wraps the element it parsed in a nameless parent.
    return (root.rootKey ? root : root.root[0]) as ParagraphChild;
  } catch {
    return new TextRun({ text: tex, font: "Cambria Math" });
  }
}

function paragraphs(text: string, lead?: TextRun, bold = false): Paragraph[] {
  const lines: ParagraphChild[][] = [lead ? [lead] : []];
  const code = new Set<number>();
  for (const piece of splitRich(text)) {
    if (piece.kind === "math") lines.at(-1)!.push(equation(piece.value));
    else if (piece.kind === "text") piece.value.split("\n").forEach((line, i) => {
      if (i) lines.push([]);
      if (line) lines.at(-1)!.push(new TextRun({ text: line, bold }));
    });
    else {
      piece.value.split("\n").forEach((line) => { lines.push([new TextRun({ text: line || " ", font: "Courier New", size: 20 })]); code.add(lines.length - 1); });
      lines.push([]);
    }
  }
  const kept = lines.map((children, i) => ({ children, i })).filter((l) => l.children.length);
  return (kept.length ? kept : [{ children: [], i: 0 }]).map((l) => new Paragraph({ children: l.children, spacing: { after: code.has(l.i) ? 0 : 60 } }));
}

function questionBody(q: BaseQuestion, withKey: boolean): Paragraph[] {
  const out = paragraphs(q.text);
  q.options.forEach((o, i) => out.push(...paragraphs(o, new TextRun({ text: `${letter(i)})  ` }))));
  if (withKey) {
    const at = q.options.findIndex((o) => o.trim() === q.answer.trim());
    out.push(...paragraphs(at >= 0 ? `${letter(at)}) ${q.answer}` : q.answer || "(no answer written)", new TextRun({ text: "Answer: ", bold: true })));
  }
  return out;
}

const centre = (text: string, size: number, bold = true) =>
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text, bold, size })] });

export function buildDocument(p: Paper, profile: Pick<Profile, "logo">, opts: { key?: boolean; set?: string } = {}) {
  const children: (Paragraph | Table)[] = [];
  if (profile.logo) {
    const scale = Math.min(70 / profile.logo.height, 220 / profile.logo.width, 1);
    children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: "png", data: Uint8Array.from(atob(profile.logo.data.split(",")[1]), (c) => c.charCodeAt(0)), transformation: { width: Math.round(profile.logo.width * scale), height: Math.round(profile.logo.height * scale) } })] }));
  }
  if (p.institution) children.push(centre(p.institution, 30));
  if (p.department) children.push(centre(p.department, 23, false));
  children.push(centre(p.title + (opts.key ? " - Answer key" : ""), 26));
  if (opts.set) children.push(centre(`Set ${opts.set}`, 24));

  const facts: [string, string][] = ([
    ["Subject", [p.subjectCode, p.subject].filter(Boolean).join(" - ")], ["Class", p.classLabel],
    ["Date", p.date], ["Time", p.duration], ["Maximum marks", String(totalMarks(p))],
  ] as [string, string][]).filter(([, v]) => v);
  const cell = (f?: [string, string]) => new TableCell({ width: { size: TEXT_WIDTH / 2, type: WidthType.DXA }, borders: { top: none, bottom: none, left: none, right: none }, children: [new Paragraph({ children: f ? [new TextRun({ text: `${f[0]}: `, bold: true }), new TextRun(f[1])] : [] })] });
  const rows: TableRow[] = [];
  for (let i = 0; i < facts.length; i += 2) rows.push(new TableRow({ children: [cell(facts[i]), cell(facts[i + 1])] }));
  if (rows.length) children.push(new Table({ width: { size: TEXT_WIDTH, type: WidthType.DXA }, columnWidths: [TEXT_WIDTH / 2, TEXT_WIDTH / 2], borders: noBorders, rows }));
  children.push(new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: "000000", space: 1 } }, spacing: { after: 120 } }));
  if (p.instructions.length && !opts.key) {
    children.push(new Paragraph({ children: [new TextRun({ text: "Instructions", bold: true })] }));
    p.instructions.forEach((t, i) => children.push(new Paragraph({ children: [new TextRun(`${i + 1}. ${t}`)] })));
  }

  const extra = [p.showCO && "CO", p.showBloom && "BL"].filter(Boolean) as string[];
  const widths = [800, TEXT_WIDTH - 800 - 950 - extra.length * 700, ...extra.map(() => 700), 950];
  const thin = { style: BorderStyle.SINGLE, size: 4, color: "999999" };
  const row = (cells: (string | Paragraph[])[], bold = false) => new TableRow({
    cantSplit: !opts.key, tableHeader: bold,
    children: cells.map((c, i) => new TableCell({
      width: { size: widths[i], type: WidthType.DXA }, verticalAlign: VerticalAlign.TOP, margins: { top: 50, bottom: 50, left: 90, right: 90 },
      children: typeof c === "string" ? [new Paragraph({ alignment: i === 1 ? AlignmentType.LEFT : AlignmentType.CENTER, children: [new TextRun({ text: c, bold })] })] : c,
    })),
  });
  let n = 0;
  for (const s of p.sections) {
    children.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 240, after: 60 }, children: [new TextRun({ text: `${s.name}  (${markText(s)})`, bold: true, size: 24 })] }));
    if (s.instruction) children.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { after: 80 }, children: [new TextRun({ text: s.instruction, italics: true })] }));
    const table = [row(["Q.No", "Question", ...extra, "Marks"], true)];
    for (const q of s.questions) {
      n++;
      const tags = (h: BaseQuestion) => [p.showCO && h.co, p.showBloom && h.bloom].filter((x) => x !== false) as string[];
      const alt = s.choice ? q.alt : null;
      table.push(row([alt ? `${n} (a)` : `${n}`, questionBody(q, !!opts.key), ...tags(q), String(s.marks)]));
      if (alt) {
        table.push(row(["", [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: "(OR)", bold: true })] })], ...extra.map(() => ""), ""]));
        table.push(row([`${n} (b)`, questionBody(alt, !!opts.key), ...tags(alt), String(s.marks)]));
      }
    }
    children.push(new Table({ width: { size: TEXT_WIDTH, type: WidthType.DXA }, columnWidths: widths, borders: { top: thin, bottom: thin, left: thin, right: thin, insideHorizontal: thin, insideVertical: thin }, rows: table }));
  }
  if (p.showBloom) children.push(new Paragraph({ spacing: { before: 200 }, children: [new TextRun({ text: `BL: Bloom's level. ${Object.entries(BLOOM).map(([k, v]) => `${k} ${v}`).join(", ")}.`, size: 18 })] }));

  return new Document({
    title: p.title, creator: p.institution || "AI Powered QP Generator",
    styles: { default: { document: { run: { font: "Times New Roman", size: 23 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ size: 18, children: ["Page ", PageNumber.CURRENT, " of ", PageNumber.TOTAL_PAGES] })] })] }) },
      children,
    }],
  });
}

export const docxBlob = (...a: Parameters<typeof buildDocument>) => Packer.toBlob(buildDocument(...a));
export const docxBuffer = (...a: Parameters<typeof buildDocument>) => Packer.toBuffer(buildDocument(...a));
