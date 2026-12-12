// Test helper (12-11): an in-memory SQLite database with every server/migrations/*.sql applied, behind the subset of
// the Cloudflare D1 API the Worker uses - prepare().bind().first/all/run, and batch() as one transaction.
// `hooks.afterBatch(list)` runs right after a batch commits (used to slip a write in between two steps of a request).
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../server/migrations/', import.meta.url);

export function migratedD1(hooks = {}) {
  const db = new DatabaseSync(':memory:');
  for (const f of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, dir), 'utf8'));
  const stats = { logRows: 0, statements: 0 };
  const plain = row => (row ? { ...row } : row);
  const statement = (sql, args = []) => {
    const exec = kind => {
      stats.statements++;
      const st = db.prepare(sql);
      if (kind === 'run') { const r = st.run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; }
      const rows = st.all(...args).map(plain);
      if (/FROM ranked_log/i.test(sql) && /^\s*SELECT (rowid|rank)/i.test(sql)) stats.logRows += rows.length;
      return kind === 'first' ? rows[0] ?? null : { results: rows };
    };
    return { sql, args, exec, bind: (...a) => statement(sql, a),
      first: async () => exec('first'), all: async () => exec('all'), run: async () => exec('run') };
  };
  const d1 = {
    prepare: sql => statement(sql),
    async batch(list) {
      db.exec('BEGIN IMMEDIATE');
      let out;
      try { out = list.map(q => (/^\s*(SELECT|WITH)/i.test(q.sql) ? q.exec('all') : q.exec('run'))); db.exec('COMMIT'); }
      catch (error) { db.exec('ROLLBACK'); throw error; }
      await hooks.afterBatch?.(list);
      return out;
    },
  };
  return { d1, db, stats };
}
