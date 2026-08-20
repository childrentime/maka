import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

/**
 * Regression guard for #1257. Restored after #2710 removed it; the guard's
 * absence let three static `node:sqlite` value imports back into the
 * `@maka/storage` barrel, so `maka --help` printed Node's SQLite
 * ExperimentalWarning again.
 */
function runModule(source: string): { status: number | null; stderr: string } {
  const result = spawnSync(process.execPath, ['--input-type=module', '--eval', source], {
    encoding: 'utf8',
  });
  return { status: result.status, stderr: result.stderr };
}

test('top-level package import does not initialize node:sqlite', () => {
  const packageEntry = new URL('../index.js', import.meta.url).href;
  const result = runModule(`await import(${JSON.stringify(packageEntry)})`);

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
});

test('constructing a SQLite store stays silent on stderr', () => {
  const loader = new URL('../sqlite-module.js', import.meta.url).href;
  const result = runModule(
    `const { loadDatabaseSync } = await import(${JSON.stringify(loader)});` +
      `new (loadDatabaseSync())(':memory:').close();`,
  );

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, '');
});

test('no compiled module statically imports node:sqlite', async () => {
  const { readdir, readFile } = await import('node:fs/promises');
  // Tests run against dist/, where `import type` has already been erased — so
  // any surviving `node:sqlite` specifier is a real value load.
  const distRoot = new URL('../', import.meta.url);
  const offenders: string[] = [];
  for (const entry of await readdir(distRoot)) {
    if (!entry.endsWith('.js') || entry === 'sqlite-module.js') continue;
    const text = await readFile(new URL(entry, distRoot), 'utf8');
    if (text.includes("'node:sqlite'") || text.includes('"node:sqlite"')) {
      offenders.push(entry);
    }
  }
  assert.deepEqual(offenders, []);
});
