/**
 * The single seam through which this package loads `node:sqlite`.
 *
 * Two rules, both load-bearing:
 *
 *   1. LAZY. `node:sqlite` is never a static value import. Node evaluates the
 *      builtin the moment it enters a module graph, so a static import makes
 *      every consumer of the `@maka/storage` barrel pay for SQLite — including
 *      `maka --help`, which never opens a database. That is the regression
 *      issue #1257 / PR #1258 fixed once already.
 *   2. QUIET. Evaluating the builtin emits Node's
 *      `ExperimentalWarning: SQLite is an experimental feature` on stderr.
 *      Maka's storage layer is SQLite by design, so the warning carries no
 *      decision for the user; it only corrupts the stderr of every CLI
 *      invocation and of subprocess tests that assert clean output. Suppress
 *      exactly that one warning, for exactly the duration of the load, and
 *      leave every other warning — deprecations included — untouched.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

let cached: typeof import('node:sqlite') | undefined;

export function loadSqliteModule(): typeof import('node:sqlite') {
  if (cached) return cached;
  const emitWarning = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...args: unknown[]) => {
    const warningType = typeof args[0] === 'string' ? args[0] : undefined;
    if (
      warningType === 'ExperimentalWarning' &&
      String(warning).startsWith('SQLite is an experimental feature')
    ) {
      return;
    }
    Reflect.apply(emitWarning, process, [warning, ...args]);
  }) as typeof process.emitWarning;
  try {
    cached = require('node:sqlite') as typeof import('node:sqlite');
    return cached;
  } finally {
    process.emitWarning = emitWarning;
  }
}

export function loadDatabaseSync(): typeof import('node:sqlite').DatabaseSync {
  return loadSqliteModule().DatabaseSync;
}
