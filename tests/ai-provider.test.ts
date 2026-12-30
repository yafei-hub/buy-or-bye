import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

type Mode = "ok" | "badjson" | "badid";

function modelContent(mode: Mode): string {
  const personas = [
    { key: "LI", name: "小理", line: "15.6 英寸电脑仓满足你的要求", basis: "最大电脑尺寸 15.6英寸" },
    { key: "qian", name: "小钱", line: "预算 300 元还剩 1 元", basis: "价格 ¥299" },
    { key: "le", name: "小乐", line: "通勤大容量，我投一票", basis: "标签：通勤、大容量" },
  ];
  if (mode === "badjson") return "抱歉，这不是 JSON";
  const payload = {
    personas,
    suggestionTitle: "推荐通勤双肩包 · 15.6英寸款",
    suggestionDetail: "预算内满足 15.6 英寸电脑需求，注意无明显短板。",
    recommendedId: mode === "badid" ? "model-invented-product" : "bag-299",
  };
  // 模拟部分模型把 JSON 包在 ```json 代码块里
  return "```json\n" + JSON.stringify(payload) + "\n```";
}

test("DeepSeek/OpenAI 兼容接口：成功解析、非法 JSON 与越权推荐均被拦截并退回参数表", async () => {
  const tmpDb = path.join(os.tmpdir(), `bb-ai-${process.pid}.db`);
  for (const s of ["", "-wal", "-shm"]) {
    if (fs.existsSync(tmpDb + s)) fs.rmSync(tmpDb + s);
  }
  process.env.BB_DB_PATH = tmpDb;
  process.env.BB_GUIDE_TIMEOUT_MS = "4000";

  let mode: Mode = "ok";
  let calls = 0;
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      calls++;
      assert.match(req.url ?? "", /\/chat\/completions$/);
      assert.equal(req.headers.authorization, "Bearer test-key");
      const reqBody = JSON.parse(body) as { model: string; response_format: { type: string }; messages: { role: string; content: string }[] };
      assert.equal(reqBody.model, "deepseek-chat");
      assert.equal(reqBody.response_format.type, "json_object");
      assert.match(reqBody.messages[0].content, /JSON/);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ choices: [{ message: { content: modelContent(mode) } }] }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;

  process.env.AI_BASE_URL = `http://127.0.0.1:${port}/v1`;
  process.env.AI_API_KEY = "test-key";
  process.env.AI_MODEL = "deepseek-chat";
  process.env.BB_AI_COST_CENTS = "10";

  try {
    const { getProvider } = await import("../src/lib/ai");
    assert.equal(getProvider().name, "openai-compat");

    const { runBoard } = await import("../src/lib/guide/service");
    const { closeDb } = await import("../src/lib/db");
    const cond = { budgetMax: 300, usage: "装 15.6 英寸电脑" };

    // 1) 合法返回：模型只提供措辞，首选仍由规则决定
    mode = "ok";
    const ok = await runBoard({ storeId: "store-bag", productId: "bag-219", conditions: cond });
    assert.equal(ok.degradedReason, undefined);
    assert.ok(ok.report);
    assert.equal(ok.report?.provider, "openai-compat");
    assert.equal(ok.report?.personas.length, 3);
    assert.deepEqual(ok.report?.personas.map((p) => p.key), ["li", "qian", "le"]);
    assert.equal(ok.report?.personas[0].name, "小理");
    assert.equal(ok.result.primary?.product.id, "bag-299");
    assert.equal(calls, 1);

    // 2) 模型返回非 JSON：拦截 → 退回参数表
    mode = "badjson";
    const bad = await runBoard({ storeId: "store-bag", productId: "bag-219", conditions: cond });
    assert.equal(bad.report, null);
    assert.equal(bad.degradedReason, "invalid");
    assert.ok(bad.comparison.length >= 3);
    assert.equal(bad.result.primary?.product.id, "bag-299"); // 规则结果不受影响

    // 3) 模型推荐了不存在的商品：整份作废
    mode = "badid";
    const badId = await runBoard({ storeId: "store-bag", productId: "bag-219", conditions: cond });
    assert.equal(badId.report, null);
    assert.equal(badId.degradedReason, "invalid");

    // 4) 去掉密钥后回到内置模拟
    delete process.env.AI_API_KEY;
    assert.equal(getProvider().name, "mock");

    closeDb();
  } finally {
    server.close();
    delete process.env.AI_BASE_URL;
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
    delete process.env.BB_AI_COST_CENTS;
    for (const s of ["", "-wal", "-shm"]) {
      if (fs.existsSync(tmpDb + s)) fs.rmSync(tmpDb + s);
    }
  }
});
