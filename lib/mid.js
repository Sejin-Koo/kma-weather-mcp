// kma-weather-mcp / lib/mid.js
//
// 중기예보 서비스(MidFcstInfoService) — 전망(getMidFcst)·육상(getMidLandFcst)·기온(getMidTa)·해상(getMidSeaFcst).
//
// ── 명세 ────────────────────────────────────────────────────────────────────
// ★ tmFc는 12자리 YYYYMMDDHHMM이다. **2026-11-26 18시(상세 중기예보 시행)부터 하루 한 번 18시(1800)만** 발표하고 5~10일 후를 담는다.
//   그 전에는 06시(4~10일 후)·18시 두 번이었다. 과거 발표분 실측(인천 기온): 06시 발표는 2026-11-26 06:00이 마지막.
//   통보문에도 "다음 통보문은 (다음 날) 18시"로 적힌다. **최근 24시간 자료만** 제공한다.
// ★ 전망 stnId: 108 전국·109 서울인천경기·105 강원·131 충북·133 대전세종충남·146 전북·156 광주전남·143 대구경북·159 부산울산경남·184 제주.
// ★ 육상예보 regId는 광역 구역코드(예 11B00000), 기온 regId는 도시 구역코드(예 11B10101), 해상은 해상구역코드.
// 응답의 필드는 일자 번호가 이름에 들어 있다(rnSt4Am, wf7Pm, taMin5, wh4AAm …). 일자별로 다시 묶어서 돌려준다.
//
// 발표 직후에는 자료가 아직 없을 수 있어(코드 03), 가장 최근 발표시각에서 없으면 한 발표 이전으로 한 번 물러선다.

import { UpstreamError, nowKst, fmtYmd, addDays, dashed, toNum } from "./common.js";
import { kmaCall } from "./kma.js";

const MID_STN = { 108: "전국", 109: "서울·인천·경기", 105: "강원", 131: "충북", 133: "대전·세종·충남", 146: "전북", 156: "광주·전남", 143: "대구·경북", 159: "부산·울산·경남", 184: "제주" };
export { MID_STN };

/** 06시 발표가 없어진 시각 — 이 시각부터는 18시 발표만 있다 */
export const ONCE_A_DAY_FROM = "202611261800";
const issued = (tmFc) => tmFc.endsWith("1800") || tmFc < ONCE_A_DAY_FROM;

/** 발표시각 후보를 최신순으로 — 발표 후 30분 이후부터 제공으로 본다 */
export function tmFcCandidates(now = nowKst(), n = 3) {
  const ymd = fmtYmd(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())));
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const all = [];
  for (const dd of [0, -1, -2]) {
    const d = addDays(ymd, dd);
    for (const h of ["1800", "0600"]) {
      const m = (dd === 0 ? 0 : 0) + +h.slice(0, 2) * 60;
      if ((dd < 0 || m + 30 <= minutes) && issued(`${d}${h}`)) all.push(`${d}${h}`);
    }
  }
  return all.slice(0, n);
}

function normTmFc(v) {
  const s = String(v ?? "").replace(/\D/g, "");
  if (!s) return null;
  if (s.length === 10) return `${s}00`;
  if (s.length === 12) return s;
  throw new UpstreamError(`tmFc는 YYYYMMDDHHMM(12자리)이어야 하고 시각은 0600 또는 1800입니다: "${v}"`, "BAD_PARAM");
}

async function withTmFc(op, idParam, id, tmFc, meter) {
  const fixed = normTmFc(tmFc);
  if (fixed && !/(0600|1800)$/.test(fixed)) throw new UpstreamError(`tmFc의 시각은 0600 또는 1800이어야 합니다: "${tmFc}"`, "BAD_PARAM");
  // 없어진 06시 발표를 달라고 하면 오류 대신 지금 받을 수 있는 최신 발표분을 주고 그 사실을 알린다
  const gone = fixed && !issued(fixed);
  const cands = fixed && !gone ? [fixed] : tmFcCandidates();
  const note = gone ? `요청한 ${hhmm(fixed)} 발표분은 없습니다 — 중기예보는 2026-11-26부터 하루 한 번 18시에만 발표합니다. 가장 최근 발표분으로 답했습니다.` : undefined;
  let lastErr;
  for (const c of cands) {
    try {
      const r = await kmaCall("MID", op, { numOfRows: 10, pageNo: 1, [idParam]: id, tmFc: c }, { meter });
      return { tmFc: c, note, items: r.items, host: r.host, tried: cands.slice(0, cands.indexOf(c) + 1) };
    } catch (e) {
      lastErr = e;
      if (e.code === "NO_DATA" && (!fixed || gone)) continue;
      if (e.code === "NO_DATA") e.message += ` (tmFc=${c}. 중기예보는 최근 24시간 발표분만 제공합니다 — 최신 예보면 tm_fc를 빼고, 지난 발표분이면 kma_forecast_archive를 쓰세요)`;
      throw e;
    }
  }
  lastErr.message += ` (시도한 발표시각: ${cands.join(", ")})`;
  throw lastErr;
}

const hhmm = (tmFc) => `${dashed(tmFc.slice(0, 8))} ${tmFc.slice(8, 10)}:${tmFc.slice(10, 12)}`;

export async function getMidOutlook(stnId, tmFc, meter) {
  if (!MID_STN[stnId]) throw new UpstreamError(`전망 stnId는 ${Object.keys(MID_STN).join("·")} 중 하나여야 합니다: "${stnId}"`, "BAD_PARAM");
  const r = await withTmFc("getMidFcst", "stnId", stnId, tmFc, meter);
  const it = r.items[0] || {};
  return { 종류: "중기전망", 지역: MID_STN[stnId], 발표시각: hhmm(r.tmFc), ...(r.note ? { 발표시각안내: r.note } : {}), 전망문: it.wfSv ?? null, 원본키: Object.keys(it) };
}

// 2026-11-26 상세 중기예보부터 날씨누리 화면은 10일 후까지 오전·오후와 더 잘게 나눈 권역(예: 강원영동중부)으로 낸다. 이 API 값은 종전 형식 그대로다.
const MID_SCOPE = "이 조회는 8~10일 후를 하루 단위로만 준다. 기상청이 오전·오후 예보를 내지 않는다는 뜻이 아니다 — 날씨누리 권역별 요약표(https://www.weather.go.kr/w/forecast/overall/mid-term.do?mIdx=2)에는 10일 후까지 오전·오후와 더 잘게 나눈 권역의 날씨·기온이 있다. 그 날짜의 오전·오후가 필요하면 그 페이지를 읽는다.";

/** 육상: rnSt{N}[Am|Pm] 강수확률, wf{N}[Am|Pm] 날씨 */
export async function getMidLand(regId, tmFc, meter) {
  const r = await withTmFc("getMidLandFcst", "regId", regId, tmFc, meter);
  const it = r.items[0] || {};
  const days = {};
  const rest = {};
  for (const [k, v] of Object.entries(it)) {
    const m = k.match(/^(rnSt|wf)(\d+)(Am|Pm)?$/);
    if (!m) { rest[k] = v; continue; }
    const n = Number(m[2]);
    const slot = m[3] === "Am" ? "오전" : m[3] === "Pm" ? "오후" : "종일";
    days[n] ??= {};
    days[n][slot] ??= {};
    days[n][slot][m[1] === "rnSt" ? "강수확률" : "날씨"] = v;
  }
  return {
    종류: "중기육상예보", 구역코드: regId, 발표시각: hhmm(r.tmFc), ...(r.note ? { 발표시각안내: r.note } : {}),
    발표일기준: "N일 후 = 발표일 + N일(오전/오후가 없는 일자는 종일 값)",
    ...(Object.values(days).some((d) => d.종일 && !d.오전) ? { 제공범위안내: MID_SCOPE } : {}),
    일별: Object.keys(days).sort((a, b) => a - b).map((n) => ({ 발표일후: Number(n), ...days[n] })),
    ...(Object.keys(rest).length ? { 기타필드: rest } : {}),
  };
}

/** 기온: taMin{N}·taMax{N}(+ Low/High 신뢰구간) */
export async function getMidTemp(regId, tmFc, meter) {
  const r = await withTmFc("getMidTa", "regId", regId, tmFc, meter);
  const it = r.items[0] || {};
  const days = {};
  const rest = {};
  for (const [k, v] of Object.entries(it)) {
    const m = k.match(/^ta(Min|Max)(\d+)(Low|High)?$/);
    if (!m) { rest[k] = v; continue; }
    const n = Number(m[2]);
    days[n] ??= {};
    const name = (m[1] === "Min" ? "최저기온" : "최고기온") + (m[3] === "Low" ? "_하한범위" : m[3] === "High" ? "_상한범위" : "");
    days[n][name] = v;
  }
  // 8~10일 뒤는 원천이 하한·상한범위를 0으로 채워 보낸다(값 없음). 4~7일도 하한범위가 최저기온보다 높거나 상한범위가 낮으면 범위가 아니다.
  // 그대로 두면 '최저 -8℃, 하한 0℃'처럼 읽힌다(2026-12-28 발견).
  let blank = 0;
  for (const d of Object.values(days)) {
    for (const base of ["최저기온", "최고기온"]) {
      const v = toNum(d[base]), lo = toNum(d[`${base}_하한범위`]), hi = toNum(d[`${base}_상한범위`]);
      if (lo === null && hi === null) continue;
      if ((lo === 0 && hi === 0) || (v !== null && ((lo !== null && lo > v) || (hi !== null && hi < v)))) { d[`${base}_하한범위`] = null; d[`${base}_상한범위`] = null; blank++; }
    }
  }
  return {
    종류: "중기기온예보", 구역코드: regId, 발표시각: hhmm(r.tmFc), ...(r.note ? { 발표시각안내: r.note } : {}),
    ...(blank ? { 안내: "하한·상한범위가 null인 날은 기상청이 범위를 주지 않은 날이다(원천 값 0)." } : {}),
    일별: Object.keys(days).sort((a, b) => a - b).map((n) => ({ 발표일후: Number(n), ...days[n] })),
    ...(Object.keys(rest).length ? { 기타필드: rest } : {}),
  };
}

/** 해상: wh{N}[A|B][Am|Pm] 파고(m), wf{N}[Am|Pm] 날씨 */
export async function getMidSea(regId, tmFc, meter) {
  const r = await withTmFc("getMidSeaFcst", "regId", regId, tmFc, meter);
  const it = r.items[0] || {};
  const days = {};
  const rest = {};
  for (const [k, v] of Object.entries(it)) {
    const m = k.match(/^(wh|wf)(\d+)([AB])?(Am|Pm)?$/);
    if (!m) { rest[k] = v; continue; }
    const n = Number(m[2]);
    const slot = (m[3] ? `구간${m[3]}` : "") + (m[4] === "Am" ? "오전" : m[4] === "Pm" ? "오후" : m[3] ? "" : "종일");
    days[n] ??= {};
    days[n][slot || "종일"] ??= {};
    days[n][slot || "종일"][m[1] === "wh" ? "파고" : "날씨"] = v;
  }
  return {
    종류: "중기해상예보", 구역코드: regId, 발표시각: hhmm(r.tmFc), ...(r.note ? { 발표시각안내: r.note } : {}),
    일별: Object.keys(days).sort((a, b) => a - b).map((n) => ({ 발표일후: Number(n), ...days[n] })),
    ...(Object.keys(rest).length ? { 기타필드: rest } : {}),
  };
}
