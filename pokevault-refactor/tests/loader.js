'use strict';
// Loads config.js + data.js + analyse.js into a single Function scope, shimming
// browser globals that analyse.js expects (overridesCache from supabase.js).
// Usage: const { analyse, buildFamilyMap } = require('./loader');

const fs = require('fs');
const path = require('path');

const jsDir = path.join(__dirname, '..', 'js');
const read = name => fs.readFileSync(path.join(jsDir, name), 'utf8');

// Load in the same order as index.html: config → data → pokemon_go_base_stats → analyse
const combined = [
  read('config.js'),
  read('data.js'),
  read('pokemon_go_base_stats.js'),
  read('analyse.js'),
].join('\n\n');

// Shim browser globals that analyse.js references at runtime.
// overridesCache is populated by supabase.js in the browser; empty object = no overrides.
const shim = `const overridesCache = {};\n`;

// All const/function declarations share one function scope, so analyse,
// buildFamilyMap, and buildNickname (declared inside that scope) are visible to the return.
const RETURN = '\nreturn { analyse, buildFamilyMap, buildNickname, resolveNickSlot, findMergeCandidates, computeFamilyCompleteness, applyNickOverride, clampNick, MAX_NICK_LENGTH, FORM_SPLIT_FORMS, SPECIES_FORMS, FORM_DROPDOWNS, COLLECTION_SETS, getFormKey, getMissingForms };';
const factory = new Function(shim + combined + RETURN);
const base = factory();
module.exports = base;

// Factory with injected overrides — for testing Supabase override paths without Supabase.
// Usage: const { analyse } = loader.createWithOverrides({ [stableKey]: { is_dynamax: true } });
module.exports.createWithOverrides = function(overridesMap) {
  const shimOv = `const overridesCache = ${JSON.stringify(overridesMap)};\n`;
  const f = new Function(shimOv + combined + RETURN);
  return f();
};
