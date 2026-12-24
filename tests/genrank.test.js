'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const genrank = require('../lib/genrank');

const SRC_DATA = path.join(__dirname, '..', 'data');

function copyData() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'beorilttae-test-'));
  for (const name of ['items.json', 'regions.json', 'fees.json', 'pickup-rules.json']) {
    fs.copyFileSync(path.join(SRC_DATA, name), path.join(dir, name));
  }
  fs.mkdirSync(path.join(dir, 'genrank-cache'), { recursive: true });
  fs.copyFileSync(path.join(SRC_DATA, 'genrank-cache', '2026-12-20.json'), path.join(dir, 'genrank-cache', '2026-12-20.json'));
  return dir;
}

function fakeFetch(week, calls) {
  return async (url, init) => {
    calls.push({ url, auth: init.headers.Authorization });
    if (url.includes('/runs')) {
      return { ok: true, json: async () => ({ runs: [{ week_start: week, status: 'completed', language: 'ko', scope: 'national' }] }) };
    }
    if (url.includes('/categories?')) {
      return { ok: true, json: async () => ({ categories: [{ key: 'products-home-furniture', name_ko: '가구', name_en: 'Furniture', brands: 454, questions: 8, parent_key: 'products-home' }] }) };
    }
    if (url.includes('/rankings')) {
      const key = decodeURIComponent(url.match(/categories\/([^/]+)\//)[1]);
      return { ok: true, json: async () => ({ week_start: week, methodology_version: '7.2', total: 100, category: { key, name_ko: '가구' }, rankings: [{ id: 'e1', slug: '한샘', name: '한샘', rank: 1, score: 245.9, previous_rank: 2 }] }) };
    }
    if (url.includes('/questions')) {
      return { ok: true, json: async () => ({ total: 1, questions: [{ slug: 'home-furniture-best-sofa', text: '패브릭 소파 좋은 브랜드 추천해 줘', status: 'active' }] }) };
    }
    throw new Error('unexpected url ' + url);
  };
}

test('주간 캐시: 2026-12-20 에디션, 18개 카테고리, 모든 요청에 language=ko', () => {
  const dir = copyData();
  const g = genrank.loadGenrank(dir);
  assert.equal(g.week, '2026-12-20');
  assert.equal(Object.keys(g.cache.categories).length, 18);
  assert.equal(g.cache.categories['products-home-furniture'].rankings.rankings[0].name, '한샘');
  assert.equal(g.cache.language, 'ko');
  const runs = g.cache.runs.runs;
  assert.equal(runs[0].week_start, '2026-12-20');
  assert.equal(runs[0].status, 'completed');
});

test('새 completed 주가 있으면 캐시를 자동 갱신하고 키를 파일에 쓰지 않는다', async () => {
  const dir = copyData();
  const calls = [];
  const sleeps = [];
  const key = 'grk_test_secret_should_never_be_written';
  const res = await genrank.checkAndSync({
    dataDir: dir,
    apiBase: 'https://api.test',
    key,
    fetchImpl: fakeFetch('2026-12-27', calls),
    now: new Date('2026-12-27T01:00:00Z'),
    sleepImpl: async (ms) => { sleeps.push(ms); },
  });
  assert.equal(res.checked, true);
  assert.equal(res.updated, true);
  assert.equal(res.latestWeek, '2026-12-27');
  // 요청 사이 2.5초 간격: 호출 38번 - 첫 호출 1번 = 대기 37번
  assert.equal(calls.length, 38);
  assert.equal(sleeps.length, 37);
  assert.ok(sleeps.every((ms) => ms >= 2500), 'calls must be throttled by 2.5s');
  const files = fs.readdirSync(path.join(dir, 'genrank-cache')).sort();
  assert.deepEqual(files, ['2026-12-20.json', '2026-12-27.json']);
  const newCache = JSON.parse(fs.readFileSync(path.join(dir, 'genrank-cache', '2026-12-27.json'), 'utf8'));
  assert.equal(newCache.week_start, '2026-12-27');
  assert.equal(Object.keys(newCache.categories).length, 18);
  assert.equal(newCache.categories['products-home-furniture'].rankings.rankings[0].name, '한샘');
  // 모든 호출에 Bearer 인증 + language=ko
  assert.ok(calls.length >= 37);
  for (const c of calls) {
    assert.equal(c.auth, 'Bearer ' + key);
    assert.ok(c.url.includes('language=ko'), c.url);
  }
  // 키 값이 어떤 파일에도 남지 않는다
  for (const f of fs.readdirSync(dir)) {
    const fp = path.join(dir, f);
    if (fs.statSync(fp).isFile()) assert.ok(!fs.readFileSync(fp, 'utf8').includes(key), f);
  }
  const cacheText = fs.readFileSync(path.join(dir, 'genrank-cache', '2026-12-27.json'), 'utf8');
  assert.ok(!cacheText.includes(key));
  const g2 = genrank.loadGenrank(dir);
  assert.equal(g2.week, '2026-12-27');
});

test('이미 최신 주면 다시 받지 않는다', async () => {
  const dir = copyData();
  const calls = [];
  const res = await genrank.checkAndSync({
    dataDir: dir,
    apiBase: 'https://api.test',
    key: 'grk_x',
    fetchImpl: fakeFetch('2026-12-20', calls),
    now: new Date('2026-12-23T01:00:00Z'),
  });
  assert.equal(res.checked, true);
  assert.equal(res.updated, false);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.includes('/runs'));
});

test('API 오류 시 기존 캐시를 유지하고 오류를 기록한다(stale)', async () => {
  const dir = copyData();
  const sleeps = [];
  const res = await genrank.checkAndSync({
    dataDir: dir,
    apiBase: 'https://api.test',
    key: 'grk_x',
    fetchImpl: async () => ({ ok: false, status: 503, json: async () => ({}) }),
    now: new Date('2026-12-28T01:00:00Z'),
    sleepImpl: async (ms) => { sleeps.push(ms); },
  });
  assert.equal(res.updated, false);
  assert.match(res.error, /503/);
  assert.equal(sleeps[0], 60000); // 503이면 60초 기다렸다 1회 재시도
  const g = genrank.loadGenrank(dir);
  assert.equal(g.week, '2026-12-20');
  assert.match(genrank.state.lastCheckError, /503/);
});

test('429 응답은 Retry-After 만큼 기다렸다 1회 재시도해 성공한다', async () => {
  const dir = copyData();
  const calls = [];
  const sleeps = [];
  const retries = [];
  const base = fakeFetch('2026-12-27', calls);
  let limited = false;
  const limitedFetch = async (url, init) => {
    if (!limited && url.includes('/categories?language=ko')) {
      limited = true;
      return { ok: false, status: 429, headers: { get: (name) => (name.toLowerCase() === 'retry-after' ? '5' : null) }, json: async () => ({}) };
    }
    return base(url, init);
  };
  const res = await genrank.checkAndSync({
    dataDir: dir,
    apiBase: 'https://api.test',
    key: 'grk_x',
    fetchImpl: limitedFetch,
    now: new Date('2026-12-27T01:00:00Z'),
    sleepImpl: async (ms) => { sleeps.push(ms); },
    onRetry: (r) => retries.push(r),
  });
  assert.equal(res.updated, true);
  assert.equal(genrank.loadGenrank(dir).week, '2026-12-27');
  assert.equal(retries.length, 1);
  assert.equal(retries[0].status, 429);
  assert.equal(retries[0].waitMs, 5000);
  assert.ok(sleeps.includes(5000)); // Retry-After 우선
  assert.equal(calls.length, 38); // 429 뒤 같은 요청을 다시 보내 38건을 모두 받음
  assert.equal(limited, true);
});

test('중간에 실패해도 기존 캐시는 그대로 두고, 부분 저장에서 이어 받는다', async () => {
  const dir = copyData();
  let failQuestions = true;
  const calls = [];
  const base = fakeFetch('2026-12-27', calls);
  const flaky = async (url, init) => {
    if (failQuestions && url.includes('/categories/products-home-air/questions')) {
      return { ok: false, status: 500, json: async () => ({}) };
    }
    return base(url, init);
  };
  const r1 = await genrank.checkAndSync({
    dataDir: dir, apiBase: 'https://api.test', key: 'grk_x', fetchImpl: flaky,
    now: new Date('2026-12-27T01:00:00Z'), sleepImpl: async () => {},
  });
  assert.equal(r1.updated, false);
  assert.match(r1.error, /500/);
  // 기존 캐시(2026-12-20)는 파손되지 않음
  assert.equal(genrank.loadGenrank(dir).week, '2026-12-20');
  assert.deepEqual(genrank.listWeeks(dir), ['2026-12-20']);
  assert.ok(!fs.existsSync(path.join(dir, 'genrank-cache', '2026-12-27.json')));
  const partial = JSON.parse(fs.readFileSync(path.join(dir, 'genrank-cache', '2026-12-27.partial.json'), 'utf8'));
  assert.equal(partial.week_start, '2026-12-27');
  assert.equal(Object.keys(partial.categories).length, 1); // 첫 카테고리까지는 부분 저장됨
  assert.equal(partial.categories['products-home-appliances-major'].rankings.rankings[0].name, '한샘');

  // 다시 실행하면 부분 저장에서 이어 받아 완료한다
  failQuestions = false;
  const calls2 = [];
  const r2 = await genrank.checkAndSync({
    dataDir: dir, apiBase: 'https://api.test', key: 'grk_x',
    fetchImpl: fakeFetch('2026-12-27', calls2),
    now: new Date('2026-12-27T02:00:00Z'), sleepImpl: async () => {},
  });
  assert.equal(r2.updated, true);
  assert.equal(r2.resumed, true);
  assert.equal(genrank.loadGenrank(dir).week, '2026-12-27');
  assert.deepEqual(genrank.listWeeks(dir), ['2026-12-27', '2026-12-20']);
  assert.ok(!fs.existsSync(path.join(dir, 'genrank-cache', '2026-12-27.partial.json')));
  // /runs 1 + 남은 17개 카테고리 × 2 = 35 (이미 저장된 카테고리와 /categories는 다시 받지 않음)
  assert.equal(calls2.length, 35);
  assert.ok(calls2.every((c) => !c.url.includes('products-home-appliances-major')));
  const cache2 = JSON.parse(fs.readFileSync(path.join(dir, 'genrank-cache', '2026-12-27.json'), 'utf8'));
  assert.equal(Object.keys(cache2.categories).length, 18);
  assert.ok(!fs.readFileSync(path.join(dir, 'genrank-cache', '2026-12-27.json'), 'utf8').includes('grk_'));
});

test('키가 없으면 갱신을 건너뛰고 캐시는 그대로 읽힌다', async () => {
  const dir = copyData();
  const res = await genrank.checkAndSync({ dataDir: dir, key: '', fetchImpl: async () => { throw new Error('should not call'); } });
  assert.equal(res.checked, false);
  assert.match(res.error, /GENRANK_API_KEY/);
  assert.equal(genrank.loadGenrank(dir).week, '2026-12-20');
});

test('API 확인 실패 상태면 레이아웃에 stale 캐시 안내가 표시된다', () => {
  const path2 = require('path');
  const dataLib = require('../lib/data');
  const { layout } = require('../lib/seo');
  const model = dataLib.loadModel({ dataDir: path2.join(__dirname, '..', 'data') });
  genrank.state.lastCheckError = 'GenRank API 503 /runs?language=ko';
  const html = layout(model, { title: 't', description: 'd', body: 'x' });
  assert.ok(html.includes('status-warn'));
  assert.ok(html.includes('마지막 정상 캐시'));
  assert.ok(html.includes('2026-12-20'));
  genrank.state.lastCheckError = null;
});
