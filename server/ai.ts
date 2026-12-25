import Anthropic from "@anthropic-ai/sdk";
import { findProvider } from "../shared/providers.ts";
import { settings } from "./store.ts";

/** An error whose message is written for the teacher. */
export class UserError extends Error {}

export type Image = { mime: string; base64: string };
type Ask = { system: string; prompt: string; image?: Image; signal?: AbortSignal; onProgress?: (chars: number) => void };

function connection(id?: string) {
  const s = settings.get();
  const provider = findProvider(id ?? s.activeProvider);
  if (!provider) throw new UserError("No AI is set up yet. Add one in Settings, or use copy and paste.");
  const saved = s.providers[provider.id] ?? { apiKey: "", baseUrl: "", model: "" };
  const baseUrl = (saved.baseUrl || provider.baseUrl).replace(/\/+$/, "");
  if (provider.needsKey && !saved.apiKey) throw new UserError(`Add your ${provider.name} key in Settings first.`);
  if (!/^https?:\/\//.test(baseUrl)) throw new UserError("Enter the service address in Settings. It starts with http:// or https://");
  return { provider, baseUrl, apiKey: saved.apiKey, model: saved.model };
}
type Connection = ReturnType<typeof connection>;

const claude = (c: Connection) => new Anthropic({ apiKey: c.apiKey, baseURL: c.baseUrl });

function explain(c: Connection, status: number | undefined, detail: string): UserError {
  const name = c.provider.name;
  const said = detail ? ` It said: ${detail.slice(0, 300)}` : "";
  if (status === 401 || status === 403) return new UserError(`${name} did not accept the key. Check it in Settings.${said}`);
  if (status === 404) return new UserError(`${name} does not know the model "${c.model}". Choose another in Settings.${said}`);
  if (status === 429) return new UserError(`${name} says you have reached a limit, or the account has no credit. Wait a little or check your account.${said}`);
  if (status && status >= 500) return new UserError(`${name} is having trouble right now. Try again in a minute.${said}`);
  if (status) return new UserError(`${name} refused the request (${status}).${said}`);
  return new UserError(c.provider.needsKey ? `Could not reach ${name}. Check your internet connection.` : `Could not reach ${name} at ${c.baseUrl}. Is it running?`);
}

async function failed(c: Connection, res: Response) {
  const body = await res.text();
  let detail = body;
  try { const j = JSON.parse(body); const e = Array.isArray(j) ? j[0]?.error : j.error; detail = typeof e === "string" ? e : e?.message ?? body; } catch { /* not JSON */ }
  return explain(c, res.status, detail);
}

async function call(c: Connection, path: string, init: RequestInit = {}) {
  let res: Response;
  try {
    res = await fetch(c.baseUrl + path, { ...init, headers: { "content-type": "application/json", ...(c.apiKey && { authorization: `Bearer ${c.apiKey}` }) } });
  } catch (e) {
    if (init.signal?.aborted) throw e;
    throw explain(c, undefined, "");
  }
  if (!res.ok) throw await failed(c, res);
  return res;
}

export async function listModels(id: string): Promise<string[]> {
  const c = connection(id);
  if (c.provider.kind === "anthropic") {
    try {
      const out: string[] = [];
      for await (const m of claude(c).models.list()) out.push(m.id);
      return out;
    } catch (e) { throw fromSdk(c, e); }
  }
  const body = (await (await call(c, "/models", { signal: AbortSignal.timeout(20_000) })).json()) as { data?: { id: string }[] };
  return (body.data ?? []).map((m) => m.id.replace(/^models\//, "")).sort();
}

function fromSdk(c: Connection, e: unknown) {
  if (e instanceof Anthropic.APIUserAbortError) return e;
  if (e instanceof Anthropic.APIConnectionError) return explain(c, undefined, "");
  if (e instanceof Anthropic.APIError) return explain(c, e.status, (e.error as { error?: { message?: string } })?.error?.message ?? e.message);
  return e;
}

/** One question in, one text answer out. Streams, so slow local models do not hit a timeout. */
export async function ask({ system, prompt, image, signal, onProgress }: Ask): Promise<string> {
  const c = connection();
  if (!c.model) throw new UserError(`Choose a ${c.provider.name} model in Settings first.`);

  if (c.provider.kind === "anthropic") {
    try {
      const stream = claude(c).messages.stream({
        model: c.model,
        max_tokens: 32_000,
        system,
        messages: [{ role: "user", content: [
          ...(image ? [{ type: "image" as const, source: { type: "base64" as const, media_type: image.mime as "image/png", data: image.base64 } }] : []),
          { type: "text" as const, text: prompt },
        ] }],
      }, { signal });
      let chars = 0;
      stream.on("text", (t) => onProgress?.((chars += t.length)));
      const message = await stream.finalMessage();
      if (message.stop_reason === "refusal") throw new UserError("Claude declined this request. Try rewording the syllabus or notes, or choose another model.");
      if (message.stop_reason === "max_tokens") throw new UserError("The answer was too long and got cut off. Write one section at a time.");
      return message.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    } catch (e) { throw fromSdk(c, e); }
  }

  const res = await call(c, "/chat/completions", {
    method: "POST", signal,
    body: JSON.stringify({
      model: c.model, stream: true,
      messages: [{ role: "system", content: system }, { role: "user", content: image ? [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: `data:${image.mime};base64,${image.base64}` } }] : prompt }],
    }),
  });
  let text = "", pending = "", reason = "";
  const decoder = new TextDecoder();
  const take = (line: string) => {
    if (!line.startsWith("data:") || line.includes("[DONE]")) return;
    const event = JSON.parse(line.slice(5));
    if (event.error) throw explain(c, Number(event.error.code) || 500, event.error.message ?? "");
    text += event.choices?.[0]?.delta?.content ?? "";
    reason = event.choices?.[0]?.finish_reason ?? reason;
  };
  try {
    for await (const chunk of res.body!) {
      pending += decoder.decode(chunk, { stream: true });
      const lines = pending.split(/\r?\n/);
      pending = lines.pop()!;
      lines.forEach(take);
      onProgress?.(text.length);
    }
    if (pending) take(pending);
  } catch (e) {
    if (e instanceof UserError || signal?.aborted) throw e;
    throw new UserError(`${c.provider.name} stopped in the middle of the answer. Please try again.`);
  }
  if (reason === "length") throw new UserError("The answer was too long and got cut off. Write one section at a time, or choose a model with a larger limit.");
  if (!text.trim()) throw new UserError(`${c.provider.name} sent an empty answer. Try again, or choose another model.`);
  return text;
}
