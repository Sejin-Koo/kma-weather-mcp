// 중기예보 하루 한 번(18시) 발표 전환(2026-11-26)과, 끝 시각이 미래면 조용히 0건이던 지난 예보 조회(2026-12-29).
// 네트워크 없이. 실행: node test/mid-once-a-day.test.mjs
import assert from "node:assert/strict";
process.env.KMA_APIHUB_KEY = "h"; process.env.DATA_PORTAL_KEY = "d";
const { tmFcCandidates, getMidOutlook, ONCE_A_DAY_FROM } = await import("../lib/mid.js");
const { clampToNow } = await import("../lib/archive.js");
const at = (y, m, d, h, mi = 0) => new Date(Date.UTC(y, m - 1, d, h, mi));
assert.equal(ONCE_A_DAY_FROM, "202611261800");
assert.deepEqual(tmFcCandidates(at(2026, 12, 29, 15, 46)), ["202612281800", "202612271800"]);
assert.deepEqual(tmFcCandidates(at(2026, 12, 29, 18, 40)), ["202612291800", "202612281800", "202612271800"]);
assert.deepEqual(tmFcCandidates(at(2026, 11, 26, 20)), ["202611261800", "202611260600", "202611251800"]); // 전환 당일은 06시분이 있었다
const seen = [];
globalThis.fetch = async (u) => { seen.push(new URL(String(u)).searchParams.get("tmFc")); return new Response(JSON.stringify({ response: { header: { resultCode: "00", resultMsg: "OK" }, body: { totalCount: 1, items: { item: [{ wfSv: "맑음" }] } } } }), { status: 200, headers: { "content-type": "application/json" } }); };
let r = await getMidOutlook(109, "202612290600", undefined);
assert.equal(r.전망문, "맑음"); assert.match(r.발표시각안내, /하루 한 번 18시/); assert.ok(seen[0].endsWith("1800"));
r = await getMidOutlook(109, "202612281800", undefined); assert.equal(r.발표시각안내, undefined); assert.equal(seen[1], "202612281800");
assert.equal(clampToNow("2026122923", at(2026, 12, 29, 19, 5)), "2026122919"); assert.equal(clampToNow("2026122818", at(2026, 12, 29, 19)), "2026122818");
console.log("통과");
