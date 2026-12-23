/**
 * lib/db/d1.js
 *
 * Lightweight Cloudflare D1 adapter implementing the PostgREST subset used by
 * GumShop's data layer (`stores`, `products`, `orders`, `coupons`).
 * Runs server-side only via `@opennextjs/cloudflare` global context symbol
 * so client bundles never import Node/Workers APIs.
 */

const ALLOWED_TABLES = new Map([
    ['stores', ['id', 'username', 'name', 'data', 'created_at']],
    ['products', ['id', 'store_id', 'name', 'price', 'data', 'created_at']],
    ['orders', ['id', 'store_id', 'total', 'status', 'customer_email', 'data', 'created_at']],
    ['coupons', ['id', 'store_id', 'code', 'discount', 'data', 'created_at']]
]);

const CF_CONTEXT_SYMBOL = Symbol.for('__cloudflare-context__');

export function getD1Binding() {
    if (typeof window !== 'undefined') return null;
    if (globalThis.__GUMSHOP_D1_DB__) return globalThis.__GUMSHOP_D1_DB__;
    const ctx = globalThis[CF_CONTEXT_SYMBOL];
    return ctx?.env?.DB || ctx?.env?.gumshop_db || null;
}

function safeParseJson(val) {
    if (typeof val !== 'string') return val && typeof val === 'object' ? val : {};
    try {
        return JSON.parse(val);
    } catch {
        return {};
    }
}

function parseRows(rows = []) {
    return rows.map(row => {
        if (!row || typeof row !== 'object') return row;
        if (Object.prototype.hasOwnProperty.call(row, 'data')) {
            return { ...row, data: safeParseJson(row.data) };
        }
        return row;
    });
}

function splitTopLevelCommas(str) {
    const parts = [];
    let current = '';
    let depth = 0;
    for (let i = 0; i < str.length; i++) {
        const ch = str[i];
        if (ch === '(') depth++;
        else if (ch === ')') depth = Math.max(0, depth - 1);
        if (ch === ',' && depth === 0) {
            parts.push(current.trim());
            current = '';
        } else {
            current += ch;
        }
    }
    if (current.trim()) parts.push(current.trim());
    return parts;
}

function compilePredicate(allowedCols, col, opExpr, params) {
    if (!allowedCols.includes(col)) return '1=1';

    if (opExpr.startsWith('eq.')) {
        params.push(opExpr.slice(3));
        return `${col} = ?`;
    }
    if (opExpr.startsWith('neq.')) {
        params.push(opExpr.slice(4));
        return `(${col} IS NULL OR ${col} != ?)`;
    }
    if (opExpr.startsWith('not.eq.')) {
        params.push(opExpr.slice(7));
        return `(${col} IS NULL OR ${col} != ?)`;
    }
    if (opExpr.startsWith('not.like.')) {
        params.push(opExpr.slice(9).replace(/\*/g, '%'));
        return `(${col} IS NULL OR ${col} NOT LIKE ?)`;
    }
    if (opExpr.startsWith('not.ilike.')) {
        params.push(opExpr.slice(10).replace(/\*/g, '%'));
        return `(${col} IS NULL OR LOWER(${col}) NOT LIKE LOWER(?))`;
    }
    if (opExpr.startsWith('like.')) {
        params.push(opExpr.slice(5).replace(/\*/g, '%'));
        return `${col} LIKE ?`;
    }
    if (opExpr.startsWith('ilike.')) {
        params.push(opExpr.slice(6).replace(/\*/g, '%'));
        return `LOWER(${col}) LIKE LOWER(?)`;
    }
    if (opExpr === 'not.is.null') {
        return `${col} IS NOT NULL`;
    }
    if (opExpr === 'is.null') {
        return `${col} IS NULL`;
    }
    return '1=1';
}

function parseQueryString(table, queryString) {
    const allowedCols = ALLOWED_TABLES.get(table);
    const clauses = [];
    const params = [];
    let selectSql = '*';
    let orderSql = '';
    let limitSql = '';

    if (!queryString) {
        return { selectSql, whereSql: '', orderSql, limitSql, params };
    }

    for (const rawPair of queryString.split('&')) {
        if (!rawPair) continue;
        const eqIdx = rawPair.indexOf('=');
        if (eqIdx === -1) continue;
        const key = decodeURIComponent(rawPair.slice(0, eqIdx));
        const val = decodeURIComponent(rawPair.slice(eqIdx + 1));

        if (key === 'select') {
            if (val.trim() !== '*') {
                const cols = val.split(',').map(c => c.trim()).filter(c => allowedCols.includes(c));
                if (cols.length > 0) selectSql = cols.join(', ');
            }
            continue;
        }
        if (key === 'order') {
            const [col, dir] = val.split('.');
            if (allowedCols.includes(col)) {
                orderSql = ` ORDER BY ${col} ${dir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC'}`;
            }
            continue;
        }
        if (key === 'limit') {
            const lim = parseInt(val, 10);
            if (Number.isFinite(lim) && lim > 0) {
                limitSql = ` LIMIT ${Math.min(lim, 5000)}`;
            }
            continue;
        }
        if (key === 'or') {
            const inner = val.startsWith('(') && val.endsWith(')') ? val.slice(1, -1) : val;
            const orParts = [];
            for (const expr of splitTopLevelCommas(inner)) {
                const dotIdx = expr.indexOf('.');
                if (dotIdx === -1) continue;
                const col = expr.slice(0, dotIdx);
                const opExpr = expr.slice(dotIdx + 1);
                orParts.push(compilePredicate(allowedCols, col, opExpr, params));
            }
            if (orParts.length > 0) clauses.push(`(${orParts.join(' OR ')})`);
            continue;
        }

        if (allowedCols.includes(key)) {
            clauses.push(compilePredicate(allowedCols, key, val, params));
        }
    }

    const whereSql = clauses.length > 0 ? ` WHERE ${clauses.join(' AND ')}` : '';
    return { selectSql, whereSql, orderSql, limitSql, params };
}

function serializeRow(allowedCols, rawRow) {
    const row = {};
    for (const col of allowedCols) {
        if (rawRow[col] === undefined) continue;
        if (col === 'data') {
            row.data = typeof rawRow.data === 'string' ? rawRow.data : JSON.stringify(rawRow.data || {});
        } else if (typeof rawRow[col] === 'boolean') {
            row[col] = rawRow[col] ? 1 : 0;
        } else {
            row[col] = rawRow[col];
        }
    }
    return row;
}

export async function executeD1Postgrest(db, path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const qIdx = path.indexOf('?');
    const table = qIdx === -1 ? path : path.slice(0, qIdx);
    const queryString = qIdx === -1 ? '' : path.slice(qIdx + 1);

    const allowedCols = ALLOWED_TABLES.get(table);
    if (!allowedCols) {
        return { data: null, error: `Unsupported table: ${table}`, status: 404 };
    }

    const prefer = String(options.prefer || options.headers?.Prefer || options.headers?.prefer || '');
    const wantRep = prefer.includes('return=representation');

    try {
        if (method === 'GET') {
            const { selectSql, whereSql, orderSql, limitSql, params } = parseQueryString(table, queryString);
            const sql = `SELECT ${selectSql} FROM ${table}${whereSql}${orderSql}${limitSql}`;
            const stmt = params.length > 0 ? db.prepare(sql).bind(...params) : db.prepare(sql);
            const res = await stmt.all();
            return { data: parseRows(res?.results || []), error: null, status: 200 };
        }

        if (method === 'POST') {
            const parsedBody = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
            const items = Array.isArray(parsedBody) ? parsedBody : [parsedBody];
            const isUpsert = prefer.includes('resolution=merge-duplicates');
            const stmts = [];

            for (const item of items) {
                if (!item || typeof item !== 'object') continue;
                const row = serializeRow(allowedCols, item);
                const cols = Object.keys(row);
                if (cols.length === 0) continue;

                const placeholders = cols.map(() => '?').join(', ');
                const values = cols.map(c => row[c]);
                let sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`;

                if (isUpsert && cols.includes('id')) {
                    const updateCols = cols.filter(c => c !== 'id').map(c => `${c} = excluded.${c}`);
                    if (updateCols.length > 0) {
                        sql += ` ON CONFLICT(id) DO UPDATE SET ${updateCols.join(', ')}`;
                    } else {
                        sql += ` ON CONFLICT(id) DO NOTHING`;
                    }
                }
                stmts.push(db.prepare(sql).bind(...values));
            }

            if (stmts.length === 0) {
                return { data: wantRep ? [] : null, error: null, status: 201 };
            }
            for (let i = 0; i < stmts.length; i += 50) {
                await db.batch(stmts.slice(i, i + 50));
            }
            if (!wantRep) return { data: null, error: null, status: 201 };
            const rep = items.filter(Boolean).map(it => ({ ...it, data: typeof it.data === 'string' ? safeParseJson(it.data) : (it.data || {}) }));
            return { data: rep, error: null, status: 201 };
        }

        if (method === 'PATCH') {
            const parsedBody = typeof options.body === 'string' ? JSON.parse(options.body) : options.body;
            const row = serializeRow(allowedCols, parsedBody || {});
            const setCols = Object.keys(row);
            if (setCols.length === 0) return { data: [], error: null, status: 200 };

            const setParams = setCols.map(c => row[c]);
            const { whereSql, params } = parseQueryString(table, queryString);
            if (!whereSql) {
                return { data: null, error: 'PATCH requires filter', status: 400 };
            }

            const sql = `UPDATE ${table} SET ${setCols.map(c => `${c} = ?`).join(', ')}${whereSql}${wantRep ? ' RETURNING *' : ''}`;
            const stmt = db.prepare(sql).bind(...setParams, ...params);
            if (wantRep) {
                const res = await stmt.all();
                return { data: parseRows(res?.results || []), error: null, status: 200 };
            }
            await stmt.run();
            return { data: null, error: null, status: 204 };
        }

        if (method === 'DELETE') {
            const { whereSql, params } = parseQueryString(table, queryString);
            const sql = `DELETE FROM ${table}${whereSql}${wantRep ? ' RETURNING *' : ''}`;
            const stmt = params.length > 0 ? db.prepare(sql).bind(...params) : db.prepare(sql);
            if (wantRep) {
                const res = await stmt.all();
                return { data: parseRows(res?.results || []), error: null, status: 200 };
            }
            await stmt.run();
            return { data: null, error: null, status: 204 };
        }

        return { data: null, error: `Unsupported method: ${method}`, status: 405 };
    } catch (err) {
        console.error(`[D1 Adapter Error] ${method} ${path}:`, err?.message || err);
        return { data: null, error: err?.message || String(err), status: 500 };
    }
}
