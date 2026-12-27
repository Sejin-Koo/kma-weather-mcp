// 영향예보 대상일·일수·내일+모레 나눠 받기 — 네트워크 없이. 실행: node test/impact-day.test.mjs
import assert from "node:assert/strict";
import { targetDay, bothDays, peakByZone, noDayAfterNote } from "../lib/impact.js";
assert.equal(targetDay("20260831", 2), "20260901"); assert.equal(targetDay("20260806", 1), "20260806");
const asked = []; assert.deepEqual(await bothDays(3, async (e) => (asked.push(e), [e])), [1, 2]); assert.deepEqual(asked, [1, 2]);
await assert.rejects(bothDays(4, async () => []));
const mk = (tmEf, ef, lvl) => ({ par: "hw", area: 1, reg: "A", lvl, tmEf, ef, day: targetDay(tmEf, ef) });
// 8/5 발표(내일 6일·모레 7일), 8/6 발표(내일 7일·모레 8일) — 경고가 6·7·7·8일이면 3일
const p = peakByZone([mk("20260806", 1, 3), mk("20260806", 2, 3), mk("20260807", 1, 3), mk("20260807", 2, 3)]).get("hw|1|A");
assert.equal(p.days.size, 3); assert.equal(p.day, "20260806");
const q = peakByZone([mk("20260806", 1, 3), mk("20260807", 1, 4)]).get("hw|1|A"); assert.equal(q.lvl, 4); assert.equal(q.days.size, 1);
assert.equal(noDayAfterNote(1, []), null); assert.equal(noDayAfterNote(3, [{ ef: 1 }, { ef: 2 }]), null);
assert.match(noDayAfterNote(2, []), /위험이 없다는 뜻이 아니다/); assert.match(noDayAfterNote(3, [{ ef: 1 }]), /모레/);
console.log("통과");
