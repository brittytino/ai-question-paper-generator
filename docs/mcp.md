# Connect Claude, ChatGPT and other apps (MCP)

MCP lets an AI app use QP Generator's tools. Your own Claude or ChatGPT plan does the writing, so no API key is needed. The paper updates on your screen as it is written.

The exact text to paste, with the right paths for your computer, is in the app under **Settings > Connect Claude or ChatGPT**.

## Claude Desktop

Settings > Developer > Edit Config, add the text from the app, and restart Claude Desktop:

```json
{
  "mcpServers": {
    "qp-generator": {
      "command": "node",
      "args": ["/full/path/to/ai-question-paper-generator/dist-server/stdio.js"]
    }
  }
}
```

Start QP Generator at least once first, because the first start builds this file.

## Claude Code

```bash
claude mcp add qp-generator -- node /full/path/to/ai-question-paper-generator/dist-server/stdio.js
```

## ChatGPT and other apps that connect by address

These run on the internet and cannot see your computer, so the app needs a public https address: a tunnel, or your own server ([hosting.md](hosting.md)). The connection address is:

```
https://your-address/mcp?key=YOUR_MCP_KEY
```

Apps that can send a header should use `https://your-address/mcp` with `Authorization: Bearer YOUR_MCP_KEY` instead, because addresses can end up in logs.

- ChatGPT needs developer mode to add your own connector, and not every plan has it.
- Anyone with the key can read and change your papers. To get a new key, delete the `mcpToken` line in `settings.json` and restart.
- With a tunnel and no `APP_PASSWORD`, only `/mcp` answers from outside. Do not make the tunnel rewrite the Host header.

## Tools

| Tool | What it does |
| --- | --- |
| `list_formats` | Paper patterns, built-in and your own |
| `list_papers`, `get_paper` | Read saved papers |
| `create_paper` | Start a paper from a format |
| `write_questions` | Add questions to a section. Never overwrites |
| `replace_question` | Change one question by its printed number |
| `check_paper` | Gaps, repeats, CO and Bloom's coverage |
| `export_paper` | Save Word files, with answer key and sets |
| `list_materials`, `read_material` | Your syllabus, notes and past papers |
| `search_question_bank`, `save_to_question_bank` | Reuse questions |

There is no tool that deletes a paper.
