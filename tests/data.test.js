'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const data = require('../lib/data');

const model = data.loadModel({ dataDir: path.join(__dirname, '..', 'data') });

test('데이터 기본 구성: 품목 24, 지자체 10, GenRank 18 카테고리', () => {
  assert.equal(model.items.length, 24);
  assert.equal(model.regions.length, 10);
  assert.equal(model.categoryKeys.length, 18);
  assert.equal(model.week, '2026-12-20');
  assert.ok([...model.brandIndex.values()].length >= 150);
});

test('지자체 10곳의 공식 출처 URL과 확인일이 모두 있다', () => {
  const slugs = new Set();
  for (const r of model.regions) {
    assert.ok(r.officialUrl.startsWith('https://'), r.slug + ' officialUrl');
    assert.ok(r.applyUrl.startsWith('https://'), r.slug + ' applyUrl');
    assert.ok(r.sourceName.length > 4, r.slug + ' sourceName');
    assert.equal(r.checkedAt, '2026-12-23');
    slugs.add(r.slug);
  }
  assert.equal(slugs.size, 10);
});

test('모든 품목이 유효한 GenRank 카테고리와 질문에 연결된다', () => {
  for (const item of model.items) {
    const cat = data.getCategory(model, item.genrankCategory);
    assert.ok(cat, item.slug + ' category missing: ' + item.genrankCategory);
    assert.ok(item.variants.length >= 1);
    assert.ok(['single', 'bulk5', 'never'].includes(item.pickup.rule));
    assert.ok(data.categoryRankings(cat).length >= 10, item.slug + ' rankings');
  }
});

test('18개 GenRank 카테고리 모두 버릴 품목이 하나 이상 매핑된다', () => {
  for (const key of model.categoryKeys) {
    assert.ok(data.itemsForCategory(model, key).length >= 1, key);
  }
  const ins = data.insights(model);
  assert.equal(ins.pickupCounts.free + ins.pickupCounts.conditional + ins.pickupCounts.sticker, 18);
  assert.equal(ins.pickupCounts.free, 6);
  assert.equal(ins.pickupCounts.conditional, 2);
  assert.equal(ins.pickupCounts.sticker, 10);
});

test('공식 표 수수료를 그대로 옮겼는지 표본 검증', () => {
  assert.equal(data.resolveFee(model, 'cheonan', 'sofa', '2').amount, 4000); // 소형 2~3인용
  assert.equal(data.resolveFee(model, 'cheonan', 'wardrobe', '120').amount, 15000);
  assert.equal(data.resolveFee(model, 'gangnam', 'sofa', '4').amount, 10000);
  assert.equal(data.resolveFee(model, 'mapo', 'wardrobe', '90').amount, 13500); // 30cm당 4,500 × 3
  assert.equal(data.resolveFee(model, 'songpa', 'piano', 'upright').amount, 16000);
  assert.equal(data.resolveFee(model, 'suwon', 'mattress', 'double').amount, 8000);
  assert.equal(data.resolveFee(model, 'haeundae', 'massagechair', 'standard').amount, 29000);
  assert.equal(data.resolveFee(model, 'suseong', 'sofa', '4').amount, 6000); // 3,000 + 1,000×3
  assert.equal(data.resolveFee(model, 'yeonsu', 'aircon', 'large').amount, 7000);
  assert.equal(data.resolveFee(model, 'yuseong', 'treadmill', 'standard').amount, 8000);
  assert.equal(data.resolveFee(model, 'seogu', 'refrigerator', 'large').amount, 10000);
});

test('공시 커버리지 90% 이상, 빈 칸은 10개 지자체 평균 폴백으로 계산', () => {
  const ins = data.insights(model);
  let total = 0;
  let listed = 0;
  for (const r of model.regions) {
    for (const it of model.items) {
      for (const v of it.variants) {
        total += 1;
        const e = data.officialEntry(model, r.slug, it.slug, v.key);
        if (e && e.fee != null) listed += 1;
      }
    }
  }
  assert.ok(listed / total >= 0.9, `coverage ${listed}/${total}`);
  assert.ok(ins.spreads.length >= 15);
  assert.ok(ins.topSpreads[0].ratio > 2);
});

test('연수구 냉장고처럼 표에 없는 품목은 평균 폴백으로 표시된다', () => {
  const resolved = data.resolveFee(model, 'yeonsu', 'refrigerator', 'large');
  assert.equal(resolved.isFallback, true);
  assert.equal(resolved.basis, 'average');
  const stats = data.feeStats(model, 'refrigerator', 'large');
  assert.equal(resolved.amount, stats.avg);
  assert.equal(resolved.avgFrom, stats.count);
  assert.ok(resolved.note.includes('평균'));
});

test('지자체 간 격차: 드럼세탁기·안마의자 최댓값이 최솟값보다 훨씬 크다', () => {
  const drum = data.feeStats(model, 'washer', 'drum');
  assert.equal(drum.min, 2000);
  assert.equal(drum.max, 26000);
  const chair = data.feeStats(model, 'massagechair', 'standard');
  assert.equal(chair.min, 5000);
  assert.equal(chair.max, 29000);
});

test('청소기 단독 스티커 범위는 정렬된 최솟값~최댓값으로 계산된다', () => {
  const ins = data.insights(model);
  assert.equal(ins.vacuumRange.min.fee, 1000);
  assert.equal(ins.vacuumRange.min.region.slug, 'suseong');
  assert.equal(ins.vacuumRange.max.fee, 3000);
  assert.equal(ins.vacuumRange.max.region.slug, 'yuseong');
  assert.ok(ins.selfFreeRegions.gangnam.items.some((i) => i.slug === 'vacuum'));
  assert.ok(ins.selfFreeRegions.mapo.items.some((i) => i.slug === 'bidet'));
  assert.ok(ins.selfFreeRegions.songpa.items.some((i) => i.slug === 'vacuum'));
});

test('활성 질문 129개가 모두 유일한 slug로 질문 인덱스에 들어간다', () => {
  assert.equal(model.questionIndex.size, 129);
  const q = data.findQuestionEntry(model, 'home-furniture-best-sofa');
  assert.ok(q);
  assert.equal(q.categoryKey, 'products-home-furniture');
  assert.equal(q.text, '패브릭 소파 좋은 브랜드 추천해 줘');
  assert.equal(data.findQuestionEntry(model, 'no-such-question'), null);
});
