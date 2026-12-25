export type Provider = {
  id: string;
  name: string;
  /** "anthropic" uses the official SDK; everything else speaks the OpenAI chat format. */
  kind: "anthropic" | "openai";
  baseUrl: string;
  needsKey: boolean;
  keyUrl: string;
  note: string;
};

export const PROVIDERS: Provider[] = [
  { id: "anthropic", name: "Claude (Anthropic)", kind: "anthropic", baseUrl: "https://api.anthropic.com", needsKey: true, keyUrl: "https://platform.claude.com/settings/keys", note: "An API key is separate from a Claude.ai plan. If you only have a plan, connect Claude with MCP instead." },
  { id: "openai", name: "OpenAI (ChatGPT models)", kind: "openai", baseUrl: "https://api.openai.com/v1", needsKey: true, keyUrl: "https://platform.openai.com/api-keys", note: "An API key is separate from a ChatGPT plan. If you only have a plan, use copy and paste." },
  { id: "gemini", name: "Google Gemini", kind: "openai", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", needsKey: true, keyUrl: "https://aistudio.google.com/apikey", note: "Keys come from Google AI Studio." },
  { id: "openrouter", name: "OpenRouter (many models)", kind: "openai", baseUrl: "https://openrouter.ai/api/v1", needsKey: true, keyUrl: "https://openrouter.ai/keys", note: "One key for models from many companies." },
  { id: "groq", name: "Groq", kind: "openai", baseUrl: "https://api.groq.com/openai/v1", needsKey: true, keyUrl: "https://console.groq.com/keys", note: "Runs open models." },
  { id: "mistral", name: "Mistral", kind: "openai", baseUrl: "https://api.mistral.ai/v1", needsKey: true, keyUrl: "https://console.mistral.ai/api-keys", note: "" },
  { id: "deepseek", name: "DeepSeek", kind: "openai", baseUrl: "https://api.deepseek.com", needsKey: true, keyUrl: "https://platform.deepseek.com/api_keys", note: "" },
  { id: "ollama", name: "Ollama (offline, on this computer)", kind: "openai", baseUrl: "http://localhost:11434/v1", needsKey: false, keyUrl: "https://ollama.com/download", note: "No key and no internet needed. Ollama's default context is short, so long materials can be cut off: raise OLLAMA_CONTEXT_LENGTH." },
  { id: "lmstudio", name: "LM Studio (offline, on this computer)", kind: "openai", baseUrl: "http://localhost:1234/v1", needsKey: false, keyUrl: "https://lmstudio.ai", note: "Start the local server inside LM Studio first." },
  { id: "custom", name: "Other (OpenAI-compatible)", kind: "openai", baseUrl: "", needsKey: false, keyUrl: "", note: "Any service that offers an OpenAI-compatible address." },
];
export const findProvider = (id: string) => PROVIDERS.find((p) => p.id === id);
