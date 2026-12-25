import { Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { STARTER_BANK } from "../../shared/samples.ts";
import { Rich } from "../components/Rich.tsx";
import { Empty, Loading, Page } from "../components/ui.tsx";
import { api, say, useLoad } from "../lib/app.tsx";

export function Bank() {
  const { data, error, reload } = useLoad(() => api.bank(), []);
  const [find, setFind] = useState(""), [subject, setSubject] = useState("");
  if (!data) return <Loading error={error} />;
  const subjects = [...new Set(data.map((q) => q.subject).filter(Boolean))].sort();
  const list = data.filter((q) => (!subject || q.subject === subject) && `${q.text} ${q.topic}`.toLowerCase().includes(find.toLowerCase()));
  return (
    <Page title="Question bank" intro="Good questions you want to use again. Save them from any paper with the bookmark button.">
      {data.length === 0 ? <Empty title="Your bank is empty"><p>Save questions from your papers, or start with {STARTER_BANK.length} ready maths questions.</p><button className="btn" onClick={() => api.saveBank(STARTER_BANK).then(() => { toast.success("Added"); reload(); }, say)}>Add the maths questions</button></Empty> : <>
        <div className="row filters"><input type="search" aria-label="Search questions" placeholder={`Search ${data.length} questions`} value={find} onChange={(e) => setFind(e.target.value)} /><select aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)}><option value="">All subjects</option>{subjects.map((s) => <option key={s}>{s}</option>)}</select></div>
        <ul className="bank-list">{list.map((q) => <li key={q.id}><details><summary><Rich text={q.text} /><small>{[q.subject, q.topic, `${q.marks} marks`, q.difficulty].filter(Boolean).join(" · ")}</small></summary>{q.options.length > 0 && <ol type="A">{q.options.map((o, i) => <li key={i}><Rich text={o} /></li>)}</ol>}<p><b>Answer: </b><Rich text={q.answer || "not written"} /></p></details>
          <button className="icon" aria-label="Delete question" onClick={() => { if (confirm("Delete this question from the bank?")) api.deleteBank(q.id).then(reload, say); }}><Trash2 /></button></li>)}</ul>
        {!list.length && <p>No question matches.</p>}</>}
    </Page>
  );
}
