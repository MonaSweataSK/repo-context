const fs = require('fs');
const path = require('path');
const ignore = require('ignore');
const { isBinary } = require('./utils');

// Hard-filtered noise files. Always ignored unless --include-hidden is set.
const DEFAULT_IGNORES = ['.git', 'node_modules'];
const NOISE_PATTERNS  = ['*.log', '*.lock', '.env', '.env.*', '.DS_Store', 'thumbs.db'];

class Walker {
  constructor(rootDir, options) {
    this.rootDir = path.resolve(rootDir);
    this.options = options;

    // Default + .gitignore rules
    this.ig = ignore().add(DEFAULT_IGNORES);

    // Noise patterns (can be overridden with --include-hidden)
    if (!options.includeHidden) {
      this.ig.add(NOISE_PATTERNS);
    }

    // CLI --ignore rules (merged on top of .gitignore)
    this.cliIg = ignore();
    if (options.ignore) {
      const cliIgnores = options.ignore.split(',').map(i => i.trim());
      this.cliIg.add(cliIgnores);
    }

    this.files = [];
    this.skipped = 0;
    this.entryPoints = new Set();
    this.treeLines = [];
  }

  loadGitignore() {
    const gitignorePath = path.join(this.rootDir, '.gitignore');
    if (fs.existsSync(gitignorePath)) {
      try {
        const content = fs.readFileSync(gitignorePath, 'utf8');
        this.ig.add(content);
      } catch (err) {
        // Silently skip unreadable .gitignore
      }
    }
  }

  detectEntryPoints() {
    const pkgPath = path.join(this.rootDir, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

        // Standard fields
        if (pkg.main)   this.entryPoints.add(path.resolve(this.rootDir, pkg.main));
        if (pkg.module) this.entryPoints.add(path.resolve(this.rootDir, pkg.module));

        // Conditional exports
        if (pkg.exports) {
          this.resolveExports(pkg.exports);
        }

        // bin field
        if (pkg.bin) {
          if (typeof pkg.bin === 'string') {
            this.entryPoints.add(path.resolve(this.rootDir, pkg.bin));
          } else if (typeof pkg.bin === 'object') {
            Object.values(pkg.bin).forEach(binPath => {
              this.entryPoints.add(path.resolve(this.rootDir, binPath));
            });
          }
        }
      } catch (err) {
        // Silently skip unparseable package.json
      }
    }

    // Fallback heuristics
    const fallbacks = [
      'index.js', 'index.ts', 'index.mjs',
      'src/index.js', 'src/index.ts', 'src/index.mjs',
      'main.js', 'main.ts',
      'src/main.js', 'src/main.ts',
      'app.js', 'app.ts',
      'src/app.js', 'src/app.ts'
    ];
    for (const fb of fallbacks) {
      const p = path.join(this.rootDir, fb);
      if (fs.existsSync(p)) {
        this.entryPoints.add(p);
      }
    }
  }

  resolveExports(exports) {
    if (typeof exports === 'string') {
      this.entryPoints.add(path.resolve(this.rootDir, exports));
    } else if (typeof exports === 'object' && exports !== null) {
      for (const val of Object.values(exports)) {
        if (typeof val === 'string') {
          this.entryPoints.add(path.resolve(this.rootDir, val));
        } else if (typeof val === 'object' && val !== null) {
          // Recurse for nested conditions (e.g., { import: '...', require: '...' })
          this.resolveExports(val);
        }
      }
    }
  }

  /**
   * Determine if a path should be ignored.
   * Priority: CLI --ignore rules are checked first (explicit user intent),
   * then .gitignore + default rules are applied.
   */
  shouldIgnore(relPath, isDir) {
    const checkPath = relPath.replace(/^\/+/, '') + (isDir ? '/' : '');
    if (this.cliIg.ignores(checkPath)) return true;
    if (this.ig.ignores(checkPath)) return true;
    return false;
  }

  isValidExtension(filePath) {
    if (!this.options.ext) return true;
    const extensions = this.options.ext.split(',').map(e => e.trim().replace(/^\./, ''));
    const ext = path.extname(filePath).replace(/^\./, '');
    return extensions.includes(ext);
  }

  walk(dir, depth = 0) {
    let items;
    try {
      items = fs.readdirSync(dir, { withFileTypes: true });
    } catch (err) {
      return;
    }

    // Sort: directories first, then alphabetically
    items.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    // Filter out ignored items first (so "isLast" tree connectors are accurate)
    const visible = items.filter(item => {
      const fullPath = path.join(dir, item.name);
      const relPath = path.relative(this.rootDir, fullPath);
      return !this.shouldIgnore(relPath, item.isDirectory());
    });

    for (let i = 0; i < visible.length; i++) {
      const item = visible[i];
      const fullPath = path.join(dir, item.name);
      const relPath = path.relative(this.rootDir, fullPath);
      const isLast = i === visible.length - 1;

      // Tree line
      const indent = '  '.repeat(depth);
      const prefix = isLast ? '└─ ' : '├─ ';
      this.treeLines.push(`${indent}${prefix}${item.name}${item.isDirectory() ? '/' : ''}`);

      if (item.isDirectory()) {
        this.walk(fullPath, depth + 1);
      } else {
        this.processFile(fullPath, relPath);
      }
    }
  }

  processFile(fullPath, relPath) {
    if (!this.isValidExtension(fullPath)) {
      this.skipped++;
      return;
    }

    try {
      const stats = fs.statSync(fullPath);

      // Check max file size
      if (this.options.maxFileSizeKb && (stats.size / 1024) > this.options.maxFileSizeKb) {
        this.skipped++;
        return;
      }

      // Read small buffer for binary detection (avoids reading entire file)
      const fd = fs.openSync(fullPath, 'r');
      const buffer = Buffer.alloc(8000);
      const bytesRead = fs.readSync(fd, buffer, 0, 8000, 0);
      fs.closeSync(fd);

      if (isBinary(fullPath, buffer.slice(0, bytesRead))) {
        this.skipped++;
        return;
      }

      this.files.push({
        fullPath,
        relPath,
        size: stats.size,
        isEntry: this.entryPoints.has(fullPath)
      });
    } catch (err) {
      this.skipped++;
    }
  }

  run() {
    this.loadGitignore();
    this.detectEntryPoints();

    this.treeLines.push(path.basename(this.rootDir) + '/');
    this.walk(this.rootDir, 0);

    // Build entry points as relative paths for display
    const relativeEntries = Array.from(this.entryPoints)
      .filter(ep => {
        // Only include entries that were actually found in files
        return this.files.some(f => f.fullPath === ep);
      })
      .map(ep => path.relative(this.rootDir, ep).replace(/\\/g, '/'));

    return {
      files: this.files,
      skipped: this.skipped,
      tree: this.treeLines.join('\n'),
      entryPoints: relativeEntries
    };
  }
}

module.exports = Walker;
