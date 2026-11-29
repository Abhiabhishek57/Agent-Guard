// Run the whole batch synchronously on this shared SQLite connection so
// concurrent requests cannot interleave statements inside a transaction.
export function localBinding(sqlite) {
  function statement(sql, values = []) {
    return {
      bind(...args) { return statement(sql, args); },
      all() { return { results: sqlite.prepare(sql).all(...values) }; },
      first() { return sqlite.prepare(sql).get(...values) || null; },
      run() { return sqlite.prepare(sql).run(...values); },
    };
  }

  return {
    prepare: statement,
    batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(item => item.all());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
}
