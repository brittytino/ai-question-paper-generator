import { Copy, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { markText, totalMarks } from "../../shared/paper.ts";
import type { Format } from "../../shared/types.ts";
import { PatternEditor } from "../components/PatternEditor.tsx";
import { Field, Loading, Modal, Page } from "../components/ui.tsx";
import { api, say, useLoad } from "../lib/app.tsx";

export function Formats() {
  const { data, error, reload } = useLoad(() => api.formats(), []);
  const [draft, setDraft] = useState<Format>();
  if (!data) return <Loading error={error} />;
  const set = (c: Partial<Format>) => setDraft((d) => ({ ...d!, ...c }));
  return (
    <Page title="Formats" intro="Save your institution's exam pattern once. The built-in ones are starting points, not official board patterns."
      action={<button className="btn primary" onClick={() => setDraft({ ...structuredClone(data.find((f) => f.id === "ca-test")!), name: "My format", description: "", instructions: [] })}><Plus /> New format</button>}>
      <ul className="rows">{data.map((f) => <li key={f.id}><div className="row-main"><b>{f.name}{!f.builtin && <span className="swipe">Yours</span>}</b><small>{totalMarks(f)} marks · {f.sections.map((s) => `${s.name}: ${markText(s)}${s.choice ? ", either/or" : ""}`).join(" · ")}</small></div>
        <button className="btn small" onClick={() => setDraft({ ...structuredClone(f), name: `${f.name} (mine)` })}><Copy /> Copy and change</button>
        {!f.builtin && <button className="icon" aria-label={`Delete ${f.name}`} onClick={() => { if (confirm(`Delete the format "${f.name}"? Papers made with it stay.`)) api.deleteFormat(f.id).then(reload, say); }}><Trash2 /></button>}</li>)}</ul>
      {draft && <Modal title="New format" onClose={() => setDraft(undefined)} wide><div className="modal-body">
        <div className="grid2"><Field label="Name"><input value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Field><Field label="Time allowed"><input value={draft.duration} onChange={(e) => set({ duration: e.target.value })} /></Field>
          <Field label="Used in"><select value={draft.level} onChange={(e) => set({ level: e.target.value as Format["level"] })}><option value="college">College</option><option value="school">School</option></select></Field><Field label="Description"><input value={draft.description} onChange={(e) => set({ description: e.target.value })} /></Field></div>
        <div className="row"><label className="tick"><input type="checkbox" checked={draft.showCO} onChange={(e) => set({ showCO: e.target.checked })} /> CO column</label><label className="tick"><input type="checkbox" checked={draft.showBloom} onChange={(e) => set({ showBloom: e.target.checked })} /> Bloom's level column</label></div>
        <PatternEditor sections={draft.sections} make={(p) => p} onChange={(sections) => set({ sections })} />
      </div><footer><button className="btn" onClick={() => setDraft(undefined)}>Cancel</button><button className="btn primary" disabled={!draft.name.trim()} onClick={() => api.addFormat(draft).then(() => { setDraft(undefined); toast.success("Format saved"); reload(); }, say)}>Save format</button></footer></Modal>}
    </Page>
  );
}
