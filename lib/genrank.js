'use strict';

const fs = require('fs');
const path = require('path');

const API_BASE = 'https://www.genrank.com/api/v2';
const META_FILE = 'genrank-meta.json';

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

async function fetchJson(apiBase, key, pathname, fetchImpl) {
  const f = fetchImpl || global.fetch;
  const res = await f(apiBase + pathname, {
    headers: {
      Authorization: 'Bearer ' + key,
      Accept: 'application/json',
      'User-Agent': 'beorilttae-ssr/1.0',
    },
  });
  if (!res.ok) {
    const err = new Error('GenRank API ' + res.status + ' ' + pathname);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

/**
 * /runs?language=ko 로 새 주간 에디션을 확인하고, 새 completed 주가 있으면
 * 현재 캐시에 들어 있는 18개 카테고리의 rankings/questions를 다시 받아 캐시 파일을 만든다.
 * 키는 절대 로그/파일에 쓰지 않는다.
 */
async function checkAndSync(options) {
  const dataDir = (options && options.dataDir) || dataDirDefault();
  const apiBase = (options && options.apiBase) || API_BASE;
  const key = options && options.key;
  const fetchImpl = (options && options.fetchImpl) || global.fetch;
  const now = (options && options.now) || new Date();
  const force = !!(options && options.force);

  if (!key) {
    state.lastCheckAt = now.toISOString();
    state.lastCheckError = 'GENRANK_API_KEY 환경변수가 없어 새 에디션 확인을 건너뜁니다.';
    return { checked: false, error: state.lastCheckError, updated: false };
  }

  try {
    const runs = await fetchJson(apiBase, key, '/runs?language=ko&weeks=2', fetchImpl);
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
      : (options && options.categoryKeys) || [];
    if (!keys.length) {
      return { checked: true, latestWeek, updated: false, error: '갱신할 카테고리 목록이 없습니다.' };
    }

    const cats = await fetchJson(apiBase, key, '/categories?language=ko&limit=1000', fetchImpl);
    const catIndex = {};
    for (const c of cats.categories || []) catIndex[c.key] = c;

    const cache = {
      week_start: latestWeek,
      language: 'ko',
      fetched_at: now.toISOString(),
      runs,
      categories: {},
    };

    for (const k of keys) {
      const rankings = await fetchJson(apiBase, key, `/categories/${encodeURIComponent(k)}/rankings?language=ko&limit=10`, fetchImpl);
      const questions = await fetchJson(apiBase, key, `/categories/${encodeURIComponent(k)}/questions?language=ko`, fetchImpl);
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
    }

    fs.mkdirSync(cacheDir(dataDir), { recursive: true });
    const target = path.join(cacheDir(dataDir), latestWeek + '.json');
    fs.writeFileSync(target, JSON.stringify(cache, null, 1));
    state.lastUpdatedWeek = latestWeek;
    state.lastUpdatedAt = now.toISOString();
    writeMeta(dataDir, {
      lastUpdatedWeek: latestWeek,
      lastUpdatedAt: now.toISOString(),
      lastCheckedAt: state.lastCheckAt,
      latestKnownWeek: latestWeek,
    });
    return { checked: true, latestWeek, updated: true, currentWeek: latestWeek, error: null };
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
  state,
  loadGenrank,
  checkAndSync,
  startAutoRefresh,
  statusSnapshot,
  listWeeks,
};
