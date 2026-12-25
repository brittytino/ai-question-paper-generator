import katex from "katex";

/** Turns LaTeX into OMML, the maths format inside Word files, by walking the MathML that KaTeX makes. */
type Node = { tag: string; attrs: Record<string, string>; kids: Node[]; text: string };

function parse(xml: string): Node {
  const root: Node = { tag: "root", attrs: {}, kids: [], text: "" };
  const stack = [root];
  for (const [, close, tag, attrs, self, text] of xml.matchAll(/<(\/?)([\w:]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>|([^<]+)/g)) {
    if (text !== undefined) stack.at(-1)!.text += text;
    else if (close) stack.pop();
    else {
      const node: Node = { tag, attrs: Object.fromEntries([...attrs.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]])), kids: [], text: "" };
      stack.at(-1)!.kids.push(node);
      if (!self) stack.push(node);
    }
  }
  return root;
}

const unescape = (t: string) => t.replace(/&(lt|gt|quot|amp|#x[\da-f]+|#\d+);/gi, (_, n: string) => (n[0] === "#" ? String.fromCodePoint(n[1].toLowerCase() === "x" ? parseInt(n.slice(2), 16) : Number(n.slice(1))) : { lt: "<", gt: ">", quot: '"', amp: "&" }[n.toLowerCase()]!));
const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const run = (t: string, props = "") => (t ? `<m:r>${props && `<m:rPr>${props}</m:rPr>`}<m:t xml:space="preserve">${escape(t)}</m:t></m:r>` : "");
const upright = '<m:sty m:val="p"/>';
/** Word draws a dotted box for an empty slot, so an empty one gets an invisible character. */
const slot = (name: string, inner: string) => `<m:${name}>${inner || run("\u200b")}</m:${name}>`;

const APPLY = "\u2061", BIG = /^[∑∏∐∫∬∭∮⋃⋂⨆⋁⋀⨁⨂]$/, RELATION = /^[=<>≤≥≠≈≡∼≅∝→⇒⇔↔∈⊂⊆,;]$/, LIMITS = /^(lim|max|min|sup|inf|lim.sup|lim.inf|det|gcd|Pr)$/;
const ACCENTS: Record<string, string> = { "^": "\u0302", "ˆ": "\u0302", "~": "\u0303", "˜": "\u0303", "→": "\u20d7", "⃗": "\u20d7", "˙": "\u0307", "¨": "\u0308", "ˇ": "\u030c", "˘": "\u0306", "´": "\u0301", "`": "\u0300", "ˋ": "\u0300", "ˊ": "\u0301" };

const value = (n?: Node): string => (n ? (n.kids.length ? n.kids.map(value).join("") : unescape(n.text)) : "").trim();
/** Looks through wrappers that hold a single thing. */
function core(n?: Node): Node | undefined {
  while (n && /^(mrow|mstyle|mpadded|semantics|TeXAtom)$/.test(n.tag) && (n.kids.length === 1 || (n.kids.length === 2 && value(n.kids[1]) === APPLY))) n = n.kids[0];
  return n;
}
const isBig = (n?: Node) => { const c = core(n); return c?.tag === "mo" && BIG.test(value(c)); };
const scripted = /^(msub|msup|msubsup|munder|mover|munderover)$/;

function list(nodes: Node[]): string {
  let out = "";
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const base = scripted.test(n.tag) ? n.kids[0] : n;
    if (isBig(base)) {
      const rest = nodes.slice(i + 1);
      const stop = rest.findIndex((x) => x.tag === "mo" && RELATION.test(value(x)));
      const body = stop < 0 ? rest : rest.slice(0, stop);
      const low = /^(msub|munder|msubsup|munderover)$/.test(n.tag) ? n.kids[1] : undefined;
      const high = /^(msup|mover)$/.test(n.tag) ? n.kids[1] : n.kids[2];
      const up = scripted.test(n.tag) ? high : undefined, place = /under|over/.test(n.tag) ? "undOvr" : "subSup";
      out += `<m:nary><m:naryPr><m:chr m:val="${value(core(base))}"/><m:limLoc m:val="${place}"/><m:subHide m:val="${low ? 0 : 1}"/><m:supHide m:val="${up ? 0 : 1}"/></m:naryPr>${low ? slot("sub", one(low)) : "<m:sub/>"}${up ? slot("sup", one(up)) : "<m:sup/>"}${slot("e", list(body))}</m:nary>`;
      i += body.length;
      continue;
    }
    // sin, cos, log: upright, with a little air on both sides.
    const name = core(base);
    if (name?.tag === "mi" && value(name).length > 1) {
      const before = nodes[i - 1], next = nodes[i + 1]?.tag === "mo" && value(nodes[i + 1]) === APPLY ? nodes[++i + 1] : nodes[i + 1];
      const gap = "\u2009";
      out += (before && before.tag !== "mo" && before.tag !== "mspace" ? run(gap) : "") + one(n) + (next && !(next.tag === "mo" && /^[([,)\]=]/.test(value(next))) && next.tag !== "mspace" ? run(gap) : "");
      continue;
    }
    out += one(n);
  }
  return out;
}

function one(n: Node): string {
  const [a, b, c] = n.kids;
  switch (n.tag) {
    case "mi": { const t = unescape(n.text); return run(t, [...t].length > 1 || n.attrs.mathvariant === "normal" ? upright : ""); }
    case "mn": return n.kids.length ? list(n.kids) : run(unescape(n.text), upright);
    case "mo": { const t = value(n); return t === APPLY ? "" : run(t, n.kids.length ? upright : ""); }
    case "mtext": return run(unescape(n.text).replace(/\u00a0/g, " "), "<m:nor/>");
    case "mspace": { const w = parseFloat(n.attrs.width ?? "0"); return w >= 0.8 ? run("\u2003") : w > 0.1 ? run("\u2009") : ""; }
    case "mphantom": case "annotation": return "";
    case "mfrac": return `<m:f>${n.attrs.linethickness?.startsWith("0") ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : ""}${slot("num", one(a))}${slot("den", one(b))}</m:f>`;
    case "msqrt": return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>${slot("e", list(n.kids))}</m:rad>`;
    case "mroot": return `<m:rad>${slot("deg", one(b))}${slot("e", one(a))}</m:rad>`;
    case "msub": case "munder":
      if (n.tag === "munder" || LIMITS.test(value(core(a)).replace(APPLY, ""))) return `<m:limLow>${slot("e", one(a))}${slot("lim", one(b))}</m:limLow>`;
      return `<m:sSub>${slot("e", one(a))}${slot("sub", one(b))}</m:sSub>`;
    case "msup": return `<m:sSup>${slot("e", one(a))}${slot("sup", one(b))}</m:sSup>`;
    case "msubsup": return `<m:sSubSup>${slot("e", one(a))}${slot("sub", one(b))}${slot("sup", one(c))}</m:sSubSup>`;
    case "munderover": return `<m:limUpp><m:e><m:limLow>${slot("e", one(a))}${slot("lim", one(b))}</m:limLow></m:e>${slot("lim", one(c))}</m:limUpp>`;
    case "mover": {
      const mark = value(b);
      if (/^[‾ˉ¯―_]$/.test(mark)) return `<m:bar><m:barPr><m:pos m:val="top"/></m:barPr>${slot("e", one(a))}</m:bar>`;
      if (core(b)?.tag === "mo" && ACCENTS[mark]) return `<m:acc><m:accPr><m:chr m:val="${ACCENTS[mark]}"/></m:accPr>${slot("e", one(a))}</m:acc>`;
      return `<m:limUpp>${slot("e", one(a))}${slot("lim", one(b))}</m:limUpp>`;
    }
    case "mtable": {
      const cols = Math.max(...n.kids.map((r) => r.kids.length), 1), first = n.attrs.columnalign?.split(" ")[0];
      const align = first === "left" || first === "right" ? first : "center";
      return `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${cols}"/><m:mcJc m:val="${align}"/></m:mcPr></m:mc></m:mcs></m:mPr>${n.kids.map((r) => `<m:mr>${Array.from({ length: cols }, (_, i) => slot("e", r.kids[i] ? one(r.kids[i]) : "")).join("")}</m:mr>`).join("")}</m:m>`;
    }
    case "menclose": return `<m:borderBox>${slot("e", list(n.kids))}</m:borderBox>`;
    default: {
      // \left( ... \right) becomes brackets that grow with what is inside.
      const last = n.kids.at(-1);
      if (n.kids.length > 1 && a.tag === "mo" && a.attrs.fence === "true") {
        const closed = last!.tag === "mo" && last!.attrs.fence === "true";
        return `<m:d><m:dPr><m:begChr m:val="${escape(value(a))}"/><m:endChr m:val="${closed ? escape(value(last)) : ""}"/></m:dPr>${slot("e", list(n.kids.slice(1, closed ? -1 : undefined)))}</m:d>`;
      }
      return list(n.kids);
    }
  }
}

/** Throws if the LaTeX is not valid. */
export function latexToOmml(tex: string): string {
  const html = katex.renderToString(tex, { output: "mathml", throwOnError: true, strict: "ignore" });
  const math = parse(html.match(/<math[\s\S]*<\/math>/)![0]).kids[0];
  const semantics = math.kids[0];
  const inner = one(semantics.tag === "semantics" ? semantics.kids[0] : semantics);
  return `<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">${inner || run("\u200b")}</m:oMath>`;
}
