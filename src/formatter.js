const fs = require('fs');
const path = require('path');
const { formatSize, estimateTokens } = require('./utils');
const { generateAiHeader } = require('./ai');

const EXT_TO_LANG = {
  js: 'javascript',
  jsx: 'javascript',
  ts: 'typescript',
  tsx: 'typescript',
  py: 'python',
  rb: 'ruby',
  java: 'java',
  kt: 'kotlin',
  swift: 'swift',
  cpp: 'cpp',
  c: 'c',
  h: 'c',
  cs: 'csharp',
  go: 'go',
  rs: 'rust',
  php: 'php',
  html: 'html',
  css: 'css',
  scss: 'scss',
  sass: 'sass',
  less: 'less',
  json: 'json',
  yaml: 'yaml',
  yml: 'yaml',
  toml: 'toml',
  md: 'markdown',
  mdx: 'markdown',
  sh: 'bash',
  bash: 'bash',
  zsh: 'bash',
  sql: 'sql',
  xml: 'xml',
  vue: 'vue',
  svelte: 'svelte',
  dockerfile: 'dockerfile',
  makefile: 'makefile',
  graphql: 'graphql',
  gql: 'graphql',
  prisma: 'prisma',
  env: 'dotenv',
  ini: 'ini',
  conf: 'nginx',
  tf: 'hcl',
  lua: 'lua',
  r: 'r',
  dart: 'dart',
  ex: 'elixir',
  exs: 'elixir',
  erl: 'erlang',
  hs: 'haskell',
  scala: 'scala',
  clj: 'clojure'
};

class Formatter {
  constructor(options) {
    this.options = options;
  }

  getLangFromExt(ext) {
    if (!ext) return 'plaintext';
    const cleanExt = ext.replace(/^\./, '').toLowerCase();
    return EXT_TO_LANG[cleanExt] || 'plaintext';
  }

  formatFileBlock(fileObj, content) {
    const format = this.options.format;
    const ext = path.extname(fileObj.relPath);
    const relPath = fileObj.relPath.replace(/\\/g, '/');

    if (format === 'md') {
      const lang = this.getLangFromExt(ext);
      return `\n## ${relPath}\n\`\`\`${lang}\n${content}\n\`\`\`\n`;
    } else if (format === 'json' || format === 'jsonl') {
      // Return raw object; caller handles serialization
      return { path: relPath, content, tokens: fileObj.tokens };
    } else {
      return `\n===== FILE: ${relPath} =====\n${content}\n`;
    }
  }

  process(files, treeStr, skippedCount, entryPoints) {
    if (files.length === 0) {
      console.warn('\n⚠  No valid files found. Check your filters (extensions, size limits, or ignore paths).');
      return;
    }

    let totalSize = 0;
    let totalTokens = 0;
    const languages = {};
    const processedFiles = [];

    // First pass: read contents, estimate tokens, accumulate stats
    // Check max total size BEFORE adding each file
    for (const f of files) {
      // Pre-check: would adding this file breach the limit?
      if (this.options.maxTotalSizeKb && ((totalSize + f.size) / 1024) > this.options.maxTotalSizeKb) {
        skippedCount++;
        continue;
      }

      try {
        const content = fs.readFileSync(f.fullPath, 'utf8');
        const tokens = estimateTokens(content);
        const lang = this.getLangFromExt(path.extname(f.fullPath));

        languages[lang] = (languages[lang] || 0) + 1;
        totalSize += f.size;
        totalTokens += tokens;

        processedFiles.push({ ...f, content, tokens });
      } catch (err) {
        skippedCount++;
      }
    }

    // Build entry point display string
    const entryDisplay = (entryPoints && entryPoints.length > 0)
      ? entryPoints.map(ep => `  → ${ep}`).join('\n')
      : '  (none detected)';

    // Dry run
    if (this.options.dryRun) {
      const maxChunkSize = this.options.chunkSizeKb ? this.options.chunkSizeKb * 1024 : Infinity;
      const roughTotalBytes = processedFiles.reduce((acc, f) => acc + f.size, 0);
      const estimatedChunks = maxChunkSize === Infinity ? 1 : Math.max(1, Math.ceil(roughTotalBytes / maxChunkSize));

      console.log(`\n--- DRY RUN SUMMARY ---`);
      console.log(`Files to include: ${processedFiles.length}`);
      console.log(`Files skipped: ${skippedCount}`);
      console.log(`Total Size: ${formatSize(totalSize)}`);
      console.log(`Total Estimated Tokens: ~${totalTokens.toLocaleString()}`);
      console.log(`Estimated chunks: ${estimatedChunks}`);
      console.log(`\nDetected Entry Points:`);
      console.log(entryDisplay);
      console.log(`\nIncluded Files:`);
      processedFiles.forEach(pf => console.log(`  - ${pf.relPath} (${formatSize(pf.size)}, ~${pf.tokens} tokens)`));
      return;
    }

    // Build output
    const format = this.options.format;
    const isJson = format === 'json';
    const isJsonl = format === 'jsonl';

    // ── JSON format ────────────────────────────────────
    if (isJson) {
      return this.writeJson(processedFiles, treeStr, skippedCount, totalSize, totalTokens, languages, entryPoints);
    }

    // ── JSONL format ───────────────────────────────────
    if (isJsonl) {
      return this.writeJsonl(processedFiles, treeStr, skippedCount, totalSize, totalTokens, languages, entryPoints);
    }

    // ── TXT / MD format ────────────────────────────────
    return this.writeTextual(processedFiles, treeStr, skippedCount, totalSize, totalTokens, languages, entryPoints, entryDisplay);
  }

  // ──────────────────────────────────────────────────────
  // JSON output: single structured envelope per chunk
  // ──────────────────────────────────────────────────────
  writeJson(processedFiles, treeStr, skippedCount, totalSize, totalTokens, languages, entryPoints) {
    const envelope = {
      meta: {
        generatedBy: 'repo-context',
        totalFiles: processedFiles.length,
        totalSize: formatSize(totalSize),
        totalTokens: `~${totalTokens}`,
        languages,
        entryPoints: entryPoints || [],
        tree: treeStr
      },
      files: processedFiles.map(f => ({
        path: f.relPath.replace(/\\/g, '/'),
        tokens: f.tokens,
        content: f.content
      }))
    };

    const output = JSON.stringify(envelope, null, 2);
    const baseOutput = this.options.output || 'repo-context.json';
    fs.writeFileSync(baseOutput, output);
    this.printConsoleFooter(1, processedFiles.length, skippedCount, totalTokens, baseOutput);
  }

  // ──────────────────────────────────────────────────────
  // JSONL output: one JSON object per line, streamable
  // ──────────────────────────────────────────────────────
  writeJsonl(processedFiles, treeStr, skippedCount, totalSize, totalTokens, languages, entryPoints) {
    const lines = [];

    // First line: meta object
    lines.push(JSON.stringify({
      _type: 'meta',
      generatedBy: 'repo-context',
      totalFiles: processedFiles.length,
      totalSize: formatSize(totalSize),
      totalTokens: `~${totalTokens}`,
      languages,
      entryPoints: entryPoints || [],
      tree: treeStr
    }));

    // One line per file
    for (const f of processedFiles) {
      lines.push(JSON.stringify({
        _type: 'file',
        path: f.relPath.replace(/\\/g, '/'),
        tokens: f.tokens,
        content: f.content
      }));
    }

    const output = lines.join('\n') + '\n';
    const baseOutput = this.options.output || 'repo-context.jsonl';
    fs.writeFileSync(baseOutput, output);
    this.printConsoleFooter(1, processedFiles.length, skippedCount, totalTokens, baseOutput);
  }

  // ──────────────────────────────────────────────────────
  // TXT / MD output with chunking support
  // ──────────────────────────────────────────────────────
  writeTextual(processedFiles, treeStr, skippedCount, totalSize, totalTokens, languages, entryPoints, entryDisplay) {
    const maxChunkSize = this.options.chunkSizeKb ? this.options.chunkSizeKb * 1024 : Infinity;
    const chunks = [];
    let currentChunkStr = '';
    let currentChunkSize = 0;

    // Tree + entry points header (goes on first chunk only)
    const treeHeader = `Project Structure:\n${treeStr}\n\nDetected Entry Points:\n${entryDisplay}\n\n`;
    currentChunkStr += treeHeader;
    currentChunkSize += Buffer.byteLength(treeHeader);

    for (const f of processedFiles) {
      const block = this.formatFileBlock(f, f.content);
      const blockSize = Buffer.byteLength(block);

      if (currentChunkSize + blockSize > maxChunkSize && currentChunkSize > 0) {
        chunks.push(currentChunkStr);
        currentChunkStr = '';
        currentChunkSize = 0;
      }

      currentChunkStr += block;
      currentChunkSize += blockSize;
    }

    // Finalize last chunk
    if (currentChunkSize > 0) {
      chunks.push(currentChunkStr);
    }

    // Resolve output filename
    const defaultExt = this.options.format === 'md' ? 'md' : 'txt';
    const baseOutput = this.options.output || `repo-context.${defaultExt}`;
    const parsedPath = path.parse(baseOutput);

    // Footer
    const footer = `\n--- Repo Context Summary ---\nFiles processed: ${processedFiles.length}\nSkipped: ${skippedCount}\nTotal size: ${formatSize(totalSize)}\nTotal tokens: ~${totalTokens.toLocaleString()}\n`;

    const stats = {
      totalFiles: processedFiles.length,
      totalTokens,
      languages,
      totalSizeFormatted: formatSize(totalSize),
      totalChunks: chunks.length
    };

    for (let i = 0; i < chunks.length; i++) {
      let finalStr = chunks[i];

      // Inject AI header
      if (this.options.ai) {
        const header = generateAiHeader({ ...stats, chunkIndex: i + 1 }, this.options.mode);

        // Paste hint on chunk 1 if multiple chunks
        if (chunks.length > 1 && i === 0) {
          finalStr = header +
            `[NOTE: This codebase is split into ${chunks.length} parts. Paste all parts in order before asking questions.]\n\n` +
            finalStr;
        } else {
          finalStr = header + finalStr;
        }
      }

      // Append footer to last chunk
      if (i === chunks.length - 1) {
        finalStr += footer;
      }

      const outName = chunks.length > 1
        ? `${parsedPath.name}.${i + 1}${parsedPath.ext}`
        : baseOutput;

      fs.writeFileSync(outName, finalStr);
    }

    this.printConsoleFooter(chunks.length, processedFiles.length, skippedCount, totalTokens, baseOutput);
  }

  printConsoleFooter(chunkCount, filesCount, skippedCount, totalTokens, baseOutput) {
    console.log(`\n✅ Created ${chunkCount} output file(s).`);
    console.log(`   Files included: ${filesCount}`);
    console.log(`   Skipped: ${skippedCount}`);
    console.log(`   Tokens: ~${totalTokens.toLocaleString()}`);
    console.log(`   Output: ${baseOutput}`);
  }
}

module.exports = Formatter;
