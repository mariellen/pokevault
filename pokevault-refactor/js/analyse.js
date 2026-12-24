// ═══════════════════════════════════════════════
// PokéVault — Analysis Engine
// Family grouping, slot assignment, nickname generation
// Depends on: config.js, data.js
// ═══════════════════════════════════════════════
'use strict';

// Module scope (not local to buildFamilyMap) so dex_forms.test.js can import it for the #155
// drift guard: every non-'Normal' SPECIES_FORMS (data.js) form must also be a FORM_SPLIT_FORMS
// member, since a real form that splits families in the main list must also be able to split
// a species' "forms" for the dex missing-forms view, and vice versa.
const FORM_SPLIT_FORMS = new Set(['Alola','Galar','Hisui','Paldea',
  'Male','Female',
  'Origin','Altered','Therian','Incarnate',
  'Attack','Defense','Speed',
  'Primal','Mega','Unbound',
  // 'Normal' excluded — normalised to '' so Growlithe/Arcanine etc. group correctly
  'Rainy','Sunny','Snowy',
  'Baile',"Pa'u",'Pom-Pom','Sensu',
  'Small','Average','Large','Super',
  'Combat','Blaze','Aqua',
  'Plant','Sandy','Trash',
  'Midnight','Dusk','Midday', // Lycanroc battle forms — 'Midday' added (v3.5.56) for symmetry

  // #194: Genesect drives (Burn/Chill/Douse/Shock) removed — they're one family with the Normal
  // Genesect and tracked as a collection set (COLLECTION_SETS.Genesect, data.js).
  'Roaming','Hero',
  'Aria','Pirouette',
  'Land','Sky',
  '10%','50%','Complete',
  // F5 (June 2026): Urshifu — Single Strike (Fighting/Dark) and Rapid Strike
  // (Fighting/Water) battle differently and must each keep their own slot.
  'Single Strike','Rapid Strike',
]);

function buildFamilyMap(rows) {
  // #175: one apostrophe spelling for every Name/Name (G/U/L) (idempotent — analyse() already did it).
  rows = (rows || []).map(normaliseRowSpeciesNames);
  // Fast O(n) approach: group by Pokemon Number using a single pass
  // Then merge families using majority-vote on evolution targets
  // Uses a simple name->number lookup built in one pass

  // Step 1: Build name+form->familyKey map
  // Regional variants (Alolan/Galarian/Hisuian/Paldean) get separate family keys
  // FORM_SPLIT_FORMS (module scope, above) also get separate keys (Deoxys formes, Castform, Oricorio etc.)
  const REGIONAL_FORMS = new Set(['Alola','Galar','Hisui','Paldea']);
  // Species that are always standalone families regardless of Pokégenie evo data
  const STANDALONE_SPECIES = new Set(['Kleavor', 'Weezing|Galar']);
  // Species where gender determines appearance — split into separate families
  const GENDER_SPLIT_SPECIES = new Set([
    'Frillish', 'Jellicent',  // blue=male, pink=female
    'Pyroar',                  // male/female look very different
  ]);
  const nameFormToKey = {}; // "Name|Form|Gender" -> familyKey
  const nameToNum = {};
  rows.forEach(r => {
    const rawForm = r['Form']||'';
    const form = rawForm === 'Normal' ? '' : rawForm;
    const gender = r['Gender']||'';
    const isRegional = REGIONAL_FORMS.has(form);
    const needsSplit = FORM_SPLIT_FORMS.has(form);
    const needsGenderSplit = GENDER_SPLIT_SPECIES.has(r['Name']);
    let famKey = (isRegional || needsSplit) ? r['Pokemon Number']+'|'+form : r['Pokemon Number'];
    if (needsGenderSplit && gender) famKey = famKey + '|' + gender;
    const nameKey = r['Name']+'|'+form+'|'+(needsGenderSplit ? gender : '');
    if (!nameFormToKey[nameKey]) nameFormToKey[nameKey] = famKey;
    if (!nameToNum[r['Name']]) nameToNum[r['Name']] = r['Pokemon Number'];
  });

  // Step 2: Count how many rows per pokeNum
  const numCount = {};
  rows.forEach(r => { numCount[r['Pokemon Number']] = (numCount[r['Pokemon Number']]||0)+1; });

  // Step 3: Count evo target votes per (baseFamKey -> targetFamKey) pair
  const voteCount = {};
  rows.forEach(r => {
    const form = r['Form']||'';
    const isRegional = REGIONAL_FORMS.has(form);
    const needsSplit = FORM_SPLIT_FORMS.has(form);
    const gender = r['Gender']||'';
    const needsGenderSplit = GENDER_SPLIT_SPECIES.has(r['Name']);
    let baseFamKey = (isRegional || needsSplit) ? r['Pokemon Number']+'|'+form : r['Pokemon Number'];
    if (needsGenderSplit && gender) baseFamKey = baseFamKey + '|' + gender;
    ['Name (G)','Name (U)','Name (L)'].forEach(col => {
      const evoName = (r[col]||'').trim();
      if (!evoName || evoName === r['Name']) return;
      const evoNum = nameToNum[evoName];
      if (!evoNum) return;
      if (STANDALONE_SPECIES.has(evoName)) return; // e.g. Kleavor — standalone, not part of Scyther family
      // Evo inherits same regional form; gender-split evo inherits same gender (e.g. Frillish♂→Jellicent♂)
      let evoFamKey = isRegional ? evoNum+'|'+form : evoNum;
      if (needsGenderSplit && gender && GENDER_SPLIT_SPECIES.has(evoName)) evoFamKey = evoFamKey + '|' + gender;
      if (evoFamKey === baseFamKey) return;
      const key = baseFamKey + '>' + evoFamKey;
      voteCount[key] = (voteCount[key]||0) + 1;
    });
  });

  // Step 4: Union-Find on family keys
  const parent = {};
  const getRoot = n => {
    if (parent[n] === undefined) parent[n] = n;
    if (parent[n] === n) return n;
    parent[n] = getRoot(parent[n]);
    return parent[n];
  };
  const unite = (a, b) => {
    const ra = getRoot(a), rb = getRoot(b);
    if (ra !== rb) parent[rb] = ra;
  };

  // Step 5: Merge if majority agree (>40% of base entries point to that evo)
  Object.entries(voteCount).forEach(([key, count]) => {
    const [baseFamKey, evoFamKey] = key.split('>');
    const baseNum = baseFamKey.split('|')[0];
    const total = numCount[baseNum] || 1;
    if (count / total > 0.4) unite(baseFamKey, evoFamKey);
  });

  // Step 6: Manually unite Eevee family
  const eeveeNames = ['Eevee','Vaporeon','Jolteon','Flareon','Espeon',
    'Umbreon','Leafeon','Glaceon','Sylveon'];
  const eeveeKeys = eeveeNames.map(n => nameToNum[n]).filter(Boolean);
  if (eeveeKeys.length > 1) eeveeKeys.slice(1).forEach(n => unite(eeveeKeys[0], n));

  // Step 7: Build result map for each row: index -> familyKey
  // Returns a function to get family key for a given row
  const famKeyCache = {};
  const getFamKey = (name, form, gender='') => {
    const normForm = (form||'') === 'Normal' ? '' : (form||'');
    const isRegional = REGIONAL_FORMS.has(normForm);
    const needsSplit = FORM_SPLIT_FORMS.has(normForm);
    const needsGenderSplit = GENDER_SPLIT_SPECIES.has(name);
    const num = nameToNum[name];
    if (!num) return name;
    const speciesKey = name + (normForm ? '|'+normForm : '');
    if (STANDALONE_SPECIES.has(name) || STANDALONE_SPECIES.has(speciesKey)) return speciesKey;
    let key = (isRegional || needsSplit) ? num+'|'+normForm : num;
    if (needsGenderSplit && gender) key = key + '|' + gender;
    if (!famKeyCache[key]) famKeyCache[key] = getRoot(key);
    return famKeyCache[key];
  };
  return getFamKey;
}


// ═══════════════════════════════════════════════
// BEST MOVESETS
// ═══════════════════════════════════════════════
// (BEST_MOVES defined in data.js)

// ═══════════════════════════════════════════════
// NICKNAME BUILDER
// ═══════════════════════════════════════════════
// (defined in config.js)
// (defined in config.js)
// (defined in config.js)

// ── Nick override (post-derivation merge) ─────────────────
// Applies a user-authored nick override on top of the derived (suggested) nick.
// The override is authoritative and CSV-immune: the suggested nick is recomputed on
// every analyse() run, then the override (if present) is re-applied on top here.
//   ov.nick == null (null/undefined) → no override, use the suggested nick
//   ov.nick === ''                   → a real override meaning "no nick"
// Stores the derived value in p.suggestedNickname so a later reset can restore it,
// and sets p.nickOverridden for the render layer's distinct indicator.
function applyNickOverride(p, ov, suggestedNick) {
  const derived = suggestedNick !== undefined ? suggestedNick
                : (p.suggestedNickname !== undefined ? p.suggestedNickname : p.nickname);
  p.suggestedNickname = derived;
  const overrideNick = ov ? ov.nick : undefined;
  if (overrideNick !== null && overrideNick !== undefined) {
    p.nickname = clampNick(overrideNick);
    p.nickOverridden = true;
  } else {
    p.nickname = derived;
    p.nickOverridden = false;
  }
  return p;
}

// #60: resolve a species' single TERMINAL evolution via VALID_EVOLUTIONS, form-aware.
// Used only as a fallback for Dmax/Gmax nicks when Pokégenie recommended no league evo.
//   • Regional form (Alola/Galar/Hisui/Paldea) → use the 'Name|Form' chain
//     (Galar Meowth → Perrserker, Hisui Growlithe → Arcanine|Hisui).
//   • Normal form → use the base chain, MINUS any targets claimed by this species' regional
//     form keys (so Kanto Meowth → Persian, not the Persian/Perrserker union). Every other
//     regional base key is already normal-only, so this only matters for Meowth.
//   • The terminal is the target that itself has no further evolution. If the chain branches
//     to >1 terminal (Eevee, Kanto Meowth after a future data change), return the input name
//     unchanged — never guess. Returned 'Name|Form' targets are pipe-stripped by the caller.
function terminalEvo(name, form) {
  if (typeof VALID_EVOLUTIONS === 'undefined' || !name) return name;
  const REGIONAL = ['Alola', 'Galar', 'Hisui', 'Paldea'];
  const isFinal = n => { const sub = VALID_EVOLUTIONS[n] || VALID_EVOLUTIONS[n.split('|')[0]]; return !sub || !sub.length; };
  let targets;
  if (form && REGIONAL.includes(form)) {
    targets = VALID_EVOLUTIONS[name + '|' + form] || VALID_EVOLUTIONS[name] || [];
  } else {
    const claimed = new Set();
    REGIONAL.forEach(f => (VALID_EVOLUTIONS[name + '|' + f] || []).forEach(t => claimed.add(t)));
    targets = (VALID_EVOLUTIONS[name] || []).filter(t => !claimed.has(t));
  }
  if (!targets.length) return name;
  const finals = targets.filter(isFinal);
  return finals.length === 1 ? finals[0] : name;
}

// #172: terminalEvo for one Pokémon. A member tagged with a non-evolving form (NON_EVOLVING_FORMS
// in data.js, e.g. Clone Pikachu) is already final — its terminal evolution is itself, so it nicks
// PikachuⓇ…, never RaichuⓇ…. Every per-Pokémon terminal-evolution lookup goes through here.
function terminalEvoFor(p) {
  if (typeof isFinalStageForm === 'function' && isFinalStageForm(p)) return p.name;
  return terminalEvo(p.name, p.form);
}

// #172: strip a final-stage-form member of everything Pokégenie says about the evolution it can
// never reach: the per-league evo targets (so no 'G→Raichu' hint, no evo-target slot group, no
// Raichu nick) and the capped-league ranks/dust, which describe that evolution (so it can never
// win, refill or be committed to a Little/Great/Ultra slot). Master is its own IV%, so rankPctM is
// kept and the Master passes skip it via p.finalStageForm instead. analyse() re-parses the raw rows
// on every run, so untagging the form restores the Pokégenie values.
function applyFinalStageForm(p) {
  p.finalStageForm = true;
  p.evolvedNameG = p.evolvedNameU = p.evolvedNameL = '';
  p.evolvedFormG = p.evolvedFormU = p.evolvedFormL = '';
  p.standaloneEvoG = p.standaloneEvoU = p.standaloneEvoL = false;
  p.rankPctG = p.rankPctU = p.rankPctL = 0;
  p.rankNumG = p.rankNumU = p.rankNumL = null;
  p.shaPurG = p.shaPurU = p.shaPurL = 0;
  p.dustG = p.dustU = p.dustL = 0;
  p.dustMin = 0; p.dustCostBest = 0;
}

// #83: a per-form collection keeper species — either a tracked COLLECTION_SETS set (v3.5.64,
// with a "missing" completeness badge) or a costume-keeper species (Pikachu family) that gets
// the same best-IV-per-costume keeper without completeness tracking.
function isCollectionKeeperSpecies(name) {
  return (typeof COLLECTION_SETS !== 'undefined' && !!COLLECTION_SETS[name])
    || (typeof COSTUME_KEEPER_SPECIES !== 'undefined' && COSTUME_KEEPER_SPECIES.has(name));
}

// #197: a keeper species whose per-form keeper is always starred (green, gold if favourited)
// whatever its IV%: every COLLECTION_SETS species, plus Spewpa (in the Vivillon line via
// FAMILY_FORM_KEEPER_LINES). Costume keepers (COSTUME_KEEPER_SPECIES) are NOT — they keep the
// IV ≥ keepThreshold gate and a grey star below it.
function isCollectionSetKeeperSpecies(name) {
  return (typeof COLLECTION_SETS !== 'undefined' && !!COLLECTION_SETS[name])
    || (typeof familyFormKeeperLine === 'function' && !!familyFormKeeperLine(name));
}

// An untagged member of a COLLECTION_SETS species (no form/pattern recorded yet, e.g. Furfrou,
// Squawkabilly, Deerling). analyse() sends these to review ('Collection species — set pattern in
// override panel') instead of trade, and the Cull modal (#160) never counts them as deletable.
// Shared so both places use the same test.
function isUntaggedCollectionSpecies(p) {
  return typeof COLLECTION_SETS !== 'undefined' && !!COLLECTION_SETS && !!COLLECTION_SETS[p.name]
    && !p.specialForm && !p.vivillonPattern;
}

// ── Canonical slot→nick resolver (single source of truth) ─────────────────
// Answers "which slot string should buildNickname use for this Pokémon?" and is
// the ONE place that encodes the shiny/lucky keepThreshold guard. Used BOTH by
// the analyse() decision block (hasLeagueSlot branch) and by app.js getNickSlot
// (the post-analysis nick recompute on cloud load / override toggle / nick
// convention change). Previously these two paths had DIVERGENT copies of this
// logic — the app.js copy lacked the guard, so a shiny/lucky with a sub-90
// tentative league slot rendered a league nick (e.g. UxieⒼ66※) instead of the
// Ⓡ holding nick (UxieⓇ76※) once its shiny override loaded from Supabase.
// Issue #91 / #87. Keep this the ONLY implementation.
function resolveNickSlot(p) {
  if (p.slots.includes('nundo')) return 'nundo';
  // Power-up flags win over any capped slot (mirrors the decision block ordering,
  // where wonDynamaxMaster/wonGigantamaxMaster are routed above hasLeagueSlot).
  if (p.wonDynamaxMaster) return 'dynamax';
  if (p.wonGigantamaxMaster) return 'gigantamax';

  const confirmed = s =>
    (s === 'M' ? (p.ivAvg||0) : (p['rankPct'+s]||0)) >= RULES.keepThreshold
    || (p.isPurifySlot && s === p.purifyLeague && (p.purifyRankPct||0) >= RULES.keepThreshold);

  const lgSlots = p.slots
    .filter(s => RULES.leagues.includes(s) || s.endsWith('_affordable'))
    .map(s => s.replace('_affordable',''));

  // Issue #91: a Shiny/Lucky may render a league nick ONLY when it owns a
  // CONFIRMED (>= keepThreshold) capped/Master slot. A sub-90 tentative slot must
  // fall through to the shiny/lucky holding nick.
  const leagueAllowed = lgSlots.length && !((p.isLucky || p.isShiny) && !lgSlots.some(confirmed));
  if (leagueAllowed) {
    // Prefer a capped league (Ⓤ/Ⓖ/Ⓛ) over Master (Ⓡ); highest rank among capped.
    const capped = lgSlots.filter(s => s !== 'M');
    return capped.length
      ? capped.sort((a, b) => (p['rankPct'+b]||0) - (p['rankPct'+a]||0))[0]
      : (['M','U','G','L'].find(s => lgSlots.includes(s)) || lgSlots[0]);
  }

  // #118: shiny checked before lucky — a shiny+lucky combo with no confirmed slot must use
  // the shiny fallback (ivAvg-based, always correct) rather than the lucky fallback (which
  // falls back to rankPctM — a value that has nothing to do with this Pokémon's IV%). A
  // plain (non-shiny) Lucky is unaffected: this check simply doesn't match and falls through.
  if (p.slots.includes('shiny') || p.slots.includes('shiny_lower')) return 'shiny';
  if (p.slots.includes('lucky') || p.isLucky) return 'lucky';
  if (p.slots.includes('dynamax')) return 'dynamax';
  if (p.slots.includes('gigantamax')) return 'gigantamax';
  if (p.slots.includes('best_overall')) return 'lucky';
  if (p.slots.includes('shadow')) return 'lucky';
  if (p.slots.includes('purified')) return 'review';
  if (p.decision === 'trade') return 'trade';
  return 'review';
}

// #126: single dispatch point for the decision block's post-hasLeagueSlot fallback branches
// (shiny/lucky/dynamax/gigantamax/best_overall/shadow/purified). Calls resolveNickSlot(p) ONCE
// and dispatches on its return value — no independent p.slots.includes() re-check decides WHICH
// branch fires. That was the #118 bug shape: two independently-ordered priority chains (this one
// and resolveNickSlot's) that silently disagreed. Now there is only one ordering, in
// resolveNickSlot, and this function just reacts to it.
//
// resolveNickSlot legitimately collapses lucky/best_overall/shadow to the same 'lucky' nick slot
// — all three already call buildNickname(p,'lucky') (or the lucky-specific league lookup) with
// identical output, verified against the pre-refactor branches. The p.slots.includes() checks
// below only choose which REASON STRING to show among those three (a concern resolveNickSlot
// was never responsible for), in the exact same priority order the old chain used — they do not
// influence which slot/nick is used. Given resolveNickSlot returns 'lucky' from exactly those
// three lines, this priority check is exhaustive: something is always set when slot==='lucky'.
//
// Returns true if it handled decision/reason/nickname; false to let the chain fall through to
// the qualifiesAny/collection/isLucky/hundo/trade branches, which resolveNickSlot doesn't own.
function applyFallbackSlotDecision(p, isLegendary) {
  const slot = resolveNickSlot(p);
  if (slot === 'shiny') {
    p.decision='keep'; p.reason='Shiny — always favourite';
    p.nickname=buildNickname(p,'shiny');
    return true;
  }
  if (slot === 'lucky') {
    if (p.slots.includes('lucky')) {
      p.decision='keep'; p.reason='Lucky — always keep';
      // Lucky with a qualifying capped league gets circled-letter nick; otherwise the Ⓡ holding
      // nick. #174: that is the 'lucky' slot (not 'M'), so analyse() and every recompute path
      // (resolveNickSlot → 'lucky') build the same nick, named after the evolution target.
      // Same output as the old 'M' fallback (no Master win reaches here, so it was Ⓡ{rankPctM}
      // too) except that the target now falls back to terminalEvoFor() when Pokégenie gives none.
      const luckyLeague = ['U','G','L'].find(l => (p['rankPct'+l]||0) >= RULES.keepThreshold);
      p.nickname=buildNickname(p, luckyLeague || 'lucky');
    } else if (p.slots.includes('best_overall')) {
      p.decision='keep'; p.reason=isLegendary?'Best Legendary — keep':'Best in family — keep';
      p.nickname=buildNickname(p,'lucky');
    } else { // the only other source of a 'lucky' nick slot in resolveNickSlot is 'shadow'
      p.decision='keep'; p.reason='Best shadow — keep for raids/Master League';
      p.nickname=buildNickname(p,'lucky'); // NameⓇIV format — same as Lucky no-league
    }
    return true;
  }
  if (slot === 'dynamax') {
    p.decision='keep'; p.reason='Best Dynamax — keep';
    p.nickname=buildNickname(p,'dynamax');
    return true;
  }
  if (slot === 'gigantamax') {
    p.decision='keep'; p.reason='Best Gigantamax — keep';
    p.nickname=buildNickname(p,'gigantamax');
    return true;
  }
  if (slot === 'review' && p.slots.includes('purified')) {
    p.decision='keep'; p.reason='Best purified';
    p.nickname=buildNickname(p,'review');
    return true;
  }
  return false;
}

function buildNickname(p, slot, convention) {
  const iv = Math.round(p.ivAvg||0);
  const atkIV=p.atkIV||0, defIV=p.defIV||0, staIV=p.staIV||0;
  const isNundo = atkIV===0&&defIV===0&&staIV===0;
  const isHundo = atkIV===15&&defIV===15&&staIV===15;

  // #47 / purify nick: display name for an evolved target. Strips the form qualifier
  // ('Arcanine|Hisui' → 'Arcanine') and applies the short battle-form prefix
  // ('Lycanroc|Midnight' → 'Night'); regional forms keep the plain species name since
  // they live in their own PokéVault families. Mirrors the G/U/L slot handling below.
  const evoDisplayName = (evoName, evoForm) => {
    if (!evoName) return p.name;
    const bare = evoName.split('|')[0];
    const formPart = evoName.includes('|') ? evoName.split('|')[1] : (evoForm || '');
    const REG = new Set(['Alola','Galar','Hisui','Paldea']);
    if (formPart && !REG.has(formPart) && formPart !== (p.form||'')
        && typeof FORM_NICK_PREFIXES !== 'undefined' && FORM_NICK_PREFIXES[formPart]) {
      return FORM_NICK_PREFIXES[formPart];
    }
    return bare;
  };

  // Target name for this slot; also capture the evo target's form for B1 nick prefix.
  let base = p.name;
  let evolvedFormForSlot = '';
  if (slot==='G' && p.evolvedNameG) { base=p.evolvedNameG; evolvedFormForSlot=p.evolvedFormG||''; }
  else if (slot==='U' && p.evolvedNameU) { base=p.evolvedNameU; evolvedFormForSlot=p.evolvedFormU||''; }
  else if (slot==='L' && p.evolvedNameL) { base=p.evolvedNameL; evolvedFormForSlot=p.evolvedFormL||''; }
  else if (slot==='M' || slot==='dynamax' || slot==='gigantamax' || slot==='lucky') {
    base=p.evolvedNameU||p.evolvedNameG||p.name;
    evolvedFormForSlot=p.evolvedFormU||p.evolvedFormG||'';
    // #60: Dmax/Gmax are raid power-ups, so show the FINAL evolution even when Pokégenie
    // recommends staying unevolved for PvP (Name(G/U)=base → evolvedName* empty → base fell
    // back to the species, e.g. Electabuzz). Only when base wasn't already an evo, and only when
    // the terminal evolution is unambiguous — branching families (Eevee, Kanto Meowth) keep the
    // base name. Master keeps its PvP-recommended evo (no terminalEvo fallback).
    // #174: the shared 'lucky' holding slot (Lucky-no-league, best_overall, shadow, purified
    // best-in-family, hundo-no-league) names the Pokémon after what it will become, same as the
    // Master slot: Pokégenie's target first (Name (U) then Name (G)), terminalEvoFor() only as the
    // fallback — terminalEvo returns the species itself for lines whose VALID_EVOLUTIONS chain is
    // incomplete (Cyndaquil, Larvitar…), so it must not override Pokégenie. terminalEvoFor keeps
    // #172 final-stage forms (Clone Pikachu) on their own name.
    if ((slot==='dynamax'||slot==='gigantamax'||slot==='lucky') && base===p.name && typeof terminalEvo==='function') {
      base = terminalEvoFor(p);
    }
  }
  // Burmy→Wormadam carve-out (#39): the evo-target cloak is catch-locked and unknowable
  // pre-evolution (Pokégenie defaults to 'Plant'). Suppress the evo-target form prefix so we
  // never emit a confidently-wrong 'Plnt' nick. Once the user records the cloak (specialForm),
  // the normal own-form prefix path below applies it like a set Furfrou trim.
  if (typeof FORM_SET_REQUIRED_EVOS !== 'undefined'
      && FORM_SET_REQUIRED_EVOS.has(base.split('|')[0]) && !p.specialForm) {
    evolvedFormForSlot = '';
  }
  // VALID_EVOLUTIONS returns form-qualified keys (e.g. 'Ninetales|Alola') — strip the suffix
  // so fitName works on the plain species name.
  if (base.includes('|')) base = base.split('|')[0];

  // Form nick prefix: visually distinct forms use short prefix instead of species name
  // (e.g. Castform Snowy→'Snow', Deoxys Attack→'Atk', Furfrou Dandy→'Dand')
  // B1: evo-target form prefix when evo form differs from own form (e.g. Rockruff '' →
  //     Midnight: different → 'Night'). Alolan Vulpix ('Alola' → 'Alola'): same → no prefix.
  //     Fires per-slot, so a Rockruff with G=Midnight/U=Midday gets Night(G) and Day(U).
  // B2: own-form prefix — suppressed for regional-variant forms (Alola/Galar/Hisui/Paldea)
  //     when no cross-league evo-form divergence. These are in their own PokéVault families so
  //     the prefix is redundant. Battle forms (Midnight/Midday etc.) keep their prefix.
  const activeForm = p.specialForm || p.form;
  const evoFormValues = [
    p.evolvedNameG ? (p.evolvedFormG || '') : null,
    p.evolvedNameU ? (p.evolvedFormU || '') : null,
    p.evolvedNameL ? (p.evolvedFormL || '') : null,
  ].filter(f => f !== null);
  // Filter blanks before comparing — a missing form is not a divergent form.
  const nonBlankEvoForms = evoFormValues.filter(f => f !== '');
  const evoFormsDiffer = nonBlankEvoForms.length > 1 && new Set(nonBlankEvoForms).size > 1;
  const evoFormPrefix = evolvedFormForSlot && evolvedFormForSlot !== (p.form || '')
    && typeof FORM_NICK_PREFIXES !== 'undefined' && FORM_NICK_PREFIXES[evolvedFormForSlot];
  const REGIONAL_FORMS = new Set(['Alola', 'Galar', 'Hisui', 'Paldea']);
  const suppressB2 = !evoFormsDiffer && (base !== p.name || REGIONAL_FORMS.has(p.form || ''));
  const formPrefix = !suppressB2 && activeForm
    && typeof FORM_NICK_PREFIXES !== 'undefined' && FORM_NICK_PREFIXES[activeForm];
  if (evoFormPrefix) base = evoFormPrefix;
  else if (formPrefix) base = formPrefix;

  if (isNundo) return fitName(base, NUNDO, '', 12);

  // #191: a spare hundo — 15/15/15, not Lucky, holding no league slot (L/G/U/M) and no
  // best_overall — is nicked after what it will become, like the #174 holding nick: Pokégenie's
  // target first (Name (U) then Name (G)), terminalEvoFor() only as the fallback (it returns the
  // species itself for branching or incomplete lines, and keeps #172 final-stage forms such as
  // Clone Pikachu on their own name). Only the name changes: the rest of the review/holding format
  // stays (Flittle100mⒽ → Espath100mⒽ), so it reads differently from the family's best-overall
  // hundo (EspathraⒽ). Mariellen, 23 Dec 2026.
  const isSpareHundo = isHundo && !p.isLucky
    && !(p.slots || []).some(s => ['L','G','U','M','best_overall'].includes(s));
  const spareHundoName = () => {
    let evo = p.evolvedNameU || p.evolvedNameG || '';
    let evoForm = p.evolvedNameU ? (p.evolvedFormU || '') : (p.evolvedFormG || '');
    if (!evo && typeof terminalEvo === 'function') { evo = terminalEvoFor(p); evoForm = ''; }
    const shown = evoDisplayName(evo || p.name, evoForm);
    return shown || p.name;
  };
  const holdName = isSpareHundo ? spareHundoName() : p.name;

  // Change 6 (dmax-gmax-league-rules-refinement): suppressed-keeper short-circuits.
  // These render on the Pokémon's OWN name (not an evo target) — they are kept-in-place,
  // not power-up recommendations. Placed before all slot logic so they win unconditionally.
  // gmaxSuppressedHundo: Normal hundo kept while the family Gmax owns the PvP slot → NameⓇ{IV%}Ⓗ.
  if (p.gmaxSuppressedHundo) {
    const sfx = HUNDO_SFX + (p.isShiny ? SHINY_SFX : '') + (p.isPurified ? '*' : '');
    return fitName(p.name, LC.R + (iv === 100 ? PERFECT : String(iv)), sfx, 12);
  }
  // luckyNonWinner: Lucky that lost its capped contention → NameⓇ{IV%} (kept, no star).
  if (p.luckyNonWinner) {
    return fitName(p.name, LC.R + String(iv), (p.isShiny ? SHINY_SFX : ''), 12);
  }

  // Special marker suffixes applied regardless of convention (shiny ※, dynamax Ⓓ, gigantamax Ⓧ)
  let specialSuf = '';
  if (p.isDynamax) specialSuf += 'Ⓓ';
  if (p.isGigantamax) specialSuf += 'Ⓧ';
  if (p.isShiny || slot === 'shiny' || slot === 'shiny_lower') specialSuf += SHINY_SFX;

  // Non-pvpvault conventions: simplified name+IV/moves format
  if (convention && convention !== 'pvpvault') {
    if (convention === 'ivpct') {
      return fitName(base, String(iv), specialSuf, 12);
    }
    if (convention === 'rawiv') {
      return fitName(base, String(atkIV)+String(defIV)+String(staIV), specialSuf, 12);
    }
    if (convention === 'moves') {
      const mc = typeof MOVE_CODES !== 'undefined' ? MOVE_CODES : null;
      const qCode = mc && mc[p.quickMove];
      const cCode = mc && mc[p.chargeMove1];
      if (qCode && cCode) return fitName(base, qCode+'/'+cCode, specialSuf, 12);
      return fitName(base, String(iv), specialSuf, 12); // fallback to ivpct
    }
  }

  // Special-status with no confirmed slot — must short-circuit before holding nick
  const hasSlot = slot && slot !== 'review';
  if (!hasSlot) {
    // Lucky: always Ⓡ format regardless of rank (includes any co-occurring special suffixes)
    if (p.isLucky) {
      const specSuf = (p.isDynamax ? 'Ⓓ' : '') + (p.isGigantamax ? 'Ⓧ' : '') + (isHundo ? HUNDO_SFX : '') + (p.isShiny ? SHINY_SFX : '');
      return fitName(p.name, LC.R + String(iv), specSuf, 12);
    }
    // Shiny with no slot: Ⓡ + iv + [Ⓗ] + ※
    if (p.isShiny) return fitName(holdName, LC.R + String(iv), (isHundo ? HUNDO_SFX : '') + SHINY_SFX, 12);
    // Dynamax/Gigantamax: redirect to slot handlers that pick best qualifying league
    if (p.isDynamax) slot = 'dynamax';
    else if (p.isGigantamax) slot = 'gigantamax';
  }

  // Build suffix first so we know how many chars it needs
  let suf='';

  // Dust dollars — only shown above affordable threshold; suppressed entirely for hundos
  if (!isHundo) {
    const lgThresh = DUST_THRESHOLDS[slot] || null;
    if (lgThresh && lgThresh.tiers.length) {
      const dustForSlot = slot==='L'?p.dustL:slot==='G'?p.dustG:slot==='U'?p.dustU:0;
      if (dustForSlot && dustForSlot > lgThresh.affordable) {
        const [t1,t2,t3] = lgThresh.tiers;
        if (t3 && dustForSlot >= t3) suf += '$$$';
        else if (t2 && dustForSlot >= t2) suf += '$$';
        else if (t1 && dustForSlot >= t1) suf += '$';
      }
    }
  }
  // Shadow purification suffix — omit only if shadow holds a CONFIRMED own-league slot
  // (the purify slot itself doesn't count; tentative slots below keepThreshold don't count)
  if (p.isShadow && p.purifyLeague) {
    const hasShadowOwnSlot = p.slots.some(s => {
      if (!['L','G','U','M'].includes(s) || s === p.purifyLeague) return false;
      const r = s==='L'?(p.rankPctL||0):s==='G'?(p.rankPctG||0):s==='U'?(p.rankPctU||0):(p.ivAvg||0);
      return r >= RULES.keepThreshold;
    });
    if (!hasShadowOwnSlot) suf += p.purifyHundo ? 'p✪' : 'p';
  }
  if (p.isDynamax) suf += 'Ⓓ';
  if (p.isGigantamax) suf += 'Ⓧ';
  if (isHundo) suf += HUNDO_SFX;

  // Move flags
  if (p.hasAllBestMoves) suf+='☆';
  else if (p.hasTwoMoves&&p.hasBestMoves) suf+='b';

  // Shiny on non-shiny slots — ※ trails everything else...
  if (p.isShiny && slot !== 'shiny' && slot !== 'shiny_lower') suf += SHINY_SFX;

  // ...except the Purified asterisk, which is ALWAYS the final character (Decision 2, option a).
  // Confirmed GO renders e.g. RaikouⓂ100Ⓗ* and …※* correctly.
  if (p.isPurified) suf += '*';

  let mid='', nickSuf=suf;

  if (slot==='trade') {
    // name + iv + 't' + suf — use lowercase, fit name
    mid=iv+'t';
    return fitName(p.name, mid, nickSuf, 12);
  } else if (slot==='review') {
    // Shadow purify: use purify league symbol + purifyRankPct when no own-league slot
    if (p.isShadow && p.purifyLeague) {
      const ownSlotExists = p.slots.some(s => {
        if (!['L','G','U','M'].includes(s) || s === p.purifyLeague) return false;
        const r = s==='L'?(p.rankPctL||0):s==='G'?(p.rankPctG||0):s==='U'?(p.rankPctU||0):(p.ivAvg||0);
        return r >= RULES.keepThreshold;
      });
      if (!ownSlotExists) {
        const pv = Math.round(p.purifyRankPct || 0);
        // Show the purified evo target (set by simulatePurify), not the base name.
        return fitName(evoDisplayName(p.purifyEvo, p['evolvedForm'+p.purifyLeague]||''), (LC[p.purifyLeague]||LC.R) + String(pv), nickSuf, 12);
      }
    }
    // Holding name: Name + best league IV% + lowercase league letter + next league IV% etc
    // e.g. Pin95l93g for 95% Little, 93% Great
    // Exclude leagues where dust is prohibitive (>300k) for non-final non-legendary pokemon
    const DET = RULES.dustExcludeThreshold || 300000;
    const isFinalEvoForNick = !!(p.evolvedNameG===p.name||p.evolvedNameU===p.name||
      (!p.evolvedNameG&&!p.evolvedNameU)); // no evolutions = final
    const isLegForNick = !!(p.pokeType==='Legendary'||p.pokeType==='Mythical'||p.pokeType==='Ultra Beast');
    const dustOkForLeague = (dustVal) => !dustVal || dustVal===0 || dustVal<=DET || isFinalEvoForNick || isLegForNick;

    const qualLeagues = [
      {l:'l', pct:Math.round(p.rankPctL||0), qualifies:(p.rankPctL||0)>=RULES.keepThreshold && dustOkForLeague(p.dustL)},
      {l:'g', pct:Math.round(p.rankPctG||0), qualifies:(p.rankPctG||0)>=RULES.keepThreshold && dustOkForLeague(p.dustG)},
      {l:'u', pct:Math.round(p.rankPctU||0), qualifies:(p.rankPctU||0)>=RULES.keepThreshold && dustOkForLeague(p.dustU)},
      {l:'m', pct:Math.round(p.rankPctM||0), qualifies:(p.rankPctM||0)>=RULES.keepThreshold},
    ].filter(x=>x.qualifies).sort((a,b)=>b.pct-a.pct);
    if (qualLeagues.length===0) {
      // Fallback: show best available league rank + master (e.g. Snom78g34m)
      const allLeagues = [
        {l:'g', pct:Math.round(p.rankPctG||0)},
        {l:'u', pct:Math.round(p.rankPctU||0)},
        {l:'l', pct:Math.round(p.rankPctL||0)},
        {l:'m', pct:Math.round(p.rankPctM||0)},
      ].filter(x=>x.pct>0).sort((a,b)=>b.pct-a.pct);
      if (allLeagues.length > 0) {
        const bestL = allLeagues[0];
        const master = allLeagues.find(x=>x.l==='m');
        mid = bestL.pct+bestL.l;
        if (master && master.l !== bestL.l) mid += master.pct+'m';
      } else {
        mid = iv;
      }
    } else {
      mid = qualLeagues.map(x=>x.pct+x.l).join('');
    }
    return fitName(holdName, mid, nickSuf, 12); // #191: spare hundo → evo target name
  } else if (slot==='M') {
    const pv=Math.round(p.rankPctM||p.ivAvg||0);
    // Decision 1: the Master slot WINNER gets Ⓜ; non-winners (kept as raid/best-overall
    // candidates) get Ⓡ. A non-shadow wins via wonMasterSlot; a shadow holds Master via the
    // purify-push (isPurifySlot on the M league). Either way it's a Master keeper → Ⓜ.
    const holdsMaster = p.wonMasterSlot || (p.isPurifySlot && p.purifyLeague === 'M');
    mid=(holdsMaster ? LC.M : LC.R)+(pv===100?PERFECT:String(pv));
    return fitName(base, mid, nickSuf, 12);
  } else if (['L','G','U'].includes(slot)) {
    const pv = (p.isPurifySlot && slot === p.purifyLeague)
      ? Math.round(p.purifyRankPct || 0)
      : Math.round(slot==='L'?p.rankPctL:slot==='G'?p.rankPctG:p.rankPctU);
    mid=LC[slot]+(pv===100?PERFECT:String(pv));
    return fitName(base, mid, nickSuf, 12);
  } else if (slot==='shiny'||slot==='shiny_lower') {
    const best=['G','U','L'].find(l=>(p['rankPct'+l]||0)>=RULES.keepThreshold);
    // #47: render the evolved target name for the displayed league (e.g. shiny Frigibax
    // shown as Great → 'Arctibax'), not the base species name. Falls back to the U/G evo
    // target when no league qualifies.
    let shinyName;
    if (best) {
      const pv=Math.round(p['rankPct'+best]||0);
      mid=LC[best]+(pv===100?PERFECT:String(pv));
      shinyName=evoDisplayName(p['evolvedName'+best]||p.name, p['evolvedForm'+best]||'');
    } else {
      mid=LC.R+String(iv);
      shinyName=evoDisplayName(p.evolvedNameU||p.evolvedNameG||p.name, p.evolvedFormU||p.evolvedFormG||'');
    }
    // suf may already carry a trailing purified '*' (Decision 2). Re-order so ※ then * trail.
    const sufNoStar = (p.isPurified && suf.endsWith('*')) ? suf.slice(0, -1) : suf;
    nickSuf = sufNoStar + SHINY_SFX + (p.isPurified ? '*' : '');
    return fitName(shinyName, mid, nickSuf, 12);
  } else if (slot==='dynamax') {
    // Change 6: the 'dynamax' slot is only held by a Dmax that did NOT win a capped league slot
    // (a capped-slot Dmax routes through the L/G/U handler instead). A non-winning Dmax is a
    // Max-Battle/raid candidate → NameⓇ{IV%}Ⓓ (IV-based, NOT a league letter — brief: NameR89D).
    // The best Dmax per evo target → NameⓂ{IV%}Ⓓ (power up to Master).
    mid = p.wonDynamaxMaster ? LC.M + (iv===100?PERFECT:String(iv)) : LC.R + String(iv);
    return fitName(base, mid, nickSuf, 12); // nickSuf has Ⓓ from suf
  } else if (slot==='gigantamax') {
    // Change 6: Gigantamax parity with Dynamax. Best Gmax per evo target → NameⓂ{IV%}Ⓧ;
    // a non-winning Gmax → NameⓇ{IV%}Ⓧ (Max-Battle/raid candidate — brief: NameR82X).
    mid = p.wonGigantamaxMaster ? LC.M + (iv===100?PERFECT:String(iv)) : LC.R + String(iv);
    return fitName(base, mid, nickSuf, 12); // nickSuf has Ⓧ from suf
  } else if (slot==='lucky') {
    // Pure hundo with no league slot (not actually lucky): Ⓗ plus any other suffixes
    // (purified '*', shiny '※', move flags). nickSuf already includes Ⓗ (added when isHundo),
    // so emit an empty mid and let nickSuf carry Ⓗ…* — previously the suffix was discarded.
    // #174: named after the evolution target too (DratiniⒽ → DragoniteⒽ).
    if (isHundo && !p.isLucky) return fitName(base, '', nickSuf, 12);
    // Lucky with no league slot: BaseⓇIV — base is the evolution target (#174), set above
    const pv=Math.round(p.rankPctM||p.ivAvg||0);
    mid=LC.R+String(pv);
    return fitName(base, mid, nickSuf, 12);
  } else if (slot==='M_placeholder') {
    mid = String(iv)+'m';
    return fitName(p.name, mid, nickSuf, 12);
  } else {
    // Fallback: show best available league rank + master rank — never bare IV%
    const allL = [
      {l:'g', pct:Math.round(p.rankPctG||0)},
      {l:'u', pct:Math.round(p.rankPctU||0)},
      {l:'l', pct:Math.round(p.rankPctL||0)},
      {l:'m', pct:Math.round(p.rankPctM||0)},
    ].filter(x=>x.pct>0).sort((a,b)=>b.pct-a.pct);
    if (allL.length > 0) {
      const bestL = allL[0];
      const master = allL.find(x=>x.l==='m');
      mid = bestL.pct+bestL.l+(master&&master.l!==bestL.l?master.pct+'m':'');
    } else {
      mid = String(iv);
    }
    return fitName(p.name, mid, '', 12);
  }
}

// Fit as many chars of name as possible: name + mid + suf <= maxLen
// mid = the league symbol + number (e.g. Ⓖ96), suf = trailing flags (Ⓗ, b, ☆, $, ※)
function fitName(name, mid, suf, maxLen) {
  const available = maxLen - mid.length - suf.length;
  const nm = available > 0 ? name.slice(0, available) : '';
  return (nm + mid + suf).substring(0, maxLen);
}

// ═══════════════════════════════════════════════
// MOVE EVALUATOR
// ═══════════════════════════════════════════════
function evalMoves(name, qm, cm1, cm2, isShadow, isPurified) {
  name = normSpeciesName(name); // #175
  // Use shadow moves if available and pokemon is shadow (and not being purified)
  const moveDb = (isShadow && !isPurified && SHADOW_MOVES[name]) ? SHADOW_MOVES : BEST_MOVES;
  // Always flag Frustration as needing TM
  const notes = [];
  if (qm === 'Frustration') notes.push('TM Fast → remove Frustration!');
  const best=moveDb[name];
  if (!best) return {known:false,notes:[],hasAllBestMoves:false,hasBestMoves:false};
  const lg=['L','G','U','M'].find(l=>best[l]);
  if (!lg) return {known:false,notes:[],hasAllBestMoves:false,hasBestMoves:false};
  const [bf,bc1,bc2]=best[lg];
  if (qm&&bf&&qm!=='Frustration'&&qm!==bf) notes.push(`TM Fast → ${bf}`);
  if (bc1&&cm1&&cm1!==bc1&&cm1!==bc2) notes.push(`TM Charged → ${bc1}`);
  if (bc2&&!cm2) notes.push(`Unlock 2nd move (${bc2})`);
  else if (bc2&&cm2&&cm2!==bc2&&cm2!==bc1) notes.push(`TM 2nd → ${bc2}`);
  const hasBestMoves=qm===bf&&cm1&&(cm1===bc1||cm1===bc2);
  const hasAllBestMoves=hasBestMoves&&(!bc2||(cm2&&(cm2===bc2||cm2===bc1)))&&notes.length===0&&!!qm;
  return {known:true,notes,hasAllBestMoves,hasBestMoves,bestFast:bf,bestC1:bc1,bestC2:bc2};
}

// ═══════════════════════════════════════════════
// CATCH DATE PARSER (D/M/YYYY Australian format)
// ═══════════════════════════════════════════════
function parseCatchDate(s) {
  if (!s||!s.trim()) return null;
  const parts=s.trim().split('/');
  if (parts.length!==3) return null;
  const [d,m,y]=parts.map(Number);
  if (!d||!m||!y) return null;
  return new Date(y,m-1,d).getTime();
}

// ═══════════════════════════════════════════════
// STABLE POKEMON IDENTITY KEY
// Survives evolution, power-ups, re-exports and purges
// Format: familyKey|form|gender|atkIV|defIV|staIV|catchDate||originalScanDate
// ═══════════════════════════════════════════════
function makeStableKey(p) {
  // Key: PokemonNumber|Form|Gender|AtkIV|DefIV|StaIV|CatchDate||OriginalScanDate
  // CP excluded: it changes when the pokemon is powered up, which would lose overrides
  // originalScanDate used as fallback — set on first scan, never changes (100% coverage vs 33% catch dates)
  const date = p.catchDate || p.originalScanDate || ('_idx' + (p.idx||''));
  return [
    p.pokeNum || '',
    p.form || '',
    p.gender || '',
    p.atkIV !== undefined ? p.atkIV : '',
    p.defIV !== undefined ? p.defIV : '',
    p.staIV !== undefined ? p.staIV : '',
    date
  ].join('|');
}

function deduplicateKeys(pokemon) {
  // For truly identical pokemon (same species/IVs/date/CP), append _2, _3 suffix
  const seen = {};
  pokemon.forEach(p => {
    const base = p.stableKey;
    seen[base] = (seen[base]||0) + 1;
    if (seen[base] > 1) p.stableKey = base + '_' + seen[base];
  });
}

// ═══════════════════════════════════════════════
// STARDUST TO MAX
// (DUST_PP defined in config.js)
function dustToMax(cur,tgt){let t=0;for(let l=Math.floor(cur||1);l<tgt;l++){const c=DUST_PP[l]||10000;t+=(l===Math.floor(cur)&&(cur%1)!==0)?c:c*2;}return t;}
function formatDust(n){return n>=1000?(n/1000).toFixed(0)+'k':String(n);}

// PURIFICATION SIMULATION
// ═══════════════════════════════════════════════
function normSpeciesId(name) {
  return (name || '').toLowerCase()
    .replace(/['’‘.♀♂:é]/g, s => s === 'é' ? 'e' : '')
    .replace(/[\s\-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/, '');
}

function simulatePurify(p) {
  if (!p.isShadow) return;
  const pAtk = Math.min(15, (p.atkIV||0)+2);
  const pDef = Math.min(15, (p.defIV||0)+2);
  const pSta = Math.min(15, (p.staIV||0)+2);
  p.purifyHundo = pAtk===15 && pDef===15 && pSta===15;

  const purifyIvAvg = ((pAtk+pDef+pSta)/45)*100;
  const purifiedMinLevel = Math.max(p.level||1, 25);
  const hasBaseStats = typeof GO_BASE_STATS_BY_NAME !== 'undefined' && typeof CP_MULTIPLIERS !== 'undefined';

  // Per-league purify candidacy.
  //   L/G/U: trust Pokégenie's Sha/Pur recommendation. When Sha/Pur(lg)===2 the CSV
  //     Rank % already IS the purified (battle-simulated) rank, so use it verbatim — no
  //     heuristic. When ===1 (keep shadow) or blank, purifying does not improve PvP
  //     standing, so the shadow is never a purify candidate for that league. This kills
  //     the old `rank + improvement*0.4` false-positives (e.g. shadow Annihilape Ultra,
  //     which Pokégenie keeps as shadow → Sha/Pur(U)=1) AND surfaces purify-keepers whose
  //     Rank % already reflects purification (Sha/Pur=2, rank>=threshold), which the old
  //     `rank >= keepThreshold` early-return mislabelled as shadow keepers.
  //   M: deterministic IV-avg gain (purify floors level 25 and adds +2 IVs); only worth
  //     flagging when the shadow isn't already a Master keeper on its own IVs.
  const leagueChecks = [
    {lg:'L', cap:500,      rank:p.rankPctL||0, evo:p.evolvedNameL||p.name,                 shaPur:p.shaPurL||0},
    {lg:'G', cap:1500,     rank:p.rankPctG||0, evo:p.evolvedNameG||p.name,                 shaPur:p.shaPurG||0},
    {lg:'U', cap:2500,     rank:p.rankPctU||0, evo:p.evolvedNameU||p.name,                 shaPur:p.shaPurU||0},
    {lg:'M', cap:Infinity, rank:p.ivAvg||0,    evo:p.evolvedNameU||p.evolvedNameG||p.name, shaPur:0},
  ];

  let bestLeague='', bestPct=0;
  leagueChecks.forEach(({lg, cap, rank, evo, shaPur}) => {
    if (rank <= 0) return;
    let estimatedPurified;
    if (lg === 'M') {
      if (rank >= RULES.keepThreshold) return; // already a Master keeper as-is
      estimatedPurified = purifyIvAvg;
    } else {
      if (shaPur !== 2) return;                // Pokégenie: keep shadow / no purify benefit
      estimatedPurified = rank;                // Sha/Pur===2 → Rank % IS the purified rank
    }
    if (estimatedPurified < RULES.keepThreshold) return;

    if (cap < Infinity) {
      let exceedsCap;
      if (hasBaseStats) {
        const evoId = normSpeciesId(evo);
        const evoStats = GO_BASE_STATS_BY_NAME[evoId] || GO_BASE_STATS_BY_DEX[p.pokeNum] || null;
        if (evoStats) {
          const cpm = CP_MULTIPLIERS[purifiedMinLevel];
          if (cpm) {
            const cp = Math.max(10, Math.floor(
              (evoStats.atk+pAtk) * Math.sqrt(evoStats.def+pDef) * Math.sqrt(evoStats.sta+pSta) * cpm * cpm / 10
            ));
            exceedsCap = cp > cap;
          } else {
            exceedsCap = Math.round((p.cp||0)*1.07) > cap;
          }
        } else {
          console.warn('[PurifyCalc] Missing base stats for', evo, '(dex', p.pokeNum+') — using heuristic');
          exceedsCap = Math.round((p.cp||0)*1.07) > cap;
        }
      } else {
        exceedsCap = Math.round((p.cp||0)*1.07) > cap;
      }
      if (exceedsCap) return;
    }

    if (estimatedPurified > bestPct) {
      bestLeague = lg;
      bestPct = estimatedPurified;
      p.purifyEvo = evo;
    }
  });
  p.purifyLeague = bestLeague;
  p.purifyRankPct = Math.round(bestPct);
}

// #73: dedup purify candidates so at most ONE shadow advertises the purify `p` per evolution
// target. simulatePurify() fires independently per member, so a family with several qualifying
// shadows (e.g. three Amaura + one Aurorus) shows `p` on all of them when only the single best
// keeper should. We group by the FINAL evolution target — Amaura and Aurorus both resolve to
// `Aurorus` and collapse to one, but branching families keep one per distinct target (a shadow
// Eevee bound for Vaporeon and one bound for Umbreon each keep their `p`). Within a group the
// keeper is the already-evolved form first (you'd purify+evolve to it), then higher purified
// rank, then higher IV. Losers have purifyLeague cleared, which drops the `p` suffix and the
// review purify nick everywhere (both gate on p.purifyLeague).
function dedupePurifyCandidates(parsed) {
  if (typeof terminalEvo !== 'function') return;
  const groups = {};
  parsed.forEach(p => {
    if (!(p.isShadow && p.purifyLeague && p.purifyRankPct >= RULES.keepThreshold)) return;
    const evoName = p.evolvedNameU || p.evolvedNameG || p.evolvedNameL || p.name;
    const target = (evoName === p.name ? terminalEvoFor(p) : terminalEvo(evoName, p.form)) || evoName;
    (groups[target] = groups[target] || []).push({ p, isEvolved: p.name === target });
  });
  Object.values(groups).forEach(cands => {
    if (cands.length < 2) return;
    cands.sort((a, b) =>
      (Number(b.isEvolved) - Number(a.isEvolved)) ||
      ((b.p.purifyRankPct || 0) - (a.p.purifyRankPct || 0)) ||
      ((b.p.ivAvg || 0) - (a.p.ivAvg || 0))
    );
    cands.slice(1).forEach(({ p }) => { p.purifyLeague = ''; p.isPurifySlot = false; });
  });
}

// ═══════════════════════════════════════════════
// FORM-AWARE EVO-TARGET IDENTITY  (v3.5.56, #39)
// ═══════════════════════════════════════════════
// Returns the IDENTITY of the thing a Pokémon evolves into for a given league —
// form-aware, so multi-FORM evolutions resolve exactly like multi-SPECIES ones.
//   • Lycanroc's three battle forms (Midday/Midnight/Dusk) share ONE species name but
//     live in evolvedFormG/U/L → keyed as 'Lycanroc|Midnight' etc. so slot-grouping and
//     cross-league conflict checks treat them as distinct targets (a Rockruff can no longer
//     hold Great-as-Midnight AND Ultra-as-Midday at once).
//   • Regional forms are ALREADY pipe-qualified in evolvedNameG (e.g. 'Arcanine|Hisui').
//     The double-pipe guard returns them untouched so we never produce 'Arcanine|Hisui|Hisui'.
//   • Burmy→Wormadam carve-out: a female Burmy's cloak is catch-locked and unknowable
//     pre-evolution (Pokégenie defaults to 'Plant'). We emit a plain 'Wormadam' (never a
//     cloak) until the user records the real cloak via specialForm. Male Burmy → Mothim is
//     excluded automatically because the gate is on the evolved TARGET, not the name 'Burmy'.
const slotEvoTarget = (p, lg) => {
  const name = lg==='L' ? (p.evolvedNameL||p.name)
             : lg==='G' ? (p.evolvedNameG||p.name)
             : lg==='U' ? (p.evolvedNameU||p.name)
             : (p.evolvedNameU||p.evolvedNameG||p.name);          // M
  if (name.includes('|')) return name;   // regional already form-qualified — never double-pipe
  const FSR = (typeof FORM_SET_REQUIRED_EVOS !== 'undefined') ? FORM_SET_REQUIRED_EVOS : null;
  if (FSR && FSR.has(name)) {
    // Cloak is unknowable until recorded. Once specialForm is set, qualify normally.
    return p.specialForm ? name + '|' + p.specialForm : name;
  }
  const form = lg==='L' ? (p.evolvedFormL||'')
             : lg==='G' ? (p.evolvedFormG||'')
             : lg==='U' ? (p.evolvedFormU||'')
             : (p.evolvedFormU||p.evolvedFormG||'');               // M
  return form ? name + '|' + form : name;
};

// ═══════════════════════════════════════════════
// MAIN ANALYSIS
// ═══════════════════════════════════════════════
function analyse(rows) {
  // #175: normalise apostrophes in species names first (Pokégenie sends Farfetch'd with ' but
  // Sirfetch’d with ’), so every name comparison and lookup below sees one spelling.
  rows = (rows || []).map(normaliseRowSpeciesNames);
  // Build family map (robust against bad scans, separates regional variants)
  const getFamKey = buildFamilyMap(rows);
  // Evo targets that are standalone families — not valid evo paths for slot assignment
  const STANDALONE_SPECIES = new Set(['Kleavor', 'Weezing|Galar']);
  // #176: species with NO VALID_EVOLUTIONS entry whose Pokégenie targets were dropped this run,
  // species → number of dropped targets. One console warning per species (not per row), and the
  // list is returned as result.diagnostics.missingEvolutionEntries so a missing entry is visible.
  const missingEvoEntries = new Map();

  // Parse all rows
  const parsed = rows.map(r => {
    const sp=Number(r['Shadow/Purified'])||0;
    const iv=Number(r['IV Avg'])||0;
    const atkIV=Number(r['Atk IV'])||0, defIV=Number(r['Def IV'])||0, staIV=Number(r['Sta IV'])||0;
    const rG=parseFloat(r['Rank % (G)'])||0, rU=parseFloat(r['Rank % (U)'])||0, rL=parseFloat(r['Rank % (L)'])||0;
    const dustG=Number(r['Dust Cost (G)'])||0, dustU=Number(r['Dust Cost (U)'])||0, dustL=Number(r['Dust Cost (L)'])||0;
    const dusts=[dustG,dustU,dustL].filter(d=>d>0);
    const dustMin=dusts.length?Math.min(...dusts):0;
    const mv=evalMoves(r['Name'],r['Quick Move'],r['Charge Move'],r['Charge Move 2'],(Number(r['Shadow/Purified'])||0)===1,(Number(r['Shadow/Purified'])||0)===2);

    const baseNum=r['Pokemon Number'];
    // Finding B2: form-qualified key lookup for regional variants (Alola/Galar/Hisui/Paldea).
    // When a Pokémon has a regional form, VALID_EVOLUTIONS may have a 'Name|Form' entry
    // returning form-qualified evo targets (e.g. 'Arcanine|Hisui') so regional lines are
    // distinguishable from their base-form counterparts in nicks and targetEvo.
    const pForm = r['Form'] || '';
    const REGIONAL_FORMS_VE = ['Alola', 'Galar', 'Hisui', 'Paldea'];
    const isRegionalPoke = REGIONAL_FORMS_VE.includes(pForm);
    const validateEvo = rawName => {
      const name = normSpeciesName(rawName); // #175: EVO_OVERRIDES targets don't pass through row normalisation
      if (!name || name === r['Name']) return '';
      const formKey = isRegionalPoke ? r['Name'] + '|' + pForm : null;
      const validEvos = (formKey && typeof VALID_EVOLUTIONS !== 'undefined' && VALID_EVOLUTIONS[formKey])
        || (typeof VALID_EVOLUTIONS !== 'undefined' && VALID_EVOLUTIONS[r['Name']]);
      // #134 Step 0: these two branches silently discarded Pokegenie's answer, dropping the
      // member into the wrong byEvoStage pool with no trace. Purely additive — behavior
      // (return '') is unchanged; this only makes the drop observable.
      if (!validEvos) {
        // #176: still dropped (unchanged), but warned once per species and counted.
        if (!missingEvoEntries.has(r['Name'])) {
          console.warn('[validateEvo] no VALID_EVOLUTIONS entry for "' + r['Name'] + '" — dropping its evolution targets (first: "' + name + '"). Add the species to VALID_EVOLUTIONS in data.js.');
        }
        missingEvoEntries.set(r['Name'], (missingEvoEntries.get(r['Name']) || 0) + 1);
        return '';
      }
      // Support form-qualified evo targets ('Arcanine|Hisui'): match by base species name
      const baseName = name.split('|')[0];
      const match = validEvos.find(v => v === name || v.split('|')[0] === baseName);
      if (!match) {
        console.warn('[validateEvo] "' + r['Name'] + '" has VALID_EVOLUTIONS ' + JSON.stringify(validEvos) + ' but target "' + name + '" is not in it — dropped');
        return '';
      }
      if (STANDALONE_SPECIES.has(match.split('|')[0])) return ''; // intentional — not a drop, no warning
      return match; // may be 'Arcanine|Hisui' for Hisui Growlithe
    };

    // Finding B1: capture per-league evo target form from Pokégenie's Form (G/U/L) columns.
    // 'Normal' is normalised to '' for consistency with the base-form convention.
    const toEvoForm = f => (!f || f === 'Normal') ? '' : f;
    const evolvedFormG = toEvoForm(r['Form (G)']);
    const evolvedFormU = toEvoForm(r['Form (U)']);
    const evolvedFormL = toEvoForm(r['Form (L)']);

    // Apply evo overrides for species where Pokégenie omits evo path data (e.g. male Gothita)
    const evoOvr = (typeof EVO_OVERRIDES !== 'undefined')
      ? (EVO_OVERRIDES[r['Name']+'|'+(r['Gender']||'')] || EVO_OVERRIDES[r['Name']] || null)
      : null;
    let evolvedNameG = validateEvo(r['Name (G)']) || (evoOvr && validateEvo(evoOvr.G)) || '';
    let evolvedNameU = validateEvo(r['Name (U)']) || (evoOvr && validateEvo(evoOvr.U)) || '';
    let evolvedNameL = validateEvo(r['Name (L)']) || (evoOvr && validateEvo(evoOvr.L)) || '';

    // Gender-locked species: if gender is unknown, clear evo assignments to avoid wrong slot.
    let genderUnknownLocked = false;
    if (typeof GENDER_LOCKED_EVO !== 'undefined' && GENDER_LOCKED_EVO.has(r['Name']) && !r['Gender']) {
      evolvedNameG = '';
      evolvedNameU = '';
      evolvedNameL = '';
      genderUnknownLocked = true;
    }

    // Tyrogue: IV-based evo correction (Pokégenie can misreport equality case).
    // ATK > DEF → Hitmonlee; DEF > ATK → Hitmonchan; ATK = DEF → Hitmontop.
    if (r['Name'] === 'Tyrogue') {
      const hitmon = atkIV > defIV ? 'Hitmonlee' : atkIV < defIV ? 'Hitmonchan' : 'Hitmontop';
      const tyrogueEvos = typeof VALID_EVOLUTIONS !== 'undefined' ? VALID_EVOLUTIONS['Tyrogue'] : null;
      if (tyrogueEvos) {
        if (tyrogueEvos.includes(evolvedNameG)) evolvedNameG = hitmon;
        if (tyrogueEvos.includes(evolvedNameU)) evolvedNameU = hitmon;
        if (tyrogueEvos.includes(evolvedNameL)) evolvedNameL = hitmon;
      }
    }

    return {
      idx:r['Index'], name:r['Name'], form:r['Form']||'',
      pokeNum:baseNum, familyKey:getFamKey(r['Name'], r['Form']||'', r['Gender']||''),
      gender:r['Gender']||'',
      cp:Number(r['CP'])||0, hp:Number(r['HP'])||0,
      atkIV,defIV,staIV, ivAvg:iv,
      level:Number(r['Level Min'])||0,
      quickMove:r['Quick Move']||'', chargeMove1:r['Charge Move']||'', chargeMove2:r['Charge Move 2']||'',
      isLucky:r['Lucky']==='1', isShadow:sp===1, isPurified:sp===2,
      isFavorite:r['Favorite']==='1', isShiny:false,
      isNundo:atkIV===0&&defIV===0&&staIV===0,
      rankPctG:rG, rankPctU:rU, rankPctL:rL, rankPctM:iv,
      rankNumG:Number(r['Rank # (G)'])||null, rankNumU:Number(r['Rank # (U)'])||null, rankNumL:Number(r['Rank # (L)'])||null,
      shaPurG:Number(r['Sha/Pur (G)'])||0, shaPurU:Number(r['Sha/Pur (U)'])||0, shaPurL:Number(r['Sha/Pur (L)'])||0,
      evolvedNameG, evolvedNameU, evolvedNameL,
      evolvedFormG, evolvedFormU, evolvedFormL,
      standaloneEvoG:!!(r['Name (G)'] && r['Name (G)']!==r['Name'] && STANDALONE_SPECIES.has(r['Name (G)'])),
      standaloneEvoU:!!(r['Name (U)'] && r['Name (U)']!==r['Name'] && STANDALONE_SPECIES.has(r['Name (U)'])),
      standaloneEvoL:!!(r['Name (L)'] && r['Name (L)']!==r['Name'] && STANDALONE_SPECIES.has(r['Name (L)'])),
      dustG,dustU,dustL,dustMin,dustCostBest:dustMin,
      catchDate:r['Catch Date']||'', catchDateMs:parseCatchDate(r['Catch Date']),
      scanDate:r['Scan Date']||'',
      originalScanDate:r['Original Scan Date']||'',
      pvpTag:r['Marked for PvP use']||'',
      moveKnown:mv.known, hasAllBestMoves:mv.hasAllBestMoves, hasBestMoves:mv.hasBestMoves,
      hasTwoMoves:!!r['Charge Move 2'], moveNotes:mv.notes,
      bestFast:mv.bestFast, bestC1:mv.bestC1, bestC2:mv.bestC2,
      pokeType:getPokeType(r['Name']),
      slots:[], decision:'review', reason:'', nickname:'', suggestStar:false,
      hasBattleSlot:false,
      suggestStarExpensive:false, suggestStarCheaper:false,
      isExpensiveWinner:false, isAffordableWinner:false, isCheaperAlternative:false,
      targetEvo:'', hidden:false, evoIndicator:'', canEvolve:false, neverEvolved:false, isHundo:false, dustToL40:0, belowCapNote:'',
      isDynamax:false, isGigantamax:false, wonDynamaxMaster:false, wonGigantamaxMaster:false,
      gmaxSuppressedNormal:false, gmaxSuppressedHundo:false, luckyNonWinner:false, isCostumed:false, finalStageForm:false, vivillonPattern:'', specialForm:'', manualDecision:'', notes:'', stableKey:'',
      overBudget100:false, cheaperAvailable:false,
      evolutionUnknown: typeof FAMILY_OVERRIDES !== 'undefined' && FAMILY_OVERRIDES.unknownEvo ? FAMILY_OVERRIDES.unknownEvo.has(r['Name']) : false,
      genderUnknownLocked,
      purifyHundo:false, purifyLeague:'', purifyRankPct:0,
    };
  });

  // Group by family key
  const byFamily={};
  parsed.forEach(p=>{
    if(!byFamily[p.familyKey]) byFamily[p.familyKey]=[];
    byFamily[p.familyKey].push(p);
  });

  // Set stable keys now that familyKey is assigned
  parsed.forEach(p => { p.stableKey = makeStableKey(p); });
  deduplicateKeys(parsed);

  // Apply flag overrides before slot/nick building so isShiny, isDynamax, specialForm
  // are correct when shiny slot assignment and buildNickname run.
  if (typeof overridesCache !== 'undefined') {
    parsed.forEach(p => {
      const ov = overridesCache[p.stableKey];
      if (!ov) return;
      if (ov.is_shiny) p.isShiny = true;
      if (ov.is_dynamax) p.isDynamax = true;
      if (ov.is_gigantamax) p.isGigantamax = true;
      if (ov.is_costumed) p.isCostumed = true;
      if (ov.vivillon_pattern) p.vivillonPattern = normalizeFormString(ov.vivillon_pattern);
      if (ov.special_form) p.specialForm = normalizeFormString(ov.special_form);
    });
  }
  // #194: a Pokégenie Form that counts as the tag (Genesect Burn/Chill…) fills in when no manual
  // tag is set. Runs after the overrides so a manual tag always wins.
  parsed.forEach(p => { if (typeof applyPokegenieFormTag === 'function') applyPokegenieFormTag(p); });
  // #172: a member tagged with a non-evolving form (Clone Pikachu) is final-stage — drop its evo
  // targets and capped-league ranks ONCE, here, before purify/slot/nick passes read them.
  parsed.forEach(p => { if (typeof isFinalStageForm === 'function' && isFinalStageForm(p)) applyFinalStageForm(p); });

  // Simulate purification for shadows
  parsed.forEach(p => simulatePurify(p));
  // #73: keep only the best purify candidate per evolution target (drops duplicate `p` indicators
  // on pre-evos like Amaura when the evolved keeper Aurorus already carries it) BEFORE the
  // slot-push, so losers never get a spurious confirmed purify slot.
  dedupePurifyCandidates(parsed);
  parsed.forEach(p => {
    // If shadow qualifies when purified, assign purify league as a slot
    // so it gets e.g. GurdurrⒼ92p instead of Ⓡ73p
    if (p.isShadow && p.purifyLeague && p.purifyRankPct >= RULES.keepThreshold) {
      if (!p.slots.includes(p.purifyLeague)) {
        p.slots.push(p.purifyLeague);
        p.isPurifySlot = true;
        p.slotConfirmed = true;
      }
    }
  });

  // Determine slots — ONE best per evolution stage per league
  Object.values(byFamily).forEach(members=>{
    const isLegendary=members.some(p=>LEGENDARY.has(p.name)||MYTHICAL.has(p.name)||ULTRA_BEAST.has(p.name));

    // Evaluate leagues in priority order M>U>G>L so higher leagues get first pick
    ['M','U','G','L'].forEach(lg=>{
      const rankField=`rankPct${lg}`;
      const byEvoStage={};
      members.forEach(p=>{
        // Skip leagues where the evo target is a standalone species — rankPct for that league
        // reflects the standalone species' rank, not this Pokémon's, so the data is invalid.
        // #172: a final-stage form (Clone Pikachu) is a collection-only keeper — no league slot,
        // and it never displaces a real candidate from one (G/U/L ranks describe Raichu; M is IV%).
        if (p.finalStageForm) return;
        if (lg==='L' && p.standaloneEvoL) return;
        if (lg==='G' && p.standaloneEvoG) return;
        if (lg==='U' && p.standaloneEvoU) return;

        // Form-aware evo-target identity (#39): 'Lycanroc|Midnight' ≠ 'Lycanroc|Midday' so the
        // three battle forms each get an independent slot group, just like multi-species evos.
        const stageName = slotEvoTarget(p, lg);
        // Split by gender for dimorphic species; split shadow/purified/lucky into own sub-groups
        // so each variant type gets an independent slot (shadow Great + regular Great can coexist)
        const isDimorphic = GENDER_DIMORPHIC.has(stageName.split('|')[0])||GENDER_DIMORPHIC.has(p.name);
        // Dynamax forms an independent sub-group (like shadow/purified/lucky) so it competes
        // only against other Dynamax for capped slots and never displaces a regular winner.
        // Precedence: shadow > purified > lucky > dynamax (a Lucky-Dmax stays in |lucky).
        const variantKey = p.isShadow ? '|shadow' : p.isPurified ? '|purified' : p.isLucky ? '|lucky' : '';  // Change 1: Dmax/Gmax compete in the MAIN capped pool (no private sub-group)
        const groupKey = (isDimorphic && p.gender) ? stageName+'|'+p.gender+variantKey : stageName+variantKey;
        if (!byEvoStage[groupKey]) byEvoStage[groupKey]=[];
        byEvoStage[groupKey].push(p);
      });

      Object.entries(byEvoStage).forEach(([groupKey,group])=>{
        // Strip gender/variant suffix to get the actual species name for comparisons
        const stageName = groupKey.split('|')[0];
        // Form-aware target shared by every member of this group (e.g. 'Lycanroc|Midnight').
        // Use this wherever a comparison means "the thing this slot evolves into" (cross-form
        // conflict checks); keep `stageName` (species only) for name-equality membership tests.
        const stageTarget = slotEvoTarget(group[0], lg);
        // Master league: only final evolution
        // NOTE: Legendaries now DO enter the M competition (previously skipped here and
        // handled only by best_overall). The non-shadow Master winner is chosen below via
        // the approved special-category precedence (hundo > Lucky-adjusted > shiny-lucky > purified).
        if (lg==='M') {
          const hasHigherEvo = members.some(m =>
            m.name === stageName && (
              (m.evolvedNameG && m.evolvedNameG !== stageName) ||
              (m.evolvedNameU && m.evolvedNameU !== stageName)
            )
          );
          if (hasHigherEvo) return;
        }

        // CP commitment check — exclude from league if already powered past cap
        const leagueCap = LEAGUE_CAPS[lg] ?? 99999;
        // Dust exclusion: if dust cost for this league exceeds threshold, skip entirely
        // This prevents lower evolutions with prohibitive Ultra/Master dust from
        // blocking their selection in cheaper leagues (Little/Great)
        const DUST_EXCLUDE_THRESHOLD = RULES.dustExcludeThreshold; // over threshold = not worth considering
        const leagueDust = p => lg==='L'?p.dustL:lg==='G'?p.dustG:lg==='U'?p.dustU:0;

        const eligible = (lg==='M' ? group : group.filter(p => (p.cp||0) <= leagueCap * 1.05))
          .filter(p => {
            // One slot per Pokémon: once assigned to any league in the main pass, exclude from all others.
            // isPurifySlot Pokémon are exempt until they win their first main-pass battle slot —
            // the purify-assigned slot is a recommendation (keep-to-purify), not a won battle slot.
            if (p.hasBattleSlot) return false;
            if (!p.isPurifySlot && p.slots.some(s => RULES.leagues.includes(s) || s.endsWith('_affordable'))) return false;

            // Dynamax never competes in the regular Master pass — the best Dmax gets the Ⓜ
            // power-up flag via wonDynamaxMaster (kept orthogonal to wonMasterSlot). It still
            // competes among Dmax for capped GL/UL/LL slots via the |dynamax sub-group.
            // Change 4: Dynamax AND Gigantamax are excluded from the regular Master pass.
            // Each gets its own orthogonal Master flag (wonDynamaxMaster / wonGigantamaxMaster)
            // because Dmax and Gmax serve different Max Battle pools (non-substitutable roles).
            if (lg === 'M' && (p.isDynamax || p.isGigantamax)) return false;

            // Master league: only the final evolution (must BE stageName, not just evolve to it)
            // Exception 1: hundo pre-evos always allowed — will be evolved, and 15/15/15 beats any evolved form
            // Exception 2: best-IV pre-evo allowed when no evolved form is available in the group
            // Exception 3: best-IV pre-evo allowed when it strictly outranks ALL final evos (unevolved high-IV)
            if (lg === 'M' && p.name !== stageName) {
              // Pre-evo committed to Little League: should stay as LL battler, not ML candidate
              if (p.dustL === 0 && (p.cp||0) <= 500 * 1.05 && p.isFavorite && (p.rankPctL||0) >= RULES.keepThreshold) return false;
              const isHundo = p.atkIV === 15 && p.defIV === 15 && p.staIV === 15;
              if (isHundo) return true;
              const finalEvosInGroup = group.filter(m => m.name === stageName);
              if (finalEvosInGroup.length > 0) {
                const bestFinalEvoIV = Math.max(...finalEvosInGroup.map(m => m.ivAvg || 0));
                if ((p.ivAvg || 0) <= bestFinalEvoIV) return false;
                const maxPreEvoIV = Math.max(...group.filter(m => m.name !== stageName).map(m => m.ivAvg || 0));
                return (p.ivAvg || 0) >= maxPreEvoIV;
              }
              // Form-aware grouping (#39) splits the M pass into per-form subgroups. For the
              // "no final evo present" pre-evo race, compare IV across all SAME-VARIANT family
              // pre-evos (every evolved form, but still only this variant: normal/shadow/lucky/
              // purified compete independently) so only the family's single best pre-evo takes
              // Master. Prevents a strong capped-league pre-evo (e.g. 99% Great-as-Rockruff) from
              // being pulled into Master merely for topping its own small evolved-form subgroup.
              const variantOf = m => m.isShadow ? '|shadow' : m.isPurified ? '|purified' : m.isLucky ? '|lucky' : '';
              const maxIV = Math.max(...members
                .filter(m => m.name !== stageName && variantOf(m) === variantOf(p))
                .map(m => m.ivAvg || 0));
              return (p.ivAvg || 0) >= maxIV;
            }

            // Dust exclusion: non-final, non-legendary over 300k excluded
            const d = leagueDust(p);
            const pIsFinalEvo = !members.some(m =>
              m.name === p.name && (
                (m.evolvedNameG && m.evolvedNameG !== p.name) ||
                (m.evolvedNameU && m.evolvedNameU !== p.name)
              )
            );
            if (d > DUST_EXCLUDE_THRESHOLD && !pIsFinalEvo && !isLegendary && (p[rankField]||0) < RULES.keepThreshold) return false;

            // Already consumed for evolution in a higher-priority league — can't also battle as itself here.
            // e.g. Skwovet wins UL-as-Greedent (targetEvo='Greedent'), so it can't also hold a GL-as-Skwovet slot.
            // ML falls back to p.name but targetEvo is always undefined when ML runs (first in M→U→G→L order).
            const thisLgEvo = slotEvoTarget(p, lg); // form-aware (#39)
            if (p.targetEvo && p.targetEvo !== p.name && thisLgEvo === p.name) return false;

            // Exclude if already holding a confirmed higher-priority slot for a DIFFERENT evo target.
            // Such a candidate would win this slot then be deconflicted by diffEvoConflicts, leaving the slot empty.
            if (lg !== 'M') {
              const priority = ['M','U','G','L'];
              const lgPri = priority.indexOf(lg);
              const hasConflictingConfirmedSlot = p.slots.some(existingSlot => {
                const esPri = priority.indexOf(existingSlot);
                if (esPri < 0 || esPri >= lgPri) return false;
                const esEvo = slotEvoTarget(p, existingSlot); // form-aware (#39)
                if (esEvo === thisLgEvo) return false; // same evo target — no conflict
                return (p['rankPct'+existingSlot]||0) >= RULES.keepThreshold;
              });
              if (hasConflictingConfirmedSlot) return false;
            }

            // Pre-evo with no valid evo path for this league — don't assign a self-referencing slot.
            // Rank>0 check: if Pokégenie filled a rank, the evo name may be self-referential (e.g.
            // Gligar battling GL as itself); exclude only truly unanalysed rows (rank=0, evo blank).
            if (lg === 'U' && !p.evolvedNameU && !pIsFinalEvo && !isLegendary) return false;
            if (lg === 'G' && !p.evolvedNameG && !(p.rankPctG > 0) && !pIsFinalEvo && !isLegendary) return false;
            if (lg === 'L' && !p.evolvedNameL && !(p.rankPctL > 0) && !pIsFinalEvo && !isLegendary) return false;

            // Committed to a lower league: already powered to cap with 0 dust and favourited
            // Check rankPct to distinguish "powered up" (true 0 dust) from "no data" (empty CSV field → 0)
            const littleQualifies = (p.rankPctL||0) >= RULES.keepThreshold;
            const greatQualifies  = (p.rankPctG||0) >= RULES.keepThreshold;
            const EPS = 0.01;
            const betterInThisLg = (lowerRank) => (p[rankField]||0) > (lowerRank||0) + EPS;
            // "Committed to a lower league" applies only when the higher-league evo target matches the
            // Little-league target (same physical form — truly can't serve both simultaneously).
            // Skwovet-as-Skwovet (Little) vs evolved-to-Greedent (Great/Ultra) are different forms.
            const littleEvoTarget = p.evolvedNameL || p.name;
            const lgEvoTarget = lg === 'G' ? (p.evolvedNameG||p.name)
                              : lg === 'U' ? (p.evolvedNameU||p.name)
                              : (p.evolvedNameU||p.evolvedNameG||p.name);
            if ((lg === 'U' || lg === 'G' || lg === 'M') && p.dustL === 0 && (p.cp||0) <= 500 * 1.05
                && p.isFavorite && littleQualifies && littleEvoTarget === lgEvoTarget) return false;
            // Low-CP Pokémon committed to Great but not Ultra (dustG=0, dustU≠0) — exclude from Ultra
            if (lg === 'U' && p.dustG === 0 && p.dustU !== 0 && (p.cp||0) <= 500 * 1.05
                && p.isFavorite && greatQualifies && !betterInThisLg(p.rankPctG)) return false;
            if (lg === 'U' && p.dustG === 0 && (p.cp||0) <= 1500 * 1.05 && (p.cp||0) > 500 * 1.05
                && p.isFavorite && !betterInThisLg(p.rankPctG)) return false;

            // Set isCommitted flag for display (pokemon at their cap with 0 dust)
            const leagueDustVal = lg==='L'?p.dustL:lg==='G'?p.dustG:lg==='U'?p.dustU:null;
            if (lg !== 'M' && (p.cp||0) >= leagueCap * 0.97 && leagueDustVal === 0) p.isCommitted = true;

            return true;
          });
        // Allow 5% over cap to account for rounding/display differences
        if (!eligible.length) return;

        // Effective dust = half for Lucky; treat 0 explicitly as free (already powered up)
        const effectiveDust = p => {
          const leagueDust = lg==='L'?p.dustL:lg==='G'?p.dustG:lg==='U'?p.dustU:null;
          // Business Rules: missing/null dust = 0 (already at/above cap, no investment needed) —
          // the most affordable outcome. For capped leagues (L/G/U) a null/undefined dust is
          // treated as 0 so a powered-up Pokémon always WINS the dust tiebreak.
          // For Master (uncapped): use remaining dust to L40 — a lower-level Pokémon needs
          // MORE total dust to reach L40, so it is NOT cheaper. dustCostBest (= dustMin from
          // capped leagues) was wrong here: a below-GL-cap Pokémon's dustG is the cheap league
          // dust, not the remaining Master investment, making it look falsely affordable.
          let d;
          if (lg !== 'M') {
            d = (leagueDust === null || leagueDust === undefined) ? 0 : leagueDust;
          } else {
            d = dustToMax(p.level || 1, 40);
          }
          return p.isLucky ? Math.round(d/2) : d;
        };

        // Sort by tier then effective dust:
        // Tier 1: 100% rank (exact 100.00)
        // Tier 2: 99%+ 
        // Tier 3: 90%+
        // Within each tier: cheapest effective dust first
        const rankTier = p => {
          const r = p[rankField]||0;
          if (r >= 99.99) return 0;  // 100%
          if (r >= 99.0)  return 1;  // 99%+
          if (r >= 90.0)  return 2;  // 90%+
          return 3;
        };

        // Change 2: type-priority tiebreak (dmax-gmax-league-rules-refinement). Dmax/Gmax
        // battle in NORMAL form in PvP, so they share the capped pool with normals — best
        // ROUNDED rank wins, and an EXACT rounded-rank tie is broken by type priority:
        //   Shiny Gmax(6) > Gmax(5) > Shiny Dmax(4) > Dmax(3) > Shiny Normal(2) > Normal(1)
        // Lucky is NOT in the ladder — it stays in its own |lucky sub-group and wins ties
        // via the existing half-dust tiebreak below.
        const typePriority = p => {
          if (p.isGigantamax) return p.isShiny ? 6 : 5;
          if (p.isDynamax)    return p.isShiny ? 4 : 3;
          return p.isShiny ? 2 : 1;
        };

        eligible.sort((a, b) => {
          const ra = a[rankField]||0, rb = b[rankField]||0;
          const roundedA = Math.round(ra), roundedB = Math.round(rb);
          // Rank comparison uses ROUNDED integer values — the same values shown in nicks/UI.
          // 99.6% and 99.9% both round to 100% and are treated as TIED (Business Rules §
          // "Rank comparison and dust tiebreak"). Only a difference in the *rounded* rank
          // decides on rank alone; otherwise we fall through to the dust tiebreak below.
          if (roundedA !== roundedB) return roundedB - roundedA;
          // Tied on rounded rank → prefer already-evolved (p.name === stageName) over a pre-evo
          // (evolution cost is implicit).
          const aIsEvolved = (a.name === stageName) ? 0 : 1;
          const bIsEvolved = (b.name === stageName) ? 0 : 1;
          if (aIsEvolved !== bIsEvolved) return aIsEvolved - bIsEvolved;
          // Change 2: type-priority tiebreak — only fires when rounded ranks are already tied.
          const tpa = typePriority(a), tpb = typePriority(b);
          if (tpa !== tpb) return tpb - tpa;   // higher priority wins
          // Then cheapest effective dust wins the tie (Lucky pays half — its tier-7 edge).
          const da = effectiveDust(a), db = effectiveDust(b);
          if (da !== db) return da - db;
          // Still tied on rounded rank, evolved-state, type and dust → prefer the genuinely
          // higher RAW rank (e.g. 99.9 over 99.6, both rounding to 100).
          if (Math.abs(rb - ra) > 1e-9) return rb - ra;
          // Issue #22 — deterministic terminal tiebreaks so the slot winner never flickers
          // between sessions/data sources (CSV scan idx is NOT stable across exports or a cloud
          // reload). isFavorite first (saves the user unstar/restar-ing in GO), then higher CP,
          // then stableKey (intrinsic: pokeNum|form|gender|IVs — identical across every load).
          const favA = a.isFavorite ? 1 : 0, favB = b.isFavorite ? 1 : 0;
          if (favA !== favB) return favB - favA;
          if ((b.cp||0) !== (a.cp||0)) return (b.cp||0) - (a.cp||0);
          return String(a.stableKey||a.idx||'').localeCompare(String(b.stableKey||b.idx||''));
        });

        // #95/#36/#134: best-ranked candidate ALWAYS wins the slot, regardless of cost — the
        // affordable subset must never replace the pool before comparison happens (that was the
        // #134 bug: an affordable 90%+ candidate silently discarded a higher-ranked expensive one
        // before they ever competed). `eligible` is already sorted best-rank-first (with dust only
        // as a same-tier tiebreaker — see the sort above), so eligible[0] IS the winner. The
        // affordable-alternative surfacing (isExpensiveWinner / isAffordableWinner, below) reads
        // from `eligible` too, so it now sees the true winner instead of a pre-filtered pool.
        const lgAffordable = (DUST_THRESHOLDS[lg] || DUST_THRESHOLDS.G).affordable;
        const best = eligible[0];
        const bestRank = best[rankField]||0;

        // Before assigning: check if best rounds to 100% in a lower league
        // with a different evo target — if so, protect it for that lower league
        // and try the next candidate for this league
        const lowerLeagues = lg==='G' ? ['L'] :
                             lg==='U' ? ['G','L'] :
                             lg==='M' ? ['U','G','L'] : [];
        const shouldProtect = lowerLeagues.some(ll => {
          if (!RULES.leagues.includes(ll)) return false;
          const lowerEvo = slotEvoTarget(best, ll); // form-aware (#39)
          const thisEvo = stageTarget;              // form-aware target of this group
          if (lowerEvo === thisEvo) return false; // same evo, no conflict
          // Pre-evo battles as itself in lower league (evolvedNameG blank → lowerEvo = its own name).
          // GL-as-Skwovet and UL-as-Greedent are separate commitments — surface both, let user choose.
          if (lowerEvo === best.name) return false;
          const lowerRank = Math.round(best['rankPct'+ll]||0);
          const thisRank = Math.round(bestRank);
          return lowerRank >= 100 && thisRank < 100; // protect if lower is 100, this isn't
        });

        let actualBest = best;
        if (shouldProtect && eligible.length > 1) {
          // Try next best that doesn't have the same protection issue
          const alternative = eligible.slice(1).find(p => {
            const altShouldProtect = lowerLeagues.some(ll => {
              const lowerEvo = slotEvoTarget(p, ll); // form-aware (#39)
              if (lowerEvo === stageTarget) return false;
              if (lowerEvo === p.name) return false; // same rule as above
              const lr = Math.round(p['rankPct'+ll]||0);
              const tr = Math.round(p[rankField]||0);
              return lr >= 100 && tr < 100;
            });
            return !altShouldProtect;
          });
          if (alternative) actualBest = alternative;
        }
        const best2 = actualBest;
        const bestRank2 = best2[rankField]||0;

        // Always promote the best candidate — threshold determines if it's confirmed or tentative
        const isConfirmed = bestRank2 >= RULES.keepThreshold;
        // ML rank = ivAvg; keep original 70% floor for ML to avoid surfacing every Pokémon
        const floorForLg = lg === 'M' ? 70 : 0;
        if (bestRank2 > floorForLg) {
          // Skip tentative if best2 has a better rank in a lower-priority league.
          // Prevents one-slot exclusion from trapping a Pokémon in a tentative higher league
          // when its primary league is lower in priority (e.g. shadow pre-evo with tiny UL rank but 99%+ GL).
          if (!isConfirmed) {
            const processingOrder = ['M','U','G','L'];
            const lgIndex = processingOrder.indexOf(lg);
            const hasStrongerLaterLeague = processingOrder.slice(lgIndex + 1)
              .some(l => (best2['rankPct'+l]||0) > bestRank2);
            if (hasStrongerLaterLeague) return;
          }
          if (!best2.slots.includes(lg)) best2.slots.push(lg);
          best2.hasBattleSlot = true; // mark: won a main-pass battle slot (one-slot rule)
          // Decision 1: Ⓜ (not Ⓡ) — only for a CONFIRMED non-shadow Master win. Tentative M
          // (rankM≥70 but <90) keeps the holding nick (…87m) and is not a real Master keeper.
          if (lg === 'M' && !best2.isShadow && isConfirmed) best2.wonMasterSlot = true;
          best2.targetEvo = stageName !== best2.name ? stageName : '';
          // Bug 2 (June 2026): a TENTATIVE (sub-90) assignment must not inherit a stale
          // slotConfirmed from a different league/pass. Preserve confirmation only when genuinely
          // earned — this rank is ≥90, OR the Pokémon already holds a confirmed capped/Master slot,
          // OR it is a purify-push slot that qualifies at its purified rank.
          best2.slotConfirmed = isConfirmed
            || best2.slots.some(s => RULES.leagues.includes(s)
                 && (s === 'M' ? (best2.ivAvg||0) : (best2['rankPct'+s]||0)) >= RULES.keepThreshold)
            || (best2.isPurifySlot && (best2.purifyRankPct||0) >= RULES.keepThreshold);
          if (!isConfirmed) best2.slots.push(lg+'_tentative');
          const eDustCheck = effectiveDust(best2);
          // Use league-specific evo key so a stage final for Little isn't blocked by a Great evo
          const leagueEvoKey = lg==='L'?'evolvedNameL':lg==='G'?'evolvedNameG':'evolvedNameU';
          const isFinalEvoStage = !members.some(m =>
            m.name === stageName && m[leagueEvoKey] && m[leagueEvoKey] !== stageName
          );
          // Dual recommendation: expensive winner + affordable backup (Pass 2 only)
          if (eDustCheck > lgAffordable && isConfirmed) {
            best2.isExpensiveWinner = true;
            best2.expensiveForLeague = lg;
            // #122: a backup only makes sense for a NEAR-TIE. Its rounded rank must be within
            // RULES.affordableBackupMaxRankGap (1) of the winner's rounded rank — a clear winner
            // (e.g. 97% vs 92%) gets no backup. A winner that is already powered up has ~0 dust
            // left, so it never reaches this expensive-winner path and never generates a backup.
            const maxGap = RULES.affordableBackupMaxRankGap ?? 1;
            const winnerRounded = Math.round(bestRank2);
            const affordableWinner = eligible.slice(1).find(p =>
              effectiveDust(p) <= lgAffordable && (p[rankField]||0) >= RULES.keepThreshold
              && Math.round(p[rankField]||0) >= winnerRounded - maxGap
            );
            if (affordableWinner) {
              if (!affordableWinner.slots.includes(lg+'_affordable')) affordableWinner.slots.push(lg+'_affordable');
              affordableWinner.isAffordableWinner = true;
              affordableWinner.affordableForLeague = lg;
              // Finding A Option 1: affordable backup is a keep-worthy cyan pick (decision set in decision block)
              affordableWinner.suggestStarCheaper = true;
            }
          } else if (eDustCheck <= lgAffordable && isFinalEvoStage && isConfirmed) {
            best2.isAffordableWinner = true;
            best2.affordableForLeague = lg;
          }

          // Cyan star: winner is cheaper than an existing starred pokemon at the same rounded rank.
          // Check full group (not just eligible) — starred one may have been claimed/excluded.
          // Dust comparison: only fire when the starred alt costs MORE than the winner.
          // Equal/zero dust means both picks are equivalent cost — no need to warn before acting.
          const bestRounded2 = Math.round(bestRank2);
          if (isConfirmed) {
            const hasStarredAtSameRank = group.some(p =>
              p !== best2 &&
              p.isFavorite &&
              Math.round(p[rankField]||0) === bestRounded2 &&
              effectiveDust(p) > eDustCheck
            );
            if (hasStarredAtSameRank) {
              if (!best2.cheaperAlternativeLeagues) best2.cheaperAlternativeLeagues = [];
              best2.cheaperAlternativeLeagues.push(lg);
            }
          }

          // Flag if a cheaper option exists at same tier
          const bestTier = rankTier(best2);
          const cheaperExists = eligible.slice(1).some(p =>
            rankTier(p) === bestTier && effectiveDust(p) < effectiveDust(best2)
          );
          if (cheaperExists) best2.cheaperAvailable = (best2.cheaperAvailable||[]);
          // (cheaperAvailable flag is set on winner to show it could be replaced)

          // Check if 200k+ threshold — flag as tentative if over budget
          const eDust = effectiveDust(best2);
          if (eDust > 200000 && bestTier === 0) {
            best2.overBudget100 = true;
          }

          // Second runner-up: if another candidate also qualifies at 90%+
          // assign them to remaining open leagues (handled by league loop)
        }
      });
    });

    // ── Non-shadow Master pick (approved special-category ruleset) ──────────────
    // The per-evo-stage M-pass above can promote several CONFIRMED non-shadow M winners
    // because it groups by variant (normal / |lucky / |purified) and by evo stage. Master
    // allows only ONE non-shadow keeper per family, so reconcile to a single winner here by
    // the approved precedence: Hundo > Lucky-adjusted IV (5pp margin) > shiny-lucky > purified
    // > normal. Shadows are untouched (own Master slot via purify-push). Tentative M holders
    // (…87m holding nicks) are not real keepers and are left to the ML-placeholder pass.
    {
      const HUNDO = p => p.atkIV===15 && p.defIV===15 && p.staIV===15;
      const LUCKY_MARGIN = (typeof RULES.luckyMasterMargin === 'number') ? RULES.luckyMasterMargin : 5;
      const adjIV = p => (p.ivAvg||0) + (p.isLucky ? LUCKY_MARGIN : 0);
      const catRank = p => (p.isLucky && p.isShiny) ? 3 : p.isLucky ? 2 : p.isPurified ? 1 : 0;
      const masterCmp = (a, b) => {
        const ah = HUNDO(a)?1:0, bh = HUNDO(b)?1:0;
        if (ah !== bh) return bh - ah;
        const aa = adjIV(a), ba = adjIV(b);
        if (Math.abs(aa - ba) > 0.01) return ba - aa;
        const ac = catRank(a), bc = catRank(b);
        if (ac !== bc) return bc - ac;
        return (b.ivAvg||0) - (a.ivAvg||0);
      };
      // Candidate pool = every non-shadow member that is a legitimate Master keeper:
      // either it won an M slot in the loop, OR it's a confirmed ML-rank final-stage member
      // that lost its per-group race to an equal/lower pick (e.g. shiny-lucky vs plain-lucky
      // in the same variant group). Pooling them lets the approved precedence decide ONE winner.
      const isFinalStage = p => !members.some(m =>
        m.name === p.name && (
          (m.evolvedNameG && m.evolvedNameG !== p.name) ||
          (m.evolvedNameU && m.evolvedNameU !== p.name)
        )
      );
      const wonInLoop = members.filter(p => p.wonMasterSlot && !p.isShadow);
      const mlFloor = RULES.keepThreshold; // confirmed keeper threshold
      const extraCandidates = members.filter(p =>
        !p.isShadow && !p.isDynamax && !p.isGigantamax && !p.wonMasterSlot &&
        !p.finalStageForm && // #172: final-stage forms never take a Master slot
        (p.rankPctM || p.ivAvg || 0) >= mlFloor &&
        isFinalStage(p) &&
        // not already committed to a capped league it should keep instead
        !p.slots.some(s => ['L','G','U'].includes(s) && (p['rankPct'+s]||0) >= RULES.keepThreshold)
      );
      const winners = wonInLoop.concat(extraCandidates);
      if (wonInLoop.length >= 1) {
        const winner = winners.slice().sort(masterCmp)[0];
        // Demote every other loop-winner to its fallback nick.
        wonInLoop.forEach(p => {
          if (p === winner) return;
          p.slots = p.slots.filter(s => s !== 'M' && s !== 'M_tentative');
          p.wonMasterSlot = false;
          p.hasBattleSlot = false; // allow capped-league reconsideration after M demotion
          p.slotConfirmed = false; // prevent stale confirmed state carrying to capped-league wins
          p.masterDemoted = true;  // lost ONLY the family's single-non-shadow-Master cap — still a
                                   // Master-caliber keeper; must not be stranded by best_overall's
                                   // same-species dedup (speciesWithConfirmedKeeper) → …98m bug.
          if (p.targetEvo && p.name === p.targetEvo) p.targetEvo = '';
        });
        // Bug 1 (June 2026): ALWAYS re-affirm the winner's Master state, regardless of how it won.
        // A Lucky that won its own variant group already has wonMasterSlot=true, so the old
        // `if (!winner.wonMasterSlot)` guard skipped re-affirming slotConfirmed — leaving the
        // (isLucky && !slotConfirmed) guard in hasLeagueSlot to drop the winner to the Ⓡ fallback
        // instead of Ⓜ. Unconditional affirmation makes loop-winners and extra-candidate winners
        // behave identically (idempotent for loop-winners: every flag was already set).
        if (!winner.slots.includes('M')) winner.slots.push('M');
        winner.slots = winner.slots.filter(s => s !== 'M_tentative');
        winner.wonMasterSlot = true;
        winner.hasBattleSlot = true;
        winner.slotConfirmed = true;
        // A confirmed Master keeper exists for the family, so strip any TENTATIVE M slot
        // (…87m / Ⓡ raid holding) from other non-shadows — only one non-shadow Master slot.
        members.forEach(p => {
          if (p === winner || p.isShadow) return;
          if (p.slots.includes('M_tentative')) {
            p.slots = p.slots.filter(s => s !== 'M' && s !== 'M_tentative');
            p.wonMasterSlot = false;
            p.masterDemoted = true;
            if (p.targetEvo && p.name === p.targetEvo) p.targetEvo = '';
          }
        });
      }
    }

    // Shiny, shadow, purified, lucky, nundo slots
    const shinies=members.filter(p=>p.isShiny).sort((a,b)=>b.ivAvg-a.ivAvg);
    if(shinies.length){shinies[0].slots.push('shiny');shinies.slice(1).forEach(p=>p.slots.push('shiny_lower'));}
    const shadows=members.filter(p=>p.isShadow).sort((a,b)=>b.ivAvg-a.ivAvg);
    if(shadows.length) shadows[0].slots.push('shadow');
    const purified=members.filter(p=>p.isPurified).sort((a,b)=>b.ivAvg-a.ivAvg);
    if(purified.length) purified[0].slots.push('purified');
    // Change 8: Lucky non-winner suppression (dmax-gmax-league-rules-refinement).
    // A Lucky that competed for a capped slot (had a ≥keepThreshold capped claim) and lost
    // (e.g. multiple Luckies for one league slot) is NOT given the 'lucky' keep-slot — it falls
    // to NameⓇ{IV%} with no star. A Lucky can NEVER be traded, so its decision stays 'keep'.
    // Winners, pure raid/master Luckies (no capped claim), and Max/Master-flagged Luckies keep
    // the 'lucky' slot unchanged.
    members.filter(p => p.isLucky).forEach(p => {
      const wonRealSlot = p.slots.some(s => RULES.leagues.includes(s));
      const wonMaxOrSpecial =
        p.wonDynamaxMaster || p.wonGigantamaxMaster ||
        p.slots.includes('dynamax') || p.slots.includes('gigantamax') ||
        p.wonMasterSlot;
      const everHadCappedClaim =
        RULES.leagues.some(lg => lg !== 'M' && (p['rankPct' + lg] || 0) >= RULES.keepThreshold);
      if (wonRealSlot || wonMaxOrSpecial || !everHadCappedClaim) {
        p.slots.push('lucky');           // winner / pure raid / Max-Master Lucky: unchanged
      } else {
        p.luckyNonWinner = true;         // lost capped contention → NameⓇ{IV%}, no star
        p.decision = 'keep';             // Lucky is never traded
      }
    });
    // #119: Lucky blocks main pool for the SAME CURRENT SPECIES in the same league. The |lucky
    // sub-group and the main (non-lucky) pool compete independently within the byEvoStage loop
    // above, so a Lucky Dedenne winning Ultra never stops a separate non-lucky Dedenne from also
    // winning Ultra — the main pool has no visibility into what the lucky pool did. A CONFIRMED
    // Lucky slot is strictly the better recommendation (better-or-equal rank AND half dust), so it
    // always blocks a main-pool win of the SAME species for that league — per Mariellen's explicit
    // intent (brief issue-118-119, Q5): "Lucky always wins if it holds the slot."
    // Keyed on p.name (not evoTarget): Flaaffy(lucky)+Mareep(non-lucky) both target Ampharos in
    // Great but are DIFFERENT current species (different evolution investment) and must stay
    // independent (Group 5/36 fixture) — only literally-the-same species (e.g. Dedenne+Dedenne,
    // which doesn't evolve) is redundant enough to suppress. Shadow/purified untouched.
    {
      const luckyConfirmedSlots = new Set();
      members.filter(p => p.isLucky).forEach(p => {
        RULES.leagues.forEach(lg => {
          if (!p.slots.includes(lg)) return;
          const rank = lg === 'M' ? (p.ivAvg||0) : (p['rankPct'+lg]||0);
          if (rank < RULES.keepThreshold) return; // only a CONFIRMED Lucky win blocks the main pool
          luckyConfirmedSlots.add(lg + '|' + p.name);
        });
      });
      if (luckyConfirmedSlots.size) {
        members.filter(p => !p.isLucky && !p.isShadow && !p.isPurified).forEach(p => {
          RULES.leagues.forEach(lg => {
            if (!p.slots.includes(lg)) return;
            if (!luckyConfirmedSlots.has(lg + '|' + p.name)) return;
            p.slots = p.slots.filter(s => s !== lg && s !== lg+'_tentative' && s !== lg+'_affordable');
            p.hasBattleSlot = false;
            p.isExpensiveWinner = false;
            p.isAffordableWinner = false;
            if (p.expensiveForLeague === lg) p.expensiveForLeague = '';
            p.slotConfirmed = p.slots.some(s => RULES.leagues.includes(s)
              && (s==='M' ? (p.ivAvg||0) : (p['rankPct'+s]||0)) >= RULES.keepThreshold);
          });
        });
      }
    }
    members.filter(p=>p.isNundo).forEach(p=>p.slots.push('nundo'));
    // Dynamax: best-IV per evolution target gets 'dynamax' slot, unless it already holds a
    // league slot. Best-without-league-slot: if best-IV holds a league slot, the best remaining
    // candidate without a league slot inherits the Dmax/Gmax slot (regardless of IV gap — same
    // as shadow).
    // Branching families (Eevee): key by the final evolution target — the same base
    // buildNickname uses for the dynamax nick (evolvedNameU||evolvedNameG||name) — so two
    // Dynamax Eevee rows pointing at DIFFERENT evolutions (→Vaporeon vs →Flareon) each get
    // their own keeper instead of collapsing into one 'Eevee' pool. For an already-evolved
    // final form the target equals its own name, so single-stage species are unaffected.
    const maxTargetKey = p => p.evolvedNameU || p.evolvedNameG || p.name;
    const dmaxCandidates = {};
    members.filter(p => p.isDynamax).forEach(p => {
      const k = maxTargetKey(p);
      if (!dmaxCandidates[k]) dmaxCandidates[k] = [];
      dmaxCandidates[k].push(p);
    });
    Object.values(dmaxCandidates).forEach(cands => {
      cands.sort((a, b) => (b.ivAvg||0) - (a.ivAvg||0) || (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0));
      const best = cands[0]; if (!best) return;
      // Best-overall Dynamax per max-evo target → Master power-up candidate (Ⓜ).
      // Fires even if this (or another) Dmax also holds a capped league slot — the
      // wonDynamaxMaster branch in the decision block routes ahead of hasLeagueSlot.
      best.wonDynamaxMaster = true;
      // Every Dynamax without a capped league slot is kept as a raid candidate (NameⓇ{IV%}Ⓓ)
      // via the 'dynamax' slot. The best-overall renders Ⓜ regardless (routed earlier).
      cands.forEach(p => {
        if (!p.slots.some(s => RULES.leagues.includes(s)) && !p.slots.includes('dynamax')) {
          p.slots.push('dynamax');
        }
      });
    });
    // Change 3: Gigantamax — full Master parity with Dynamax (dmax-gmax-league-rules-refinement).
    // Gmax and Dmax enter DIFFERENT Max Battle pools, so wonGigantamaxMaster is a SEPARATE flag,
    // keyed by the same maxTargetKey closure — NOT unified with the dmaxCandidates pass.
    // The best Gmax per evo target → wonGigantamaxMaster (Ⓜ power-up, routed above hasLeagueSlot);
    // every slot-less Gmax is kept as a raid candidate (NameⓇ{IV%}Ⓧ) via the 'gigantamax' slot.
    // A Gmax can be both a raid candidate AND a Master winner simultaneously.
    const gmaxCandidates = {};
    members.filter(p => p.isGigantamax).forEach(p => {
      const k = maxTargetKey(p);
      (gmaxCandidates[k] = gmaxCandidates[k] || []).push(p);
    });
    Object.values(gmaxCandidates).forEach(cands => {
      cands.sort((a, b) => (b.ivAvg||0) - (a.ivAvg||0) || (b.isFavorite ? 1 : 0) - (a.isFavorite ? 1 : 0));
      const best = cands[0]; if (!best) return;
      best.wonGigantamaxMaster = true;
      cands.forEach(p => {
        if (!p.slots.some(s => RULES.leagues.includes(s)) && !p.slots.includes('gigantamax')) {
          p.slots.push('gigantamax');
        }
      });
    });

    // Change 7: categorical Normal-Master suppression when the family has any Gmax.
    // Gmax is a universal soldier (PvP + Gmax Max Battles) so it OWNS the family's Master
    // PvP slot regardless of IV — the Normal Master winner is redundant and suppressed.
    //   • hundo Normal → kept (never traded), but loses Ⓜ + suggestStar → NameⓇ{IV%}Ⓗ, grey star
    //   • non-hundo Normal → loses Ⓜ + slot; routes through existing cull/review rules (may be culled)
    // ORDERING: runs AFTER wonGigantamaxMaster is set (Change 3, immediately above) and BEFORE
    // the best_overall pass + the hundo-always-keep block (~"Hundos always keep"). Note we do
    // NOT set masterDemoted here — unlike the normal-vs-normal demotion, a Gmax-suppressed
    // non-hundo Normal is intended to fall to the family's normal cull rules (brief: Charizard
    // CP701 96% → culled), so it must stay excluded from best_overall (see filter below).
    const familyHasGmax = members.some(m => m.isGigantamax);
    if (familyHasGmax) {
      members.forEach(p => {
        if (p.isShadow || p.isDynamax || p.isGigantamax) return; // shadow/dmax/gmax untouched
        if (!p.wonMasterSlot) return;                            // only the Normal Master winner
        const isHundo = p.atkIV === 15 && p.defIV === 15 && p.staIV === 15;
        p.slots = p.slots.filter(s => s !== 'M' && s !== 'M_tentative');
        p.wonMasterSlot = false;
        p.hasBattleSlot = false;
        p.slotConfirmed = p.slots.some(s => RULES.leagues.includes(s) && (p['rankPct'+s]||0) >= RULES.keepThreshold);
        p.gmaxSuppressedNormal = true;
        p.gmaxSuppressedHundo = isHundo;
        if (isHundo) {
          p.decision = 'keep';                                   // hundos are never traded
          if (!p.slots.includes('hundo')) p.slots.push('hundo');
          // suggestStar deliberately NOT set — Gmax covers the PvP slot; grey star via the ladder.
        }
      });
    }

    // All species: best-IV per species without a confirmed league slot → 'best_overall' slot
    // Non-legendaries: must have a qualifying rank (≥90%) in some league AND the species must have
    // no confirmed keeper already in the family (prevents same-species losers from piling up).
    {
      const speciesWithConfirmedKeeper = new Set(
        members.filter(p =>
          RULES.leagues.some(s => p.slots.includes(s) && (p['rankPct'+s]||0) >= RULES.keepThreshold)
        ).map(p => p.name)
      );
      // #46: family already has a confirmed Master keeper — by ANY mechanism (ordinary pool
      // winner via hundo/favourited tiebreak, Dmax winner, Gmax winner), not a flag whitelist.
      // "Family" = this whole `members` group (one evolutionary line), not the byEvoStage
      // groupKey that Master-pool competition itself splits on (that split is intentional —
      // it's what lets a `|lucky` sub-group exist independently — but Trumbeak/Toucannon are
      // still the same family for this check). Luckies are untouched — they never go through
      // this best_overall pass at all.
      //
      // Suppression must be scoped to genuine PRE-EVOLUTION stages of the keeper's own line —
      // not "any other member" and not "anyone masterDemoted". masterDemoted also fires for a
      // sibling final evolution that directly competed in and lost the SAME shared Master pool
      // (branching evolutions, e.g. Glaceon beating Vaporeon — both are final forms of Eevee,
      // neither is an ancestor of the other) — those must keep surfacing via best_overall so
      // they don't strand as a review "…m" placeholder (regression-protected,
      // analyse.eevee_master.test.js / master_league.test.js). isEvoAncestor uses
      // VALID_EVOLUTIONS to test a real evolves-into relationship, which correctly excludes
      // siblings and correctly includes multi-stage pre-evos (Corvisquire -> Corviknight,
      // Trumbeak -> Toucannon) regardless of which stage happened to win the Master pool.
      const masterKeeper = members.find(m =>
        (m.slots.includes('M') && m.slotConfirmed) || m.wonDynamaxMaster || m.wonGigantamaxMaster
      );
      const isEvoAncestor = (preEvoName, finalName) =>
        preEvoName !== finalName &&
        typeof VALID_EVOLUTIONS !== 'undefined' &&
        (VALID_EVOLUTIONS[preEvoName] || []).includes(finalName);
      // #122: the keeper's Master ROLE is the species it will be in Master — its Master evo target,
      // not its current name. A hundo Treecko holding Best Master is a Sceptile keeper, so a caught
      // Grovyle (an ancestor of Sceptile) or a caught lower-IV Sceptile that lost the same Master
      // pool is redundant. Before #122 this compared against masterKeeper.name ('Treecko'), so a
      // caught Grovyle slipped through as "Best in family" SceptileⓇ67.
      const masterKeeperTarget = masterKeeper
        ? (slotEvoTarget(masterKeeper, 'M') || masterKeeper.name).split('|')[0]
        : '';
      const bestOverallBySpecies = {};
      members.filter(p => {
        if (p.isDynamax || p.isGigantamax) return false;
        // Change 7: a Gmax-suppressed Normal must not be re-kept here — it has lost its Master
        // PvP role to the family's Gmax and must lose suggestStar (hundo → grey via ladder;
        // non-hundo → existing cull/review rules).
        if (p.gmaxSuppressedNormal || p.gmaxSuppressedHundo) return false;
        if (p.finalStageForm) return false; // #172: collection-only keeper, not an IV-based Master pick
        if (p.slots.some(s => RULES.leagues.includes(s) && (p['rankPct'+s]||0) >= RULES.keepThreshold)) return false;
        if (!isLegendary && !RULES.leagues.some(l => (p[`rankPct${l}`]||0) >= RULES.keepThreshold)) return false;
        if (speciesWithConfirmedKeeper.has(p.name) && !p.masterDemoted) return false;
        // #46: this candidate is a pre-evolution stage of the family's confirmed Master
        // keeper — redundant, the keeper already represents this line at Master.
        if (masterKeeper && isEvoAncestor(p.name, masterKeeper.name)) return false;
        // #122: same check against the keeper's Master target (pre-evo keepers), plus a caught
        // member of that target species that is not the keeper — they competed in the same Master
        // pool and lost. masterDemoted members keep the existing exemption (same as the
        // speciesWithConfirmedKeeper rule above). Conservative scope: only when the candidate's IV
        // is not above the keeper's, so a higher-IV non-Lucky that lost Master only to the Lucky
        // margin keeps its best_overall as before (open question on #122).
        if (masterKeeper && p !== masterKeeper && masterKeeperTarget
            && (p.ivAvg||0) <= (masterKeeper.ivAvg||0)) {
          if (isEvoAncestor(p.name, masterKeeperTarget)) return false;
          if (p.name === masterKeeperTarget && !p.masterDemoted) return false;
        }
        return true;
      }).forEach(p => {
        const k = p.name;
        if (!bestOverallBySpecies[k] || (p.ivAvg||0) > (bestOverallBySpecies[k].ivAvg||0) ||
          ((p.ivAvg||0) === (bestOverallBySpecies[k].ivAvg||0) && p.isFavorite && !bestOverallBySpecies[k].isFavorite))
          bestOverallBySpecies[k] = p;
      });
      Object.values(bestOverallBySpecies).forEach(best => {
        if (!best.slots.includes('best_overall')) best.slots.push('best_overall');
      });
    }

    // #72: a per-form collection keeper renders NameⓇ{IV%} (species name, no colour prefix — #55),
    // NOT the review holding nick. Shared so it applies both from the collection branch AND when a
    // collection keeper carries a tentative/unconfirmed league-slot artifact that would otherwise
    // route it to buildNickname(p,'review') → 'Squawk98u95g'.
    const applyCollectionNick = (p) => {
      p.decision = 'keep';
      const cForm = p.specialForm || p.vivillonPattern;
      p.reason = cForm ? `Collection — best ${cForm} kept for full set` : 'Collection species';
      const pv = Math.round(p.rankPctM || p.ivAvg || 0);
      // #83: show the FINAL evolution name (Pikachu costume keeper → RaichuⓇ{IV%}). terminalEvo
      // is a no-op for single-stage collection species (Squawkabilly/Furfrou/Florges).
      // #172: terminalEvoFor — a final-stage form (Clone Pikachu) keeps its own name → PikachuⓇ{IV%}.
      const evoName = (typeof terminalEvoFor === 'function') ? terminalEvoFor(p) : p.name;
      p.nickname = fitName(evoName, LC.R + (pv >= 100 ? PERFECT : String(pv)), '', 12);
      if (!p.slots.includes('collection_keep')) p.slots.push('collection_keep');
    };

    // Set decisions and nicknames
    members.forEach(p=>{
      // Burmy→Wormadam cloak carve-out (#39): flag when the evo target requires a recorded
      // cloak, none is set, and the Pokémon is otherwise keep-worthy (max league rank ≥ 90 —
      // the same gate as the swirl/unknown-evo indicator). Sub-90 Burmy trades as normal.
      {
        const FSR = typeof FORM_SET_REQUIRED_EVOS !== 'undefined' ? FORM_SET_REQUIRED_EVOS : null;
        const targetsFormSet = FSR && [p.evolvedNameG, p.evolvedNameU, p.evolvedNameL]
          .some(n => n && FSR.has(n.split('|')[0]));
        // #68: Rockruff-style form-choice pre-evos (Lycanroc form GO decides at evolution).
        // Only fire when the mon holds NO league slot (L/G/U/M) — a Rockruff that WON a capped
        // slot keeps its #39 form-aware nick (DayⒼ/NightⒼ) via the hasLeagueSlot branch, and
        // gating on no-league-slot also avoids a decision(kept)-vs-star(📝) split. maxRank
        // already includes rankPctM (=ivAvg), so high-IV Master candidates are covered.
        const FCP = typeof FORM_CHOICE_PREVOS !== 'undefined' ? FORM_CHOICE_PREVOS : null;
        const noLeagueSlot = !p.slots.some(s => RULES.leagues.includes(s));
        const formChoiceUnset = !!(FCP && FCP.has(p.name) && noLeagueSlot);
        const maxRank = Math.max(p.rankPctG||0, p.rankPctU||0, p.rankPctL||0, p.rankPctM||0);
        p.formUnset = !!((targetsFormSet || formChoiceUnset) && !p.specialForm && maxRank >= 90);
      }
      // Collection species (#64): keep the BEST IV of EACH tagged form (was top-N by IV across
      // the whole species, which left rare forms unrepresented — e.g. only Green/Yellow
      // Squawkabilly kept, Blue/White dropped). Bucket by the set form (specialForm||
      // vivillonPattern). Untagged members (no form set) are skipped here and fall through to the
      // "set pattern" review path below.
      // #197: the bucket is FAMILY + form for the lines in FAMILY_FORM_KEEPER_LINES (Scatterbug/
      // Spewpa/Vivillon, Flabébé/Floette/Florges, Deerling/Sawsbuck): one keeper per form across
      // the whole line, whichever stage, because she evolves the keeper herself. `members` is the
      // analysed family (the same grouping the Cull modal shows), and the line check keeps the
      // bucket to that evolution line. Every other keeper species (Furfrou, Squawkabilly, Unown,
      // Genesect, and the COSTUME_KEEPER_SPECIES Pikachu line) still buckets by species + form.
      // Winner: highest IV, then the more evolved stage, then favourite, then higher CP (#200:
      // stage now ranks BEFORE favourite). Pokégenie keeps the old pre-evolution row after an
      // evolve with the same IVs, and that stale row can still carry a favourite flag, so
      // Flabébé/Floette/Florges Red at the same IVs must collapse to Florges even when the old
      // Flabébé row is favourited. Single-stage sets (stage always equal) are unaffected.
      // Non-winners get no 'collection' slot and go through the normal pipeline (trade/review,
      // shown in the Cull modal).
      // Runs BEFORE the dustCostBest / hasLeagueSlot computation so the Master strip is seen.
      const formLine = typeof familyFormKeeperLine === 'function' ? familyFormKeeperLine(p.name) : null;
      if (isCollectionKeeperSpecies(p.name) || formLine) {
        const form = p.specialForm || p.vivillonPattern;
        // #83: 'Unknown' (not yet identified) and 'None' (confirmed plain) are NOT costumes — those
        // members get no keeper and compete normally. Only a real set form buckets per-costume.
        // #194: …except in a set that lists 'None' as a form (Genesect's no-drive slot).
        const isRealForm = !!form && form !== 'Unknown'
          && (form !== 'None' || (typeof collectionCountsNone === 'function' && collectionCountsNone(p.name)));
        if (isRealForm) {
          const sameBucket = formLine
            ? (m => formLine.line.includes(m.name))
            : (m => m.name === p.name);
          const stageOf = m => { const l = familyFormKeeperLine(m.name); return l ? l.stage : 0; }; // formLine set ⇒ function exists
          const sameForm = members.filter(m => sameBucket(m)
            && (m.specialForm || m.vivillonPattern) === form);
          const best = sameForm.sort((a,b) =>
            (b.ivAvg||0) - (a.ivAvg||0)
            || stageOf(b) - stageOf(a)
            || (b.isFavorite?1:0) - (a.isFavorite?1:0)
            || (b.cp||0) - (a.cp||0))[0];
          if (best === p && !p.slots.includes('collection')) p.slots.push('collection');
        }
        // Cosmetic collection-form species are kept PER FORM (NameⓇ{IV%} collection keepers),
        // never as IV-based Master mons — strip the Master slot + affordability winner flags the
        // PvP passes assigned them (Master rank = IV%, so every species "qualifies"), so they
        // render Ⓡ collection keepers, not Ⓜ/cyan/blue, and skip the Master-review branch below.
        // Real Great/Ultra rank wins (form-blind PvP) are untouched. (The ML grey-placeholder
        // pass also excludes these species.)
        // #83: for COLLECTION_SETS species this is unconditional (existing v3.5.64 behaviour); for
        // costume-keeper species (Pikachu family) only strip TAGGED costumes, so untagged / 'None'
        // Pikachu compete normally (can still be an IV-based Master/best-overall keeper).
        // #194: a set with keepMaster (Genesect, a real Master League Pokémon) keeps its Master slot.
        const collSet = typeof COLLECTION_SETS !== 'undefined' ? COLLECTION_SETS[p.name] : null;
        const stripMaster = collSet ? !collSet.keepMaster : isRealForm;
        if (stripMaster) {
          p.slots = p.slots.filter(s => s !== 'M' && s !== 'M_tentative');
          p.wonMasterSlot = false;
          p.isAffordableWinner = false;
          p.isExpensiveWinner = false;
        }
      }

      // Fix dustCostBest to use the dust for the assigned league slot
      const leagueSlot = p.slots.find(s=>['L','G','U','M'].includes(s));
      if (leagueSlot === 'L' && p.dustL > 0) p.dustCostBest = p.dustL;
      else if (leagueSlot === 'G' && p.dustG > 0) p.dustCostBest = p.dustG;
      else if (leagueSlot === 'U' && p.dustU > 0) p.dustCostBest = p.dustU;
      else if (leagueSlot === 'M') p.dustCostBest = 0;
      else p.dustCostBest = p.dustMin || 0;

      // Bug 2 (June 2026): a Lucky/Shiny only "holds a league slot" for nick purposes when it owns
      // a CONFIRMED (≥90) capped/Master slot — not merely a tentative one whose slotConfirmed may
      // have leaked true. A sub-90 tentative slot must fall through to the Ⓡ/shiny holding nick.
      const hasConfirmedCappedSlot = p.slots.some(s => RULES.leagues.includes(s)
        && ((s === 'M' ? (p.ivAvg||0) : (p['rankPct'+s]||0)) >= RULES.keepThreshold
            || (p.isPurifySlot && s === p.purifyLeague && (p.purifyRankPct||0) >= RULES.keepThreshold)));
      const hasLeagueSlot=p.slots.some(s=>RULES.leagues.includes(s)||s.endsWith('_affordable'))&&!(isLegendary&&p.slots.includes('best_overall')&&!p.slotConfirmed)&&!((p.isLucky||p.isShiny)&&!hasConfirmedCappedSlot);
      const hasAffordableBackup=p.slots.some(s=>s.endsWith('_affordable'));
      const hasProtectedSlot=isLegendary&&p.slots.length>0;
      const qualifiesAny=RULES.leagues.some(l=>(p[`rankPct${l}`]||0)>=RULES.keepThreshold);

      if (p.slots.includes('nundo')) {
        p.decision='keep'; p.reason='Nundo — 0/0/0';
        p.nickname=buildNickname(p,'nundo');
      } else if (p.luckyNonWinner) {
        // Change 8: a Lucky that lost its capped contention — kept (Lucky never traded) as
        // NameⓇ{IV%} with no star. buildNickname short-circuits luckyNonWinner → NameⓇ{IV%}.
        p.decision='keep'; p.reason='Lucky — lost capped slot, kept (Master/Raid candidate)';
        p.nickname=buildNickname(p,'review');
      } else if (p.wonDynamaxMaster) {
        // Best-overall Dynamax — always Ⓜ, even if it also won a capped Dmax league slot.
        // Placed above hasLeagueSlot so a capped-slot Dmax still renders NameⓂ{IV%}Ⓓ.
        p.decision='keep'; p.reason='Best Dynamax — power up to Master';
        p.nickname=buildNickname(p,'dynamax');
      } else if (p.wonGigantamaxMaster) {
        // Change 5: Best-overall Gigantamax — always Ⓜ (mirrors wonDynamaxMaster), even if it
        // also won a capped slot. Placed above hasLeagueSlot so it renders NameⓂ{IV%}Ⓧ.
        p.decision='keep'; p.reason='Best Gigantamax — power up to Master';
        p.nickname=buildNickname(p,'gigantamax');
      } else if (p.formUnset) {
        // Burmy→Wormadam cloak carve-out (#39): the cloak is unknowable pre-evolution, so even
        // a slot-winning Burmy is surfaced for review (record the cloak before evolving) rather
        // than nicked with the confidently-wrong Pokégenie 'Plant' default. Holding nick on the
        // base name — no evo-target form prefix (suppressed in buildNickname).
        p.decision='review';
        p.reason='Wormadam cloak not set — record in override panel before evolving';
        p.nickname=buildNickname(p,'review');
      } else if (hasLeagueSlot) {
        const lgSlots=p.slots.filter(s=>RULES.leagues.includes(s)||s.endsWith('_affordable')).map(s=>s.replace('_affordable',''));
        const lgNames=lgSlots.map(s=>RULES.leagueNames[s]);
        // Slot→nick selection via the shared resolveNickSlot (single source of truth,
        // also used by app.js getNickSlot on the override/convention recompute path).
        const nickSlot = resolveNickSlot(p);
        if(nickSlot==='M') p.targetEvo=p.evolvedNameU||p.evolvedNameG||'';
        else if(nickSlot==='G') p.targetEvo=p.evolvedNameG||'';
        else if(nickSlot==='U') p.targetEvo=p.evolvedNameU||'';
        else if(nickSlot==='L') p.targetEvo=p.evolvedNameL||'';
        // Finding A Option 1: affordable backup (X_affordable slot only, no confirmed league slot) is
        // a keep-worthy cyan pick — circled-letter nick + cyan star, not review/holding format.
        const hasOnlyAffordableSlot = p.isAffordableWinner && !p.slots.some(s => RULES.leagues.includes(s));
        if (p.slotConfirmed || hasOnlyAffordableSlot) {
          p.decision='keep';
          p.reason = hasOnlyAffordableSlot
            ? 'Affordable backup for '+RULES.leagueNames[nickSlot]
            : 'Best '+lgNames.join(' + ');
          p.nickname=buildNickname(p,nickSlot);
        } else if (p.slots.includes('collection')) {
          // #72: a collection keeper with only a tentative (unconfirmed) league artifact is still a
          // per-form keeper → NameⓇ{IV%}, not the 'below 90% threshold' review holding nick.
          applyCollectionNick(p);
        } else {
          // Auto-promoted but below 90% — keep but use review name so you know it's tentative
          p.decision='review';
          p.reason='Best available for '+lgNames.join(' + ')+' (below 90% threshold)';
          p.nickname=buildNickname(p,'review');
        }
      } else if (applyFallbackSlotDecision(p, isLegendary)) {
        // #126: shiny/lucky/dynamax/gigantamax/best_overall/shadow/purified — handled inside
        // applyFallbackSlotDecision via a single resolveNickSlot(p) dispatch (see its comment).
      } else if (qualifiesAny && !p.slots.includes('collection')) {
        // #64: a per-form collection keeper (best of its tagged form) must be KEPT even when its
        // IV clears keepThreshold but it lost the form-blind, IV-based Master race to a
        // higher-IV sibling — otherwise the rarer forms fall to "review" instead of keep. Let it
        // fall through to the collection branch. (The overall-best still wins Master via the
        // hasLeagueSlot branch above; PvP slot assignment itself is unchanged.)
        p.decision='review'; p.reason='≥90% but not best in family — review';
        p.nickname=buildNickname(p,'review');
      } else if (p.slots.includes('collection')) {
        applyCollectionNick(p);
      } else if (p.isLucky) {
        // Lucky can never be traded — always keep as Master/Raid candidate
        p.decision='keep';
        p.reason='Lucky — always keep (Master/Raid candidate)';
        p.nickname=buildNickname(p,'lucky');
        if(!p.slots.includes('lucky')) p.slots.push('lucky');
      } else if (p.atkIV===15&&p.defIV===15&&p.staIV===15) {
        // 15/15/15 hundo — always keep regardless of league rank
        p.decision='keep';
        p.reason='Hundo (15/15/15) — always keep';
        p.nickname=buildNickname(p,'lucky'); // NameⓇ100 format
        if(!p.slots.includes('hundo')) p.slots.push('hundo');
        p.suggestStar=true;
      } else {
        p.decision='trade';
        p.reason=`IV ${Math.round(p.ivAvg)}% — not best in any slot`;
        if (isUntaggedCollectionSpecies(p)) {
          p.decision='review';
          p.reason='Collection species — set pattern in override panel';
        }
        p.nickname=buildNickname(p,'trade');
      }

      // Apply manual decision override from Supabase
      const ov = overridesCache[p.stableKey];
      if (ov && ov.manual_decision) p.decision = ov.manual_decision;
      if (ov && ov.is_shiny) p.isShiny = true;
      if (ov && ov.is_dynamax) p.isDynamax = true;
      if (ov && ov.is_gigantamax) p.isGigantamax = true;
      if (ov && ov.is_costumed) p.isCostumed = true;
      if (ov && ov.vivillon_pattern) p.vivillonPattern = normalizeFormString(ov.vivillon_pattern);
      if (ov && ov.special_form) p.specialForm = normalizeFormString(ov.special_form);
      if (ov && ov.notes) p.notes = ov.notes;

      // Suggest star: only confirmed best, lucky, best shiny, protected, nundo
      const isBestShiny = p.slots.includes('shiny'); // only TOP shiny, not shiny_lower
      // For protected (legendary), only star if it's the best IV in the family
      const isProtectedBest = p.decision==='protected' &&
        members.every(m => m===p || (m.ivAvg||0) <= (p.ivAvg||0));

      p.suggestStarExpensive = p.isExpensiveWinner === true;
      p.suggestStar = (
        !p.suggestStarExpensive &&
        (
          (p.decision==='keep' && (
            p.slots.some(s=>RULES.leagues.includes(s)) ||
            p.slots.some(s=>s.endsWith('_affordable')) ||
            p.slots.includes('lucky') ||
            isBestShiny ||
            p.slots.includes('nundo') ||
            p.slots.includes('shadow') ||
            p.slots.includes('purified') ||
            // Change 6/9: a Dmax/Gmax holding ONLY the raid slot (not the Master power-up
            // candidate, not a capped winner) gets NO star — per brief "non-winning Dmax/Gmax
            // → keep, no star". The won*Master power-up candidates are starred below.
            p.slots.includes('best_overall') ||
            // #108: sub-threshold Dmax/Gmax Master winners (only Dmax in family but low IV)
            // don't earn a star — not worth powering up. wonDynamaxMaster/wonGigantamaxMaster
            // stay true for nick routing (NameⓂ{IV%}); the ladder below assigns grey instead.
            (p.wonDynamaxMaster && (p.ivAvg||0) >= RULES.keepThreshold) ||
            (p.wonGigantamaxMaster && (p.ivAvg||0) >= RULES.keepThreshold) ||
            // #64: a per-form collection keeper earns a star when it's a power-up candidate
            // (IV ≥ keepThreshold → green) or favourited (→ gold).
            // #197: a COLLECTION_SETS keeper (and a Spewpa keeper in the Vivillon line) is starred
            // whatever its IV% — green, or gold if favourited — because it's the one of its form
            // she keeps. Only costume keepers (COSTUME_KEEPER_SPECIES) keep the IV gate and get a
            // grey star via the ladder below when sub-threshold.
            (p.slots.includes('collection') && (isCollectionSetKeeperSpecies(p.name)
              || (p.ivAvg||0) >= RULES.keepThreshold || p.isFavorite))
          )) ||
          isProtectedBest ||
          (p.isLucky && !p.luckyNonWinner) ||  // Change 8: a losing Lucky earns no star
          (p.isCostumed)
        )
      );
      const cyanLeagues = p.cheaperAlternativeLeagues || [];
      const leagueSlots = p.slots.filter(s => RULES.leagues.includes(s));
      p.isCheaperAlternative = cyanLeagues.some(cl => leagueSlots.includes(cl));
      // Finding A Option 1: affordable backup gets cyan only when it holds NO real league slot
      // (avoids regression when nextBest promotion gives it a real slot later)
      const isAffordableOnly1 = p.isAffordableWinner && !leagueSlots.length;
      p.suggestStarCheaper = (p.isCheaperAlternative || isAffordableOnly1) && !p.suggestStarExpensive;

      // Force keep for special overrides. Shinies never get red star (pokemonStarRank guards it).
      // Duplicate shinies are resolved in the post-processing pass below.
      if (p.isShiny) p.decision = 'keep'; // suggestStar left as computed — shinies earn stars normally
      // Hundos always keep regardless of slot routing
      if (p.atkIV === 15 && p.defIV === 15 && p.staIV === 15) {
        p.decision = 'keep';
        if (!p.slots.includes('hundo')) p.slots.push('hundo');
        // Change 7: a Gmax-suppressed hundo loses suggestStar (Gmax covers the PvP slot) —
        // it gets a grey star via the ladder below instead.
        if (!p.gmaxSuppressedHundo) p.suggestStar = true;
      }

      // starType: used by render.js and tests.
      // Shiny pokemon all get suggestStar=true (forced above), but only show ✨ when
      // the star reason is shiny-only (no real PvP/lucky/nundo slot alongside it).
      const hasRealSlot = p.slots.some(s => RULES.leagues.includes(s))
        || p.slots.includes('lucky') || p.slots.includes('nundo');
      // Change 9: Gmax-suppression / Lucky-non-winner take precedence over the normal ladder.
      // gmaxSuppressedHundo → grey (Gmax owns PvP, hundo still kept). luckyNonWinner → none
      // (explicit, so a favourited losing Lucky does NOT earn a gold star).
      if (p.gmaxSuppressedHundo) p.starType = 'grey';
      else if (p.luckyNonWinner) p.starType = 'none';
      else if (p.formUnset) p.starType = 'formset'; // #39 Burmy cloak carve-out — overrides gold/red
      // #64: a sub-threshold per-form collection keeper (no PvP/lucky/shiny reason → suggestStar
      // false) gets a grey star — kept for collection completeness, not a power-up priority.
      // Favourited or IV≥90 collection keepers set suggestStar above and fall through to gold/green.
      // #197: only costume keepers can still land here — every COLLECTION_SETS keeper sets
      // suggestStar above whatever its IV%, so it's green/gold (or the shiny star), never grey.
      else if (p.slots.includes('collection') && !p.suggestStar && !p.suggestStarCheaper && !p.isShiny) p.starType = 'grey';
      // #108: sub-threshold Dmax/Gmax Master winner (only Dmax in family but IV below
      // keepThreshold) — no real slot reason qualifies suggestStar, so it lands here.
      else if ((p.wonDynamaxMaster || p.wonGigantamaxMaster) && (p.ivAvg||0) < RULES.keepThreshold && !p.suggestStar) p.starType = 'grey';
      else if (p.suggestStar && p.isFavorite && (!p.isShiny || hasRealSlot)) p.starType = 'gold';
      else if (p.suggestStar && !p.isFavorite && !p.suggestStarCheaper && (!p.isShiny || hasRealSlot)) p.starType = 'green';
      else if (p.suggestStarExpensive && p.isFavorite) p.starType = 'gold';
      else if (p.suggestStarExpensive && !p.isFavorite) p.starType = 'blue';
      // #134 Fix 2: gold wins when already favourited — blue/cyan are action signals for
      // members NOT yet starred in GO, not status signals for ones that already are.
      else if (p.suggestStarCheaper && p.isFavorite) p.starType = 'gold';
      else if (p.suggestStarCheaper && !p.isFavorite) p.starType = 'cyan';
      else if (p.isShiny) p.starType = 'shiny'; // shiny with no real PvP slot reason
      else if (!p.suggestStar && !p.suggestStarExpensive && !p.suggestStarCheaper && p.isFavorite) p.starType = 'red';
      else if (p.evolutionUnknown && Math.max(p.rankPctG||0,p.rankPctU||0,p.rankPctL||0,p.rankPctM||0) >= 90) p.starType = 'swirl';
      else p.starType = 'none';
      // Visibility star: tradeable Dmax/Gmax/Legendary dupes — display-only, no impact on counts
      if (p.decision === 'trade' && (p.isDynamax || p.isGigantamax || isLegendary)) {
        p.starType = 'visibility';
      }
      // Gold + expensive winner: action already complete in GO — $ dust warning is redundant.
      if (p.starType === 'gold' && p.isExpensiveWinner) {
        p.nickname = p.nickname.replace(/\$+/, '');
      }
    });
    // Fix dustCostBest to use the dust for the assigned league slot
    members.forEach(p=>{
      const leagueSlot = p.slots.find(s=>['L','G','U','M'].includes(s));
      if (leagueSlot === 'L' && p.dustL > 0) p.dustCostBest = p.dustL;
      else if (leagueSlot === 'G' && p.dustG > 0) p.dustCostBest = p.dustG;
      else if (leagueSlot === 'U' && p.dustU > 0) p.dustCostBest = p.dustU;
      else if (leagueSlot === 'M') p.dustCostBest = 0; // Master = power to max, not league specific
      else p.dustCostBest = p.dustMin; // fallback for non-league slots
    });

    // ── EVO-COMMITTED CONFLICT RESOLUTION ───────────────────────────────────
    // If a pokemon holds slots requiring different evo stages (e.g. Great as Pawmot
    // AND Little as Pawmi), it can only physically be one thing.
    // Keep the highest league slot; remove conflicting lower slots and find next best.

    // First build a map of which evo stages already have a winner per league
    // so we don't assign duplicate slots
    const slotWinners = {}; // key: lg+'|'+evoTarget -> true if already has winner

    // Record existing slot winners
    members.forEach(p => {
      RULES.leagues.forEach(lg => {
        if (!p.slots.includes(lg)) return;
        const evo = slotEvoTarget(p, lg); // form-aware (#39)
        const vk = p.isShadow ? '|shadow' : p.isPurified ? '|purified' : p.isLucky ? '|lucky' : '';
        slotWinners[lg+'|'+evo+vk] = (slotWinners[lg+'|'+evo+vk]||0) + 1;
      });
    });

    const releasedSlotPokemon = new Set();
    members.forEach(p => {
      if (p.slots.length < 2) return;
      const leagueSlots = p.slots.filter(s => RULES.leagues.includes(s));
      if (leagueSlots.length < 2) return;

      const slotEvo = (s, ref) => slotEvoTarget(ref || p, s); // form-aware (#39)

      const priority = ['M','U','G','L'];

      const keepSlot = priority.find(s => leagueSlots.includes(s)); // highest-priority league
      const keepEvo = slotEvo(keepSlot);

      // Different evo stage: must release (can't physically be in two evo stages at once).
      // Use the highest-priority CONFIRMED slot as the anchor for diffEvo resolution.
      // If keepSlot is tentative but a lower-priority slot is confirmed with a different evo target,
      // the confirmed slot wins — don't release it just because it has lower league priority.
      const confirmedLeagueSlots = leagueSlots.filter(s => (p['rankPct'+s]||0) >= RULES.keepThreshold);
      const diffEvoAnchor = confirmedLeagueSlots.length > 0
        ? priority.find(s => confirmedLeagueSlots.includes(s))
        : keepSlot;
      const diffEvoAnchorEvo = slotEvo(diffEvoAnchor);
      const diffEvoConflicts = leagueSlots.filter(s => s !== diffEvoAnchor && slotEvo(s) !== diffEvoAnchorEvo);

      // Same evo stage: keep the slot with the highest rank; release the rest
      // (Pokémon should specialise in the league where it has the best rank)
      // Ties (e.g. 100%/100%) are kept — nothing is released
      const sameEvoSlots = leagueSlots.filter(s => slotEvo(s) === keepEvo);
      const bestRankedSlot = sameEvoSlots.reduce((best, s) => {
        const rb = p['rankPct'+best]||0, rs = p['rankPct'+s]||0;
        return rs > rb ? s : best;
      }, keepSlot);
      // Release all same-evo slots except the highest-ranked one.
      // Under one-slot-per-Pokémon, this should be unreachable from the main assignment pass,
      // but acts as a safety net (e.g. nextBest assigning a second slot).
      const sameEvoConflicts = sameEvoSlots.filter(s => s !== bestRankedSlot);

      const conflicting = [...diffEvoConflicts, ...sameEvoConflicts];
      if (!conflicting.length) return;

      conflicting.forEach(s => {
        const evoTarget = slotEvo(s);
        p.slots = p.slots.filter(x => x !== s);
        p.slotConfirmed = p.slots.some(x =>
          RULES.leagues.includes(x) && (p['rankPct'+x]||0) >= RULES.keepThreshold
        );
        if (p.expensiveForLeague === s) p.isExpensiveWinner = false;
        releasedSlotPokemon.add(p);

        // Decrement winner count for this stage
        const vk = p.isShadow ? '|shadow' : p.isPurified ? '|purified' : p.isLucky ? '|lucky' : '';
        const wk = s+'|'+evoTarget+vk;
        slotWinners[wk] = Math.max(0, (slotWinners[wk]||1) - 1);

        // Only find next best if this evo stage has NO winner left
        if ((slotWinners[wk]||0) > 0) return;

        // Find next best for this league/evoTarget
        const rf = 'rankPct'+s;
        const nextBest = members
          .filter(m => m !== p)
          .filter(m => {
            // Must match the same variant (shadow/regular/lucky/purified) as the releasing Pokémon
            const m_vk = m.isShadow ? '|shadow' : m.isPurified ? '|purified' : m.isLucky ? '|lucky' : '';
            if (m_vk !== vk) return false;
            // One slot per Pokémon: nextBest candidate must not already hold a battle slot
            if (m.hasBattleSlot) return false;
            if (m.finalStageForm) return false; // #172: never refills a released league slot
            if (!m.isPurifySlot && m.slots.some(sl => RULES.leagues.includes(sl) || sl.endsWith('_affordable'))) return false;
            // Candidate's evo target for this league must match the released slot's evo target
            const candidateEvo = slotEvoTarget(m, s); // form-aware (#39)
            return candidateEvo === evoTarget;
          })
          .filter(m => {
            const d = s==='L'?m.dustL:s==='G'?m.dustG:s==='U'?m.dustU:0;
            const isFinal = !(m.evolvedNameG && m.evolvedNameG !== m.name) &&
                            !(m.evolvedNameU && m.evolvedNameU !== m.name);
            return (m[rf]||0) >= 70 && (d <= RULES.dustExcludeThreshold || isFinal || isLegendary);
          })
          .sort((a,b) => {
            const ra = a[rf]||0, rb = b[rf]||0;
            const da = (s==='L'?a.dustL:s==='G'?a.dustG:a.dustU)||0;
            const db = (s==='L'?b.dustL:s==='G'?b.dustG:b.dustU)||0;
            const eda = a.isLucky?da/2:da, edb = b.isLucky?db/2:db;
            const ta = ra>=99.99?0:ra>=99?1:ra>=90?2:3;
            const tb = rb>=99.99?0:rb>=99?1:rb>=90?2:3;
            if (ta!==tb) return ta-tb;
            if (Math.abs(ra-rb)>0.1) return rb-ra;
            return eda-edb;
          })
          .find(m => {
            // Skip candidate if it already holds a higher-priority slot for the same evo target
            // — it would be immediately deconflicted, leaving this slot unfilled
            const slPriority = ['M','U','G','L'];
            const myPri = slPriority.indexOf(s);
            return !m.slots.some(sl => {
              const slPri = slPriority.indexOf(sl);
              if (slPri < 0 || slPri >= myPri) return false;
              const slEvo = slotEvoTarget(m, sl); // form-aware (#39)
              return slEvo === evoTarget && (m['rankPct'+sl]||0) >= RULES.keepThreshold;
            });
          });

        if (nextBest) {
          if (!nextBest.slots.includes(s)) {
            nextBest.slots.push(s);
            slotWinners[wk] = 1; // mark as filled
          }
          nextBest.slotConfirmed = (nextBest[rf]||0) >= RULES.keepThreshold;
          const nt = slotEvo(s, nextBest);
          nextBest.targetEvo = nt && nt !== nextBest.name ? nt : '';
        }
      });
    });

    // Remove duplicate slots: if two pokemon have the same league+evoTarget,
    // keep only the better ranked one
    RULES.leagues.forEach(lg => {
      const rf = 'rankPct'+lg;
      const byEvo = {};
      members.filter(p => p.slots.includes(lg)).forEach(p => {
        const evo = slotEvoTarget(p, lg); // form-aware (#39)
        const vk = p.isShadow ? '|shadow' : p.isPurified ? '|purified' : p.isLucky ? '|lucky' : '';
        const key = lg+'|'+evo+vk;
        if (!byEvo[key]) byEvo[key] = [];
        byEvo[key].push(p);
      });
      // If more than one winner for same stage, remove the weaker ones
      Object.values(byEvo).forEach(group => {
        if (group.length <= 1) return;
        group.sort((a, b) => {
          const rawA = a[rf]||0, rawB = b[rf]||0;
          const ra = Math.round(rawA), rb = Math.round(rawB);
          if (ra !== rb) return rb - ra;
          if (Math.abs(rawA - rawB) > 0.01) return rawB - rawA;
          const aEvo = lg==='L'?(a.evolvedNameL||a.name):lg==='G'?(a.evolvedNameG||a.name):(a.evolvedNameU||a.name);
          const bEvo = lg==='L'?(b.evolvedNameL||b.name):lg==='G'?(b.evolvedNameG||b.name):(b.evolvedNameU||b.name);
          const aEvolved = a.name === aEvo ? 0 : 1;
          const bEvolved = b.name === bEvo ? 0 : 1;
          if (aEvolved !== bEvolved) return aEvolved - bEvolved;
          const da = a.isLucky ? (a['dust'+lg]||0)/2 : (a['dust'+lg]||0);
          const db = b.isLucky ? (b['dust'+lg]||0)/2 : (b['dust'+lg]||0);
          return da - db;
        });
        group.slice(1).forEach(p => {
          p.slots = p.slots.filter(s => s !== lg);
          p.slotConfirmed = p.slots.some(s =>
            RULES.leagues.includes(s) && (p['rankPct'+s]||0) >= RULES.keepThreshold
          );
        });
      });
    });
    // ─────────────────────────────────────────────────────────────────────────

    // Conflict resolution may assign new slots (via nextBest) to Pokémon whose
    // decision was already set to trade/review when they had no slot. Re-pass
    // promotes them to keep with correct nick and suggestStar.
    members.forEach(p => {
      if (p.formUnset) return; // #39: keep the cloak-carve-out review state — never re-promote
      const leagueSlots = p.slots.filter(s => RULES.leagues.includes(s));
      if (!leagueSlots.length) return;
      if (!p.slotConfirmed) return; // below 90% — leave as review
      // Run re-pass for: newly promoted nextBest pokemon (decision !== 'keep')
      //                  OR pokemon that had a slot released by deconfliction
      if (p.decision === 'keep' && !releasedSlotPokemon.has(p)) return;
      const cappedSlots = leagueSlots.filter(s => s !== 'M');
      const nickSlot = cappedSlots.length
        ? cappedSlots.sort((a, b) => (p['rankPct'+b]||0) - (p['rankPct'+a]||0))[0]
        : leagueSlots[0];
      const lgNames = leagueSlots.map(s => RULES.leagueNames[s]);
      p.decision = 'keep';
      p.reason = 'Best ' + lgNames.join(' + ');
      p.nickname = buildNickname(p, nickSlot);
      if (nickSlot === 'L') p.dustCostBest = p.dustL || 0;
      else if (nickSlot === 'G') p.dustCostBest = p.dustG || 0;
      else if (nickSlot === 'U') p.dustCostBest = p.dustU || 0;
      else p.dustCostBest = 0;
      p.suggestStarExpensive = p.isExpensiveWinner === true;
      p.suggestStar = !p.suggestStarExpensive;
      // Update starType to reflect current slot state (initial pass may be stale)
      const hasRealSlot = p.slots.some(s => RULES.leagues.includes(s))
        || p.slots.includes('lucky') || p.slots.includes('nundo');
      if (p.suggestStar && p.isFavorite && (!p.isShiny || hasRealSlot)) p.starType = 'gold';
      else if (p.suggestStar && !p.isFavorite && (!p.isShiny || hasRealSlot)) p.starType = 'green';
      else if (p.suggestStarExpensive && p.isFavorite) p.starType = 'gold';
      else if (p.suggestStarExpensive && !p.isFavorite) p.starType = 'blue';
    });

    // Recompute cyan/expensive star flags — conflict resolution above may have
    // removed slots from p.slots, leaving cheaperAlternativeLeagues stale.
    members.forEach(p => {
      const cyanLeagues = (p.cheaperAlternativeLeagues || []).filter(cl =>
        p.slots.includes(cl)
      );
      p.cheaperAlternativeLeagues = cyanLeagues;
      const leagueSlots = p.slots.filter(s => RULES.leagues.includes(s));
      p.isCheaperAlternative = cyanLeagues.some(cl => leagueSlots.includes(cl));
      // Finding A Option 1: affordable backup keeps cyan only when holding no real league slot
      const isAffordableOnly2 = p.isAffordableWinner && !leagueSlots.length;
      p.suggestStarCheaper = (p.isCheaperAlternative || isAffordableOnly2) && !p.suggestStarExpensive;
    });

    const allN=new Set(parsed.map(p=>p.name));
    members.forEach(p=>{
      if(p.suggestStar&&p.targetEvo){
        // Check if ANY member of the evo chain exists in collection
        // e.g. if targeting Kadabra but we have Alakazam, not "never evolved"
        const famMemNames = new Set(members.map(m=>m.name));
        // Get all evo targets for this pokemon's family
        const evoChain = new Set();
        members.forEach(m=>{
          if(m.evolvedNameG) evoChain.add(m.evolvedNameG);
          if(m.evolvedNameU) evoChain.add(m.evolvedNameU);
          if(m.evolvedNameL) evoChain.add(m.evolvedNameL);
        });
        // Never evolved = none of the evo targets exist in the full collection
        const nv = [...evoChain].every(evo => !allN.has(evo));
        p.evoIndicator=nv?'<span class="evo-ind evo-gold" title="First one!">&#x24BA;</span> ':'<span class="evo-ind evo-grey" title="Evolve">&#x24BA;</span> ';
        p.canEvolve=true; p.neverEvolved=nv;
      }
      if(p.atkIV===15&&p.defIV===15&&p.staIV===15){
        p.isHundo=true;
        p.dustToL40=(p.level||0)<40?dustToMax(p.level||1,40):0;
        const ls=p.slots.find(s=>['L','G','U'].includes(s));
        const cap=ls==='L'?500:ls==='G'?1500:ls==='U'?2500:null;
        if(cap&&(p.cp||0)<cap) p.belowCapNote='Max CP below '+RULES.leagueNames[ls]+' cap ('+p.cp+' max) - hundo is optimal';
      }
    });

    // Shiny duplicate reconciliation: keeper = highest ivAvg (prefer isFavorite if tied),
    // all others → trade. Runs when overrides are pre-loaded (returning session).
    const shinyBySpecies = {};
    members.filter(p => p.isShiny).forEach(p => {
      (shinyBySpecies[p.name] = shinyBySpecies[p.name] || []).push(p);
    });
    Object.values(shinyBySpecies).forEach(shinies => {
      if (shinies.length <= 1) return;
      const keeper = shinies.reduce((best, p) => {
        if ((p.ivAvg||0) > (best.ivAvg||0)) return p;
        if ((p.ivAvg||0) === (best.ivAvg||0) && p.isFavorite && !best.isFavorite) return p;
        return best;
      });
      shinies.forEach(p => {
        if (p === keeper) return;
        p.decision = 'trade';
        p.reason = `Shiny duplicate — ${keeper.name} ${Math.round(keeper.ivAvg||0)}% IV is keeper`;
      });
    });

    // ML placeholder pass: if the family has no ML slot at all, surface the highest-ivAvg
    // member with no league slot as a grey-starred review placeholder. Gives Mariellen
    // a Master League candidate to star before culling everything else.
    // Legendaries/Mythicals/UBs skip ML entirely (handled by best_overall) — no placeholder.
    if (!isLegendary) {
      // A Dmax/Gmax Master power-up candidate (wonDynamaxMaster / wonGigantamaxMaster) covers
      // the family's Master role even though it holds no literal 'M' slot — so no ML placeholder
      // is needed (and a Gmax-suppressed Normal must not be re-promoted into one).
      const hasConfirmedMlKeeper = members.some(m =>
        (m.slots.includes('M') && m.slotConfirmed) || m.wonDynamaxMaster || m.wonGigantamaxMaster);
      // Issues #24/#37 — the grey "star-for-Master" placeholder must not land on a weak
      // slot-less member while a genuinely better member is already surfaced. A member is
      // "surfaced" when it holds a tentative capped/Master review or an affordable backup
      // (slotConfirmed=false → never a real winner, but visible to the user). Real keepers
      // (decision keep/protected) and confirmed winners are excluded entirely.
      const phDust = p => { const d = p.dustCostBest || p.dustMin || 0; return p.isLucky ? Math.round(d/2) : d; };
      const isFinalEvo = p => !(p.evolvedNameG || p.evolvedNameU || p.evolvedNameL);
      const notConfirmedWinner = m =>
        !((m.hasBattleSlot && m.slotConfirmed) || m.wonMasterSlot || m.wonDynamaxMaster || m.wonGigantamaxMaster)
        && m.decision !== 'keep' && m.decision !== 'protected';
      const holdsSlot = m => m.slots.some(s =>
        RULES.leagues.includes(s) || s.endsWith('_tentative') || s.endsWith('_affordable'));
      if (!hasConfirmedMlKeeper) {
        // Only slot-less members can RECEIVE the grey placeholder. #64: cosmetic collection-form
        // species are excluded — they're per-form Ⓡ keepers, never IV-based Master placeholders.
        const slotless = members.filter(m => notConfirmedWinner(m) && !holdsSlot(m)
          && !isCollectionKeeperSpecies(m.name));
        // Highest IV among already-surfaced (tentative-slot) non-winners — the grey star only
        // fires if the best slot-less candidate strictly out-IVs all of them (else they already
        // represent the family's best Master candidate; greying a weaker member is the #24 bug:
        // CP1581 40% Ultra was grey-starred over CP1572 77% Ultra and CP1580 84% IV).
        const maxSurfacedIv = members
          .filter(m => notConfirmedWinner(m) && holdsSlot(m))
          .reduce((mx, m) => Math.max(mx, m.ivAvg||0), -Infinity);
        if (slotless.length > 0) {
          // Master-League IV logic: highest ivAvg ALWAYS wins regardless of evo stage (#37: 89%
          // pre-evo beats 84% evolved). Ties: already-evolved → cheaper dust → isFavorite → CP
          // → stableKey (deterministic, Issue #22).
          const best = slotless.slice().sort((a, b) => {
            const iv = (b.ivAvg||0) - (a.ivAvg||0);
            if (Math.abs(iv) > 1e-9) return iv;
            const ev = (isFinalEvo(b)?1:0) - (isFinalEvo(a)?1:0);
            if (ev) return ev;
            const d = phDust(a) - phDust(b);
            if (d) return d;
            const fav = (b.isFavorite?1:0) - (a.isFavorite?1:0);
            if (fav) return fav;
            if ((b.cp||0) !== (a.cp||0)) return (b.cp||0) - (a.cp||0);
            return String(a.stableKey||'').localeCompare(String(b.stableKey||''));
          })[0];
          if ((best.ivAvg||0) > maxSurfacedIv) {
            best.slots.push('M');
            best.isMlPlaceholder = true;
            best.decision = 'review';
            best.reason = 'ML placeholder — best available (no confirmed ML keeper in family)';
            best.nickname = buildNickname(best, 'M_placeholder');
            best.starType = 'grey';
          }
        }
      }
    }
  });

  // #134 Fix 3: a grey-starred member that is already favourited in GO reads as gold
  // ("already actioned, no review needed") instead of resurfacing for review. Covers every
  // path that sets starType='grey' above: gmaxSuppressedHundo, per-form collection keeper,
  // sub-threshold Dmax/Gmax Master winner, and the ML placeholder pass. luckyNonWinner is
  // intentionally 'none' (not grey) so a favourited losing Lucky still does not earn gold.
  parsed.forEach(p => {
    if (p.starType === 'grey' && p.isFavorite) p.starType = 'gold';
  });

  // ── Nick override (post-derivation) ───────────────────────
  // Final step: re-apply user-authored nick overrides on top of the fully derived
  // suggested nicks. Runs last so it survives every earlier nick reassignment
  // (slots, $-strip, ML placeholders) and a fresh CSV upload alike.
  if (typeof overridesCache !== 'undefined') {
    parsed.forEach(p => {
      const ov = overridesCache[p.stableKey];
      applyNickOverride(p, ov, p.nickname);
    });
  }

  // Build family list
  const famList=Object.entries(byFamily).map(([key,members])=>{
    members.sort((a,b)=>{
      const o={keep:0,protected:1,review:2,trade:3};
      return (o[a.decision]||3)-(o[b.decision]||3);
    });
    // Use most evolved / most common name as family label
    // Most evolved = the name that appears most as an evo target, or just most common
    const nameCounts = {};
    members.forEach(m=>nameCounts[m.name]=(nameCounts[m.name]||0)+1);
    // Prefer names that are NOT evo targets (i.e. final evolutions)
    const evoTargets = new Set();
    members.forEach(m=>{
      if(m.evolvedNameG) evoTargets.add(m.evolvedNameG);
      if(m.evolvedNameU) evoTargets.add(m.evolvedNameU);
      if(m.evolvedNameL) evoTargets.add(m.evolvedNameL);
    });
    const finalEvos = Object.keys(nameCounts).filter(n=>!evoTargets.has(n)||nameCounts[n]>5);
    const primaryName = finalEvos.length
      ? finalEvos.sort((a,b)=>nameCounts[b]-nameCounts[a])[0]
      : (members[0]?.name||key);
    return {
      key, members,
      primaryName,
      keepCount:members.filter(p=>p.decision==='keep').length,
      tradeCount:members.filter(p=>p.decision==='trade').length,
      reviewCount:members.filter(p=>p.decision==='review'||p.decision==='protected').length,
      completeness: computeFamilyCompleteness(members),
    };
  }).sort((a,b)=>a.primaryName.localeCompare(b.primaryName));

  return {
    pokemon:parsed, families:famList,
    // #176: species whose evolution targets were dropped for lack of a VALID_EVOLUTIONS entry.
    diagnostics: {
      missingEvolutionEntries: [...missingEvoEntries].map(([species, dropped]) => ({ species, dropped })),
    },
  };
}

// ═══════════════════════════════════════════════
// FAMILY COMPLETENESS
// Tier: 'gold' (all round to 100%) | 'green' (all ≥95%) | 'blue' (all ≥90%) | 'none'
// Icons: bonus markers — don't affect tier.
// ═══════════════════════════════════════════════
function computeFamilyCompleteness(members) {
  const LEAGUES = ['L', 'G', 'U', 'M'];
  const eligibleLeagues = LEAGUES.filter(lg => members.some(p => (p['rankPct'+lg]||0) > 0));
  if (!eligibleLeagues.length) return { tier: 'none' };

  const confirmedKeepers = members.filter(p =>
    p.decision === 'keep' && p.slotConfirmed && LEAGUES.some(lg => p.slots.includes(lg))
  );
  const allCovered = eligibleLeagues.every(lg => confirmedKeepers.some(p => p.slots.includes(lg)));
  if (!allCovered) return { tier: 'none' };

  const ranks = confirmedKeepers.flatMap(p =>
    eligibleLeagues.filter(lg => p.slots.includes(lg)).map(lg => p['rankPct'+lg] || 0)
  );
  if (!ranks.length) return { tier: 'none' };

  const allHundo = ranks.every(r => Math.round(r) >= 100);
  const allGreen = ranks.every(r => r >= 95);
  const tier = allHundo ? 'gold' : allGreen ? 'green' : 'blue';

  return {
    tier,
    hasShinyKeep:   members.some(p => p.isShiny      && p.decision === 'keep'),
    hasLuckyKeep:   members.some(p => p.isLucky      && p.decision === 'keep'),
    hasDynamaxKeep: members.some(p => p.isDynamax    && p.decision === 'keep'),
    hasGmaxKeep:    members.some(p => p.isGigantamax && p.decision === 'keep'),
  };
}

// ═══════════════════════════════════════════════
// MERGE CANDIDATES
// Find same-IV pairs at different CP where ≥1 has no catch date —
// likely the same individual scanned before and after a power-up.
// ═══════════════════════════════════════════════
function findMergeCandidates(families) {
  const candidates = [];

  families.forEach(fam => {
    const byIV = {};
    fam.members.forEach(p => {
      const key = `${p.atkIV}/${p.defIV}/${p.staIV}`;
      if (!byIV[key]) byIV[key] = [];
      byIV[key].push(p);
    });

    Object.values(byIV).forEach(group => {
      if (group.length < 2) return;
      const cps = new Set(group.map(p => p.cp));
      if (cps.size < 2) return; // identical CP = genuine duplicates, not merge candidates
      // Candidate if any member lacks a date, OR if two members share a date (same pokemon powered up)
      const missingDate = group.some(p => !p.catchDate);
      const dates = group.map(p => p.catchDate).filter(Boolean);
      const hasDuplicateDate = new Set(dates).size < dates.length;
      if (!missingDate && !hasDuplicateDate) return;
      candidates.push({ family: fam.primaryName, members: group });
    });
  });

  return candidates.sort((a, b) => a.family.localeCompare(b.family));
}