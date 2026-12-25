import katex from "katex";
import { Fragment, memo } from "react";
import { splitRich } from "../../shared/richtext.ts";

/** Shows question text with maths and code. KaTeX escapes its input, so this is safe for text from an AI. */
export const Rich = memo(function Rich({ text }: { text: string }) {
  return <>{splitRich(text).map((p, i) =>
    p.kind === "text" ? <Fragment key={i}>{p.value}</Fragment>
    : p.kind === "code" ? <pre key={i} className="code">{p.value}</pre>
    : <span key={i} dangerouslySetInnerHTML={{ __html: katex.renderToString(p.value, { displayMode: p.block, throwOnError: false, trust: false }) }} />)}</>;
});
