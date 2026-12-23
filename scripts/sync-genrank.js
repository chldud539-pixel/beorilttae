#!/usr/bin/env node
'use strict';

/**
 * GenRank 주간 에디션 수동 동기화.
 * 사용법: GENRANK_API_KEY=... node scripts/sync-genrank.js [--force]
 * 키는 환경변수로만 읽고 출력하지 않는다.
 */
const path = require('path');
const genrank = require('../lib/genrank');

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const dataDirArg = args.find((a) => a.startsWith('--data-dir='));
  const dataDir = dataDirArg ? path.resolve(dataDirArg.split('=')[1]) : path.join(__dirname, '..', 'data');
  const key = process.env.GENRANK_API_KEY;
  if (!key) {
    console.error('GENRANK_API_KEY 환경변수가 필요합니다. 키 값은 출력하지 않습니다.');
    process.exitCode = 1;
    return;
  }
  const res = await genrank.checkAndSync({ dataDir, key, force });
  if (res.error) {
    console.error('동기화 오류:', res.error);
    process.exitCode = 1;
    return;
  }
  console.log(JSON.stringify({
    checked: res.checked,
    latestWeek: res.latestWeek,
    updated: res.updated,
    currentWeek: res.currentWeek,
    cachedWeeks: genrank.listWeeks(dataDir),
  }, null, 2));
}

main().catch((err) => {
  console.error('동기화 실패:', err && err.message);
  process.exitCode = 1;
});
