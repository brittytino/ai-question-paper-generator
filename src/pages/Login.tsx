import { useState } from "react";
import { Field } from "../components/ui.tsx";
import { api } from "../lib/app.tsx";

export function Login({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState(""), [error, setError] = useState("");
  return (
    <form className="login" onSubmit={(e) => { e.preventDefault(); api.login(password).then(onDone, (x) => setError(x.message)); }}>
      <h1>QP Generator</h1>
      <Field label="Password"><input type="password" autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
      {error && <p className="warn" role="alert">{error}</p>}
      <button className="btn primary">Sign in</button>
    </form>
  );
}
