import { Plus, Trash2 } from "lucide-react";
import { sectionMarks, totalMarks } from "../../shared/paper.ts";
import { QUESTION_TYPES, type QuestionType, type SectionPattern } from "../../shared/types.ts";
import { Field, NumberInput } from "./ui.tsx";

export function PatternEditor<T extends SectionPattern>({ sections, onChange, make }: { sections: T[]; onChange: (s: T[]) => void; make: (p: SectionPattern) => T }) {
  const set = (i: number, change: Partial<SectionPattern>) => onChange(sections.map((s, j) => (j === i ? { ...s, ...change } : s)));
  return (
    <div className="pattern">
      {sections.map((s, i) => (
        <fieldset key={i}>
          <legend className="sr">{s.name}</legend>
          <div className="pattern-top"><input aria-label="Section name" value={s.name} onChange={(e) => set(i, { name: e.target.value })} /><strong>{sectionMarks(s)} marks</strong>
            <button type="button" className="icon" aria-label={`Remove ${s.name}`} disabled={sections.length === 1} onClick={() => { const q = (s as { questions?: unknown[] }).questions?.length; if (!q || confirm(`Remove ${s.name} and its ${q} questions?`)) onChange(sections.filter((_, j) => j !== i)); }}><Trash2 /></button></div>
          <div className="pattern-nums">
            <Field label="Questions"><NumberInput value={s.count} onChange={(count) => set(i, { count, attempt: s.attempt === s.count ? count : Math.min(s.attempt, count) })} /></Field>
            <Field label="To answer"><NumberInput value={s.attempt} max={s.count} onChange={(attempt) => set(i, { attempt })} /></Field>
            <Field label="Marks each"><NumberInput value={s.marks} min={0.5} max={200} step={0.5} onChange={(marks) => set(i, { marks })} /></Field>
          </div>
          <label className="tick"><input type="checkbox" checked={s.choice} onChange={(e) => set(i, { choice: e.target.checked })} /> Either/or: each question has (a) OR (b)</label>
          <div className="chips" role="group" aria-label="Question types">{(Object.keys(QUESTION_TYPES) as QuestionType[]).map((t) => <button type="button" key={t} aria-pressed={s.types.includes(t)} onClick={() => set(i, { types: s.types.includes(t) ? s.types.filter((x) => x !== t) : [...s.types, t] })}>{QUESTION_TYPES[t]}</button>)}</div>
          <input aria-label="Instruction for this section" placeholder="Instruction for this section (optional)" value={s.instruction} onChange={(e) => set(i, { instruction: e.target.value })} />
        </fieldset>
      ))}
      <div className="pattern-foot"><button type="button" className="btn" onClick={() => onChange([...sections, make({ name: `Section ${String.fromCharCode(65 + sections.length)}`, count: 5, attempt: 5, marks: 2, choice: false, instruction: "", types: ["short"], bloom: [] })])}><Plus /> Add section</button><strong>Total: {totalMarks({ sections })} marks</strong></div>
    </div>
  );
}
