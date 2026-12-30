/**
 * 手动重建数据库：npm run seed
 * 会删除现有 data/app.db 并重新写入种子数据。
 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { seedDatabase } from "./seed";

const file = process.env.BB_DB_PATH ?? path.join(process.cwd(), "data", "app.db");
fs.mkdirSync(path.dirname(file), { recursive: true });
for (const suffix of ["", "-wal", "-shm"]) {
  if (fs.existsSync(file + suffix)) fs.rmSync(file + suffix);
}
const db = new DatabaseSync(file);
db.exec("PRAGMA journal_mode = WAL;");
// 直接复用 getDb 的建表语句：通过导入触发
import("./index").then(() => {
  // getDb 已经在空库上自动建表并写入种子
  console.log("数据库已重建：", file);
  db.close();
});
