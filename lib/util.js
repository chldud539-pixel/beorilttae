'use strict';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function esc(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ESC[c]);
}

function won(n) {
  if (n == null || Number.isNaN(Number(n))) return '-';
  return Number(n).toLocaleString('ko-KR') + '원';
}

function num(n) {
  if (n == null || Number.isNaN(Number(n))) return '-';
  return Number(n).toLocaleString('ko-KR');
}

function pct(n) {
  return (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '') + '%';
}

function brandPath(slug) {
  return '/brand/' + encodeURIComponent(slug);
}

function genrankEntityUrl(slug) {
  return 'https://www.genrank.com/ko-kr/e/' + encodeURIComponent(slug);
}
function genrankCategoryUrl(key) {
  return 'https://www.genrank.com/ko-kr/c/' + encodeURIComponent(key);
}
function genrankQuestionUrl(slug) {
  return 'https://www.genrank.com/ko-kr/q/' + encodeURIComponent(slug);
}

function parseQuery(search) {
  const params = new URLSearchParams(search || '');
  const out = {};
  for (const [k, v] of params.entries()) out[k] = v;
  return out;
}

function parseCartParam(raw, model) {
  if (!raw) return [];
  const out = [];
  for (const part of String(raw).split(',')) {
    const pieces = part.split(':');
    if (pieces.length < 2) continue;
    const itemSlug = pieces[0];
    const variantKey = pieces[1];
    const qty = Math.max(1, Math.min(9, parseInt(pieces[2] || '1', 10) || 1));
    const item = model.itemsBySlug.get(itemSlug);
    if (!item) continue;
    if (!item.variants.some((v) => v.key === variantKey)) continue;
    const existing = out.find((e) => e.item === itemSlug && e.variant === variantKey);
    if (existing) existing.qty = Math.min(9, existing.qty + qty);
    else out.push({ item: itemSlug, variant: variantKey, qty });
  }
  return out;
}

function cartToParam(entries) {
  return entries.map((e) => `${e.item}:${e.variant}:${e.qty}`).join(',');
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).toUpperCase().padStart(7, '0').slice(0, 7);
}

function todayKst() {
  const d = new Date(Date.now() + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function formatDateKo(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return `${y}년 ${Number(m)}월 ${Number(d)}일`;
}

// ---------- 한국어 조사 (받침 유무) ----------

const DIGIT_BATCHIM = { '0': false, '1': true, '2': false, '3': true, '4': false, '5': false, '6': true, '7': true, '8': true, '9': false };

function lastCharOf(word) {
  let s = String(word == null ? '' : word).trim();
  // 끝이 닫는 괄호·따옴표면 그 안쪽 글자 기준
  while (s.length > 0 && /[\)\]}"'”’」』]/.test(s[s.length - 1])) s = s.slice(0, -1).trim();
  if (!s) return '';
  return s[s.length - 1];
}

function hasBatchim(word) {
  const ch = lastCharOf(word);
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  if (code >= 0xAC00 && code <= 0xD7A3) return (code - 0xAC00) % 28 !== 0;
  if (code >= 0x3131 && code <= 0x318E) return code <= 0x314E; // 자음 낱자
  if (ch >= '0' && ch <= '9') return DIGIT_BATCHIM[ch];
  if (/[A-Za-z]/.test(ch)) return /[LlMmNnRr]/.test(ch);
  return false;
}

/**
 * 받침 유무에 맞는 조사를 고른다.
 * forms: '은/는', '이/가', '을/를', '과/와', '으로/로' (받침 있을 때/없을 때)
 */
function josa(word, forms) {
  const pair = String(forms || '').split('/');
  if (pair.length !== 2) return pair[0] || '';
  const batchim = hasBatchim(word);
  if (pair[0] === '으로' && pair[1] === '로') {
    if (!batchim) return '로';
    const ch = lastCharOf(word);
    const code = ch ? ch.charCodeAt(0) : 0;
    const isRieul = code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 === 8;
    return isRieul ? '로' : '으로';
  }
  return batchim ? pair[0] : pair[1];
}

function withJosa(word, forms) {
  return String(word == null ? '' : word) + josa(word, forms);
}

/**
 * GenRank 공개 에디션 주차 표기(YYYY-WW).
 * week_start(일요일) 다음 날(월요일)이 속한 ISO 주차를 쓴다.
 * 예: week_start 2026-12-20 → 2026-52, 2026-12-13 → 2026-51.
 */
function editionWeek(weekStart) {
  if (!weekStart) return '';
  const d = new Date(String(weekStart).slice(0, 10) + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return '';
  d.setUTCDate(d.getUTCDate() + 1);
  const day = d.getUTCDay() || 7;
  const thursday = new Date(d.getTime());
  thursday.setUTCDate(d.getUTCDate() + 4 - day);
  const year = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil((((thursday - yearStart) / 86400000) + 1) / 7);
  return `${year}-${String(week).padStart(2, '0')}`;
}

module.exports = {
  esc, won, num, pct, brandPath, genrankEntityUrl, genrankCategoryUrl, genrankQuestionUrl,
  parseQuery, parseCartParam, cartToParam, hashString, todayKst, formatDateKo, editionWeek,
  hasBatchim, josa, withJosa,
};
