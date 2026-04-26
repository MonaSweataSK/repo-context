<div align="center">

# 📦 repo-context

**Turn any codebase into structured, AI-ready context — in one command.**

[![npm version](https://img.shields.io/npm/v/repo-context.svg?style=flat-square&color=cb3837)](https://www.npmjs.com/package/repo-context)
[![license](https://img.shields.io/npm/l/repo-context.svg?style=flat-square&color=blue)](https://github.com/monasweata99/repo-context/blob/main/LICENSE)
[![node](https://img.shields.io/node/v/repo-context.svg?style=flat-square&color=339933)](https://nodejs.org)

</div>

---

Stop copying files one by one into ChatGPT. Stop losing context between prompts. Stop wasting tokens on `node_modules`.

`repo-context` scans your project, respects your `.gitignore`, and produces a single structured file that any LLM can consume. With smart ordering, token estimation, and chunking built in.

```bash
npx repo-context
```

That's it. Your entire codebase is now in `repo-context.txt`.

---

## ⚡ Quick Start

```bash
# Scan current directory → repo-context.txt
npx repo-context

# Scan a specific project
npx repo-context ./my-app

# Markdown output with AI prompt wrapping
npx repo-context --format md --ai

# Only TypeScript files, review mode
npx repo-context --ext ts,tsx --ai --mode review

# Preview what will be included (no files written)
npx repo-context --dry-run
```

---

## 🎯 Why This Exists

You're working with an LLM. You need it to understand your codebase. So you:

1. Copy `package.json` ✅
2. Copy `src/index.ts` ✅
3. Forget `utils.ts` ❌
4. Paste `node_modules/lodash/index.js` by accident ❌
5. Hit the token limit ❌
6. LLM hallucinates because it has no project structure ❌

**repo-context fixes all of this in one command.**

| Problem | Solution |
|---|---|
| Manual file copying | Automatic recursive scan |
| Including junk files | `.gitignore` awareness + smart filters |
| No project structure | File tree injected at the top |
| Random file order | Smart ordering (entry points first) |
| Token limit exceeded | Chunking + token estimation |
| Generic AI prompts | Mode-aware AI wrapping |

---

## 📖 Usage

```
Usage: repo-context [options] [path]

Scan a codebase and convert it into a structured, AI-ready context file

Arguments:
  path                      path to project directory (default: ".")

Options:
  -V, --version             output the version number
  -e, --ext <extensions>    file extensions to include (e.g. js,ts,md)
  -i, --ignore <paths>      paths/globs to ignore (merged with .gitignore)
  -f, --format <format>     output format: txt, md, json, jsonl (default: "txt")
  -o, --output <filename>   output filename (e.g. context.md)
  --max-file-size <size>    skip files larger than this (e.g. 500kb, 2mb)
  --max-total-size <size>   stop if total exceeds limit (e.g. 10mb)
  -c, --chunk-size <size>   split output into chunks (e.g. 50kb, 1mb)
  -a, --ai                  wrap output with AI system prompt
  -m, --mode <mode>         AI mode: default, debug, review, explain
  --include-hidden          include .env, *.log, *.lock files
  --dry-run                 preview without writing files
  -h, --help                display help
```

---

## 🧩 Output Formats

### Plain Text (default)

```bash
npx repo-context --format txt
```

```
Project Structure:
repo-context/
├─ src/
  ├─ index.ts
  └─ utils.ts
└─ package.json

===== FILE: package.json =====
{ "name": "my-app", ... }

===== FILE: src/index.ts =====
import { helper } from './utils';
...
```

### Markdown

```bash
npx repo-context --format md
```

Produces fenced code blocks with proper language syntax highlighting:

````
## package.json
```json
{ "name": "my-app", ... }
```

## src/index.ts
```typescript
import { helper } from './utils';
...
```
````

### JSON (structured envelope)

```bash
npx repo-context --format json
```

```json
{
  "meta": {
    "generatedBy": "repo-context",
    "totalFiles": 12,
    "totalSize": "48.2 KB",
    "totalTokens": "~12050",
    "languages": { "typescript": 8, "json": 3, "markdown": 1 },
    "entryPoints": ["src/index.ts"],
    "tree": "my-app/\n├─ src/\n..."
  },
  "files": [
    { "path": "src/index.ts", "tokens": 420, "content": "..." }
  ]
}
```

### JSONL (streamable)

```bash
npx repo-context --format jsonl
```

One JSON object per line. First line is metadata, rest are files:

```
{"_type":"meta","totalFiles":12,"tree":"...","languages":{...}}
{"_type":"file","path":"src/index.ts","tokens":420,"content":"..."}
{"_type":"file","path":"src/utils.ts","tokens":180,"content":"..."}
```

Perfect for streaming into pipelines or processing line-by-line.

---

## 🤖 AI Mode

The killer feature. Wrap your output with a structured AI system prompt:

```bash
npx repo-context --ai --mode review
```

This prepends a header to your output:

```
====== SYSTEM INSTRUCTIONS ======
You are an expert software engineer acting as an AI assistant.

--- Context Metadata ---
- Total Files Processed: 24
- Total Estimated Tokens: ~18,200
- Total Size: 72.4 KB
- Languages Used:
  * typescript (65%)
  * json (20%)
  * markdown (15%)

--- Task & Mode (review) ---
Focus on code quality, architecture, best practices, and performance
improvements. Look for DRY/SOLID violations.

CRITICAL INSTRUCTION: Always focus on understanding the ENTRY POINTS first.
=================================
```

### Available Modes

| Mode | Focus |
|---|---|
| `default` | Architecture overview + improvement suggestions |
| `debug` | Bugs, edge cases, error handling, vulnerabilities |
| `review` | Code quality, DRY/SOLID, best practices |
| `explain` | Teaching — break down how the app works |

### With Chunking

When `--ai` + `--chunk-size` are both used, **each chunk** gets the AI header, and chunk 1 includes a paste instruction:

```
[NOTE: This codebase is split into 3 parts. Paste all parts in order before asking questions.]
```

---

## 🔪 Chunking

Large repos will exceed LLM context windows. Chunking splits the output:

```bash
npx repo-context --chunk-size 50kb --format md
```

Produces:

```
repo-context.1.md   (50 KB)
repo-context.2.md   (50 KB)
repo-context.3.md   (12 KB)
```

Clean numbered filenames. Paste them in order.

---

## 🧠 Smart Features

### .gitignore Awareness

Automatically reads your `.gitignore` and skips those files. No configuration needed. Your `dist/`, `build/`, `coverage/` directories are already excluded.

### Intelligent File Ordering

Files aren't dumped randomly. They're ordered for maximum LLM comprehension:

1. **`package.json`** — project identity
2. **Entry points** — detected from `main`, `module`, `exports`, `bin`
3. **`src/` directory** — core application code
4. **Config files** — `*.config.js`, `*.config.ts`
5. **Everything else**

### Token Estimation

Every output includes token counts (1 token ≈ 4 characters):

- Per-file tokens in `--dry-run` and JSON/JSONL output
- Total tokens in the summary footer

### Entry Point Detection

Reads `package.json` and looks for:

- `main`, `module`, `exports`, `bin` fields
- Fallback heuristics: `index.js`, `src/index.ts`, `app.js`, etc.

Detected entry points are displayed in the output and in `--dry-run`.

### Binary File Detection

Automatically skips binary files using NUL-byte detection and non-ASCII ratio analysis. No false positives on UTF-8 text files.

### Noise Filtering

These are **always** ignored by default (use `--include-hidden` to override):

- `*.log`, `*.lock`
- `.env`, `.env.*`
- `.DS_Store`, `thumbs.db`
- `.git`, `node_modules`

---

## 🔍 Dry Run

Preview exactly what will be included before generating anything:

```bash
npx repo-context --dry-run --ext ts,tsx
```

```
--- DRY RUN SUMMARY ---
Files to include: 24
Files skipped: 8
Total Size: 72.4 KB
Total Estimated Tokens: ~18,200
Estimated chunks: 1

Detected Entry Points:
  → src/index.ts

Included Files:
  - package.json (1.2 KB, ~300 tokens)
  - src/index.ts (2.4 KB, ~600 tokens)
  - src/utils.ts (1.1 KB, ~275 tokens)
  ...
```

---

## 📁 Real-World Examples

### Feed your entire project to ChatGPT

```bash
npx repo-context --format md --ai --mode explain -o context.md
```

Then paste `context.md` into ChatGPT and ask: *"Explain how this app works."*

### Code review with Claude

```bash
npx repo-context --ext ts,tsx --ai --mode review --max-file-size 100kb
```

### Debug a specific part of your app

```bash
npx repo-context ./src/api --format md --ai --mode debug
```

### Export for documentation

```bash
npx repo-context --format json -o codebase.json
```

### Large monorepo with chunking

```bash
npx repo-context --format md --ai --chunk-size 100kb --max-file-size 50kb
```

---

## 🏗️ Architecture

```
repo-context/
├─ bin/
│  └─ cli.js          # CLI entry point (commander)
├─ src/
│  ├─ walker.js        # Directory traversal + .gitignore + entry detection
│  ├─ sorter.js        # Intelligent file ordering
│  ├─ formatter.js     # Output formatting + chunking
│  ├─ ai.js            # AI prompt generation
│  └─ utils.js         # Token estimation, binary detection, size parsing
├─ package.json
└─ README.md
```

**Dependencies:** Only 2 runtime deps — `commander` and `ignore`. Everything else uses Node.js built-ins.

---

## 🚀 Install Globally (Optional)

```bash
npm install -g repo-context
```

Then use anywhere:

```bash
repo-context ~/projects/my-app --format md --ai
```

Or just use `npx` — no install required:

```bash
npx repo-context
```

---

## 📦 Publishing to npm

If you've forked or cloned this:

```bash
# 1. Login to npm
npm login

# 2. Make sure the name is available
npm view repo-context

# 3. Publish
npm publish

# 4. Verify
npx repo-context --version
```

To publish updates:

```bash
# Bump version
npm version patch   # or minor / major

# Publish
npm publish
```

---

## 🤝 Contributing

PRs welcome. Keep it simple:

1. Fork the repo
2. Create a feature branch
3. Make your changes
4. Test with `node bin/cli.js --dry-run`
5. Submit a PR

---

## 📄 License

MIT © [monasweata99](https://www.npmjs.com/~monasweata99)
