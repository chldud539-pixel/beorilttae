#!/usr/bin/env node
'use strict';

const path = require('path');
const data = require('../lib/data');

const model = data.loadModel({ dataDir: path.join(__dirname, '..', 'data') });
const problems = [];

if (model.items.length !== 24) problems.push(`items=${model.items.length}`);
if (model.regions.length < 10) problems.push(`regions=${model.regions.length}`);
if (model.categoryKeys.length !== 18) problems.push(`categories=${model.categoryKeys.length}`);
if (model.week !== '2026-12-20') problems.push(`week=${model.week}`);

let total = 0;
let listed = 0;
for (const region of model.regions) {
  if (!region.officialUrl || !region.sourceName) problems.push(`source missing ${region.slug}`);
  for (const item of model.items) {
    for (const v of item.variants) {
      total += 1;
      const e = data.officialEntry(model, region.slug, item.slug, v.key);
      if (e && e.fee != null) {
        listed += 1;
        if (!Number.isInteger(e.fee) || e.fee < 0) problems.push(`bad fee ${region.slug}/${item.slug}/${v.key}`);
      }
    }
  }
}
for (const key of model.categoryKeys) {
  if (!data.itemsForCategory(model, key).length) problems.push(`no item mapped for ${key}`);
  if (data.categoryRankings(data.getCategory(model, key)).length < 10) problems.push(`short ranking ${key}`);
}
const ins = data.insights(model);
if (!ins.spreads.length) problems.push('no fee spreads computed');

const summary = {
  items: model.items.length,
  variants: model.items.reduce((n, i) => n + i.variants.length, 0),
  regions: model.regions.length,
  categories: model.categoryKeys.length,
  brandsIndexed: model.brandIndex.size,
  activeQuestions: ins.questionCount,
  feeCoverage: `${listed}/${total} (${((listed / total) * 100).toFixed(1)}%)`,
  pickupCounts: ins.pickupCounts,
  topSpread: ins.topSpreads[0] ? `${ins.topSpreads[0].item.name} ${ins.topSpreads[0].variant.label}: ${ins.topSpreads[0].stats.min}~${ins.topSpreads[0].stats.max}` : null,
  problems,
};
console.log(JSON.stringify(summary, null, 2));
if (problems.length || listed / total < 0.9) process.exitCode = 1;
