# QP Generator

A free, open source question paper maker for teachers in schools and colleges. It runs on your own computer, works from your own syllabus and notes, and uses whichever AI you already have.

![A unit test being written in the editor](site/assets/editor.webp)

## What it does

- **Every kind of paper:** tutorials, CA and internal tests, semester exams, quizzes, assignments, lab exams, worksheets, unit tests, annual exams. You can change any pattern and save your own.
- **Your content:** add PDF, Word, PowerPoint, text files or photos of pages. Questions come from those.
- **Answer key with marking points** for every question.
- **Checks:** missing questions and answers, repeats from earlier papers, marks by course outcome and Bloom's level.
- **Print, PDF and Word**, with real Word equations. Sets A to D for the same class.
- **Question bank** to reuse your good questions.

Read every question and answer before you use a paper. AI makes mistakes, and the checks cannot tell whether an answer is right.

## Start

1. Install the LTS version of [Node.js](https://nodejs.org) (20.19 or newer).
2. On this page press **Code**, then **Download ZIP**, and unzip it.
3. Double-click `start.bat` (Windows) or `start.command` (Mac), or run `./start.sh` (Linux).

The first start takes a few minutes. Your browser then opens http://localhost:4310.

If a Mac blocks `start.command`, open Terminal in the folder and run `sh start.sh`.

With Docker: `docker compose up -d`. To share one copy with a department, read [docs/hosting.md](docs/hosting.md) first.

## Three ways to use your AI

| | You need | How |
| --- | --- | --- |
| **Copy and paste** | A free ChatGPT, Claude or Gemini account | Open a paper, copy the request, paste it in the chat, paste the answer back |
| **MCP** | Claude Desktop, Claude Code or another MCP app | Settings shows the text to paste. Then ask: "make a CA test for DBMS units 1 and 2 from my notes" |
| **API key** | A key from Claude, OpenAI, Gemini, OpenRouter, Groq, Mistral or DeepSeek, or Ollama / LM Studio running offline | Settings, then one button writes the paper |

Details and the list of MCP tools: [docs/mcp.md](docs/mcp.md).

## Your data

Papers, materials, the question bank and your keys are plain files in `qp-generator-data` in your home folder. Copy that folder to back it up. `settings.json` in it holds your API keys, so do not share that file.

When an AI writes for you, your topics and the materials you ticked are sent to that AI service. Nothing is sent anywhere else, and there is no tracking.

## For developers

```bash
npm install
npm run dev          # screen on http://localhost:5173, API on :4310, data in ./dev-data
npm run check        # types, tests, build
npm run build:site   # landing page and demo, into dist-site/
```

| Folder | What is in it |
| --- | --- |
| `shared/` | Paper model, formats, prompts, reading AI replies, checks, Word export. Used by server and browser |
| `server/` | Local web server, AI services, file reading, MCP |
| `src/` | The app's screens (React) |
| `site/` | Landing page. One HTML file, no build |

Only the landing page and the browser-only demo are meant for public hosting. `vercel.json` publishes exactly those.

Adding an AI service that speaks the OpenAI format is one line in `shared/providers.ts`. Adding a paper format is one entry in `shared/formats.ts`. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The bundled fonts, Poppins and DM Serif Display, are under the SIL Open Font License.
