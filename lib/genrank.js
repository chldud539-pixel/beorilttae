'use strict';

const fs = require('fs');
const path = require('path');

const API_BASE = 'https://www.genrank.com/api/v2';
const META_FILE = 'genrank-meta.json';

// 대회 API 한도는 분당 30건. 요청 사이 2.5초를 띄워 분당 24건 이하로 맞춘다.
const MIN_CALL_GAP_MS = 2500;
// 429/503 이면 Retry-After 또는 60초를 기다린 뒤 1회 재시도한다.
const DEFAULT_RETRY_WAIT_MS = 60000;
const MAX_RETRIES = 1;
const RETRYABLE_STATUS = [429, 503];

const state = {
  lastCheckAt: null,
  lastCheckError: null,
  lastUpdatedWeek: null,
  lastUpdatedAt: null,
  autoRefresh: false,
  nextCheckAt: null,
};

function dataDirDefault() {
  return process.env.BEORILTTAE_DATA_DIR || path.join(__dirname, '..', 'data');
}

function cacheDir(dataDir) {
  return path.join(dataDir, 'genrank-cache');
}

function listWeeks(dataDir) {
  const dir = cacheDir(dataDir);
  try {
    return fs.readdirSync(dir)
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .map((f) => f.slice(0, 10))
      .sort()
      .reverse();
  } catch (_) {
    return [];
  }
}

function readJsonFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_) {
    return null;
  }
}

function readMeta(dataDir) {
  try {
    return JSON.parse(fs.readFileSync(path.join(dataDir, META_FILE), 'utf8'));
  } catch (_) {
    return {};
  }
}

function writeMeta(dataDir, patch) {
  const meta = Object.assign({}, readMeta(dataDir), patch);
  try {
    fs.writeFileSync(path.join(dataDir, META_FILE), JSON.stringify(meta, null, 1));
  } catch (_) { /* 쓰기 실패는 치명적이지 않다 */ }
  return meta;
}

/**
 * 캐시된 가장 최신 주간 에디션을 읽는다. 파일이 없거나 깨져 있으면 null.
 */
function loadGenrank(dataDir) {
  const weeks = listWeeks(dataDir);
  if (!weeks.length) {
    return {
      week: null,
      fetchedAt: null,
      cache: null,
      file: null,
      error: '주간 에디션 캐시가 없습니다.',
      state: Object.assign({}, state),
    };
  }
  for (const week of weeks) {
    const file = path.join(cacheDir(dataDir), week + '.json');
    try {
      const cache = JSON.parse(fs.readFileSync(file, 'utf8'));
      const meta = readMeta(dataDir);
      return {
        week,
        fetchedAt: cache.fetched_at || null,
        cache,
        file,
        error: null,
        state: Object.assign({}, state, {
          lastUpdatedWeek: state.lastUpdatedWeek || meta.lastUpdatedWeek || week,
          lastUpdatedAt: state.lastUpdatedAt || meta.lastUpdatedAt || null,
        }),
        meta,
        missingWeek: weeks.length > 1,
      };
    } catch (err) {
      // 다음으로 오래된 파일 시도
    }
  }
  return {
    week: null,
    fetchedAt: null,
    cache: null,
    file: null,
    error: '주간 에디션 캐시를 읽을 수 없습니다.',
    state: Object.assign({}, state),
  };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryAfterMs(res) {
  try {
    const raw = res && res.headers && typeof res.headers.get === 'function' ? res.headers.get('retry-after') : null;
    if (!raw) return null;
    const sec = parseInt(raw, 10);
    if (Number.isFinite(sec) && sec > 0) return Math.min(sec * 1000, 120000);
  } catch (_) { /* 헤더를 읽을 수 없으면 기본 대기 */ }
  return null;
}

async function fetchJson(apiBase, key, pathname, fetchImpl, opts) {
  const o = opts || {};
  const f = fetchImpl || global.fetch;
  const maxRetries = o.maxRetries == null ? MAX_RETRIES : o.maxRetries;
  const wait = o.sleepImpl || sleep;
  let attempt = 0;
  for (;;) {
    const res = await f(apiBase + pathname, {
      headers: {
        Authorization: 'Bearer ' + key,
        Accept: 'application/json',
        'User-Agent': 'beorilttae-ssr/1.0',
      },
    });
    if (res && res.ok) return res.json();
    const status = res && res.status;
    if (RETRYABLE_STATUS.includes(status) && attempt < maxRetries) {
      attempt += 1;
      const waitMs = retryAfterMs(res) || (o.retryWaitMs != null ? o.retryWaitMs : DEFAULT_RETRY_WAIT_MS);
      if (typeof o.onRetry === 'function') o.onRetry({ pathname, status, waitMs, attempt });
      await wait(waitMs);
      continue;
    }
    const err = new Error('GenRank API ' + status + ' ' + pathname);
    err.status = status;
    throw err;
  }
}

/**
 * /runs?language=ko 로 새 주간 에디션을 확인하고, 새 completed 주가 있으면
 * 현재 캐시에 들어 있는 18개 카테고리의 rankings/questions를 다시 받아 캐시 파일을 만든다.
 * 요청 사이 2.5초 간격 · 429/503 1회 재시도 · 카테고리별 부분 저장 후 원자적 교체.
 * 키는 절대 로그/파일에 쓰지 않는다.
 */
async function checkAndSync(options) {
  const opts = options || {};
  const dataDir = opts.dataDir || dataDirDefault();
  const apiBase = opts.apiBase || API_BASE;
  const key = opts.key;
  const fetchImpl = opts.fetchImpl || global.fetch;
  const now = opts.now || new Date();
  const force = !!opts.force;
  const gapMs = opts.gapMs != null ? opts.gapMs : (opts.delayMs != null ? opts.delayMs : MIN_CALL_GAP_MS);
  const wait = opts.sleepImpl || sleep;
  const onRetry = typeof opts.onRetry === 'function' ? opts.onRetry : null;

  if (!key) {
    state.lastCheckAt = now.toISOString();
    state.lastCheckError = 'GENRANK_API_KEY 환경변수가 없어 새 에디션 확인을 건너뛰고 있습니다.';
    return { checked: false, error: state.lastCheckError, updated: false };
  }

  let callCount = 0;
  async function callApi(pathname) {
    if (callCount > 0 && gapMs > 0) await wait(gapMs);
    callCount += 1;
    return fetchJson(apiBase, key, pathname, fetchImpl, {
      maxRetries: opts.maxRetries != null ? opts.maxRetries : MAX_RETRIES,
      retryWaitMs: opts.retryWaitMs,
      sleepImpl: wait,
      onRetry,
    });
  }

  try {
    const runs = await callApi('/runs?language=ko&weeks=2');
    state.lastCheckAt = now.toISOString();
    state.lastCheckError = null;

    const latestRun = (runs.runs || [])
      .filter((r) => r.language === 'ko' && r.scope === 'national' && r.status === 'completed')
      .sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)))[0];
    if (!latestRun) {
      return { checked: true, latestWeek: null, updated: false, error: null };
    }
    const latestWeek = latestRun.week_start;
    const current = loadGenrank(dataDir);
    if (!force && current.week && String(latestWeek) <= String(current.week)) {
      writeMeta(dataDir, { lastCheckedAt: state.lastCheckAt, latestKnownWeek: latestWeek });
      return { checked: true, latestWeek, updated: false, currentWeek: current.week, error: null };
    }

    const keys = current.cache && current.cache.categories
      ? Object.keys(current.cache.categories)
      : (opts.categoryKeys) || [];
    if (!keys.length) {
      return { checked: true, latestWeek, updated: false, error: '갱신할 카테고리 목록이 없습니다.' };
    }

    const dir = cacheDir(dataDir);
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, latestWeek + '.json');
    // 부분 저장 파일(.partial.json)은 listWeeks() 정규식(/^\d{4}-\d{2}-\d{2}\.json$/)에 잡히지 않는다.
    const partialPath = path.join(dir, latestWeek + '.partial.json');

    let catIndex;
    let cache;
    let resumed = false;
    const partial = readJsonFile(partialPath);
    if (partial && partial.week_start === latestWeek && partial.categories && typeof partial.categories === 'object') {
      catIndex = partial.cat_index || {};
      cache = {
        week_start: latestWeek,
        language: 'ko',
        fetched_at: now.toISOString(),
        runs: partial.runs || runs,
        categories: partial.categories,
      };
      resumed = true;
    } else {
      const cats = await callApi('/categories?language=ko&limit=1000');
      catIndex = {};
      for (const c of cats.categories || []) catIndex[c.key] = c;
      cache = {
        week_start: latestWeek,
        language: 'ko',
        fetched_at: now.toISOString(),
        runs,
        categories: {},
      };
    }

    const savePartial = () => {
      const doc = {
        week_start: latestWeek,
        language: 'ko',
        fetched_at: now.toISOString(),
        runs: cache.runs,
        cat_index: catIndex,
        categories: cache.categories,
      };
      const tmp = partialPath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(doc));
      fs.renameSync(tmp, partialPath);
    };

    for (const k of keys) {
      const done = cache.categories[k];
      if (done && done.rankings && done.questions) continue;
      const rankings = await callApi(`/categories/${encodeURIComponent(k)}/rankings?language=ko&limit=10`);
      const questions = await callApi(`/categories/${encodeURIComponent(k)}/questions?language=ko`);
      const ci = catIndex[k] || {};
      cache.categories[k] = {
        key: k,
        name_ko: ci.name_ko || (rankings.category && rankings.category.name_ko) || k,
        name_en: ci.name_en || (rankings.category && rankings.category.name_en) || '',
        parent_key: ci.parent_key || null,
        brands: ci.brands != null ? ci.brands : rankings.total,
        questions_active: ci.questions != null ? ci.questions : (questions.questions || []).filter((q) => q.status === 'active').length,
        rankings,
        questions,
      };
      savePartial(); // 카테고리 하나 끝날 때마다 부분 저장 — 중간에 끊겨도 다음 실행에서 이어 받는다
    }

    // 임시 파일에 다 쓴 뒤 rename — 기존 캐시 파일은 이 순간까지 손대지 않는다.
    const finalTmp = target + '.tmp';
    fs.writeFileSync(finalTmp, JSON.stringify(cache, null, 1));
    fs.renameSync(finalTmp, target);
    try { fs.unlinkSync(partialPath); } catch (_) { /* 이미 없으면 무시 */ }

    state.lastUpdatedWeek = latestWeek;
    state.lastUpdatedAt = now.toISOString();
    writeMeta(dataDir, {
      lastUpdatedWeek: latestWeek,
      lastUpdatedAt: now.toISOString(),
      lastCheckedAt: state.lastCheckAt,
      latestKnownWeek: latestWeek,
    });
    return { checked: true, latestWeek, updated: true, currentWeek: latestWeek, error: null, resumed };
  } catch (err) {
    state.lastCheckAt = now.toISOString();
    state.lastCheckError = err && err.message ? err.message : String(err);
    writeMeta(dataDir, { lastCheckedAt: state.lastCheckAt, lastCheckError: state.lastCheckError });
    return { checked: true, updated: false, error: state.lastCheckError };
  }
}

function startAutoRefresh(options) {
  const opts = options || {};
  const intervalMs = opts.intervalMs || 6 * 60 * 60 * 1000;
  state.autoRefresh = true;
  const run = () => {
    checkAndSync(opts).then((r) => {
      if (r && r.error && opts.onError) opts.onError(r.error);
      else if (r && r.updated && opts.onUpdate) opts.onUpdate(r);
    }).catch(() => {});
    state.nextCheckAt = new Date(Date.now() + intervalMs).toISOString();
  };
  run();
  const timer = setInterval(run, intervalMs);
  if (timer.unref) timer.unref();
  return timer;
}

function statusSnapshot(dataDir) {
  return Object.assign({}, state, {
    cacheDir: cacheDir(dataDir || dataDirDefault()),
    cachedWeeks: listWeeks(dataDir || dataDirDefault()),
  });
}

module.exports = {
  API_BASE,
  MIN_CALL_GAP_MS,
  DEFAULT_RETRY_WAIT_MS,
  state,
  loadGenrank,
  checkAndSync,
  startAutoRefresh,
  statusSnapshot,
  listWeeks,
};
