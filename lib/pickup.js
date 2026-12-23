'use strict';

/**
 * 1599-0903 (E-순환거버넌스) 폐가전 무상방문수거 자격 판별.
 * 규칙은 data/pickup-rules.json 에 공식 페이지(2026-12-23 확인) 기준으로 저장되어 있다.
 */
function pickupStatus(item) {
  const rule = item && item.pickup ? item.pickup.rule : 'never';
  const reason = item && item.pickup ? item.pickup.reason : '';
  if (rule === 'single') {
    return {
      rule,
      kind: 'free',
      badge: '무상수거 0원',
      badgeShort: '무상 0원',
      headline: '1599-0903 무상방문수거로 0원',
      detail: reason,
      eligibleAlone: true,
    };
  }
  if (rule === 'bulk5') {
    return {
      rule,
      kind: 'conditional',
      badge: '5개 이상이면 0원',
      badgeShort: '조건부 0원',
      headline: '단독은 유료 · 소형가전 5개 이상이면 0원',
      detail: reason,
      eligibleAlone: false,
    };
  }
  return {
    rule: 'never',
    kind: 'sticker',
    badge: '스티커 필수',
    badgeShort: '스티커',
    headline: '지자체 대형폐기물 스티커로 배출',
    detail: reason,
    eligibleAlone: false,
  };
}

module.exports = { pickupStatus };
