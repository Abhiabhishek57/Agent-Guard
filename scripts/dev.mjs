import { localBinding } from './local-db.mjs';
import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { spawnSync } from 'node:child_process';

const root = new URL('../', import.meta.url);
const built = spawnSync(process.execPath, [new URL('build.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')], { stdio: 'inherit' });
if (built.status !== 0) process.exit(1);
await mkdir(new URL('.local/', root), { recursive: true });
const sqlite = new DatabaseSync(new URL('.local/agentguard.sqlite', root));
sqlite.exec('PRAGMA foreign_keys = ON');
const journal = JSON.parse(await readFile(new URL('drizzle/meta/_journal.json', root), 'utf8'));
const applied = sqlite.prepare('PRAGMA user_version').get().user_version;
// Pre-journal previews already have the original schema at user_version 0.
const legacy = sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'requests'").get();
for (const entry of journal.entries.slice(applied || (legacy ? 1 : 0))) {
  const migration = await readFile(new URL('drizzle/' + entry.tag + '.sql', root), 'utf8');
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    sqlite.exec(migration);
    sqlite.exec('PRAGMA user_version = ' + (entry.idx + 1));
    sqlite.exec('COMMIT');
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}
const DB = localBinding(sqlite);
const port = Number(process.env.PORT || 8787);
const server = createServer(async (incoming, outgoing) => {
  try {
    const file = new URL('dist/server/index.js', root);
    const { default: worker } = await import(file.href + '?v=' + (await stat(file)).mtimeMs);
    const url = 'http://127.0.0.1:' + port + incoming.url;
    const options = { method: incoming.method, headers: incoming.headers };
    if (!['GET', 'HEAD'].includes(incoming.method)) Object.assign(options, { body: incoming, duplex: 'half' });
    const response = await worker.fetch(new Request(url, options), { DB, LOCAL_DEV: 'true' });
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch {
    outgoing.writeHead(500, { 'content-type': 'application/json' });
    outgoing.end(JSON.stringify({ error: 'Local preview could not handle this request.' }));
  }
});
server.listen(port, '127.0.0.1', () => console.log('Local: http://127.0.0.1:' + port));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => { sqlite.close(); process.exit(0); }));
