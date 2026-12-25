import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { MATERIAL_KINDS, type Material } from "../../shared/types.ts";
import { AddMaterial, Empty, Loading, Modal, Page } from "../components/ui.tsx";
import { ago, api, say, useLoad } from "../lib/app.tsx";

export function Materials() {
  const { data, error, reload } = useLoad(() => api.materials(), []);
  const [adding, setAdding] = useState(false), [open, setOpen] = useState<Material>();
  if (!data) return <Loading error={error} />;
  return (
    <Page title="Materials" intro="Your syllabus, notes and past papers. Tick them when you make a paper, and the AI works from them." action={<button className="btn primary" onClick={() => setAdding(true)}><Plus /> Add material</button>}>
      {data.length === 0 ? <Empty title="Nothing added yet"><p>Add a unit's notes or the syllabus once, then use it for every tutorial, test and exam.</p></Empty> :
        <ul className="rows">{data.map((m) => <li key={m.id}><button className="row-main" onClick={() => api.material(m.id).then(setOpen, say)}><b>{m.name}</b><small>{[MATERIAL_KINDS[m.kind], m.subject, `${m.chars.toLocaleString()} characters`, ago(m.createdAt)].filter(Boolean).join(" · ")}</small></button>
          <button className="icon" aria-label={`Delete ${m.name}`} onClick={() => { if (confirm(`Delete "${m.name}"?`)) api.deleteMaterial(m.id).then(reload, say); }}><Trash2 /></button></li>)}</ul>}
      {adding && <AddMaterial onClose={() => setAdding(false)} onAdded={reload} />}
      {open && <Modal title={open.name} onClose={() => setOpen(undefined)} wide><div className="modal-body"><pre className="material-text">{open.text}</pre></div></Modal>}
    </Page>
  );
}
