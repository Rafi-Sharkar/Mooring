#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  'generated',
  'data',
  'backups',
  '.turbo',
]);

const TEXT_EXTS = new Set([
  '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx',
  '.json', '.yml', '.yaml', '.sh', '.env', '',
]);

const MAX_LINE_LENGTH = 2000;

const SUSPICIOUS_PATTERNS = [
  {
    name: 'Whitespace-padded hidden payload',
    regex: /[\t ]{40,}(var|let|const|function|!function|\(function)\b/,
  },
  {
    name: 'Obfuscated decoder / hex array signature',
    regex: /MufbxMQscnjB_eQb|new\s+TextDecoder\(\).*?\.decode\(/s,
  },
  {
    name: 'Dynamic Function constructor',
    regex: /\bnew\s+Function\s*\(/,
    onlyInConfig: true,
  },
  {
    name: 'Suspicious eval() in config',
    regex: /\beval\s*\(/,
    onlyInConfig: true,
  },
];

const findings = [];

function isConfigFile(relPath) {
  const base = path.basename(relPath);
  return (
    base.startsWith('next.config.') ||
    base.startsWith('postcss.config.') ||
    base.startsWith('tailwind.config.') ||
    base.startsWith('eslint.config.') ||
    base === 'turbo.json' ||
    base === 'package.json'
  );
}

let trackedFiles = null;
try {
  const out = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  trackedFiles = new Set(out.split(/\r?\n/).filter(Boolean).map((p) => p.replace(/\\/g, '/')));
} catch {
  trackedFiles = null;
}

function scanFile(fullPath, relPath) {
  if (relPath === 'scripts/security-check.mjs') return;
  const base = path.basename(relPath);

  // 1. Flag suspicious standalone `init` files (common malware drop-in)
  if (/^init(\.(js|cjs|mjs))?$/i.test(base)) {
    findings.push({
      file: relPath,
      reason: 'Suspicious standalone `init` file detected',
    });
  }

  // 2. Flag committed/tracked .env files (excluding .env.example)
  if (/^\.env(\..+)?$/i.test(base) && !base.endsWith('.example')) {
    if (!trackedFiles || trackedFiles.has(relPath)) {
      findings.push({
        file: relPath,
        reason: 'Tracked .env file detected (secrets risk)',
      });
    }
  }

  const ext = path.extname(base).toLowerCase();
  if (!TEXT_EXTS.has(ext) && !base.startsWith('.env')) return;

  let content;
  try {
    content = fs.readFileSync(fullPath, 'utf8');
  } catch {
    return;
  }

  // Skip lockfiles for line-length checks
  if (base === 'pnpm-lock.yaml' || base === 'package-lock.json') return;

  // 3. Check abnormally long single lines (common for appended obfuscated payloads)
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].length > MAX_LINE_LENGTH) {
      findings.push({
        file: `${relPath}:${i + 1}`,
        reason: `Line exceeds ${MAX_LINE_LENGTH} chars (${lines[i].length} chars) — possible obfuscated payload`,
      });
      break;
    }
  }

  // 4. Check suspicious code patterns
  const config = isConfigFile(relPath);
  for (const rule of SUSPICIOUS_PATTERNS) {
    if (rule.onlyInConfig && !config) continue;
    if (rule.regex.test(content)) {
      findings.push({
        file: relPath,
        reason: rule.name,
      });
    }
  }
}

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    const relPath = path.relative(ROOT, fullPath).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      walk(fullPath);
    } else if (entry.isFile()) {
      scanFile(fullPath, relPath);
    }
  }
}

walk(ROOT);

if (findings.length > 0) {
  console.error('\n❌ Security check FAILED! Suspicious files/patterns found:\n');
  for (const f of findings) {
    console.error(`  • ${f.file}: ${f.reason}`);
  }
  console.error('\nFix or remove these before pushing or deploying.\n');
  process.exit(1);
}

console.log('✅ Security check passed: no malware signatures, suspicious `init` files, or obfuscated payloads found.');
