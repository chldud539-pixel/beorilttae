'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const data = require('../lib/data');
const { pickupStatus } = require('../lib/pickup');

const model = data.loadModel({ dataDir: path.join(__dirname, '..', 'data') });

test('1599-0903 판별: 단일수거·다량배출·불가 규칙', () => {
  assert.equal(pickupStatus(model.itemsBySlug.get('refrigerator')).rule, 'single');
  assert.equal(pickupStatus(model.itemsBySlug.get('washer')).rule, 'single');
  assert.equal(pickupStatus(model.itemsBySlug.get('aircon')).rule, 'single');
  assert.equal(pickupStatus(model.itemsBySlug.get('tv')).rule, 'single');
  assert.equal(pickupStatus(model.itemsBySlug.get('treadmill')).rule, 'single');
  assert.equal(pickupStatus(model.itemsBySlug.get('airpurifier')).rule, 'single');
  assert.equal(pickupStatus(model.itemsBySlug.get('vacuum')).rule, 'bulk5');
  assert.equal(pickupStatus(model.itemsBySlug.get('bidet')).rule, 'bulk5');
  for (const slug of ['sofa', 'mattress', 'bedframe', 'wardrobe', 'stroller', 'crib', 'massagechair', 'bike', 'piano', 'diningtable', 'desk', 'blanket', 'storage', 'light']) {
    assert.equal(pickupStatus(model.itemsBySlug.get(slug)).rule, 'never', slug);
  }
});

test('영수증: 냉장고 500L↑ 천안시는 1599-0903으로 0원, 8,000원 절약', () => {
  const r = data.receipt(model, { regionSlug: 'cheonan', itemSlug: 'refrigerator', variantKey: 'large' });
  assert.equal(r.fee.amount, 8000);
  assert.equal(r.pickup.rule, 'single');
  assert.equal(r.payNow, 0);
  assert.equal(r.saved, 8000);
  assert.match(r.receiptNo, /^BT-CH-/);
  assert.equal(r.genrank.leader.name, 'LG전자');
  assert.equal(r.genrank.week, '2026-12-20');
  assert.equal(r.genrank.categoryName, '대형 가전');
  assert.equal(r.genrank.question.slug, 'home-appliances-major-best-refrigerator');
});

test('영수증: 소파 3인용 천안시는 스티커 4,000원', () => {
  const r = data.receipt(model, { regionSlug: 'cheonan', itemSlug: 'sofa', variantKey: '3' });
  assert.equal(r.fee.amount, 4000);
  assert.equal(r.pickup.rule, 'never');
  assert.equal(r.payNow, 4000);
  assert.equal(r.saved, 0);
  assert.equal(r.genrank.leader.name, '한샘');
});

test('영수증: 청소기는 단독 유료(3,000원), 5개 이상 조건부 0원', () => {
  const r = data.receipt(model, { regionSlug: 'yeonsu', itemSlug: 'vacuum', variantKey: 'standard' });
  assert.equal(r.pickup.rule, 'bulk5');
  assert.equal(r.payNow, 3000);
  assert.equal(r.potential, 3000);
  assert.equal(r.saved, 0);
});

test('장바구니: 이사 세트 합산과 무상수거 절약 계산', () => {
  const c = data.cart(model, 'cheonan', [
    { item: 'sofa', variant: '3', qty: 1 },
    { item: 'mattress', variant: 'double', qty: 1 },
    { item: 'refrigerator', variant: 'large', qty: 1 },
    { item: 'stroller', variant: 'single', qty: 1 },
  ]);
  // 소파 4,000 + 매트리스 8,000 + 냉장고 8,000(무상) + 유모차 2,000
  assert.equal(c.stickerTotal, 22000);
  assert.equal(c.payTotal, 14000);
  assert.equal(c.savedTotal, 8000);
  assert.equal(c.lines.find((l) => l.receipt.item.slug === 'refrigerator').mode, 'free');
});

test('장바구니: 소형가전 5개를 모으면 다량배출로 0원이 된다', () => {
  const four = data.cart(model, 'yeonsu', [{ item: 'vacuum', variant: 'standard', qty: 4 }]);
  assert.equal(four.bulkFree, false);
  assert.equal(four.bulkQty, 4);
  assert.equal(four.bulkNeed, 1);
  assert.equal(four.payTotal, 12000);
  const five = data.cart(model, 'yeonsu', [{ item: 'vacuum', variant: 'standard', qty: 3 }, { item: 'bidet', variant: 'standard', qty: 2 }]);
  assert.equal(five.bulkFree, true);
  assert.equal(five.payTotal, 0);
  assert.ok(five.savedTotal > 0);
});

test('장바구니: 수량 곱셈과 평균 폴백 금액', () => {
  const c = data.cart(model, 'yeonsu', [{ item: 'refrigerator', variant: 'large', qty: 2 }]);
  assert.equal(c.lines[0].unit, data.feeStats(model, 'refrigerator', 'large').avg);
  assert.equal(c.lines[0].pay, 0); // 1599-0903 무상
  assert.equal(c.savedTotal, c.lines[0].unit * 2);
});

test('GenRank 공개 에디션 주차 표기: 2026-12-20 → 2026-52', () => {
  const { editionWeek } = require('../lib/util');
  assert.equal(editionWeek('2026-12-20'), '2026-52');
  assert.equal(editionWeek('2026-12-13'), '2026-51');
  assert.equal(editionWeek('2026-11-29'), '2026-49');
  const r = data.receipt(model, { regionSlug: 'cheonan', itemSlug: 'refrigerator', variantKey: 'large' });
  assert.equal(r.genrank.editionUrl, 'https://www.genrank.com/ko-kr/w/2026-52/c/products-home-appliances-major');
});

test('한국어 조사: 받침 유무에 맞게 고른다', () => {
  const { josa, hasBatchim } = require('../lib/util');
  assert.equal(hasBatchim('한샘'), true);
  assert.equal(hasBatchim('세탁기'), false);
  assert.equal(josa('한샘', '이/가'), '이');
  assert.equal(josa('세탁기', '은/는'), '는');
  assert.equal(josa('냉장고', '을/를'), '를');
  assert.equal(josa('매트리스', '은/는'), '는');
  assert.equal(josa('침대 프레임', '은/는'), '은');
  assert.equal(josa('일반(통돌이)', '은/는'), '는');
  assert.equal(josa('3인용', '을/를'), '을');
  assert.equal(josa('TV', '은/는'), '는');
  assert.equal(josa('2', '이/가'), '가');
  assert.equal(josa('3', '이/가'), '이');
  assert.equal(josa('냉장고', '으로/로'), '로');
  assert.equal(josa('한샘', '으로/로'), '으로');
  assert.equal(josa('파이팅', '으로/로'), '으로');
});
