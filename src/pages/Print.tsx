import { Printer } from "lucide-react";
import { useEffect } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { fileName, paperSet } from "../../shared/paper.ts";
import { PaperSheet } from "../components/PaperSheet.tsx";
import { Loading } from "../components/ui.tsx";
import { api, useLoad, useSettings } from "../lib/app.tsx";

export function Print() {
  const { id = "" } = useParams();
  const [query, setQuery] = useSearchParams();
  const { settings } = useSettings();
  const { data: paper, error } = useLoad(() => api.paper(id), [id]);
  const key = query.get("key") === "1", set = /^[A-D]$/.test(query.get("set") ?? "") ? query.get("set")! : "";
  // Browsers offer the page title as the PDF file name.
  useEffect(() => { if (paper) document.title = fileName(paper, [set && `Set ${set}`, key && "Answer key"].filter(Boolean).join(" ")); }, [paper, set, key]);
  if (!paper) return <Loading error={error} />;
  return <div className="print">
    <div className="print-bar"><Link className="btn" to={`/papers/${id}`}>Back</Link>
      <label className="tick"><input type="checkbox" checked={key} onChange={(e) => setQuery({ key: e.target.checked ? "1" : "0", set }, { replace: true })} /> Answer key</label>
      <button className="btn primary" onClick={() => window.print()}><Printer /> Print or save as PDF</button><span>For a PDF, choose "Save as PDF" as the printer.</span></div>
    <PaperSheet paper={paperSet(paper, set)} logo={settings.profile.logo} showKey={key} set={set} />
  </div>;
}
