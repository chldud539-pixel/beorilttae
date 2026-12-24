'use strict';

const fs = require('fs');
const path = require('path');
const { pickupStatus } = require('./pickup');
const genrankLib = require('./genrank');
const { hashString, formatDateKo, editionWeek } = require('./util');

function dataDir() {
  return process.env.BEORILTTAE_DATA_DIR || path.join(__dirname, '..', 'data');
}

function readJson(dir, name) {
  return JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
}

function loadModel(opts) {
  const dir = (opts && opts.dataDir) || dataDir();
  const itemsDoc = readJson(dir, 'items.json');
  const regionsDoc = readJson(dir, 'regions.json');
  const feesDoc = readJson(dir, 'fees.json');
  const pickupRules = readJson(dir, 'pickup-rules.json');
  const genrank = genrankLib.loadGenrank(dir);

  const items = itemsDoc.items;
  const regions = regionsDoc.regions;
  const model = {
    dir,
    items,
    itemsBySlug: new Map(items.map((i) => [i.slug, i])),
    groups: itemsDoc.groups,
    regions,
    regionsBySlug: new Map(regions.map((r) => [r.slug, r])),
    fees: feesDoc.regions,
    feesMeta: feesDoc.meta,
    regionsMeta: regionsDoc.meta,
    pickupRules,
    genrank,
    week: genrank.week,
    cache: genrank.cache,
  };
  model.brandIndex = buildBrandIndex(model);
  model.categoryKeys = model.cache && model.cache.categories ? Object.keys(model.cache.categories) : [];
  model.questionIndex = buildQuestionIndex(model);
  return model;
}

// ---------- 수수료 조회 ----------

function officialEntry(model, regionSlug, itemSlug, variantKey) {
  const r = model.fees[regionSlug];
  if (!r) return null;
  const it = r[itemSlug];
  if (!it) return null;
  return it[variantKey] || null;
}

function collectOfficial(model, itemSlug, variantKey) {
  const rows = [];
  for (const region of model.regions) {
    const e = officialEntry(model, region.slug, itemSlug, variantKey);
    if (e && e.fee != null) rows.push({ region, entry: e, fee: e.fee });
  }
  return rows;
}

function feeStats(model, itemSlug, variantKey) {
  const rows = collectOfficial(model, itemSlug, variantKey);
  if (!rows.length) return { count: 0, min: null, max: null, avg: null, minRegion: null, maxRegion: null, diff: null, ratio: null };
  rows.sort((a, b) => a.fee - b.fee);
  const fees = rows.map((r) => r.fee);
  const avgRaw = fees.reduce((a, b) => a + b, 0) / fees.length;
  const avg = Math.round(avgRaw / 100) * 100;
  const min = rows[0];
  const max = rows[rows.length - 1];
  return {
    count: rows.length,
    min: min.fee,
    max: max.fee,
    avg,
    avgRaw,
    minRegion: min.region,
    maxRegion: max.region,
    diff: max.fee - min.fee,
    ratio: min.fee > 0 ? max.fee / min.fee : null,
    rows,
  };
}

function resolveFee(model, regionSlug, itemSlug, variantKey) {
  const entry = officialEntry(model, regionSlug, itemSlug, variantKey);
  if (entry && entry.fee != null) {
    return {
      amount: entry.fee,
      label: entry.label,
      note: entry.note || '',
      basis: 'official',
      isFallback: false,
    };
  }
  const stats = feeStats(model, itemSlug, variantKey);
  if (stats.count > 0) {
    return {
      amount: stats.avg,
      label: '공식 표 미기재 (10개 지자체 평균 폴백)',
      note: '이 지자체 표에 해당 품목·규격이 없어 같은 규격의 공시 평균으로 계산했습니다. 신고 전 지자체에 유사 품목 적용을 확인하세요.',
      basis: 'average',
      isFallback: true,
      avgFrom: stats.count,
      avgRange: [stats.min, stats.max],
    };
  }
  return {
    amount: null,
    label: '수수료 정보 없음',
    note: '이 품목·규격의 공시 수수료가 수집 범위에 없습니다.',
    basis: 'none',
    isFallback: true,
  };
}

// ---------- GenRank ----------

function getCategory(model, key) {
  if (!model.cache || !model.cache.categories) return null;
  return model.cache.categories[key] || null;
}

function categoryName(cat, key) {
  if (cat && cat.name_ko) return cat.name_ko;
  const it = model_fallbackName(key);
  return it || key;
}
function model_fallbackName(key) {
  const map = {
    'products-home-appliances-major': '대형 가전',
    'products-home-air': '공기청정기 및 냉난방 가전',
    'products-home-appliances-small': '소형 주방가전',
    'products-home-vacuums': '청소기 및 로봇청소기',
    'products-home-furniture': '가구',
    'products-home-mattresses': '매트리스',
    'products-baby-strollers': '유모차 및 카시트',
    'products-baby-nursery': '유아 가구 및 아기침대',
    'products-health-massage': '마사지 및 리커버리 기기',
    'products-sports-fitness': '홈트레이닝 및 피트니스 기구',
    'products-sports-cycling': '자전거 및 사이클링 장비',
    'products-music': '악기',
    'products-home-water-purifiers': '정수기',
    'products-home-bidets': '비데',
    'products-home-bedding': '침구 및 타월',
    'products-home-lighting': '조명',
    'products-home-storage': '수납 및 정리용품',
    'products-electronics-tvs': 'TV 및 디스플레이',
  };
  return map[key] || key;
}

function categoryRankings(cat) {
  if (!cat || !cat.rankings) return [];
  return cat.rankings.rankings || [];
}

function categoryLeader(model, key) {
  const cat = getCategory(model, key);
  const list = categoryRankings(cat);
  return list[0] || null;
}

function categoryLeaderInfo(model, key) {
  const cat = getCategory(model, key);
  const leader = categoryLeader(model, key);
  if (!cat || !leader) return null;
  return {
    week: model.week,
    categoryKey: key,
    categoryName: cat.name_ko || model_fallbackName(key),
    totalBrands: (cat.rankings && cat.rankings.total) || cat.brands || 0,
    methodology: (cat.rankings && cat.rankings.methodology_version) || '',
    leader,
    top: categoryRankings(cat).slice(0, 10),
  };
}

function activeQuestions(cat) {
  if (!cat || !cat.questions || !Array.isArray(cat.questions.questions)) return [];
  return cat.questions.questions.filter((q) => q.status === 'active');
}

function findQuestion(cat, slug) {
  if (!slug || !cat || !cat.questions || !Array.isArray(cat.questions.questions)) return null;
  return cat.questions.questions.find((q) => q.slug === slug) || null;
}

function buildQuestionIndex(model) {
  const index = new Map();
  if (!model.cache || !model.cache.categories) return index;
  for (const key of Object.keys(model.cache.categories)) {
    const cat = model.cache.categories[key];
    const name = cat && cat.name_ko ? cat.name_ko : model_fallbackName(key);
    for (const q of activeQuestions(cat)) {
      if (!q || !q.slug || index.has(q.slug)) continue;
      index.set(q.slug, {
        slug: q.slug,
        text: q.text,
        question: q,
        categoryKey: key,
        categoryName: name,
      });
    }
  }
  return index;
}

function allQuestions(model) {
  if (!model.questionIndex) model.questionIndex = buildQuestionIndex(model);
  return Array.from(model.questionIndex.values());
}

function findQuestionEntry(model, slug) {
  if (!model.questionIndex) model.questionIndex = buildQuestionIndex(model);
  return model.questionIndex.get(slug) || null;
}

function buildBrandIndex(model) {
  const index = new Map();
  if (!model.cache || !model.cache.categories) return index;
  for (const key of Object.keys(model.cache.categories)) {
    const cat = model.cache.categories[key];
    for (const row of categoryRankings(cat)) {
      let b = index.get(row.slug);
      if (!b) {
        b = { slug: row.slug, id: row.id, name: row.name, entries: [] };
        index.set(row.slug, b);
      }
      b.entries.push({
        categoryKey: key,
        categoryName: cat.name_ko || model_fallbackName(key),
        rank: row.rank,
        score: row.score,
        previousRank: row.previous_rank,
      });
    }
  }
  for (const b of index.values()) b.entries.sort((a, c) => a.rank - c.rank);
  return index;
}

function itemsForCategory(model, key) {
  return model.items.filter((i) => i.genrankCategory === key);
}

function categoryPickupClass(model, key) {
  const list = itemsForCategory(model, key);
  if (!list.length) return 'none';
  const rules = list.map((i) => i.pickup.rule);
  if (rules.some((r) => r === 'never')) return 'sticker';
  if (rules.some((r) => r === 'bulk5')) return 'conditional';
  return 'free';
}

// ---------- 영수증 ----------

function receipt(model, params) {
  const region = model.regionsBySlug.get(params.regionSlug) || model.regions[0];
  const item = model.itemsBySlug.get(params.itemSlug);
  if (!item) return null;
  const variant = item.variants.find((v) => v.key === params.variantKey) || item.variants[0];
  const fee = resolveFee(model, region.slug, item.slug, variant.key);
  const pickup = pickupStatus(item);
  const cat = getCategory(model, item.genrankCategory);
  const leaderInfo = categoryLeaderInfo(model, item.genrankCategory);
  const question = findQuestion(cat, item.genrankQuestion);

  let payNow;
  let saved;
  let potential = 0;
  if (pickup.rule === 'single') {
    payNow = 0;
    saved = fee.amount || 0;
  } else if (pickup.rule === 'bulk5') {
    payNow = fee.amount || 0;
    saved = 0;
    potential = fee.amount || 0;
  } else {
    payNow = fee.amount || 0;
    saved = 0;
  }

  const receiptNo = 'BT-' + (region.slug.slice(0, 2).toUpperCase()) + '-' + hashString([region.slug, item.slug, variant.key, model.week || ''].join('|'));

  return {
    region,
    item,
    variant,
    fee,
    pickup,
    payNow,
    saved,
    potential,
    receiptNo,
    servedAt: model.week || null,
    genrank: leaderInfo ? {
      week: model.week,
      categoryKey: item.genrankCategory,
      categoryName: leaderInfo.categoryName,
      totalBrands: leaderInfo.totalBrands,
      methodology: leaderInfo.methodology,
      leader: leaderInfo.leader,
      top: leaderInfo.top.slice(0, 3),
      question: question ? { slug: question.slug, text: question.text } : null,
      categoryUrl: genrankLibCategoryUrl(item.genrankCategory),
      questionUrl: question ? genrankLibQuestionUrl(question.slug) : null,
      leaderUrl: genrankLibEntityUrl(leaderInfo.leader.slug),
      editionUrl: 'https://www.genrank.com/ko-kr/w/' + encodeURIComponent(editionWeek(model.week) || '') + '/c/' + encodeURIComponent(item.genrankCategory),
    } : null,
  };
}

function genrankLibCategoryUrl(key) {
  return 'https://www.genrank.com/ko-kr/c/' + encodeURIComponent(key);
}
function genrankLibQuestionUrl(slug) {
  return 'https://www.genrank.com/ko-kr/q/' + encodeURIComponent(slug);
}
function genrankLibEntityUrl(slug) {
  return 'https://www.genrank.com/ko-kr/e/' + encodeURIComponent(slug);
}

// ---------- 장바구니 ----------

function cart(model, regionSlug, entries) {
  const region = model.regionsBySlug.get(regionSlug) || model.regions[0];
  const raw = [];
  for (const e of entries || []) {
    const r = receipt(model, { regionSlug: region.slug, itemSlug: e.item, variantKey: e.variant });
    if (!r) continue;
    raw.push({ r, qty: e.qty || 1 });
  }
  const bulkQty = raw.filter((x) => x.r.pickup.rule === 'bulk5').reduce((a, x) => a + x.qty, 0);
  const bulkFree = bulkQty >= (model.pickupRules.bulk5Min || 5);
  let stickerTotal = 0;
  let payTotal = 0;
  let savedTotal = 0;
  const lines = raw.map(({ r, qty }) => {
    const unit = r.fee.amount || 0;
    const sticker = unit * qty;
    let pay;
    let saved;
    let mode;
    if (r.pickup.rule === 'single') {
      pay = 0; saved = sticker; mode = 'free';
    } else if (r.pickup.rule === 'bulk5') {
      if (bulkFree) { pay = 0; saved = sticker; mode = 'bulk5-free'; }
      else { pay = sticker; saved = 0; mode = 'bulk5-paid'; }
    } else {
      pay = sticker; saved = 0; mode = 'sticker';
    }
    stickerTotal += sticker;
    payTotal += pay;
    savedTotal += saved;
    return { receipt: r, qty, unit, sticker, pay, saved, mode };
  });
  return {
    region,
    lines,
    stickerTotal,
    payTotal,
    savedTotal,
    bulkQty,
    bulkFree,
    bulkNeed: Math.max(0, (model.pickupRules.bulk5Min || 5) - bulkQty),
    entryCount: lines.reduce((a, l) => a + l.qty, 0),
  };
}

// ---------- 데이터 기반 발견 ----------

function insights(model) {
  const categories = model.categoryKeys.map((key) => {
    const cat = getCategory(model, key);
    const leader = categoryLeader(model, key);
    return {
      key,
      name: cat ? cat.name_ko : model_fallbackName(key),
      leader,
      pickupClass: categoryPickupClass(model, key),
      items: itemsForCategory(model, key).map((i) => i.slug),
    };
  });
  const pickupCounts = { free: 0, conditional: 0, sticker: 0, none: 0 };
  for (const c of categories) pickupCounts[c.pickupClass] += 1;

  const spreads = [];
  for (const item of model.items) {
    for (const variant of item.variants) {
      const s = feeStats(model, item.slug, variant.key);
      if (s.count >= 8 && s.max > s.min) {
        spreads.push({
          item, variant, stats: s,
          diff: s.max - s.min,
          ratio: s.ratio,
        });
      }
    }
  }
  spreads.sort((a, b) => b.diff - a.diff);

  const feeAllForItem = (itemSlug) => {
    const fees = [];
    for (const region of model.regions) {
      for (const variant of model.itemsBySlug.get(itemSlug).variants) {
        const e = officialEntry(model, region.slug, itemSlug, variant.key);
        if (e && e.fee != null && e.fee > 0) fees.push({ region, variant, fee: e.fee });
      }
    }
    return fees;
  };
  const applianceTrap = {};
  for (const slug of ['refrigerator', 'washer', 'aircon', 'tv']) {
    const fees = feeAllForItem(slug);
    fees.sort((a, b) => a.fee - b.fee);
    applianceTrap[slug] = {
      item: model.itemsBySlug.get(slug),
      min: fees[0] || null,
      max: fees[fees.length - 1] || null,
    };
  }
  const vacuumFees = feeAllForItem('vacuum');
  vacuumFees.sort((a, b) => a.fee - b.fee);

  // 지자체가 자체 무상수거 품목으로 표에 올려 0원인 칸 (1599-0903과 별개)
  const selfFreeRegions = {};
  for (const region of model.regions) {
    const reg = model.fees[region.slug] || {};
    for (const item of model.items) {
      if (item.pickup.rule === 'single') continue;
      for (const variant of item.variants) {
        const entry = reg[item.slug] && reg[item.slug][variant.key];
        if (entry && entry.fee === 0) {
          if (!selfFreeRegions[region.slug]) selfFreeRegions[region.slug] = { region, items: [] };
          if (!selfFreeRegions[region.slug].items.some((x) => x.slug === item.slug)) selfFreeRegions[region.slug].items.push(item);
        }
      }
    }
  }

  return {
    categories,
    pickupCounts,
    totalCategories: categories.length,
    spreads,
    topSpreads: spreads.slice(0, 8),
    applianceTrap,
    vacuumRange: vacuumFees.length ? { min: vacuumFees[0], max: vacuumFees[vacuumFees.length - 1] } : null,
    selfFreeRegions,
    questionCount: model.categoryKeys.reduce((n, k) => n + activeQuestions(getCategory(model, k)).length, 0),
    brandCount: model.categoryKeys.reduce((n, k) => n + categoryRankings(getCategory(model, k)).length, 0),
  };
}

module.exports = {
  loadModel,
  resolveFee,
  feeStats,
  collectOfficial,
  officialEntry,
  getCategory,
  categoryName: model_fallbackName,
  categoryRankings,
  categoryLeader,
  categoryLeaderInfo,
  activeQuestions,
  allQuestions,
  findQuestion,
  findQuestionEntry,
  itemsForCategory,
  categoryPickupClass,
  receipt,
  cart,
  insights,
  formatDateKo,
};
