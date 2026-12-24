'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const dataLib = require('./lib/data');
const pages = require('./lib/pages');
const { layout, robotsTxt, sitemapXml } = require('./lib/seo');
const genrankLib = require('./lib/genrank');
const comp = require('./lib/components');
const { parseQuery, parseCartParam } = require('./lib/util');

const PUBLIC_DIR = path.join(__dirname, 'public');
const MIME = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
};

function createApp(options) {
  const opts = options || {};
  const dataDir = opts.dataDir || process.env.BEORILTTAE_DATA_DIR || path.join(__dirname, 'data');

  let model = null;
  let loadError = null;

  function reload() {
    try {
      model = dataLib.loadModel({ dataDir });
      loadError = null;
    } catch (err) {
      loadError = err;
    }
    return model;
  }
  reload();

  function startRefresh() {
    if (opts.disableRefresh || process.env.BEORILTTAE_DISABLE_REFRESH === '1') return;
    const key = opts.apiKey || process.env.GENRANK_API_KEY;
    if (!key) return;
    genrankLib.startAutoRefresh({
      dataDir,
      key,
      intervalMs: Number(process.env.BEORILTTAE_REFRESH_MS || 6 * 60 * 60 * 1000),
      onUpdate: () => reload(),
    });
  }

  function send(res, status, body, headers) {
    const h = Object.assign({
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'X-Frame-Options': 'SAMEORIGIN',
    }, headers || {});
    res.writeHead(status, h);
    res.end(body);
  }

  function sendJson(res, status, obj) {
    send(res, status, JSON.stringify(obj, null, 2), { 'Content-Type': 'application/json; charset=utf-8' });
  }

  function serveStatic(req, res, pathname) {
    const rel = decodeURIComponent(pathname.replace(/^\/public\//, ''));
    const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
      return send(res, 403, 'Forbidden', { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    fs.stat(filePath, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' });
      const ext = path.extname(filePath).toLowerCase();
      const type = MIME[ext] || 'application/octet-stream';
      const headers = {
        'Content-Type': type,
        'Cache-Control': ext === '.png' ? 'public, max-age=86400' : 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff',
      };
      if (req.method === 'HEAD') { res.writeHead(200, headers); return res.end(); }
      res.writeHead(200, headers);
      fs.createReadStream(filePath).pipe(res);
    });
  }

  function renderPage(res, page, status) {
    const html = layout(model, page);
    send(res, status || 200, html);
  }

  function renderError(res, status, message) {
    const body = `<section class="notfound"><span class="kicker">${status}</span><h1>${message.title}</h1><p>${message.body}</p><p><a class="btn-link" href="/">홈으로 돌아가기</a></p></section>`;
    const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${message.title} | 버릴 때 얼마?</title><link rel="stylesheet" href="/public/styles.css"></head><body><main class="page">${body}</main></body></html>`;
    send(res, status, html);
  }

  async function handler(req, res) {
    const rawUrl = req.url || '/';
    let url;
    try {
      url = new URL(rawUrl, 'http://localhost');
    } catch (_) {
      return send(res, 400, 'Bad request', { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    const pathname = url.pathname;

    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'POST') {
      return send(res, 405, 'Method Not Allowed', { 'Content-Type': 'text/plain; charset=utf-8' });
    }

    if (pathname.startsWith('/public/')) {
      return serveStatic(req, res, pathname);
    }

    if (pathname === '/robots.txt') {
      return send(res, 200, robotsTxt(), { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    if (pathname === '/sitemap.xml') {
      return send(res, 200, sitemapXml(model), { 'Content-Type': 'application/xml; charset=utf-8' });
    }
    if (pathname === '/healthz') {
      const snapshot = genrankLib.statusSnapshot(dataDir);
      return sendJson(res, model ? 200 : 503, {
        ok: !!model,
        week: model ? model.week : null,
        categories: model ? model.categoryKeys.length : 0,
        items: model ? model.items.length : 0,
        regions: model ? model.regions.length : 0,
        lastCheckAt: snapshot.lastCheckAt,
        lastCheckError: snapshot.lastCheckError,
        cachedWeeks: snapshot.cachedWeeks,
        loadError: loadError ? String(loadError.message) : null,
      });
    }

    if (pathname === '/api/cart' && req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 20000) { req.destroy(); }
      });
      req.on('end', () => {
        try {
          const json = JSON.parse(body || '{}');
          const region = model.regionsBySlug.get(json.region) ? json.region : model.regions[0].slug;
          const entries = (Array.isArray(json.entries) ? json.entries : []).filter((e) => e && model.itemsBySlug.has(e.item)).slice(0, 40).map((e) => ({
            item: e.item,
            variant: String(e.variant || ''),
            qty: Math.max(1, Math.min(9, parseInt(e.qty, 10) || 1)),
          }));
          const c = dataLib.cart(model, region, entries);
          const baseUrl = process.env.SITE_URL || ('http://' + (req.headers.host || 'localhost:3000'));
          const html = comp.cartView(c, { baseUrl });
          sendJson(res, 200, {
            html,
            bulkQty: c.bulkQty,
            bulkFree: c.bulkFree,
            payTotal: c.payTotal,
            savedTotal: c.savedTotal,
            stickerTotal: c.stickerTotal,
            count: c.entryCount,
          });
        } catch (err) {
          sendJson(res, 400, { error: 'invalid json' });
        }
      });
      return;
    }

    if (!model) {
      return renderError(res, 503, { title: '데이터를 불러오지 못했습니다', body: '잠시 후 다시 시도해 주세요. 데이터 파일을 확인하는 중입니다.' });
    }

    const q = parseQuery(url.search);
    const baseUrl = process.env.SITE_URL || ('http://' + (req.headers.host || 'localhost:3000'));
    const ctx = { baseUrl };

    try {
      if (pathname === '/') {
        const page = pages.homePage(model, q, ctx);
        if (page.partial) {
          return send(res, 200, page.partial, { 'Cache-Control': 'no-store' });
        }
        return renderPage(res, page);
      }
      if (pathname === '/items') return renderPage(res, pages.itemsPage(model, ctx));
      if (pathname === '/regions') return renderPage(res, pages.regionsPage(model, ctx));
      if (pathname === '/compare') return renderPage(res, pages.comparePage(model, ctx));
      if (pathname === '/about') return renderPage(res, pages.aboutPage(model, ctx));
      if (pathname === '/status') return renderPage(res, pages.statusPage(model, genrankLib.statusSnapshot(dataDir)));

      let m;
      if ((m = pathname.match(/^\/question\/([^/]+)\/?$/))) {
        const slug = decodeURIComponent(m[1]);
        const page = pages.questionPage(model, slug, ctx);
        if (!page) return renderPage(res, pages.notFoundPage(model, pathname), 404);
        return renderPage(res, page);
      }
      if ((m = pathname.match(/^\/item\/([^/]+)\/?$/))) {
        const slug = decodeURIComponent(m[1]);
        const page = pages.itemPage(model, slug, q, ctx);
        if (!page) return renderPage(res, pages.notFoundPage(model, pathname), 404);
        return renderPage(res, page);
      }
      if ((m = pathname.match(/^\/region\/([^/]+)\/?$/))) {
        const slug = decodeURIComponent(m[1]);
        const page = pages.regionPage(model, slug, ctx);
        if (!page) return renderPage(res, pages.notFoundPage(model, pathname), 404);
        return renderPage(res, page);
      }
      if ((m = pathname.match(/^\/category\/([^/]+)\/?$/))) {
        const key = decodeURIComponent(m[1]);
        const page = pages.categoryPage(model, key, ctx);
        if (!page) return renderPage(res, pages.notFoundPage(model, pathname), 404);
        return renderPage(res, page);
      }
      if ((m = pathname.match(/^\/brand\/([^/]+)\/?$/))) {
        const slug = decodeURIComponent(m[1]);
        const page = pages.brandPage(model, slug, ctx);
        if (!page) return renderPage(res, pages.notFoundPage(model, pathname), 404);
        return renderPage(res, page);
      }
      return renderPage(res, pages.notFoundPage(model, pathname), 404);
    } catch (err) {
      console.error('[error]', req.method, pathname, err && err.message);
      return renderError(res, 500, { title: '페이지를 그리지 못했습니다', body: '잠시 후 다시 시도해 주세요.' });
    }
  }

  const server = http.createServer((req, res) => {
    if (req.method === 'HEAD') {
      // HEAD는 본문 없이 상태만 돌려준다
      const originalWrite = res.write.bind(res);
      const originalEnd = res.end.bind(res);
      res.write = function (chunk, ...rest) { return true; };
      res.end = function () { originalEnd(); return res; };
      return handler(req, res);
    }
    handler(req, res);
  });

  server.startRefresh = startRefresh;
  server.reload = reload;
  server.getModel = () => model;
  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || '0.0.0.0';
  const server = createApp();
  server.listen(port, host, () => {
    const m = server.getModel();
    console.log(`버릴 때 얼마? 서버 실행 — http://localhost:${port}`);
    console.log(`GenRank 에디션: ${m ? m.week : '없음'} · 품목 ${m ? m.items.length : 0} · 지자체 ${m ? m.regions.length : 0}`);
    console.log(process.env.GENRANK_API_KEY ? 'GenRank 자동 갱신: 켜짐 (6시간 간격)' : 'GenRank 자동 갱신: 꺼짐 (GENRANK_API_KEY 없음)');
  });
  server.startRefresh();
}

module.exports = { createApp };
