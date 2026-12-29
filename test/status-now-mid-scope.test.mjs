// 특보현황(status_at)에 시각을 안 주면 원천이 30분 뒤 시각을 적던 것, 중기 육상 8~10일 후의 제공 범위 안내(2026-12-29).
// 네트워크 없이. 실행: node test/status-now-mid-scope.test.mjs
import assert from "node:assert/strict";
process.env.KMA_APIHUB_KEY = "h"; process.env.DATA_PORTAL_KEY = "d";
const { warningStatusAt } = await import("../lib/warnhub.js");
const { getMidLand } = await import("../lib/mid.js");
let sent = "", item = {};
globalThis.fetch = async (u) => {
  const q = new URL(String(u));
  if (q.pathname.includes("wrn_now_data_new")) { sent = q.searchParams.get("tm"); // 원천 형식: EUC-KR 글, "#기준시각:" 줄
    return new Response(Buffer.concat([Buffer.from("#START7777\n#"), Buffer.from("b1e2c1d8bdc3b0a2", "hex"), Buffer.from(`:${sent || "209901010000"}\n#7777END\n`)]), { status: 200 }); }
  return new Response(JSON.stringify({ response: { header: { resultCode: "00", resultMsg: "OK" }, body: { totalCount: 1, items: { item: [item] } } } }), { status: 200, headers: { "content-type": "application/json" } });
};
const kst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace(/[-T:]/g, "");
const t0 = kst(); const r = await warningStatusAt({}, undefined); const t1 = kst();
assert.ok(sent >= t0 && sent <= t1, `지금 시각을 보내야 함: ${sent}`); assert.equal(r.기준시각.replace(/\D/g, ""), sent);
await warningStatusAt({ tm: "202612291852" }, undefined); assert.equal(sent, "202612291852");
item = { wf5Am: "맑음", wf5Pm: "맑음", rnSt5Am: 10, rnSt5Pm: 10, wf8: "맑음", rnSt8: 10 };
let m = await getMidLand("11D20000", null, undefined); assert.match(m.제공범위안내, /오전·오후/);
item = { wf5Am: "맑음", wf5Pm: "맑음" }; m = await getMidLand("11D20000", null, undefined); assert.equal(m.제공범위안내, undefined);
console.log("통과");
