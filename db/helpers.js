/**
 * sql.js helper — converts exec() results to arrays of objects.
 * sql.js returns [{columns: [...], values: [[...], ...]}]
 * This converts to [{col1: val1, col2: val2}, ...]
 */
function queryAll(db, sql, params = []) {
    const stmt = db.prepare(sql);
    if (params.length) stmt.bind(params);
    const rows = [];
    while (stmt.step()) {
        rows.push(stmt.getAsObject());
    }
    stmt.free();
    return rows;
}

function queryOne(db, sql, params = []) {
    const rows = queryAll(db, sql, params);
    return rows.length > 0 ? rows[0] : null;
}

function runQuery(db, sql, params = []) {
    db.run(sql, params);
    const result = queryOne(db, 'SELECT last_insert_rowid() as id, changes() as changes');
    return {
        lastInsertRowid: result ? result.id : 0,
        changes: result ? result.changes : 0
    };
}

module.exports = { queryAll, queryOne, runQuery };
