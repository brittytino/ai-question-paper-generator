import "@fontsource/poppins/latin-400.css";
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/dm-serif-display/latin-400.css";
import "katex/dist/katex.min.css";
import "./app.css";
import { BookOpen, FileText, LayoutTemplate, Library, Plus, Settings as Cog } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, HashRouter, Link, NavLink, Outlet, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import type { PublicSettings } from "../shared/types.ts";
import { Empty } from "./components/ui.tsx";
import { ApiError } from "./lib/api.ts";
import { api, loadApi, SettingsProvider } from "./lib/app.tsx";
import { Bank } from "./pages/Bank.tsx";
import { Editor } from "./pages/Editor.tsx";
import { Formats } from "./pages/Formats.tsx";
import { Login } from "./pages/Login.tsx";
import { Materials } from "./pages/Materials.tsx";
import { NewPaper } from "./pages/NewPaper.tsx";
import { Papers } from "./pages/Papers.tsx";
import { Print } from "./pages/Print.tsx";
import { Settings } from "./pages/Settings.tsx";

const NAV = [["/", "Papers", FileText], ["/materials", "Materials", BookOpen], ["/bank", "Question bank", Library], ["/formats", "Formats", LayoutTemplate], ["/settings", "Settings", Cog]] as const;

export const Flower = () => <svg className="flower" viewBox="0 0 64 64" aria-hidden="true">{[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} cx="32" cy="15" rx="9.5" ry="13" transform={`rotate(${a} 32 32)`} />)}<circle cx="32" cy="32" r="6" /></svg>;

function Shell() {
  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById("main")!.focus(); }}>Skip to content</a>
      <aside>
        <Link to="/" className="brand"><Flower /> QP Generator</Link>
        <Link to="/new" className="btn sun"><Plus /> New paper</Link>
        <nav aria-label="Main">{NAV.map(([to, label, Icon]) => <NavLink key={to} to={to} end={to === "/"}><Icon aria-hidden /> <span>{label}</span></NavLink>)}</nav>
        {__DEMO__ && <p className="demo-note"><b>Demo.</b> Nothing leaves this browser, and the AI is replaced by ready-made questions.</p>}
      </aside>
      <main id="main" tabIndex={-1}><Outlet /></main>
    </div>
  );
}

function App() {
  const [settings, setSettings] = useState<PublicSettings>();
  const [problem, setProblem] = useState<"login" | string>("");
  const load = useCallback(() => { api.settings().then((s) => { setSettings(s); setProblem(""); }, (e) => setProblem(e instanceof ApiError && e.login ? "login" : e.message)); }, []);
  useEffect(() => { load(); const out = () => setProblem("login"); window.addEventListener("qp-login", out); return () => window.removeEventListener("qp-login", out); }, [load]);
  if (problem === "login") return <Login onDone={load} />;
  if (!settings) return problem ? <Empty title="The app is not answering"><p>{problem}</p><button className="btn primary" onClick={load}>Try again</button></Empty> : null;
  return (
    <SettingsProvider value={settings} onChange={setSettings}>
      <Routes>
        <Route path="/print/:id" element={<Print />} />
        <Route element={<Shell />}>
          <Route path="/" element={<Papers />} />
          <Route path="/new" element={<NewPaper />} />
          <Route path="/papers/:id" element={<Editor />} />
          <Route path="/materials" element={<Materials />} />
          <Route path="/bank" element={<Bank />} />
          <Route path="/formats" element={<Formats />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Empty title="This page does not exist"><Link className="btn" to="/">Back to papers</Link></Empty>} />
        </Route>
      </Routes>
    </SettingsProvider>
  );
}

await loadApi();
const Router = __DEMO__ ? HashRouter : BrowserRouter;
createRoot(document.getElementById("root")!).render(<Router><App /><Toaster position="bottom-center" richColors closeButton /></Router>);
