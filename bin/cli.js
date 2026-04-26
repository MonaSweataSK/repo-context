#!/usr/bin/env node

const { Command } = require('commander');
const path = require('path');
const Walker = require('../src/walker');
const Formatter = require('../src/formatter');
const { sortFiles } = require('../src/sorter');
const { parseSizeToKb } = require('../src/utils');
const pkg = require('../package.json');

const program = new Command();

program
  .name('repo-context')
  .description('Scan a codebase and convert it into a structured, AI-ready context file')
  .version(pkg.version)
  .argument('[path]', 'path to the project directory', '.')
  .option('-e, --ext <extensions>', 'comma-separated file extensions to include (e.g. js,ts,md)')
  .option('-i, --ignore <paths>', 'comma-separated paths/globs to ignore (merged with .gitignore)')
  .option('-f, --format <format>', 'output format: txt, md, json, jsonl', 'txt')
  .option('-o, --output <filename>', 'output filename (e.g. context.md)')
  .option('--max-file-size <size>', 'skip files larger than this (e.g. 500kb, 2mb)')
  .option('--max-total-size <size>', 'stop if total exceeds limit (e.g. 10mb)')
  .option('-c, --chunk-size <size>', 'split output into chunks (e.g. 50kb, 1mb)')
  .option('-a, --ai', 'wrap output with AI system prompt')
  .option('-m, --mode <mode>', 'AI prompt mode: default, debug, review, explain', 'default')
  .option('--include-hidden', 'include normally-hidden files (.env, *.log, *.lock)')
  .option('--dry-run', 'preview what would be included without writing files')
  .action((targetPath, options) => {
    try {
      const rootDir = path.resolve(process.cwd(), targetPath);

      // Validate format
      const validFormats = ['txt', 'md', 'json', 'jsonl'];
      if (!validFormats.includes(options.format)) {
        console.error(`Error: Invalid format "${options.format}". Use one of: ${validFormats.join(', ')}`);
        process.exit(1);
      }

      // Parse sizes
      const maxFileSizeKb = parseSizeToKb(options.maxFileSize);
      const maxTotalSizeKb = parseSizeToKb(options.maxTotalSize);
      const chunkSizeKb = parseSizeToKb(options.chunkSize);

      const walkerOpts = {
        ext: options.ext,
        ignore: options.ignore,
        maxFileSizeKb,
        includeHidden: options.includeHidden || false,
      };

      const formatterOpts = {
        format: options.format,
        output: options.output,
        maxTotalSizeKb,
        chunkSizeKb,
        ai: options.ai,
        mode: options.mode,
        dryRun: options.dryRun,
      };

      // 1. Walk directory
      const walker = new Walker(rootDir, walkerOpts);
      const { files, skipped, tree, entryPoints } = walker.run();

      // 2. Sort files intelligently
      const sortedFiles = sortFiles(files);

      // 3. Format and output
      const formatter = new Formatter(formatterOpts);
      formatter.process(sortedFiles, tree, skipped, entryPoints);

    } catch (err) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
  });

program.parse();
