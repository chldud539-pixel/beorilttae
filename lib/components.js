'use strict';

const { esc, won, num, brandPath, formatDateKo, josa } = require('./util');

const PICKUP_LABEL = {
  free: '무상수거 0원',
  conditional: '5개 이상 무상',
  sticker: '스티커 필수',
};

function pickupClassOfItem(item) {
  if (item.pickup.rule === 'single') return 'free';
  if (item.pickup.rule === 'bulk5') return 'conditional';
  return 'sticker';
}

function badge(klass, text) {
  return `<span class="badge badge--${esc(klass)}">${esc(text || PICKUP_LABEL[klass] || klass)}</span>`;
}

function genrankSourceLine(model, { categoryKey, categoryName, question, leader, compact }) {
  const week = model.week;
  if (!categoryKey) return '';
  const catUrl = `https://www.genrank.com/ko-kr/c/${encodeURIComponent(categoryKey)}`;
  const parts = [];
  parts.push(`<span class="src-mark">출처: GenRank.com</span>`);
  parts.push(`<span class="src-week">${esc(week || '에디션 미확인')} 측정</span>`);
  parts.push(`<a href="${esc(catUrl)}" rel="noopener" target="_blank">${esc(categoryName || categoryKey)} 원문</a>`);
  if (question) {
    parts.push(`<a href="${esc('https://www.genrank.com/ko-kr/q/' + encodeURIComponent(question.slug))}" rel="noopener" target="_blank">질문 「${esc(question.text)}」</a>`);
  }
  if (leader && !compact) {
    parts.push(`<a href="${esc('https://www.genrank.com/ko-kr/e/' + encodeURIComponent(leader.slug))}" rel="noopener" target="_blank">${esc(leader.name)} 원문</a>`);
  }
  return `<p class="genrank-src">${parts.join('<span class="dot">·</span>')}</p>`;
}

function optionsHtml(list, selected, labelKey, valueKey) {
  return list.map((o) => {
    const v = o[valueKey];
    const l = typeof labelKey === 'function' ? labelKey(o) : o[labelKey];
    return `<option value="${esc(v)}"${String(v) === String(selected) ? ' selected' : ''}>${esc(l)}</option>`;
  }).join('');
}

function pickerHtml(model, state) {
  const groups = model.groups;
  let itemOptions = '';
  for (const g of groups) {
    const list = model.items.filter((i) => i.group === g);
    if (!list.length) continue;
    itemOptions += `<optgroup label="${esc(g)}">` + list.map((i) => `<option value="${esc(i.slug)}"${i.slug === state.item.slug ? ' selected' : ''}>${esc(i.name)}</option>`).join('') + '</optgroup>';
  }
  const variantOptions = state.item.variants.map((v) => `<option value="${esc(v.key)}"${v.key === state.variant.key ? ' selected' : ''}>${esc(v.label)}</option>`).join('');
  const regionOptions = model.regions.map((r) => `<option value="${esc(r.slug)}"${r.slug === state.region.slug ? ' selected' : ''}>${esc(r.name)}</option>`).join('');
  return `
  <form class="picker" id="picker" method="get" action="/" data-picker>
    <div class="picker-head">
      <span class="kicker">버릴 물건 계산기</span>
      <p class="picker-hint">품목과 동네를 고르면 끝. 아래 영수증이 바로 바뀝니다.</p>
    </div>
    <div class="picker-grid">
      <label class="field">
        <span class="field-no">01</span>
        <span class="field-label">무엇을 버리나요</span>
        <select name="item" id="pick-item">${itemOptions}</select>
      </label>
      <label class="field">
        <span class="field-no">02</span>
        <span class="field-label">규격</span>
        <select name="variant" id="pick-variant">${variantOptions}</select>
      </label>
      <label class="field">
        <span class="field-no">03</span>
        <span class="field-label">내 동네</span>
        <select name="region" id="pick-region">${regionOptions}</select>
      </label>
      <button type="submit" class="btn-primary picker-submit">영수증 뽑기</button>
    </div>
  </form>`;
}

function receiptCard(r, opts) {
  const o = opts || {};
  const region = r.region;
  const item = r.item;
  const variant = r.variant;
  const fee = r.fee;
  const pickup = r.pickup;
  const isFree = pickup.rule === 'single';
  const isCond = pickup.rule === 'bulk5';
  const kind = isFree ? 'free' : (isCond ? 'conditional' : 'paid');

  const amountBig = isFree ? '0' : num(r.payNow);
  const verdictLabel = isFree ? '예상 낼 돈' : (isCond ? '단독 배출 시 낼 돈' : '예상 낼 돈');
  const stamp = isFree
    ? `<div class="stamp stamp--green" aria-hidden="true"><span>무상수거</span><strong>0원</strong></div>`
    : (isCond
      ? `<div class="stamp stamp--line" aria-hidden="true"><span>5개 이상</span><strong>0원</strong></div>`
      : `<div class="stamp stamp--rust" aria-hidden="true"><span>스티커</span><strong>필수</strong></div>`);

  const verdictLine = isFree
    ? `${esc(item.name)}${josa(item.name, '은/는')} <strong>1599-0903 무상방문수거</strong> 대상입니다. ${esc(pickup.detail)}`
    : (isCond
      ? `단독으로 버리면 지자체 스티커 <strong>${won(fee.amount)}</strong>. ${esc(pickup.detail)}`
      : `${esc(pickup.detail)}`);

  const feeRow = fee.isFallback
    ? `<span class="ledger-amount ledger-amount--fallback">${won(fee.amount)}<small>평균 폴백</small></span>`
    : `<span class="ledger-amount">${won(fee.amount)}</span>`;

  const saved = isFree ? (fee.amount || 0) : 0;
  const feeMeta = fee.isFallback
    ? `10개 지자체 같은 규격 평균 (${fee.avgFrom}곳: ${won(fee.avgRange ? fee.avgRange[0] : null)}~${won(fee.avgRange ? fee.avgRange[1] : null)})`
    : esc(fee.label);

  const tips = [];
  for (const t of item.tips || []) tips.push(t);
  if (isFree) tips.push('원형 훼손(분해·모터 탈거) 제품은 무상수거가 거부되고 지자체 스티커로 전환됩니다.');
  if (isCond) tips.push(`${modelBulk5Text(r, opts)}`);
  // 무상수거 0원 영수증에는 지자체 결제(현금·카드·계좌이체) 안내를 붙이지 않는다.
  if (region.extraNote && !(isFree && /현금|카드|계좌이체|결제|납부/.test(region.extraNote))) tips.push(region.extraNote);

  const genrank = r.genrank;
  const genrankHtml = genrank ? `
    <section class="receipt-genrank" aria-label="GenRank 연결">
      <div class="receipt-genrank-head">
        <span class="kicker">AI가 이 카테고리에서 1위로 추천한 곳</span>
        <span class="week-chip">${esc(model_week(r))} 측정</span>
      </div>
      <p class="leader-line">
        <a class="leader-name" href="${esc(brandPath(genrank.leader.slug))}">${esc(genrank.leader.name)}</a>
        <span class="leader-score">${esc(Number(genrank.leader.score).toFixed(1))}점</span>
        <span class="leader-cat"><a href="/category/${esc(genrank.categoryKey)}">${esc(genrank.categoryName)}</a> ${num(genrank.totalBrands)}개 브랜드 중 1위</span>
      </p>
      <p class="leader-sub">2위 ${esc(genrank.top[1] ? genrank.top[1].name : '-')} · 3위 ${esc(genrank.top[2] ? genrank.top[2].name : '-')} · 방법론 v${esc(genrank.methodology || '-')}</p>
      <p class="genrank-src">
        <span class="src-mark">출처: GenRank.com</span><span class="dot">·</span>
        <span class="src-week">${esc(genrank.week)} 측정</span><span class="dot">·</span>
        <a href="${esc(genrank.editionUrl)}" rel="noopener" target="_blank">에디션 원문</a><span class="dot">·</span>
        <a href="${esc(genrank.categoryUrl)}" rel="noopener" target="_blank">카테고리 원문</a>
        ${genrank.questionUrl ? `<span class="dot">·</span><a href="${esc(genrank.questionUrl)}" rel="noopener" target="_blank">질문 「${esc(genrank.question.text)}」</a>` : ''}
        <span class="dot">·</span><a href="${esc(genrank.leaderUrl)}" rel="noopener" target="_blank">브랜드 원문</a>
      </p>
    </section>` : `
    <section class="receipt-genrank receipt-genrank--empty" aria-label="GenRank 연결">
      <div class="receipt-genrank-head"><span class="kicker">GenRank 순위</span><span class="week-chip">에디션 미확인</span></div>
      <p class="leader-line">GenRank 순위 데이터를 지금 불러올 수 없습니다.</p>
      <p class="leader-sub">마지막 정상 캐시가 준비되면 이 카테고리 1위 브랜드와 원문 링크가 여기에 표시됩니다. 지금은 지자체 수수료와 1599-0903 판별만 사용할 수 있습니다.</p>
      <p class="genrank-src"><span class="src-mark">출처: GenRank.com</span><span class="dot">·</span><span>측정 주 미확인 (캐시 없음)</span></p>
    </section>`;

  return `
  <article class="receipt receipt--${kind}" id="receipt" data-receipt
    data-item="${esc(item.slug)}" data-variant="${esc(variant.key)}" data-region="${esc(region.slug)}" aria-live="polite">
    <div class="receipt-perf" aria-hidden="true"></div>
    <header class="receipt-top">
      <div>
        <p class="receipt-title">버릴 때 영수증</p>
        <p class="receipt-sub">${esc(region.name)} · ${esc(formatDateKo(region.checkedAt))} 확인</p>
      </div>
      <div class="receipt-meta-right">
        <span class="receipt-no">No. ${esc(r.receiptNo)}</span>
        <span class="receipt-week">GenRank ${esc(model_week(r))}</span>
      </div>
    </header>

    <dl class="receipt-meta">
      <div><dt>품목</dt><dd>${esc(item.name)}</dd></div>
      <div><dt>규격</dt><dd>${esc(variant.label)}</dd></div>
      <div><dt>지자체 표기</dt><dd>${esc(fee.label)}</dd></div>
    </dl>

    <section class="verdict verdict--${kind}">
      <div class="verdict-copy">
        <p class="verdict-label">${verdictLabel}</p>
        <p class="verdict-amount"><strong>${amountBig}</strong><span>원</span></p>
        <p class="verdict-line">${verdictLine}</p>
      </div>
      ${stamp}
    </section>

    <div class="ledger" role="table" aria-label="비용 내역">
      <div class="ledger-row" role="row">
        <span class="ledger-key" role="cell">지자체 대형폐기물 수수료</span>
        <span class="ledger-detail" role="cell">${feeMeta}</span>
        ${feeRow}
      </div>
      <div class="ledger-row" role="row">
        <span class="ledger-key" role="cell">1599-0903 무상방문수거</span>
        <span class="ledger-detail" role="cell">${isFree ? '대상 (단일수거)' : (isCond ? '소형가전 5개 이상일 때 대상' : '대상 아님')}</span>
        <span class="ledger-amount">${isFree ? '0원' : (isCond ? '5개↑ 0원' : '—')}</span>
      </div>
      <div class="ledger-row ledger-row--total" role="row">
        <span class="ledger-key" role="cell">${isFree ? '무상수거로 아끼는 돈' : (isCond ? '5개 이상 모으면 아끼는 돈' : '스티커로 내는 돈')}</span>
        <span class="ledger-detail" role="cell">${isFree ? '스티커를 안 사도 됩니다' : (isCond ? `지금 소형가전 ${esc(String(opts.bulkQty || 0))}개 · ${esc(String(opts.bulkNeed || 5))}개 더 모으면 0원` : '방문수거 대상이 아니라 스티커가 필요합니다')}</span>
        <span class="ledger-amount">${won(isFree ? saved : (isCond ? r.potential : r.payNow))}</span>
      </div>
    </div>

    ${fee.isFallback ? `<p class="fallback-note">이 지자체 공식 표에 해당 품목·규격이 없어 <strong>평균 폴백</strong>으로 계산했습니다. 실제로는 유사 품목으로 신고해야 하니 신고 전에 확인하세요.</p>` : ''}

    <section class="receipt-notes">
      <h3>내놓기 전에</h3>
      <ul class="checklist">
        ${tips.map((t) => `<li>${esc(t)}</li>`).join('')}
      </ul>
    </section>

    <section class="receipt-links">
      <a class="btn-link btn-link--rust" href="${esc(region.applyUrl)}" rel="noopener" target="_blank">${esc(region.applyLabel)} →</a>
      <a class="btn-link btn-link--green" href="${esc(opts.pickupReserveUrl || 'https://www.15990903.or.kr/portal/reserve/insertFormReserveStep01.do')}" rel="noopener" target="_blank">1599-0903 무상수거 예약 →</a>
      <a class="btn-link" href="${esc(region.officialUrl)}" rel="noopener" target="_blank">${esc(region.short)} 공식 수수료표 ↗</a>
    </section>
    <p class="source-foot">
      지자체 수수료 출처: <a href="${esc(region.officialUrl)}" rel="noopener" target="_blank">${esc(region.sourceName)}</a>
      <span class="dot">·</span> ${esc(region.basis)} <span class="dot">·</span> ${esc(region.checkedAt)} 확인
      ${region.phone ? `<span class="dot">·</span> 문의 ${esc(region.phone)}` : ''}
    </p>

    ${genrankHtml}

    <div class="receipt-actions no-print">
      <button type="button" class="btn-primary" data-add-to-cart
        data-item="${esc(item.slug)}" data-variant="${esc(variant.key)}" data-region="${esc(region.slug)}"
        data-label="${esc(item.name + ' ' + variant.label)}">장바구니에 담기</button>
      <button type="button" class="btn-ghost" data-copy-current>이 조합 링크 복사</button>
      <a class="btn-ghost" href="/item/${esc(item.slug)}?region=${esc(region.slug)}&variant=${esc(variant.key)}">이 품목 10개 지역 비교</a>
    </div>
    <p class="cart-hint" data-cart-hint aria-live="polite"></p>
  </article>`;
}

function model_week(r) {
  return (r.genrank && r.genrank.week) || r.servedAt || '';
}
function model_today() {
  return process.env.BEORILTTAE_TODAY || new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}
function modelBulk5Text(r, opts) {
  const q = opts && opts.bulkQty ? opts.bulkQty : 0;
  const need = Math.max(0, 5 - q);
  return `소형 폐가전(청소기·비데·전자레인지 등)을 5개 이상 모으면 1599-0903 무상수거가 됩니다. 지금 장바구니 소형가전 ${q}개 — ${need > 0 ? need + '개 더 필요' : '5개 이상 충족'}.`;
}

function cartView(c, opts) {
  const o = opts || {};
  if (!c.lines.length) {
    return `<section class="cart cart--empty" id="cart">
      <div class="cart-head"><span class="kicker">이사 한 번에 버리기</span><h2>담긴 품목이 없습니다</h2></div>
      <p class="cart-lead">버릴 물건을 영수증에서 <strong>장바구니에 담기</strong>로 추가하면, 스티커 합계와 무상수거로 아끼는 돈을 한 번에 계산합니다.</p>
      <div class="cart-presets">
        <a class="preset" href="/?region=${esc(c.region.slug)}&items=sofa:3:1,mattress:double:1,refrigerator:large:1,stroller:single:1">이사 세트 불러오기 <span>소파 3인 + 매트리스 + 냉장고 + 유모차</span></a>
        <a class="preset" href="/?region=${esc(c.region.slug)}&items=sofa:3:1,tv:standard:1,aircon:large:1">거실 교체 세트 <span>소파 + TV + 에어컨</span></a>
      </div>
    </section>`;
  }
  const shareUrl = (o.baseUrl || '') + '/?region=' + encodeURIComponent(c.region.slug) + '&items=' + encodeURIComponent(c.lines.map((l) => `${l.receipt.item.slug}:${l.receipt.variant.key}:${l.qty}`).join(','));
  const rows = c.lines.map((l) => {
    const r = l.receipt;
    const status = l.mode === 'free'
      ? badge('free', '무상 0원')
      : (l.mode === 'bulk5-free'
        ? badge('free', '5개↑ 무상 0원')
        : (l.mode === 'bulk5-paid'
          ? badge('conditional', '단독 유료')
          : badge('sticker', '스티커')));
    return `<tr>
      <td class="cart-item" data-label="품목"><a href="/item/${esc(r.item.slug)}">${esc(r.item.name)}</a><span class="cart-variant">${esc(r.variant.label)}</span></td>
      <td class="cart-qty" data-label="수량">× ${l.qty}</td>
      <td class="cart-status" data-label="1599-0903">${status}</td>
      <td class="num" data-label="스티커">${won(l.sticker)}</td>
      <td class="num" data-label="아낌">${l.saved ? '−' + won(l.saved) : '—'}</td>
      <td class="num" data-label="낼 돈"><strong>${won(l.pay)}</strong></td>
    </tr>`;
  }).join('');
  return `<section class="cart" id="cart">
    <div class="cart-head">
      <div><span class="kicker">한 번에 버리기 영수증 · ${esc(c.region.name)}</span><h2>담은 ${c.entryCount}개 품목</h2></div>
      <div class="cart-total-big"><span>실제 낼 돈</span><strong>${won(c.payTotal)}</strong></div>
    </div>
    <div class="table-wrap">
      <table class="cart-table">
        <thead><tr><th>품목</th><th>수량</th><th>1599-0903</th><th class="num">스티커</th><th class="num">아낌</th><th class="num">낼 돈</th></tr></thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr><td colspan="3" data-label="">스티커로 다 냈다면</td><td class="num" data-label="스티커 합계">${won(c.stickerTotal)}</td><td class="num" data-label="아낌">−${won(c.savedTotal)}</td><td class="num" data-label="낼 돈"><strong>${won(c.payTotal)}</strong></td></tr>
        </tfoot>
      </table>
    </div>
    <div class="cart-summary">
      <div class="cart-saved"><span>무상수거로 아끼는 돈</span><strong>${won(c.savedTotal)}</strong></div>
      ${c.bulkQty > 0 && !c.bulkFree ? `<p class="cart-bulk-note">소형가전이 ${c.bulkQty}개 있습니다. <strong>${c.bulkNeed}개 더 모으면</strong> 1599-0903 무상수거로 ${won(c.lines.filter((l) => l.mode === 'bulk5-paid').reduce((a, l) => a + l.sticker, 0))}을 아낄 수 있습니다.</p>` : ''}
      ${c.bulkFree ? `<p class="cart-bulk-note cart-bulk-note--ok">소형가전 ${c.bulkQty}개 — 5개 이상 조건을 채워 1599-0903 다량배출로 0원 처리합니다.</p>` : ''}
    </div>
    <div class="cart-share">
      <label for="share-url">이 장바구니 링크로 공유</label>
      <div class="share-row">
        <input id="share-url" type="text" readonly value="${esc(shareUrl)}">
        <button type="button" class="btn-ghost" data-copy-share>링크 복사</button>
      </div>
      <p class="share-note">장바구니는 이 브라우저에만 저장됩니다. 링크에는 품목·규격·수량·동네만 담기고 개인정보는 없습니다.</p>
    </div>
    <div class="cart-actions no-print">
      <button type="button" class="btn-ghost" data-clear-cart>장바구니 비우기</button>
    </div>
  </section>`;
}

module.exports = {
  PICKUP_LABEL,
  pickupClassOfItem,
  badge,
  genrankSourceLine,
  pickerHtml,
  receiptCard,
  cartView,
  todayKstString: model_today,
};
