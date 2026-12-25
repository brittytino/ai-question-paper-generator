import JSZip from "jszip";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { ask, UserError } from "./ai.ts";

const decodeXml = (t: string) => t.replace(/&(lt|gt|quot|apos|amp);/g, (_, n: string) => ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[n]!);
const IMAGES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

/** Turns an uploaded file into plain text. Only pictures are sent to the AI. */
export async function textFromFile(name: string, data: Buffer): Promise<string> {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  let text: string;
  if (ext in IMAGES) {
    text = await ask({
      system: "You copy text out of pictures for a teacher.",
      prompt: "Copy all the text in this picture exactly, in reading order. Put maths in LaTeX between $ signs. Describe a diagram in one line in square brackets. Reply with the text only.",
      image: { mime: IMAGES[ext], base64: data.toString("base64") },
    });
  } else {
    try {
      if (ext === "pdf") {
        const { text: pages } = await extractText(await getDocumentProxy(new Uint8Array(data)), { mergePages: false });
        text = pages.map((p, i) => (p.trim() ? `[Page ${i + 1}]\n${p}` : "")).filter(Boolean).join("\n\n");
      } else if (ext === "docx") text = (await mammoth.extractRawText({ buffer: data })).value;
      else if (ext === "pptx") {
        const zip = await JSZip.loadAsync(data);
        const slides = Object.keys(zip.files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f)).sort((a, b) => parseInt(a.match(/\d+/)![0]) - parseInt(b.match(/\d+/)![0]));
        const parts = await Promise.all(slides.map(async (f, i) => {
          const xml = await zip.files[f].async("string");
          const lines = [...xml.matchAll(/<a:p>[\s\S]*?<\/a:p>|<a:p [\s\S]*?<\/a:p>/g)].map((p) => [...p[0].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decodeXml(m[1])).join(""));
          return `[Slide ${i + 1}]\n${lines.filter(Boolean).join("\n")}`;
        }));
        text = parts.join("\n\n");
      } else if (["txt", "md", "csv", "tex"].includes(ext)) text = data.toString("utf8");
      else throw new UserError("This file type is not supported. Use PDF, Word (.docx), PowerPoint (.pptx), text or a picture.");
    } catch (e) {
      if (e instanceof UserError) throw e;
      throw new UserError("This file could not be opened. It may be damaged or have a password.");
    }
  }
  text = text.replace(/\u0000/g, "").trim();
  if (text.replace(/\[(Page|Slide) \d+\]/g, "").trim().length < 20) throw new UserError("No text was found. If this is a scanned document, take pictures of the pages and upload those, so the AI can read them.");
  return text;
}
