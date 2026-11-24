#!/usr/bin/env node
// Keeps db/media-manifest.json in step with db/seed-data.js.
//
//   npm run seed:manifest            add missing keys (with empty "source"),
//                                    refresh "usedBy", report problems
//   npm run seed:manifest -- --check change nothing; exit 1 if the manifest
//                                    is out of date or the seed data is invalid
//   npm run seed:manifest -- --prune also remove keys nothing uses any more
//                                    (only before they were ever uploaded)
//
// It also prints the next free number for each kind of file, so new seed
// entries get fresh keys (keys are never reused: CloudFront caches files for
// a year).
'use strict';

const fs = require('fs');
const path = require('path');
const {
  MANIFEST_PATH, MANIFEST_GROUPS, readManifest, groupForKey, mediaReferences, validateSeed,
} = require('../db/seed');
const data = require('../db/seed-data');

const CONTENT_TYPES = {
  '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
};

const args = new Set(process.argv.slice(2));
const check = args.has('--check');
const prune = args.has('--prune');

const manifest = readManifest();
const before = JSON.stringify(manifest);
const refs = mediaReferences(data);
const usedBy = new Map();
for (const { key, usedBy: by } of refs) {
  if (key) usedBy.set(key, usedBy.has(key) ? `${usedBy.get(key)}; ${by}` : by);
}

const added = [];
const unused = [];
for (const [key, by] of usedBy) {
  const group = groupForKey(key);
  if (!group) continue; // reported by validateSeed
  const list = (manifest[group] = manifest[group] || []);
  const entry = list.find((e) => e.key === key);
  if (entry) {
    entry.usedBy = by;
  } else {
    list.push({
      key,
      contentType: CONTENT_TYPES[path.extname(key).toLowerCase()] || 'application/octet-stream',
      usedBy: by,
      source: '',
      license: '',
      legacyUrl: '',
    });
    added.push(key);
  }
}
for (const group of MANIFEST_GROUPS) {
  const list = manifest[group] || [];
  for (const e of list) if (!usedBy.has(e.key)) unused.push(e.key);
  manifest[group] = (prune ? list.filter((e) => usedBy.has(e.key)) : list)
    .sort((a, b) => a.key.localeCompare(b.key));
}

const changed = JSON.stringify(manifest) !== before;
const problems = validateSeed(data, manifest).filter((p) => prune || !p.includes('is not used by the seed data'));

if (added.length) console.log(`${check ? 'Missing from' : 'Added to'} the manifest:\n  ${added.join('\n  ')}`);
if (unused.length) console.log(`${prune && !check ? 'Removed' : 'Not used by the seed data'} (use --prune to remove):\n  ${unused.join('\n  ')}`);

// Next free number per folder, e.g. seed/audio/song-101.mp3
const highest = {};
for (const group of MANIFEST_GROUPS) {
  for (const { key } of manifest[group]) {
    const m = key.match(/^(seed\/\w+\/[a-z]+-)(\d+)(\.\w+)$/);
    if (m) {
      const id = m[1];
      const n = Number(m[2]);
      if (!highest[id] || n > highest[id].n) highest[id] = { n, width: m[2].length, ext: m[3] };
    }
  }
}
console.log('Next free keys:');
for (const [prefix, { n, width, ext }] of Object.entries(highest)) {
  console.log(`  ${prefix}${String(n + 1).padStart(width, '0')}${ext}`);
}
const missingSource = MANIFEST_GROUPS.flatMap((g) => manifest[g]).filter((e) => !e.source).length;
if (missingSource) console.log(`${missingSource} file(s) have no "source" yet.`);

if (problems.length) {
  console.error(`Seed data problems:\n  - ${problems.join('\n  - ')}`);
}
if (check) {
  if (changed) console.error('db/media-manifest.json is out of date: run npm run seed:manifest');
  process.exit(changed || problems.length ? 1 : 0);
}
if (changed) {
  fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log('Wrote db/media-manifest.json');
} else {
  console.log('db/media-manifest.json is up to date.');
}
process.exit(problems.length ? 1 : 0);
