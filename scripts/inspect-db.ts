/**
 * 查看演示数据库的概况：npm run inspect
 */
import { getDb } from "../src/lib/db";

const db = getDb();
const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();

for (const t of ["stores", "products", "categories", "events", "reports", "fills"]) {
  const n = (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n;
  console.log(`${t}: ${n}`);
}

console.log("\n最近 7 天，各店曝光会话 / 打开会话 / 查看报告会话 / 选择规格会话：");
for (const store of ["store-bag", "store-sun"]) {
  const rows = db
    .prepare(
      `SELECT type, COUNT(DISTINCT session_id) AS n FROM events WHERE store_id = ? AND created_at >= ? AND type IN ('exposure','open','view_report','select_spec','add_to_cart','pay') GROUP BY type`,
    )
    .all(store, weekAgo) as { type: string; n: number }[];
  const map = Object.fromEntries(rows.map((r) => [r.type, r.n]));
  const ex = map.exposure ?? 0;
  console.log(
    `  ${store}: exposure=${ex} open=${map.open ?? 0} (${ex ? Math.round(((map.open ?? 0) / ex) * 100) : 0}%) report=${map.view_report ?? 0} select=${map.select_spec ?? 0} cart=${map.add_to_cart ?? 0} pay(模拟)=${map.pay ?? 0}`,
  );
}

console.log("\n最近 7 天，按品类（演示店铺）：");
const byCat = db
  .prepare(
    `SELECT p.category AS category, COUNT(DISTINCT CASE WHEN e.type='exposure' THEN e.session_id END) AS exposure, COUNT(DISTINCT CASE WHEN e.type='open' THEN e.session_id END) AS open
     FROM events e JOIN products p ON p.id = e.product_id
     WHERE e.store_id = 'store-bag' AND e.created_at >= ? GROUP BY p.category ORDER BY exposure DESC`,
  )
  .all(weekAgo) as { category: string; exposure: number; open: number }[];
for (const r of byCat) console.log(`  ${r.category}: exposure=${r.exposure} open=${r.open} (${Math.round((r.open / r.exposure) * 100)}%)`);

console.log("\n最近 7 天，顾虑分布（演示店铺）：");
const concerns = db
  .prepare(
    `SELECT json_extract(payload, '$.concern') AS c, COUNT(*) AS n FROM events WHERE store_id = 'store-bag' AND type = 'select_concern' AND created_at >= ? GROUP BY c ORDER BY n DESC`,
  )
  .all(weekAgo) as { c: string; n: number }[];
for (const r of concerns) console.log(`  ${r.c}: ${r.n}`);
