// 특보 원천(hubText) 시간 예산 시험 — 가짜 fetch로 원천 무응답을 흉내 낸다(실제 원천 호출 없음).
//   node test/warnhub-budget.test.mjs            빠른 시험(단위)
//   FULL=1 node test/warnhub-budget.test.mjs     2026-12-08 사례 재현(구역표·특보자료 모두 무응답 → 55초 안에 오류로 끝나야 함, 약 50초 걸림)
import assert from "node:assert/strict";
process.env.KMA_APIHUB_KEY = process.env.KMA_APIHUB_KEY || "test-key-xxxxxxxx";
const W = await import("../lib/warnhub.js");

let mode = "hang";
let calls = 0;
globalThis.fetch = async (url, { signal } = {}) => {
  calls++;
  if (mode === "ok") return new Response("#START7777\n202612080000,202612080000,0,108,L1100000,W,2,1,=\n#7777END\n", { status: 200 });
  return new Promise((_, rej) => signal.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))));
};

// 1) 예산: 시도마다 2초 무응답, 예산 4.5초 → 1회만 시도하고 끝
{
  calls = 0; const t0 = Date.now();
  await assert.rejects(W._hubText("https://x/a.php?x=1", "원천A", null, { timeoutMs: 2000, tries: 3, budgetMs: 4500 }), /1회 시도/);
  assert.equal(calls, 1); assert.ok(Date.now() - t0 < 3000);
}
// 2) 예산 안에서는 재시도: 예산 10초 → 2초×3회
{
  calls = 0;
  await assert.rejects(W._hubText("https://x/a.php?x=1", "원천A", null, { timeoutMs: 2000, tries: 3, budgetMs: 10000 }), /3회 시도/);
  assert.equal(calls, 3);
}
// 3) deadline이 이미 거의 지났으면 부르지 않고 안내
{
  calls = 0;
  await assert.rejects(W._hubText("https://x/a.php?x=1", "원천A", null, { timeoutMs: 20000, deadline: Date.now() + 1000 }), /처리 시간 한도/);
  assert.equal(calls, 0);
}
// 4) deadline이 시도 시간을 줄인다: 남은 4초 → 한 번, 약 4초
{
  calls = 0; const t0 = Date.now();
  await assert.rejects(W._hubText("https://x/a.php?x=1", "원천A", null, { timeoutMs: 20000, deadline: Date.now() + 4000 }), /1회 시도/);
  assert.equal(calls, 1); assert.ok(Date.now() - t0 < 5000);
}
// 5) 정상 응답은 그대로
{
  mode = "ok";
  const t = await W._hubText("https://x/a.php?x=1", "원천A", null, {});
  assert.ok(t.includes("#START7777"));
}
console.log("단위 시험 5건 통과");

if (process.env.FULL) {
  W._resetZoneCache();
  mode = "hang"; calls = 0;
  const t0 = Date.now();
  await assert.rejects(W.warningEvents({ from: "20261201", to: "20261208" }, null), /wrn_met_data/);
  const ms = Date.now() - t0;
  console.log(`재현 시험: ${calls}회 호출, ${ms}ms 만에 오류로 끝남`);
  assert.ok(ms < 55000, "함수 한도(60초) 안에 끝나야 함");
}
