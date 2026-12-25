import { Copy, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { samplePapers } from "../../shared/samples.ts";
import { uid } from "../../shared/types.ts";
import { Loading, Page } from "../components/ui.tsx";
import { ago, api, say, useLoad, useSettings } from "../lib/app.tsx";

export function Papers() {
  const go = useNavigate();
  const { settings } = useSettings();
  const { data: papers, error, reload } = useLoad(() => api.papers(), []);
  const [find, setFind] = useState("");
  if (!papers) return <Loading error={error} />;
  const shown = papers.filter((p) => `${p.title} ${p.subject} ${p.classLabel} ${p.formatName}`.toLowerCase().includes(find.toLowerCase()));

  async function duplicate(id: string) {
    try { const p = await api.paper(id); const c = await api.createPaper({ ...p, id: uid(), title: `${p.title} (copy)` }); go(`/papers/${c.id}`); } catch (e) { say(e); }
  }
  async function remove(id: string, title: string) {
    if (!confirm(`Delete "${title}"? This cannot be undone.`)) return;
    try { await api.deletePaper(id); toast.success("Paper deleted"); reload(); } catch (e) { say(e); }
  }
  async function samples() {
    try { for (const p of samplePapers()) await api.createPaper({ ...p, id: uid() }); reload(); } catch (e) { say(e); }
  }
  return (
    <Page title="Your question papers" action={papers.length > 4 && <label className="search"><Search aria-hidden /><input type="search" aria-label="Find a paper" placeholder="Find a paper" value={find} onChange={(e) => setFind(e.target.value)} /></label>}>
      {papers.length === 0 ? (
        <div className="welcome">
          <h2>Make your first paper</h2>
          <ol><li><b>Choose a format.</b> Tutorial, CA test, semester exam, unit test and more.</li><li><b>Add your syllabus or notes.</b> Questions come from what you teach.</li><li><b>Let your AI write it, then edit.</b> Print it or open it in Word.</li></ol>
          <div className="row"><Link className="btn primary" to="/new"><Plus /> New paper</Link><button className="btn" onClick={samples}>Show me 3 sample papers</button>{!settings.activeProvider && <Link className="btn" to="/settings">Connect your AI</Link>}</div>
        </div>
      ) : (
        <ul className="papers">
          <li className="new"><Link to="/new"><Plus /> New paper</Link></li>
          {shown.map((p) => (
            <li key={p.id}>
              <Link to={`/papers/${p.id}`}>
                <span className="swipe">{p.formatName || "Paper"}</span>
                <h3>{p.title || "Untitled"}</h3>
                <p>{[p.subject, p.classLabel].filter(Boolean).join(" · ") || "No subject yet"}</p>
                <div className="meter"><i style={{ width: `${(Math.min(p.written, p.needed) / p.needed) * 100}%` }} /></div>
                <small>{p.written >= p.needed ? "All questions written" : `${p.written} of ${p.needed} questions written`} · {p.marks} marks · {ago(p.updatedAt)}</small>
              </Link>
              <div className="card-tools"><button className="icon" aria-label={`Make a copy of ${p.title}`} title="Make a copy" onClick={() => duplicate(p.id)}><Copy /></button><button className="icon" aria-label={`Delete ${p.title}`} title="Delete" onClick={() => remove(p.id, p.title)}><Trash2 /></button></div>
            </li>
          ))}
        </ul>
      )}
      {find && !shown.length && <p>No paper matches "{find}".</p>}
    </Page>
  );
}
