# OpenMind Chat

A clean-room, **open-source (MIT)** AI chat UI. It is inspired by the feature set of Typing Mind, but it is an independent implementation with **no license key, no activation server, no telemetry, and no restrictions on advanced features**.

> The upstream `typingmind-upstream/` folder is a read-only reference clone used to study the public feature list. None of its compiled code, assets, or branding are used in this app.

## What it does

- **Multi-provider chat**: OpenAI-compatible APIs, Anthropic Claude, Google Gemini, Ollama / local models, and custom endpoints.
- **Streaming replies** with markdown, GFM tables, code blocks, and image attachments (vision).
- **Bring your own keys**: keys stay in your browser's IndexedDB and are only sent to the endpoint you configure.
- **Offline-first**: chats, prompts, characters, and settings are stored locally.
- **Chat management**: folders, tags, search, pin, rename, fork, clear, delete, Markdown export.
- **Prompt library** with `{{variables}}` interpolation.
- **AI characters** with reusable system prompts and quick-start presets.
- **Documents**: paste text, `.txt/.md/.csv/.json`, and PDF/DOCX text extraction, plus image upload.
- **Voice input** (Web Speech API) and optional completion sound.
- **Tools & plugins**: real function calling with automatic execute → feed-result → answer loop (up to 6 rounds). Built-ins: web search, calculator, current time. User plugins call any HTTP endpoint you configure.
- **AI agents**: create reusable configurations with instructions, knowledge, model override, allowed tools/plugins, and starter prompts.
- **Themes, 3 languages (EN/VI/ZH), font size, hotkeys**, responsive layout.
- **Full backup/restore** via JSON export/import.

## Getting started

```bash
npm install
npm run dev
```

Open the printed URL (usually `http://localhost:5173`).

1. Go to **Settings → Models** and add your endpoint + API key (or keep the built-in Ollama entry for a local model).
2. Pick the model in the composer and start chatting.

## Build & deploy

```bash
npm run build   # outputs dist/
npm run preview
```

`dist/` is a static site — deploy it to GitHub Pages, Cloudflare Pages, Netlify, Vercel, S3, or any web server. Set `base: './'` in `vite.config.ts` (already done) for subpath hosting.

### Local models and CORS

For Ollama, enable CORS:

```powershell
$env:OLLAMA_ORIGINS="*"
ollama serve
```

For other providers that block browser requests, put a small reverse proxy in front and set the model's Base URL to it.

## Tools & plugins

Go to **Tools** in the sidebar.

**Built-in tools** can be toggled individually:
- `web_search` — DuckDuckGo instant answers (no key), or configure Tavily / Brave / a custom endpoint with a key.
- `calculator` — safe expression parser (no `eval`): `+ - * / ^`, parentheses, `sqrt`, `abs`, `round`, `min`, `max`, `pow`.
- `current_time` — local time, ISO time, and timezone.

**Plugins** are model-callable HTTP functions. Define:
- a tool name (letters/numbers/`_`/`-`), a description (so the model knows when to call it),
- `GET` or `POST`, an endpoint URL (use `{param}` for path substitution), headers, and a parameter list with types/required flags.

Use **Test** in the editor to call the endpoint with sample arguments. When a tool is enabled in a chat (or allowed on an agent), the model receives it as a standard function definition. On a tool call, OpenMind executes it locally, appends the result to the conversation, and asks the model to continue — for OpenAI-compatible APIs, Anthropic, Gemini, and Ollama.

## Agents

Go to **Agents** and create one with:
- name/emoji/description, a detailed system prompt, and optional knowledge text,
- an optional model override (otherwise the active model is used),
- a whitelist of built-in tools and plugins,
- starter prompts shown in a new chat with that agent.

An agent chat stores its configuration with the conversation, so its instructions and tool permissions stay consistent even if you switch global settings later.

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Enter` | Send (configurable) |
| `Shift + Enter` | Newline |
| `Ctrl/Cmd + Shift + O` | New chat |
| `Esc` | Close modal |

## Privacy notes

- There is **no account, license check, or network call** to the app author.
- API keys are stored in IndexedDB in the browser. On a shared machine, use a separate browser profile or clear site data.
- Browser-based API calls expose your key to the endpoint you configured. If you need a server-side proxy, point Base URL at your own proxy.

## License

MIT — see [LICENSE](./LICENSE). Use it, modify it, sell it, self-host it. No license key required.
