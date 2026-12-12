// CI & pre-deploy gate (2026-12-12):
//   1. Verifies server/migrations/*.sql naming, zero duplicate numbers, contiguous 0001..N sequence,
//      and clean execution on an in-memory SQLite database.
//   2. Verifies critical JSON configuration files and required security headers in vercel.json.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIG_DIR = path.join(ROOT, 'server', 'migrations');

function fail(msg) {
  console.error('CHECK FAILED:', msg);
  process.exit(1);
}

// 1. D1 migration file names, uniqueness, contiguity, and clean SQLite apply.
const files = fs.readdirSync(MIG_DIR).filter(f => f.endsWith('.sql')).sort();
if (!files.length) fail('No SQL migration files found in server/migrations');

const seen = new Map();
const numbers = [];
for (const f of files) {
  const m = f.match(/^(\d{4})_[a-z0-9_]+\.sql$/);
  if (!m) fail(`Invalid migration filename "${f}" (expected NNNN_snake_case.sql)`);
  const n = Number(m[1]);
  if (seen.has(n)) fail(`Duplicate migration number ${m[1]}: "${seen.get(n)}" vs "${f}"`);
  seen.set(n, f);
  numbers.push(n);
}
for (let i = 0; i < numbers.length; i++) {
  if (numbers[i] !== i + 1) {
    fail(`Non-contiguous migration sequence: expected ${String(i + 1).padStart(4, '0')}, found "${files[i]}"`);
  }
}

const db = new DatabaseSync(':memory:');
try {
  for (const f of files) {
    const sql = fs.readFileSync(path.join(MIG_DIR, f), 'utf8');
    try {
      db.exec(sql);
    } catch (err) {
      fail(`SQL execution failed in "${f}": ${err.message}`);
    }
  }
} finally {
  db.close();
}

// 2. JSON configs & vercel.json security headers.
const jsonFiles = ['package.json', 'server/package.json', 'vercel.json', 'manifest.webmanifest', '.well-known/assetlinks.json'];
const parsed = {};
for (const rel of jsonFiles) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) fail(`Missing required config file: ${rel}`);
  try {
    parsed[rel] = JSON.parse(fs.readFileSync(full, 'utf8'));
  } catch (err) {
    fail(`Invalid JSON in ${rel}: ${err.message}`);
  }
}

const globalRule = (parsed['vercel.json'].headers || []).find(h => h.source === '/(.*)');
const headerKeys = new Set((globalRule?.headers || []).map(h => h.key.toLowerCase()));
for (const req of ['x-content-type-options', 'referrer-policy', 'x-frame-options']) {
  if (!headerKeys.has(req)) fail(`vercel.json missing global security header: ${req}`);
}

console.log(`check-migrations OK: ${files.length} migrations (0001..${String(files.length).padStart(4, '0')}) applied cleanly, ${jsonFiles.length} JSON configs valid.`);
