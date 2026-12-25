import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { markText, newSection, paperFromFormat, totalMarks } from "../../shared/paper.ts";
import type { Format, Paper } from "../../shared/types.ts";
import { DetailsForm } from "../components/DetailsForm.tsx";
import { PatternEditor } from "../components/PatternEditor.tsx";
import { Loading, Page } from "../components/ui.tsx";
import { api, say, useLoad, useSettings } from "../lib/app.tsx";

export function NewPaper() {
  const go = useNavigate();
  const { settings: { profile } } = useSettings();
  const { data: formats, error } = useLoad(() => api.formats(), []);
  const [paper, setPaper] = useState<Paper>(), [busy, setBusy] = useState(false);
  if (!formats) return <Loading error={error} />;
  const set = (c: Partial<Paper>) => setPaper((p) => ({ ...p!, ...c }));
  const choose = (f: Format) => { setPaper(paperFromFormat(f, { institution: profile.institution, department: profile.department, language: profile.language })); window.scrollTo(0, 0); };
  const groups: [string, Format[]][] = [["Your formats", formats.filter((f) => !f.builtin)], ["College", formats.filter((f) => f.builtin && f.level === "college")], ["School", formats.filter((f) => f.builtin && f.level === "school")]];

  if (!paper) return (
    <Page title="What are you making?" intro="Pick the closest one. You can change every number later.">
      {groups.filter(([, l]) => l.length).map(([name, list]) => <section key={name} className="format-group"><h2>{name}</h2><div className="formats">{list.map((f) => (
        <button key={f.id} onClick={() => choose(f)}><h3>{f.name}</h3><p>{f.description}</p><small>{totalMarks(f)} marks{f.duration && ` · ${f.duration}`}</small></button>))}</div></section>)}
    </Page>
  );
  return (
    <Page title={paper.formatName} intro="Fill in what you know. Only the subject and topics really matter." action={<button className="btn" onClick={() => setPaper(undefined)}>Change format</button>}>
      <form className="panel" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { go(`/papers/${(await api.createPaper(paper)).id}`); } catch (x) { say(x); setBusy(false); } }}>
        <DetailsForm paper={paper} set={set} />
        <details><summary>Marks pattern: {paper.sections.map((s) => `${s.name} ${markText(s)}`).join("; ")}</summary><PatternEditor sections={paper.sections} make={newSection} onChange={(sections) => set({ sections })} /></details>
        <div className="form-end"><strong>{totalMarks(paper)} marks</strong><button className="btn primary" disabled={busy}>Create paper <ArrowRight /></button></div>
      </form>
    </Page>
  );
}
