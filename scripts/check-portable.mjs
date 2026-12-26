#!/usr/bin/env node
/**
 * Automated portability gate for every game under `src/games/<game>/`.
 *
 * Ensures games can be copied straight into `ArcadeGames/src/games/<game>/`
 * with only path/registration changes:
 * 1. Every game folder exposes an `index.ts` entry-point descriptor.
 * 2. Zero forbidden imports (`vendor/`, `@tiny-aster/core/internal`, `src/engine/`, React, host/components).
 * 3. Zero non-deterministic or browser-only APIs (`Math.random`, `Date.now`, `localStorage`,
 *    `window`, `document`, `requestAnimationFrame`, `AudioContext`).
 * 4. Zero strict-TS escape hatches (`any`, `as unknown as`, `@ts-ignore`, `@ts-expect-error`).
 * 5. Zero inline color literals (`#hex`, `rgb()/rgba()`) outside `*VisualTokens.ts`.
 *
 * Comments are stripped before scanning so JSDoc notes explaining prohibited APIs do not
 * cause false positives, while all executable code and string literals remain strictly checked.
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const GAMES_DIR = path.join(ROOT, 'src', 'games');
const SOURCE_EXTS = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs']);

/**
 * Replaces JS/TS single-line and block comments with spaces while preserving line breaks
 * so reported line numbers stay exact. String literals are preserved intact.
 */
function stripComments(source) {
  let out = '';
  let i = 0;
  const len = source.length;
  let quote = null;

  while (i < len) {
    const ch = source[i];
    const next = source[i + 1];

    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < len) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      out += ch;
      i++;
      continue;
    }

    if (ch === '/' && next === '/') {
      while (i < len && source[i] !== '\n') {
        out += ' ';
        i++;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) {
        out += source[i] === '\n' ? '\n' : ' ';
        i++;
      }
      if (i < len) {
        out += '  ';
        i += 2;
      }
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

function collectFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFiles(full, out);
    } else if (SOURCE_EXTS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

const CODE_RULES = [
  {
    id: 'forbidden-vendor-import',
    regex: /['"][^'"]*vendor\/[^'"]*['"]/,
    message: 'Forbidden reference to vendor/ (import from @tiny-aster/* packages only)',
  },
  {
    id: 'forbidden-core-internal',
    regex: /@tiny-aster\/core\/internal/,
    message: 'Forbidden import from @tiny-aster/core/internal',
  },
  {
    id: 'forbidden-legacy-engine',
    regex: /['"][^'"]*src\/engine\/|\.\.\/engine\//,
    message: 'Forbidden import from legacy src/engine/',
  },
  {
    id: 'forbidden-host-ui',
    regex: /\bfrom\s+['"](?:react|react-dom|lucide-react)(?:\/[^'"]*)?['"]|\bfrom\s+['"][^'"]*(?:\/components\/|\/hosts\/)/,
    message: 'Forbidden React/UI/host import inside portable game',
  },
  {
    id: 'forbidden-nondeterministic-rng',
    regex: /\bMath\.random\s*\(/,
    message: 'Use world.gameplayRandom or pure seeded hash instead of Math.random()',
  },
  {
    id: 'forbidden-wall-clock',
    regex: /\bDate\.now\s*\(|\bperformance\.now\s*\(/,
    message: 'Forbidden wall-clock access inside portable game',
  },
  {
    id: 'forbidden-browser-api',
    regex: /\b(?:localStorage|sessionStorage|window|document|requestAnimationFrame|AudioContext|webkitAudioContext)\b/,
    message: 'Forbidden browser/DOM/audio global inside portable game',
  },
  {
    id: 'forbidden-any',
    regex: /(?:[:<,]\s*any\b|\bas\s+any\b|\bany\[\])/,
    message: 'Avoid `any` in portable game code',
  },
  {
    id: 'forbidden-double-cast',
    regex: /\bas\s+unknown\s+as\b/,
    message: 'Avoid `as unknown as` casts in portable game code',
  },
];

const RAW_COMMENT_RULES = [
  {
    id: 'forbidden-ts-suppression',
    regex: /@ts-(?:ignore|expect-error|nocheck)/,
    message: 'Remove TypeScript suppression comments',
  },
];

const COLOR_RULE = {
  id: 'inline-color-literal',
  regex: /(?:#[0-9a-fA-F]{3,8}\b|\brgba?\s*\()/,
  message: 'Move color literals into *VisualTokens.ts',
};

if (!fs.existsSync(GAMES_DIR)) {
  console.log('No src/games directory found — skipping portability check.');
  process.exit(0);
}

const gameFolders = fs
  .readdirSync(GAMES_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

if (gameFolders.length === 0) {
  console.log('No games found under src/games/ — nothing to check.');
  process.exit(0);
}

const violations = [];
let scannedFiles = 0;

for (const gameName of gameFolders) {
  const gameDir = path.join(GAMES_DIR, gameName);
  const indexPath = path.join(gameDir, 'index.ts');

  if (!fs.existsSync(indexPath)) {
    violations.push({
      file: path.relative(ROOT, gameDir),
      line: 1,
      id: 'missing-descriptor-index',
      message: 'Every portable game must expose src/games/<game>/index.ts',
    });
  }

  for (const filePath of collectFiles(gameDir)) {
    scannedFiles++;
    const relPath = path.relative(ROOT, filePath).replaceAll(path.sep, '/');
    const raw = fs.readFileSync(filePath, 'utf8');
    const rawLines = raw.split(/\r?\n/);
    const cleanLines = stripComments(raw).split(/\r?\n/);
    const isTokensFile = /VisualTokens\.ts$/.test(filePath);
    const isTestFile = relPath.includes('/__tests__/');

    for (let idx = 0; idx < rawLines.length; idx++) {
      for (const rule of RAW_COMMENT_RULES) {
        if (rule.regex.test(rawLines[idx])) {
          violations.push({
            file: relPath,
            line: idx + 1,
            id: rule.id,
            message: rule.message,
          });
        }
      }
    }

    for (let idx = 0; idx < cleanLines.length; idx++) {
      const line = cleanLines[idx];
      for (const rule of CODE_RULES) {
        if (rule.regex.test(line)) {
          violations.push({
            file: relPath,
            line: idx + 1,
            id: rule.id,
            message: rule.message,
          });
        }
      }
      if (!isTokensFile && !isTestFile && COLOR_RULE.regex.test(line)) {
        violations.push({
          file: relPath,
          line: idx + 1,
          id: COLOR_RULE.id,
          message: COLOR_RULE.message,
        });
      }
    }
  }
}

if (violations.length > 0) {
  console.error(`\n[check:portable] Found ${violations.length} portability violation(s):\n`);
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line}  [${v.id}] ${v.message}`);
  }
  console.error('');
  process.exit(1);
}

console.log(
  `[check:portable] OK — ${gameFolders.length} game(s) (${gameFolders.join(', ')}), ${scannedFiles} file(s) clean.`,
);
