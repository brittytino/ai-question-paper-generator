import { Plus } from "lucide-react";
import { useState } from "react";
import { MATERIAL_LIMIT } from "../../shared/prompts.ts";
import { MATERIAL_KINDS, type Paper } from "../../shared/types.ts";
import { api, useLoad } from "../lib/app.tsx";
import { AddMaterial, Field } from "./ui.tsx";

const LANGUAGES = ["English", "Hindi", "Tamil", "Telugu", "Malayalam", "Kannada", "Marathi", "Bengali", "Gujarati", "Punjabi", "Urdu", "Arabic", "French", "Spanish"];
const lines = (t: string) => t.split("\n").filter((x) => x.trim());

/** A box with one item per line. Keeps its own text so blank lines survive while typing. */
function Lines({ value, onChange, rows, placeholder }: { value: string[]; onChange: (v: string[]) => void; rows: number; placeholder?: string }) {
  const [text, setText] = useState(value.join("\n"));
  return <textarea rows={rows} placeholder={placeholder} value={text} onChange={(e) => { setText(e.target.value); onChange(lines(e.target.value)); }} />;
}

export function DetailsForm({ paper: p, set }: { paper: Paper; set: (c: Partial<Paper>) => void }) {
  const { data: materials = [], reload } = useLoad(() => api.materials(), []);
  const [adding, setAdding] = useState(false);
  const text = (k: "title" | "subject" | "subjectCode" | "classLabel" | "date" | "duration" | "institution" | "department") => ({ value: p[k], onChange: (e: { target: { value: string } }) => set({ [k]: e.target.value }) });
  const picked = materials.filter((m) => p.materialIds.includes(m.id)).reduce((n, m) => n + m.chars, 0);
  return (
    <div className="details">
      <div className="grid2">
        <Field label="Subject"><input {...text("subject")} placeholder="Database Management Systems" /></Field>
        <Field label="Class"><input {...text("classLabel")} placeholder={p.level === "school" ? "Class 10 B" : "II Year CSE"} /></Field>
        <Field label="Paper title"><input {...text("title")} /></Field>
        <Field label="Subject code"><input {...text("subjectCode")} /></Field>
        <Field label="Date"><input {...text("date")} placeholder="12 August 2027" /></Field>
        <Field label="Time allowed"><input {...text("duration")} /></Field>
      </div>
      <Field label="Syllabus or topics to cover" hint="The more exact this is, the better the questions."><textarea rows={5} value={p.syllabus} onChange={(e) => set({ syllabus: e.target.value })} placeholder={"Unit 1: ...\nUnit 2: ..."} /></Field>
      <div className="field"><span>Your materials</span>
        <div className="picks">
          {materials.map((m) => <label key={m.id} className="tick"><input type="checkbox" checked={p.materialIds.includes(m.id)} onChange={(e) => set({ materialIds: e.target.checked ? [...p.materialIds, m.id] : p.materialIds.filter((x) => x !== m.id) })} /> {m.name} <small>{MATERIAL_KINDS[m.kind]}</small></label>)}
          <button type="button" className="btn small" onClick={() => setAdding(true)}><Plus /> Add notes, syllabus or past paper</button>
        </div>
        {picked > MATERIAL_LIMIT && <small className="warn">These materials are very long. Only the first {MATERIAL_LIMIT.toLocaleString()} of {picked.toLocaleString()} characters are sent to the AI. Choose fewer, or split them by unit.</small>}
      </div>
      <div className="grid2">
        <Field label="Language"><input list="languages" value={p.language} onChange={(e) => set({ language: e.target.value })} /></Field>
        <datalist id="languages">{LANGUAGES.map((l) => <option key={l} value={l} />)}</datalist>
        <Field label="Difficulty"><select value={p.difficulty} onChange={(e) => set({ difficulty: e.target.value as Paper["difficulty"] })}><option value="easy">Mostly easy</option><option value="balanced">Balanced</option><option value="hard">Mostly hard</option></select></Field>
      </div>
      <Field label="Anything else the AI should know?"><textarea rows={2} value={p.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="More problems than theory. Use examples from daily life." /></Field>
      <details open={p.showCO || undefined}>
        <summary>Course outcomes, Bloom's levels and heading</summary>
        <div className="row"><label className="tick"><input type="checkbox" checked={p.showCO} onChange={(e) => set({ showCO: e.target.checked })} /> Print CO column</label><label className="tick"><input type="checkbox" checked={p.showBloom} onChange={(e) => set({ showBloom: e.target.checked })} /> Print Bloom's level column</label></div>
        {p.showCO && <Field label="Course outcomes, one per line"><Lines rows={4} value={p.outcomes} onChange={(outcomes) => set({ outcomes })} placeholder={"CO1: Explain ...\nCO2: Apply ..."} /></Field>}
        <div className="grid2"><Field label="School or college"><input {...text("institution")} /></Field><Field label="Department"><input {...text("department")} /></Field></div>
        <Field label="Instructions to students, one per line"><Lines rows={3} value={p.instructions} onChange={(instructions) => set({ instructions })} /></Field>
      </details>
      {adding && <AddMaterial subject={p.subject} onClose={() => setAdding(false)} onAdded={(id) => { set({ materialIds: [...p.materialIds, id] }); reload(); }} />}
    </div>
  );
}
