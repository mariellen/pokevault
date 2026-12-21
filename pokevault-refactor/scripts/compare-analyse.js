#!/usr/bin/env node
'use strict';
// #175: run one Pokégenie export through analyse() with two copies of js/ and print every row
// whose decision, star, slots, nickname or targetEvo differs. Used to prove a change only
// touches the rows it means to.
//
// Usage:
//   git worktree add /tmp/pv-main main
//   node scripts/compare-analyse.js export402.csv /tmp/pv-main/pokevault-refactor/js js
//
// Rows are matched by Pokégenie's Index column (falls back to row position).

const fs = require('fs');
const path = require('path');
const { parseCSV } = require('../tests/csvParser');

function loadAnalyse(jsDir) {
  const read = name => fs.readFileSync(path.join(jsDir, name), 'utf8');
  const combined = ['config.js', 'data.js', 'pokemon_go_base_stats.js', 'analyse.js'].map(read).join('\n\n');
  const quietConsole = { log() {}, warn() {}, error() {}, info() {}, debug() {} };
  const f = new Function('console', 'const overridesCache = {};\n' + combined + '\nreturn { analyse };');
  const warnings = [];
  const capture = { ...quietConsole, warn: (...a) => warnings.push(a.join(' ')) };
  return { analyse: f(capture).analyse, warnings };
}

function snapshot(result) {
  const out = new Map();
  result.pokemon.forEach((p, i) => {
    const key = p.idx != null && p.idx !== '' ? String(p.idx) : '#' + i;
    out.set(key, {
      name: p.name, form: p.form || '', cp: p.cp,
      decision: p.decision || '',
      star: p.starType || (p.suggestStar ? 'suggest' : ''),
      slots: (p.slots || []).join(' '),
      nickname: p.nickname || '',
      targetEvo: p.targetEvo || '',
    });
  });
  return out;
}

function main() {
  const [csvPath, oldDir, newDir] = process.argv.slice(2);
  if (!csvPath || !oldDir || !newDir) {
    console.error('Usage: node scripts/compare-analyse.js <export.csv> <old js dir> <new js dir>');
    process.exit(2);
  }
  const text = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
  const runOne = dir => {
    const { analyse, warnings } = loadAnalyse(path.resolve(dir));
    const rows = parseCSV(text);
    return { snap: snapshot(analyse(rows)), warnings };
  };
  const before = runOne(oldDir);
  const after = runOne(newDir);

  const fields = ['decision', 'star', 'slots', 'nickname', 'targetEvo'];
  const diffs = [];
  for (const [key, b] of before.snap) {
    const a = after.snap.get(key);
    if (!a) { diffs.push(`${key} ${b.name}: missing after`); continue; }
    const changed = fields.filter(f => b[f] !== a[f]);
    if (changed.length) {
      diffs.push(`Index ${key} ${b.name}${b.form ? ' (' + b.form + ')' : ''} CP${b.cp}: ` +
        changed.map(f => `${f} "${b[f]}" → "${a[f]}"`).join('; '));
    }
  }
  const evoWarn = w => w.filter(s => s.startsWith('[validateEvo]'));
  console.log(`Rows: ${before.snap.size} before, ${after.snap.size} after`);
  console.log(`[validateEvo] warnings: ${evoWarn(before.warnings).length} before, ${evoWarn(after.warnings).length} after`);
  console.log(`Changed rows: ${diffs.length}`);
  diffs.forEach(d => console.log('  ' + d));
}

main();
