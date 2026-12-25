import { Plus, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { blankQuestion, letter, outcomeCode } from "../../shared/paper.ts";
import { BLOOM, QUESTION_TYPES, type BaseQuestion, type Paper, type Question, type QuestionType, type Section } from "../../shared/types.ts";
import { api, say, useSettings } from "../lib/app.tsx";
import { Rich } from "./Rich.tsx";
import { Field, Modal } from "./ui.tsx";

export function QuestionDialog({ paper, section, question, onSave, onClose, beforeAi }: { paper: Paper; section: Section; question: Question | null; onSave: (q: Question) => void; onClose: () => void; beforeAi: () => Promise<void> }) {
  const { settings } = useSettings();
  const [draft, setDraft] = useState<Question>(() => question ?? { ...blankQuestion(), type: section.types[0] ?? "short", options: section.types[0] === "mcq" ? ["", "", "", ""] : [] });
  const [onAlt, setOnAlt] = useState(false), [request, setRequest] = useState(""), [busy, setBusy] = useState(false);
  const stop = useRef<AbortController>(null);
  useEffect(() => () => stop.current?.abort(), []);
  const { alt: _alt, ...main } = draft;
  const q: BaseQuestion = onAlt ? draft.alt ?? (({ alt: _a, ...b }) => ({ ...b, type: draft.type }))(blankQuestion()) : main;
  const set = (c: Partial<BaseQuestion>) => setDraft((d) => (onAlt ? { ...d, alt: { ...q, ...c } } : { ...d, ...c }));
  const right = q.options.findIndex((o) => o && o === q.answer);

  async function askAi() {
    setBusy(true);
    stop.current = new AbortController();
    try {
      await beforeAi();
      const { alt: _x, id: _id, ...next } = await api.rewrite(paper.id, section.id, q, request, { signal: stop.current.signal, onProgress: () => {} });
      set(next); setRequest("");
    } catch (e) { if (!stop.current.signal.aborted) say(e); } finally { setBusy(false); }
  }
  function save() {
    const tidy = <T extends BaseQuestion>(x: T): T => ({ ...x, options: x.options.map((o) => o.trim()).filter(Boolean), answer: x.answer.trim(), text: x.text.trim() });
    onSave({ ...tidy(draft), alt: section.choice && draft.alt?.text.trim() ? tidy(draft.alt) : null });
  }
  return (
    <Modal title={`${question ? "Edit" : "Write"} question - ${section.name}`} onClose={onClose} wide>
      <div className="modal-body">
        {section.choice && <div className="tabs" role="tablist"><button role="tab" aria-selected={!onAlt} onClick={() => setOnAlt(false)}>(a) First choice</button><button role="tab" aria-selected={onAlt} onClick={() => setOnAlt(true)}>(b) OR choice</button></div>}
        <Field label="Question" hint="Maths goes between $ signs, like $\frac{a}{b}$. Put code between lines of ```."><textarea autoFocus rows={5} value={q.text} onChange={(e) => set({ text: e.target.value })} /></Field>
        {/[$`]/.test(q.text) && <div className="preview"><Rich text={q.text} /></div>}
        <div className="grid4">
          <Field label="Type"><select value={q.type} onChange={(e) => { const type = e.target.value as QuestionType; set({ type, options: type === "mcq" && !q.options.length ? ["", "", "", ""] : q.options }); }}>{Object.entries(QUESTION_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
          <Field label="Difficulty"><select value={q.difficulty} onChange={(e) => set({ difficulty: e.target.value as BaseQuestion["difficulty"] })}><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select></Field>
          {paper.showBloom && <Field label="Bloom's level"><select value={q.bloom} onChange={(e) => set({ bloom: e.target.value })}><option value="">Not set</option>{Object.entries(BLOOM).map(([k, v]) => <option key={k} value={k}>{k} {v}</option>)}</select></Field>}
          {paper.showCO && <Field label="Course outcome"><input list="cos" value={q.co} onChange={(e) => set({ co: e.target.value.toUpperCase() })} /></Field>}
          <datalist id="cos">{paper.outcomes.map((o, i) => <option key={i} value={outcomeCode(o, i)} />)}</datalist>
        </div>
        {(q.type === "mcq" || q.options.length > 0) && <fieldset className="options"><legend>Options. Select the correct one.</legend>
          {q.options.map((o, i) => <div key={i}><input type="radio" name="right" aria-label={`Option ${letter(i)} is correct`} checked={i === right} disabled={!o} onChange={() => set({ answer: o })} /><span>{letter(i)}</span>
            <input aria-label={`Option ${letter(i)}`} value={o} onChange={(e) => set({ options: q.options.map((x, j) => (j === i ? e.target.value : x)), ...(i === right && { answer: e.target.value }) })} />
            <button className="icon" aria-label={`Remove option ${letter(i)}`} onClick={() => set({ options: q.options.filter((_, j) => j !== i) })}><X /></button></div>)}
          {q.options.length < 8 && <button className="btn small" onClick={() => set({ options: [...q.options, ""] })}><Plus /> Add option</button>}
        </fieldset>}
        {q.type !== "mcq" && <Field label="Answer and marking points"><textarea rows={4} value={q.answer} onChange={(e) => set({ answer: e.target.value })} /></Field>}
        {q.type !== "mcq" && /[$`]/.test(q.answer) && <div className="preview"><Rich text={q.answer} /></div>}
        {(settings.demo || settings.activeProvider) && <div className="ask"><Sparkles aria-hidden /><input aria-label="Ask the AI to change this question" placeholder={settings.demo ? "Swap for another ready-made question" : "Make it harder, use a real-life example, translate..."} value={request} disabled={busy} onChange={(e) => setRequest(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void askAi(); }} /><button className="btn" disabled={busy} onClick={askAi}>{busy ? "Writing…" : settings.demo ? "Swap" : "Ask AI"}</button></div>}
      </div>
      <footer><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!draft.text.trim() || busy} onClick={save}>Save question</button></footer>
    </Modal>
  );
}
