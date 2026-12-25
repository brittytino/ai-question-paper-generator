import { Check, Copy, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";
import { PROVIDERS, findProvider } from "../../shared/providers.ts";
import type { Profile } from "../../shared/types.ts";
import { Field, Page } from "../components/ui.tsx";
import { api, copy, say, useSettings } from "../lib/app.tsx";

export function Settings() {
  const { settings } = useSettings();
  const { hash } = useLocation();
  useEffect(() => { if (hash) document.querySelector(hash)?.scrollIntoView(); }, [hash]);
  return <Page title="Settings"><ProfileCard /><AiCard /><McpCard />
    <section className="panel"><h2>Your data</h2>{settings.demo ? <p>The demo keeps everything in this browser. Clear this site's data to start again.</p> : <><p>Everything is in this folder on the computer that runs the app. Copy it to make a backup.</p><Snippet text={settings.dataDir} /></>}</section></Page>;
}

const Snippet = ({ text }: { text: string }) => <div className="snippet"><pre>{text}</pre><button className="icon" aria-label="Copy" onClick={() => copy(text)}><Copy /></button></div>;

async function readLogo(file: File): Promise<Profile["logo"]> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 480 / Math.max(img.width, img.height));
  const c = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(img.width * scale)), height: Math.max(1, Math.round(img.height * scale)) });
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return { data: c.toDataURL("image/png"), width: c.width, height: c.height };
}

function ProfileCard() {
  const { settings, setSettings } = useSettings();
  const [p, setP] = useState(settings.profile);
  const set = (c: Partial<Profile>) => setP({ ...p, ...c });
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); api.saveProfile(p).then((s) => { setSettings(s); toast.success("Saved"); }, say); }}>
      <h2>Your institution</h2><p>Printed at the top of every new paper.</p>
      <div className="grid2"><Field label="School or college"><input value={p.institution} onChange={(e) => set({ institution: e.target.value })} /></Field><Field label="Department"><input value={p.department} onChange={(e) => set({ department: e.target.value })} /></Field>
        <Field label="Usual paper language"><input value={p.language} onChange={(e) => set({ language: e.target.value })} /></Field>
        <div className="field"><span>Logo</span><div className="row">{p.logo && <img className="logo" src={p.logo.data} alt="Your logo" />}<label className="btn small">Choose picture<input type="file" accept="image/*" className="hidden-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) readLogo(f).then((logo) => set({ logo }), () => toast.error("That picture could not be opened.")); }} /></label>{p.logo && <button type="button" className="btn small" onClick={() => set({ logo: null })}>Remove</button>}</div></div></div>
      <div className="form-end"><button className="btn primary">Save</button></div>
    </form>
  );
}

function AiCard() {
  const { settings, setSettings } = useSettings();
  const [id, setId] = useState(findProvider(settings.activeProvider)?.id ?? "anthropic");
  const p = findProvider(id)!, saved = settings.providers[id];
  const [key, setKey] = useState(""), [url, setUrl] = useState(saved?.baseUrl ?? ""), [model, setModel] = useState(saved?.model ?? ""), [models, setModels] = useState<string[]>(), [busy, setBusy] = useState(false);
  const pickProvider = (next: string) => { setId(next); setKey(""); setUrl(settings.providers[next]?.baseUrl ?? ""); setModel(settings.providers[next]?.model ?? ""); setModels(undefined); };
  const active = settings.activeProvider === id;

  async function connect() {
    setBusy(true);
    try {
      setSettings(await api.saveProvider(id, { ...(key.trim() && { apiKey: key }), baseUrl: url }));
      setKey("");
      const list = await api.models(id);
      setModels(list);
      if (list.length) toast.success("Connected. Now choose a model."); else toast.warning("Connected, but no models were listed. Type the model name.");
    } catch (e) { say(e); } finally { setBusy(false); }
  }
  async function use() { try { setSettings(await api.saveProvider(id, { model, active: true })); toast.success(`Papers will be written with ${p.name}`); } catch (e) { say(e); } }

  if (settings.demo) return <section className="panel"><h2>AI that writes the questions</h2><p>In the installed app you connect your own AI here: {PROVIDERS.filter((x) => x.id !== "custom").map((x) => x.name.replace(/ \(.*/, "")).join(", ")}, or any OpenAI-compatible service. The key stays on your computer.</p></section>;
  return (
    <section className="panel" id="ai">
      <h2>AI that writes the questions</h2>
      <p>Use your own key. It is saved only on the computer that runs this app, and sent only to the service you choose. Your topics and ticked materials are sent there too.</p>
      <Field label="Service"><select value={id} onChange={(e) => pickProvider(e.target.value)}>{PROVIDERS.map((x) => <option key={x.id} value={x.id}>{x.name}{settings.activeProvider === x.id ? " - in use" : ""}</option>)}</select></Field>
      {p.note && <p className="tip">{p.note}</p>}
      <form onSubmit={(e) => { e.preventDefault(); void connect(); }}>
        <div className="grid2">
          {(p.needsKey || id === "custom") && <Field label="API key" hint={saved?.hasKey ? `A key is saved ${saved.keyHint}. Leave empty to keep it.` : undefined}><input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} placeholder={saved?.hasKey ? "••••••••" : "Paste your key"} /></Field>}
          {(!p.needsKey || url) && <Field label="Address"><input value={url} onChange={(e) => setUrl(e.target.value)} placeholder={p.baseUrl || "https://.../v1"} /></Field>}
        </div>
        <div className="row"><button className="btn primary" disabled={busy || (p.needsKey && !saved?.hasKey && !key.trim())}>{busy ? "Connecting…" : "Connect and list models"}</button>{p.keyUrl && <a className="btn" href={p.keyUrl} target="_blank" rel="noreferrer">{p.needsKey ? "Get a key" : "Get the app"} <ExternalLink /></a>}
          {saved?.hasKey && <button type="button" className="btn" onClick={() => api.saveProvider(id, { apiKey: "" }).then((s) => { setSettings(s); toast.success("Key removed"); }, say)}>Remove key</button>}</div>
      </form>
      {(models || saved?.model) && <div className="model"><Field label="Model" hint="Larger models write better questions. Smaller ones cost less."><input list="models" value={model} onChange={(e) => setModel(e.target.value)} placeholder="Choose or type a model" /></Field><datalist id="models">{models?.map((m) => <option key={m} value={m} />)}</datalist>
        <button className="btn primary" disabled={!model.trim()} onClick={use}>{active && model === saved?.model ? <><Check /> In use</> : "Use this model"}</button></div>}
    </section>
  );
}

function McpCard() {
  const { settings: { mcp, demo } } = useSettings();
  const [show, setShow] = useState(false);
  const config = JSON.stringify({ mcpServers: { "qp-generator": { command: mcp.command, args: mcp.args, ...(Object.keys(mcp.env).length && { env: mcp.env }) } } }, null, 2);
  const quote = (s: string) => (/^[\w./:@=-]+$/.test(s) ? s : `"${s}"`);
  const cli = ["claude mcp add qp-generator", ...Object.entries(mcp.env).map(([k, v]) => `-e ${quote(`${k}=${v}`)}`), "--", ...[mcp.command, ...mcp.args].map(quote)].join(" ");
  const address = `${location.origin}/mcp`;
  return (
    <section className="panel" id="mcp">
      <h2>Connect Claude or ChatGPT (MCP)</h2>
      <p>MCP lets the AI app you already use work with your papers directly. No API key is needed. You ask in the chat, and the paper fills up here.</p>
      {demo && <p className="tip">This needs the installed app. The commands below are examples.</p>}
      <details open><summary>Claude Desktop</summary><p>In Claude Desktop, open Settings, then Developer, then Edit Config. Add this and restart Claude:</p><Snippet text={config} /></details>
      <details><summary>Claude Code</summary><p>Run this once in a terminal:</p><Snippet text={cli} /></details>
      <details><summary>ChatGPT and other apps that need a web address</summary>
        <p>These connect over the internet, so this app must be reachable at an https address, through a tunnel or on your own server. The address of the connection is <code>/mcp</code> plus this secret key:</p>
        {demo ? <p>Shown in the installed app.</p> : show ? <Snippet text={`${address}?key=${mcp.token}`} /> : <button className="btn small" onClick={() => setShow(true)}>Show the address with its key</button>}
        <p>Replace the first part with your https address. Anyone who has the full address can read and change your papers, so keep it private. ChatGPT needs developer mode to add your own connector, which some plans do not have. If yours does not, use copy and paste on the paper's page.</p></details>
      <p>Then ask, for example: <i>"Make a CA test for DBMS, units 1 and 2, using my notes in QP Generator."</i></p>
    </section>
  );
}
