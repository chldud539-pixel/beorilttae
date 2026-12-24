(function () {
  'use strict';

  var DATA = {};
  try {
    DATA = JSON.parse(document.getElementById('beorilttae-data').textContent);
  } catch (e) { DATA = { items: [], regions: [] }; }
  var ITEMS = {};
  DATA.items.forEach(function (it) { ITEMS[it.slug] = it; });

  var STORAGE_KEY = 'beorilttae.cart.v1';
  var BULK_MIN = 5;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function josaWord(word, forms) {
    var pair = forms.split('/');
    var s = String(word || '').trim();
    while (s.length && /[\)\]}"'”’」』]/.test(s[s.length - 1])) s = s.slice(0, -1).trim();
    if (!s) return pair[1];
    var ch = s[s.length - 1];
    var code = ch.charCodeAt(0);
    var batchim = false;
    if (code >= 0xAC00 && code <= 0xD7A3) batchim = (code - 0xAC00) % 28 !== 0;
    else if (ch >= '0' && ch <= '9') batchim = '013678'.indexOf(ch) >= 0;
    else if (/[A-Za-z]/.test(ch)) batchim = /[lmnr]/i.test(ch);
    return batchim ? pair[0] : pair[1];
  }

  function readStore() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var obj = JSON.parse(raw);
      if (!obj || !Array.isArray(obj.entries)) return null;
      return obj;
    } catch (e) { return null; }
  }
  function writeStore(obj) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch (e) {}
  }

  function parseItemsParam() {
    var params = new URLSearchParams(location.search);
    var raw = params.get('items');
    if (!raw) return [];
    var out = [];
    raw.split(',').forEach(function (part) {
      var p = part.split(':');
      if (p.length < 2 || !ITEMS[p[0]]) return;
      var it = ITEMS[p[0]];
      if (!it.variants.some(function (v) { return v.key === p[1]; })) return;
      var qty = Math.max(1, Math.min(9, parseInt(p[2] || '1', 10) || 1));
      var found = out.filter(function (e) { return e.item === p[0] && e.variant === p[1]; })[0];
      if (found) found.qty = Math.min(9, found.qty + qty);
      else out.push({ item: p[0], variant: p[1], qty: qty });
    });
    return out;
  }

  var cartSlot = $('[data-cart-slot]');
  var state = { region: null, entries: [] };
  var serverCart = cartSlot && cartSlot.getAttribute('data-has-server-cart') === '1';

  if (cartSlot) {
    state.region = cartSlot.getAttribute('data-region') || (DATA.regions[0] && DATA.regions[0].slug);
    var stored = readStore();
    if (serverCart) {
      state.entries = parseItemsParam();
      writeStore({ region: state.region, entries: state.entries });
    } else if (stored && stored.entries && stored.entries.length) {
      state.entries = stored.entries.filter(function (e) { return ITEMS[e.item]; });
      if (stored.region) state.region = stored.region;
    }
  }

  function bulkQty() {
    return state.entries.reduce(function (n, e) {
      var it = ITEMS[e.item];
      if (!it) return n;
      var slug = it.slug;
      return n + (BULK_SLUGS.indexOf(slug) >= 0 ? e.qty : 0);
    }, 0);
  }
  // 1599-0903 소형가전 5개 이상 다량배출 품목 중 이 서비스가 다루는 품목
  var BULK_SLUGS = ['vacuum', 'bidet'];

  function currentQuery() {
    var r = $('#receipt');
    if (!r) return null;
    return {
      item: r.getAttribute('data-item'),
      variant: r.getAttribute('data-variant'),
      region: r.getAttribute('data-region')
    };
  }

  function setUrl(q) {
    var params = new URLSearchParams(location.search);
    params.set('item', q.item);
    params.set('variant', q.variant);
    params.set('region', q.region);
    params.delete('partial');
    var next = location.pathname + '?' + params.toString();
    try { history.replaceState(null, '', next); } catch (e) {}
  }

  function fetchReceipt(q, bulk) {
    var url = '/?partial=receipt&item=' + encodeURIComponent(q.item) + '&variant=' + encodeURIComponent(q.variant) + '&region=' + encodeURIComponent(q.region) + '&bulkQty=' + encodeURIComponent(String(bulk || 0));
    return fetch(url, { headers: { 'X-Requested-With': 'fetch' } }).then(function (res) {
      if (!res.ok) throw new Error('bad status');
      return res.text();
    }).then(function (html) {
      var slot = $('#receipt-slot') || $('#receipt');
      if (!slot) return;
      var tmp = document.createElement('div');
      tmp.innerHTML = html;
      var next = tmp.querySelector('#receipt');
      if (!next) return;
      if (slot.id === 'receipt-slot') slot.innerHTML = '';
      if (slot.id === 'receipt') slot.replaceWith(next);
      else slot.appendChild(next);
    });
  }

  function renderCart() {
    if (!cartSlot) return Promise.resolve();
    writeStore({ region: state.region, entries: state.entries });
    return fetch('/api/cart', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' },
      body: JSON.stringify({ region: state.region, entries: state.entries })
    }).then(function (res) {
      if (!res.ok) throw new Error('cart api ' + res.status);
      return res.json();
    }).then(function (data) {
      if (data && data.html) {
        var slot = $('[data-cart-slot]');
        if (slot) slot.innerHTML = data.html;
      }
      return data;
    });
  }

  function showCartError() {
    var hint = $('[data-cart-hint]');
    if (hint) hint.textContent = '장바구니를 다시 계산하지 못했습니다. 새로고침해 주세요.';
  }

  function refreshAfterCartChange(hintText) {
    var q = currentQuery();
    var bulk = bulkQty();
    var jobs = [];
    var cartFailed = false;
    if (q) jobs.push(fetchReceipt(q, bulk).catch(function () {}));
    if (cartSlot) {
      jobs.push(renderCart().catch(function () { cartFailed = true; showCartError(); }));
    }
    Promise.all(jobs).then(function () {
      var hint = $('[data-cart-hint]');
      if (hint && hintText && !cartFailed) hint.textContent = hintText;
    });
  }

  function selectItemChange(select) {
    var item = ITEMS[select.value];
    var variantSel = $('#pick-variant') || $('#inline-variant');
    if (!item || !variantSel) return;
    variantSel.innerHTML = '';
    item.variants.forEach(function (v) {
      var opt = document.createElement('option');
      opt.value = v.key;
      opt.textContent = v.label;
      variantSel.appendChild(opt);
    });
    applyPicker();
  }

  function applyPicker() {
    var itemSel = $('#pick-item') || $('#inline-item');
    var variantSel = $('#pick-variant') || $('#inline-variant');
    var regionSel = $('#pick-region') || $('#inline-region');
    var q = currentQuery();
    var itemSlug = itemSel ? itemSel.value : (q && q.item);
    var variantKey = variantSel ? variantSel.value : (q && q.variant);
    var regionSlug = regionSel ? regionSel.value : (q && q.region);
    if (!itemSlug || !variantKey || !regionSlug) return;
    var q2 = { item: itemSlug, variant: variantKey, region: regionSlug };
    setUrl(q2);
    if (state.entries.length) state.region = regionSlug;
    var bulk = bulkQty();
    fetchReceipt(q2, bulk).then(function () {
      if (cartSlot && state.entries.length) return renderCart();
      if (cartSlot && state.region !== regionSlug) {
        state.region = regionSlug;
        writeStore({ region: state.region, entries: state.entries });
      }
    }).catch(function () {
      var hint = $('[data-cart-hint]');
      if (hint) hint.textContent = '영수증을 다시 뽑지 못했습니다. 잠시 후 다시 시도해 주세요.';
    });
  }

  // 이벤트: 선택 변경
  var pickItem = $('#pick-item');
  if (pickItem) pickItem.addEventListener('change', function () { selectItemChange(pickItem); });
  ['#pick-variant', '#pick-region', '#inline-variant', '#inline-region'].forEach(function (sel) {
    var el = $(sel);
    if (el) el.addEventListener('change', applyPicker);
  });

  ['#picker', '[data-inline-picker]'].forEach(function (sel) {
    var form = $(sel);
    if (form) form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      applyPicker();
    });
  });

  // 이벤트 위임: 장바구니 담기/복사/비우기
  document.addEventListener('click', function (ev) {
    var add = ev.target.closest ? ev.target.closest('[data-add-to-cart]') : null;
    if (add) {
      var item = add.getAttribute('data-item');
      var variant = add.getAttribute('data-variant');
      var region = add.getAttribute('data-region') || state.region;
      if (!ITEMS[item]) return;
      var found = state.entries.filter(function (e) { return e.item === item && e.variant === variant; })[0];
      if (found) found.qty = Math.min(9, found.qty + 1);
      else state.entries.push({ item: item, variant: variant, qty: 1 });
      state.region = region;
      var count = state.entries.reduce(function (n, e) { return n + e.qty; }, 0);
      var label = add.getAttribute('data-label') || '';
      refreshAfterCartChange(label + josaWord(label, '을/를') + ' 장바구니에 담았습니다. 지금 ' + count + '개.');
      if (cartSlot) {
        var cartTop = cartSlot.getBoundingClientRect().top + window.pageYOffset - 20;
        if (window.innerWidth < 700) window.scrollTo({ top: cartTop, behavior: 'smooth' });
      }
      return;
    }

    var clear = ev.target.closest ? ev.target.closest('[data-clear-cart]') : null;
    if (clear) {
      state.entries = [];
      refreshAfterCartChange('장바구니를 비웠습니다.');
      return;
    }

    var copyShare = ev.target.closest ? ev.target.closest('[data-copy-share]') : null;
    if (copyShare) {
      var input = $('#share-url');
      if (input) copyText(input.value, copyShare, '복사됨');
      return;
    }

    var copyCurrent = ev.target.closest ? ev.target.closest('[data-copy-current]') : null;
    if (copyCurrent) {
      copyText(location.href, copyCurrent, '링크 복사됨');
      return;
    }
  });

  function copyText(text, btn, doneLabel) {
    function done() {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = doneLabel || '복사됨';
      setTimeout(function () { btn.textContent = old; }, 1600);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); });
    } else {
      fallbackCopy(text);
      done();
    }
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }

  // 초기 로드: 저장된 장바구니가 있으면 렌더링
  if (cartSlot && !serverCart && state.entries.length) {
    renderCart().then(function (data) {
      if (data && typeof data.bulkQty === 'number') {
        var q = currentQuery();
        if (q) fetchReceipt(q, data.bulkQty).catch(function () {});
      }
    }).catch(function () { showCartError(); });
  }
})();
