import type { ReactNode } from "react";
import { cleanOption, letter, markText, totalMarks } from "../../shared/paper.ts";
import { BLOOM, type BaseQuestion, type Paper, type Profile, type Section } from "../../shared/types.ts";
import { Rich } from "./Rich.tsx";

type Props = {
  paper: Paper; logo: Profile["logo"]; showKey?: boolean; set?: string;
  /** Editor extras. Left out when printing. */
  tools?: (s: Section, index: number) => ReactNode;
  after?: (s: Section) => ReactNode;
  onOpen?: (s: Section, index: number) => void;
};

function Body({ q, showKey }: { q: BaseQuestion; showKey?: boolean }) {
  const right = q.options.findIndex((o) => o.trim() === q.answer.trim());
  return <>
    <div className="q-text">{q.text.trim() ? <Rich text={q.text} /> : <em className="muted">Empty question</em>}</div>
    {q.options.length > 0 && <ol className={`q-options${q.options.every((o) => o.length < 38) ? " two" : ""}`}>{q.options.map((o, i) => <li key={i} className={showKey && i === right ? "right" : ""}><span>{letter(i)})</span> <span><Rich text={cleanOption(o)} /></span></li>)}</ol>}
    {showKey && <div className="q-answer"><b>Answer: </b>{q.answer ? <Rich text={right >= 0 ? `${letter(right)}) ${q.answer}` : q.answer} /> : <em>not written yet</em>}</div>}
  </>;
}

export function PaperSheet({ paper: p, logo, showKey, set, tools, after, onOpen }: Props) {
  let n = 0;
  const cols = [p.showCO && "CO", p.showBloom && "BL"].filter(Boolean) as string[];
  const tags = (q: BaseQuestion) => <>{p.showCO && <td className="tag">{q.co}</td>}{p.showBloom && <td className="tag">{q.bloom}</td>}</>;
  const facts: [string, string][] = [["Subject", [p.subjectCode, p.subject].filter(Boolean).join(" - ")], ["Class", p.classLabel], ["Date", p.date], ["Time", p.duration], ["Maximum marks", String(totalMarks(p))]];
  return (
    <article className="sheet" lang={p.language === "English" ? "en" : undefined}>
      <header>
        {logo && <img src={logo.data} alt="" />}
        {p.institution && <h2>{p.institution}</h2>}
        {p.department && <p>{p.department}</p>}
        <h3>{p.title}{showKey ? " - Answer key" : ""}</h3>
        {set && <p><b>Set {set}</b></p>}
        <dl>{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}:</dt> <dd>{v}</dd></div>)}</dl>
      </header>
      {p.instructions.length > 0 && !showKey && <div className="rules"><b>Instructions</b><ol>{p.instructions.map((t, i) => <li key={i}>{t}</li>)}</ol></div>}
      {p.sections.map((s) => (
        <section key={s.id}>
          <h4>{s.name} <span>({markText(s)})</span></h4>
          {s.instruction && <p className="how">{s.instruction}</p>}
          {s.questions.length > 0 && <table>
            <thead><tr><th>Q.No</th><th>Question</th>{cols.map((c) => <th key={c}>{c}</th>)}<th>Marks</th></tr></thead>
            {s.questions.map((q, i) => {
              n++;
              const alt = s.choice ? q.alt : null;
              return <tbody key={q.id} className={onOpen ? "can-edit" : ""}>
                <tr><td className="no">{alt ? `${n} (a)` : n}</td>
                  <td>{onOpen ? <div className="open" role="button" tabIndex={0} aria-label={`Edit question ${n}`} onClick={() => onOpen(s, i)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(s, i); } }}><Body q={q} showKey={showKey} /></div> : <Body q={q} showKey={showKey} />}{tools?.(s, i)}</td>
                  {tags(q)}<td className="tag">{s.marks}</td></tr>
                {alt && <><tr><td /><td className="or">(OR)</td>{cols.map((c) => <td key={c} />)}<td /></tr>
                  <tr><td className="no">{n} (b)</td><td>{onOpen ? <div className="open" onClick={() => onOpen(s, i)}><Body q={alt} showKey={showKey} /></div> : <Body q={alt} showKey={showKey} />}</td>{tags(alt)}<td className="tag">{s.marks}</td></tr></>}
              </tbody>;
            })}
          </table>}
          {after?.(s)}
        </section>
      ))}
      {p.showBloom && <footer>BL: Bloom's level. {Object.entries(BLOOM).map(([k, v]) => `${k} ${v}`).join(", ")}.</footer>}
    </article>
  );
}
