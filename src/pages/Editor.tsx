import { ArrowDown, ArrowUp, BookmarkPlus, Download, KeyRound, Library, MessageSquareText, Pencil, Plug, Plus, Printer, Sparkles, Square, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { fromBank, newSection, progress, similarity, type Check } from "../../shared/paper.ts";
import { fillPaper, openJobs, parseReply } from "../../shared/parse.ts";
import { findProvider } from "../../shared/providers.ts";
import { BLOOM, uid, type BankQuestion, type Paper, type Question, type Section } from "../../shared/types.ts";
import { DetailsForm } from "../components/DetailsForm.tsx";
import { PaperSheet } from "../components/PaperSheet.tsx";
import { PatternEditor } from "../components/PatternEditor.tsx";
import { QuestionDialog } from "../components/QuestionDialog.tsx";
import { Rich } from "../components/Rich.tsx";
import { Empty, Loading, Modal } from "../components/ui.tsx";
import { ApiError } from "../lib/api.ts";
import { api, copy, say, useLoad, useSettings } from "../lib/app.tsx";

type Status = "saved" | "saving" | "failed";

/** Keeps a paper in step with its file: saves shortly after each change, and picks up changes made by an AI app. */
function usePaper(id: string) {
  const [paper, setPaper] = useState<Paper>(), [error, setError] = useState(""), [status, setStatus] = useState<Status>("saved");
  const now = useRef<Paper>(undefined), dirty = useRef(false), timer = useRef(0), saving = useRef<Promise<void>>(undefined);
  const show = useCallback((p: Paper) => { now.current = p; setPaper(p); }, []);

  const flush = useCallback(async (): Promise<void> => {
    clearTimeout(timer.current);
    if (saving.current) { await saving.current; return flush(); }
    if (!dirty.current || !now.current) return;
    dirty.current = false;
    setStatus("saving");
    saving.current = (async () => {
      try {
        const saved = await api.savePaper(now.current!);
        show({ ...now.current!, rev: saved.rev, updatedAt: saved.updatedAt });
        if (!dirty.current) setStatus("saved");
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          show(await api.paper(id)); dirty.current = false; setStatus("saved");
          toast.warning("This paper was changed in another window or by your AI app, so the newest copy is shown. Your last change was not kept.");
        } else { dirty.current = true; setStatus("failed"); throw e; }
      } finally { saving.current = undefined; }
    })();
    return saving.current;
  }, [id, show]);

  const change = useCallback((edit: (p: Paper) => void) => {
    const next = structuredClone(now.current!);
    edit(next); show(next);
    dirty.current = true; setStatus("saving");
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => flush().catch(say), 700);
  }, [flush, show]);

  useEffect(() => {
    let live = true;
    now.current = undefined; dirty.current = false; setPaper(undefined);
    api.paper(id).then((p) => live && show(p), (e) => live && setError(e.message));
    const poll = setInterval(async () => {
      if (document.hidden || dirty.current || saving.current || !now.current) return;
      try {
        if ((await api.rev(id)) <= now.current.rev || dirty.current || saving.current) return;
        const p = await api.paper(id);
        if (live && !dirty.current && !saving.current && p.rev > now.current.rev) show(p);
      } catch { /* the app may be restarting */ }
    }, 3000);
    const leave = (e: BeforeUnloadEvent) => { if (dirty.current || saving.current) { flush().catch(() => {}); e.preventDefault(); } };
    window.addEventListener("beforeunload", leave);
    return () => { live = false; clearInterval(poll); window.removeEventListener("beforeunload", leave); flush().catch(say); };
  }, [id, flush, show]);
  return { paper, error, status, change, flush, show };
}

export function Editor() {
  const { id = "" } = useParams();
  const { settings } = useSettings();
  const { paper, error, status, change, flush, show } = usePaper(id);
  const [tab, setTab] = useState<"write" | "check" | "details">("write");
  const [showKey, setShowKey] = useState(false), [set, setSet] = useState("");
  const [open, setOpen] = useState<{ section: string; index: number }>(), [bankFor, setBankFor] = useState<string>();
  const [writing, setWriting] = useState(""), [chars, setChars] = useState(0);
  const stop = useRef<AbortController>(null);
  useEffect(() => { if (paper) document.title = `${paper.title} - QP Generator`; }, [paper?.title]);
  useEffect(() => () => stop.current?.abort(), []);
  if (!paper) return <Loading error={error} />;
  const { written, needed } = progress(paper);
  const sectionIn = (p: Paper, sid: string) => p.sections.find((s) => s.id === sid)!;

  async function write(only?: string) {
    stop.current = new AbortController();
    const { signal } = stop.current;
    let total = 0, short = false;
    try {
      await flush();
      for (const job of openJobs(paper!, only)) {
        setWriting(job.section.name); setChars(0);
        const r = await api.writeSection(id, job.section.id, { signal, onProgress: setChars });
        show(r.paper); total += r.added;
        if (openJobs(r.paper, job.section.id).length) short = true;
      }
      if (short) toast.warning("The AI wrote fewer questions than asked. Press the button again to fill the rest.");
      else if (total) toast.success("Done. Now read every question and answer before you use them.");
    } catch (e) { if (!signal.aborted) say(e); } finally { setWriting(""); }
  }
  async function word(key: boolean) { try { await flush(); await api.word(paper!, key, set); } catch (e) { say(e); } }
  async function print() { const w = window.open("", "_blank"); try { await flush(); const url = `${__DEMO__ ? `${location.pathname}#` : ""}/print/${id}?key=${showKey ? 1 : 0}&set=${set}`; if (w) w.location.href = url; else location.href = url; } catch (e) { w?.close(); say(e); } }
  async function toBank(qs: { q: Question; marks: number }[]) {
    try {
      const have = await api.bank();
      const fresh = qs.flatMap(({ q: { alt, ...q }, marks }) => [q, ...(alt ? [alt] : [])].map((x) => ({ ...x, id: uid(), subject: paper!.subject, topic: "", marks, createdAt: "" }))).filter((q) => q.text.trim() && !have.some((h) => similarity(h.text, q.text) > 0.9));
      if (fresh.length) await api.saveBank(fresh);
      toast.success(fresh.length ? `${fresh.length} saved to your question bank` : "Already in your question bank");
    } catch (e) { say(e); }
  }
  const remove = (sid: string, i: number) => {
    const gone = sectionIn(paper, sid).questions[i];
    change((p) => { sectionIn(p, sid).questions.splice(i, 1); });
    toast("Question removed", { action: { label: "Undo", onClick: () => change((p) => { sectionIn(p, sid)?.questions.splice(i, 0, gone); }) } });
  };

  return (
    <div className="editor">
      <div className="bar">
        <input className="title" aria-label="Paper title" value={paper.title} disabled={!!writing} onChange={(e) => change((p) => { p.title = e.target.value; })} />
        <span className={`status ${status}`} role="status">{status === "saved" ? "Saved" : status === "saving" ? "Saving…" : "Not saved"}</span>
        <label className="tick"><input type="checkbox" checked={showKey} onChange={(e) => setShowKey(e.target.checked)} /> Show answers</label>
        <select aria-label="Set" value={set} onChange={(e) => setSet(e.target.value)}><option value="">One set</option>{["A", "B", "C", "D"].map((s) => <option key={s} value={s}>Set {s}</option>)}</select>
        <button className="btn" onClick={print}><Printer /> Print / PDF</button>
        <button className="btn" onClick={() => word(false)}><Download /> Word</button>
        <button className="btn" onClick={() => word(true)}><KeyRound /> Answer key</button>
      </div>
      <div className="desk">
        <div className="sheet-wrap">
          {writing && <div className="writing" role="status"><Sparkles /> Writing {writing}… {chars > 0 && <small>{chars.toLocaleString()} letters so far</small>}<button className="btn small" onClick={() => stop.current?.abort()}><Square /> Stop</button></div>}
          <PaperSheet paper={paper} logo={settings.profile.logo} showKey={showKey}
            onOpen={writing ? undefined : (s, index) => setOpen({ section: s.id, index })}
            tools={writing ? undefined : (s, i) => <div className="q-tools">
              <button title="Edit" aria-label="Edit" onClick={() => setOpen({ section: s.id, index: i })}><Pencil /></button>
              <button title="Move up" aria-label="Move up" disabled={i === 0} onClick={() => change((p) => { const q = sectionIn(p, s.id).questions; [q[i - 1], q[i]] = [q[i], q[i - 1]]; })}><ArrowUp /></button>
              <button title="Move down" aria-label="Move down" disabled={i === s.questions.length - 1} onClick={() => change((p) => { const q = sectionIn(p, s.id).questions; [q[i + 1], q[i]] = [q[i], q[i + 1]]; })}><ArrowDown /></button>
              <button title="Save to question bank" aria-label="Save to question bank" onClick={() => toBank([{ q: s.questions[i], marks: s.marks }])}><BookmarkPlus /></button>
              <button title="Remove" aria-label="Remove" onClick={() => remove(s.id, i)}><Trash2 /></button></div>}
            after={(s) => !writing && s.questions.length < s.count && <div className="slot"><span>{s.count - s.questions.length} more to write</span><div className="row">
              <button className="btn small" onClick={() => setOpen({ section: s.id, index: s.questions.length })}><Plus /> Write one</button>
              <button className="btn small" onClick={() => setBankFor(s.id)}><Library /> From bank</button>
              {(settings.demo || settings.activeProvider) && <button className="btn small" onClick={() => write(s.id)}><Sparkles /> AI writes these</button>}</div></div>} />
        </div>
        <aside className="rail">
          <div className="tabs" role="tablist">{([["write", "Write"], ["check", "Check"], ["details", "Details"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
          {tab === "write" && <WritePanel paper={paper} written={written} needed={needed} busy={!!writing} write={() => write()} flush={flush} fill={(reply) => { const r = fillPaper(paper, parseReply(reply, paper.sections)); if (r.added) change((p) => { p.sections = r.paper.sections; }); return r.added; }} saveAll={() => toBank(paper.sections.flatMap((s) => s.questions.map((q) => ({ q, marks: s.marks }))))} />}
          {tab === "check" && <CheckPanel paper={paper} status={status} />}
          {tab === "details" && <fieldset className="plain" disabled={!!writing}><DetailsForm key={id} paper={paper} set={(c) => change((p) => Object.assign(p, c))} /><details><summary>Marks pattern</summary><PatternEditor sections={paper.sections} make={newSection} onChange={(sections) => change((p) => { p.sections = sections; })} /></details>
            <button className="btn" onClick={async () => { const name = prompt("Name for this format", paper.formatName); if (!name) return; try { await api.addFormat({ id: "", name, level: paper.level, description: `${paper.sections.length} sections`, duration: paper.duration, instructions: paper.instructions, showCO: paper.showCO, showBloom: paper.showBloom, builtin: false, sections: paper.sections.map(({ id: _i, questions: _q, ...s }) => s) }); toast.success("Saved. You will see it under New paper."); } catch (e) { say(e); } }}><BookmarkPlus /> Save pattern as my format</button></fieldset>}
        </aside>
      </div>
      {open && <QuestionDialog paper={paper} section={sectionIn(paper, open.section)} question={sectionIn(paper, open.section).questions[open.index] ?? null} beforeAi={flush} onClose={() => setOpen(undefined)} onSave={(q) => { change((p) => { sectionIn(p, open.section).questions[open.index] = q; }); setOpen(undefined); }} />}
      {bankFor && <BankPicker section={sectionIn(paper, bankFor)} subject={paper.subject} onClose={() => setBankFor(undefined)} onPick={(q) => change((p) => { const s = sectionIn(p, bankFor), last = s.questions.at(-1); if (s.choice && last && !last.alt) last.alt = fromBank(q); else s.questions.push({ ...fromBank(q), alt: null }); })} />}
    </div>
  );
}

function WritePanel({ paper, written, needed, busy, write, flush, fill, saveAll }: { paper: Paper; written: number; needed: number; busy: boolean; write: () => void; flush: () => Promise<void>; fill: (reply: string) => number; saveAll: () => void }) {
  const { settings } = useSettings();
  const [reply, setReply] = useState("");
  const provider = findProvider(settings.activeProvider), done = written >= needed;
  const noTopics = !paper.syllabus.trim() && !paper.materialIds.length;
  return (
    <div className="ways">
      <div className="count"><span><b>{written} of {needed}</b> questions written</span><div className="meter"><i style={{ width: `${(Math.min(written, needed) / needed) * 100}%` }} /></div></div>
      {done ? <div className="way"><h3>All questions are in</h3><p>Read each one, open the Check tab, then print or download.</p><button className="btn" onClick={saveAll}><BookmarkPlus /> Save all to question bank</button></div> : <>
        {noTopics && <p className="tip">Add topics or notes under <b>Details</b> first, so the questions match what you taught.</p>}
        <div className="way"><h3><Sparkles /> {settings.demo ? "Write with AI (demo)" : provider ? `Write with ${provider.name}` : "Write with an AI key"}</h3>
          {settings.demo ? <p>The demo fills in ready-made questions. In the real app, your AI writes them from your notes.</p> : <p>{provider ? "Fills the empty places. What you already have stays." : "Use a key from Claude, OpenAI, Gemini and others, or a free offline model."}</p>}
          {settings.demo || provider ? <button className="btn primary" disabled={busy} onClick={write}>{busy ? "Writing…" : "Write the questions"}</button> : <Link className="btn primary" to="/settings">Set up AI</Link>}</div>
        <div className="way"><h3><MessageSquareText /> Use the ChatGPT or Claude website</h3><p>No key needed. Works with a free account.</p>
          <ol><li><button className="btn small" disabled={busy} onClick={async () => { try { await flush(); await copy(await api.prompt(paper.id), "Copied. Paste it into ChatGPT, Claude or Gemini."); } catch (e) { say(e); } }}>Copy the request</button></li>
            <li>Paste it in the chat and wait for the answer.</li>
            <li>Copy the whole answer and paste it here:<textarea rows={3} aria-label="The AI's answer" value={reply} disabled={busy} onChange={(e) => setReply(e.target.value)} placeholder='{"sections": ...' /><button className="btn small" disabled={!reply.trim() || busy} onClick={() => { try { const n = fill(reply); toast.success(`${n} question${n === 1 ? "" : "s"} added`); setReply(""); } catch (e) { say(e); } }}>Add the questions</button></li></ol></div>
        <div className="way"><h3><Plug /> From Claude, with MCP</h3><p>Once connected, ask Claude and watch the paper fill up here. {settings.demo ? "Needs the installed app." : <Link to="/settings#mcp">How to connect</Link>}</p>
          <button className="btn small" onClick={() => copy(`Use the QP Generator tools to write the questions for paper ${paper.id}. Read its details and materials first, then check the paper when you finish.`)}>Copy what to ask</button></div>
      </>}
    </div>
  );
}

function CheckPanel({ paper, status }: { paper: Paper; status: Status }) {
  const [check, setCheck] = useState<Check>();
  useEffect(() => { if (status === "saved") api.check(paper.id).then(setCheck, say); }, [paper.id, paper.rev, status]);
  if (!check) return <Loading />;
  const bars = (title: string, data: Record<string, number>, name: (k: string) => string) => {
    const rows = Object.entries(data).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })), all = rows.reduce((n, [, v]) => n + v, 0);
    return rows.length > 0 && <div className="bars"><h3>{title}</h3>{rows.map(([k, v]) => <div key={k}><span>{name(k)}</span><i><b style={{ width: `${(v / all) * 100}%` }} /></i><span>{Math.round((v / all) * 100)}%</span></div>)}</div>;
  };
  return <div className="check">
    {check.issues.length === 0 ? <p className="good">No gaps found.</p> : <ul>{check.issues.map((i, n) => <li key={n} className={i.level}>{i.text}</li>)}</ul>}
    {bars("Marks by Bloom's level", check.byBloom, (k) => `${k} ${BLOOM[k as keyof typeof BLOOM] ?? ""}`)}
    {bars("Marks by course outcome", check.byCO, (k) => k)}
    <p className="tip">This finds gaps and repeats. It cannot tell whether an answer is right, so please read every question and answer yourself.</p>
  </div>;
}

function BankPicker({ section, subject, onPick, onClose }: { section: Section; subject: string; onPick: (q: BankQuestion) => void; onClose: () => void }) {
  const { data = [], error } = useLoad(() => api.bank(), []);
  const [find, setFind] = useState("");
  const full = section.questions.length >= section.count && (!section.choice || !!section.questions.at(-1)?.alt);
  const used = new Set(section.questions.flatMap((q) => [q.text, q.alt?.text]));
  const list = data.filter((q) => !used.has(q.text) && `${q.text} ${q.subject} ${q.topic}`.toLowerCase().includes(find.toLowerCase())).sort((a, b) => Number(b.subject === subject) - Number(a.subject === subject) || Math.abs(a.marks - section.marks) - Math.abs(b.marks - section.marks));
  return <Modal title={`Question bank - ${section.name}`} onClose={onClose} wide><div className="modal-body">
    <input type="search" aria-label="Search the bank" placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)} />
    {error ? <p className="warn">{error}</p> : list.length === 0 && <Empty title="Nothing here yet"><p>Save questions from your papers, and they will be here to use again.</p></Empty>}
    <ul className="bank-list">{list.slice(0, 100).map((q) => <li key={q.id}><div><Rich text={q.text} /><small>{[q.subject, q.topic, `${q.marks} marks`].filter(Boolean).join(" · ")}</small></div><button className="btn small" disabled={full} onClick={() => onPick(q)}><Plus /> Use</button></li>)}</ul>
  </div><footer>{full && <span>This section is full.</span>}<button className="btn primary" onClick={onClose}>Done</button></footer></Modal>;
}
