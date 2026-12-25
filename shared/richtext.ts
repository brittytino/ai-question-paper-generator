/** Question text is plain text with $maths$ and ``` code blocks. This splits it into pieces to draw. */
export type Piece =
  | { kind: "text"; value: string }
  | { kind: "math"; value: string; block: boolean }
  | { kind: "code"; value: string };

const PIECES = /```[^\n`]*\n([\s\S]*?)```|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?=\S)((?:\\[\s\S]|[^$\\\n])*?[^\s\\])\$(?!\d)/g;

export function splitRich(text: string): Piece[] {
  const out: Piece[] = [];
  let last = 0;
  for (const m of text.matchAll(PIECES)) {
    if (m.index > last) out.push({ kind: "text", value: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: "code", value: m[1].replace(/\n$/, "") });
    else out.push({ kind: "math", value: (m[2] ?? m[3] ?? m[4] ?? m[5]).trim(), block: m[2] !== undefined || m[3] !== undefined });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ kind: "text", value: text.slice(last) });
  return out;
}
