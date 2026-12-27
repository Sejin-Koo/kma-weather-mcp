// 옛 지역 이름·발표시각 정하기 — 네트워크 없이. 실행: node test/old-names-base.test.mjs
import assert from "node:assert/strict";
import { findAreas as f } from "../lib/geo.js"; import { resolveBase as b } from "../lib/short.js";
const top = (q) => f(q, 5).rows.map((r) => r.full);
assert.equal(top("인천 서구")[0], "인천광역시 서해구"); assert.equal(top("인천 서구")[1], "인천광역시 검단구"); assert.match(f("인천 서구").안내, /검단구/);
assert.equal(top("인천 동구")[0], "인천광역시 제물포구"); assert.deepEqual(top("인천광역시 중구").slice(0, 2), ["인천광역시 제물포구", "인천광역시 영종구"]);
assert.equal(top("인천남구")[0], "인천광역시 미추홀구"); assert.match(top("인천 서구 청라1동")[0], /서해구 청라1동/); assert.match(top("인천 중구 영종1동")[0], /영종구 영종1동/);
assert.equal(top("인천 남동구")[0], "인천광역시 남동구"); assert.match(top("경상북도 군위군")[0], /^대구광역시 군위군/); assert.match(top("경북 군위")[0], /^대구/);
assert.match(top("부산 서구")[0], /부산광역시 서구/); assert.equal(f("부산 서구").안내, undefined);
const now = new Date(Date.UTC(2026, 11, 28, 9, 0)); // KST 09:00을 UTC 칸에 담은 값(nowKst와 같은 꼴)
assert.deepEqual(b("short", {}, now), { base_date: "20261228", base_time: "0800" });
let r = b("short", { base_date: "20261227" }, now); assert.equal(r.base_time, "2300"); assert.ok(r.note && r.sameDay);
r = b("ultra", { base_date: "20261228" }, now); assert.equal(r.base_time, "0830");
assert.equal(b("now", { base_date: "20261227" }, now).base_time, "2300");
assert.equal(b("short", { base_time: "0500" }, now).base_date, "20261228"); assert.equal(b("short", { base_time: "1700" }, now).base_date, "20261227");
assert.throws(() => b("short", { base_date: "20261229" }, now), /발표일/);
console.log("통과");
