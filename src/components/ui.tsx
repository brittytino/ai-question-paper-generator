import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { MATERIAL_KINDS, type MaterialKind } from "../../shared/types.ts";
import { api, say } from "../lib/app.tsx";

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return <label className={`field${wide ? " wide" : ""}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { ref.current!.showModal(); }, []);
  return (
    <dialog ref={ref} className={wide ? "modal wide" : "modal"} aria-labelledby={id} onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }}>
      <header><h2 id={id}>{title}</h2><button className="icon" onClick={onClose} aria-label="Close"><X /></button></header>
      {children}
    </dialog>
  );
}

export function Page({ title, intro, action, children }: { title: string; intro?: string; action?: ReactNode; children: ReactNode }) {
  useEffect(() => { document.title = `${title} - QP Generator`; }, [title]);
  return <div className="page"><div className="page-head"><div><h1>{title}</h1>{intro && <p>{intro}</p>}</div>{action}</div>{children}</div>;
}

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><h3>{title}</h3>{children}</div>;
export const Loading = ({ error }: { error?: string }) => (error ? <Empty title="This could not be opened"><p>{error}</p></Empty> : <p className="loading" role="status">Loading…</p>);

/** A number box that lets you clear it while typing. */
export function NumberInput({ value, onChange, min = 1, max = 100, step = 1, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; step?: number; label?: string }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return <input type="number" inputMode="decimal" aria-label={label} value={text} min={min} max={max} step={step}
    onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value && n >= min && n <= max && (step < 1 || Number.isInteger(n))) onChange(n); }}
    onBlur={() => setText(String(value))} />;
}

export function AddMaterial({ subject = "", onAdded, onClose }: { subject?: string; onAdded: (id: string) => void; onClose: () => void }) {
  const [name, setName] = useState(""), [kind, setKind] = useState<MaterialKind>("notes"), [topic, setTopic] = useState(subject), [text, setText] = useState(""), [busy, setBusy] = useState("");
  async function open(file?: File) {
    if (!file) return;
    setBusy(`Reading ${file.name}…`);
    try { setText(await api.extract(file)); setName((n) => n || file.name.replace(/\.[^.]+$/, "")); } catch (e) { say(e); } finally { setBusy(""); }
  }
  async function save() {
    setBusy("Saving…");
    try { const m = await api.addMaterial({ name: name.trim() || "Untitled", kind, subject: topic, text }); toast.success("Material added"); onAdded(m.id); onClose(); } catch (e) { say(e); setBusy(""); }
  }
  return (
    <Modal title="Add your material" onClose={onClose}>
      <div className="modal-body">
        <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void open(e.dataTransfer.files[0]); }}>
          <input type="file" className="hidden-file" accept=".pdf,.docx,.pptx,.txt,.md,.csv,.tex,.png,.jpg,.jpeg,.webp" disabled={!!busy} onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} />
          <strong>{busy || "Choose a file or drop it here"}</strong><span>PDF, Word, PowerPoint, text, or a picture of a page</span>
        </label>
        <div className="grid2">
          <Field label="Name"><input value={name} onChange={(e) => setName(e.target.value)} placeholder="Unit 2 notes" /></Field>
          <Field label="What is it?"><select value={kind} onChange={(e) => setKind(e.target.value as MaterialKind)}>{Object.entries(MATERIAL_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        </div>
        <Field label="Subject"><input value={topic} onChange={(e) => setTopic(e.target.value)} /></Field>
        <Field label="Text" hint={text ? `${text.length.toLocaleString()} characters. Check it, and delete anything you do not need.` : "Or paste the text here."}><textarea rows={9} value={text} onChange={(e) => setText(e.target.value)} /></Field>
      </div>
      <footer><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={!text.trim() || !!busy} onClick={save}>Save material</button></footer>
    </Modal>
  );
}
