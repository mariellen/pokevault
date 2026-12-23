// ═══════════════════════════════════════════════
// PokéVault — Static Game Data
// Pokémon type sets and moveset database
// ═══════════════════════════════════════════════
'use strict';

// RULES defined in config.js

// ═══════════════════════════════════════════════
// SPECIES-NAME NORMALISATION (#175)
// ═══════════════════════════════════════════════
// Pokégenie is inconsistent about apostrophes: Farfetch'd arrives with a straight ' in Name but
// its evolution arrives as Sirfetch’d (curly ’) in Name (G/U/L). This is the ONE helper that turns
// every apostrophe-like character into a straight ' so names compare and look up consistently
// (VALID_EVOLUTIONS, family keys, BEST_MOVES, base stats). analyse() runs every CSV row through
// normaliseRowSpeciesNames() before doing anything else; data tables use the straight spelling.
const SPECIES_APOSTROPHES_RE = /[\u2018\u2019\u201B\u02BC\u0060\u00B4\u2032]/g;
// #176: Pokégenie misspellings, mapped to the real species name so VALID_EVOLUTIONS, nicks and GO
// search words use the name the game uses. Pokégenie exports Bramblin's evolution as
// 'Bramleghast' (export 402, every Bramblin row); the species is Brambleghast.
const SPECIES_NAME_ALIASES = { 'Bramleghast': 'Brambleghast' };
function normSpeciesName(name) {
  if (typeof name !== 'string') return name;
  const n = name.replace(SPECIES_APOSTROPHES_RE, "'");
  return Object.prototype.hasOwnProperty.call(SPECIES_NAME_ALIASES, n) ? SPECIES_NAME_ALIASES[n] : n;
}
const SPECIES_NAME_COLUMNS = ['Name', 'Name (G)', 'Name (U)', 'Name (L)'];
// Returns the row itself when nothing changes (the common case), otherwise a shallow copy —
// the caller's row objects are never mutated.
function normaliseRowSpeciesNames(r) {
  if (!r) return r;
  let out = r;
  SPECIES_NAME_COLUMNS.forEach(col => {
    const v = r[col];
    const n = normSpeciesName(v);
    if (n !== v) { if (out === r) out = { ...r }; out[col] = n; }
  });
  return out;
}

// ═══════════════════════════════════════════════
// SHADOW-SPECIFIC MOVESETS (differ from normal)
// ═══════════════════════════════════════════════
const SHADOW_MOVES = {
  // Shadow versions often prefer faster charging moves
  Machamp:{G:['Counter','Rock Slide','Cross Chop'],U:['Counter','Rock Slide','Cross Chop'],M:['Counter','Rock Slide','Cross Chop']},
  Gengar:{G:['Lick','Shadow Ball','Shadow Punch'],U:['Shadow Claw','Shadow Ball'],M:['Shadow Claw','Shadow Ball']},
  Dragonite:{M:['Dragon Tail','Dragon Claw','Hurricane']}, // Dragon Claw charges faster for shadow
  Swampert:{G:['Mud Shot','Hydro Cannon','Sludge Wave'],U:['Mud Shot','Hydro Cannon','Sludge Wave']},
  Gardevoir:{G:['Charm','Shadow Ball','Synchronoise'],U:['Charm','Shadow Ball','Synchronoise']},
  Salamence:{M:['Dragon Tail','Outrage','Fire Blast']},
  Mewtwo:{M:['Confusion','Shadow Ball','Psystrike']}, // Shadow Ball better on shadow
  Charizard:{G:['Fire Spin','Blast Burn','Dragon Claw'],M:['Fire Spin','Blast Burn','Dragon Claw']},
  Tyranitar:{M:['Smack Down','Crunch','Stone Edge']},
  Gyarados:{G:['Waterfall','Aqua Tail','Crunch'],U:['Waterfall','Hydro Pump','Crunch']},
  Snorlax:{G:['Lick','Body Slam','Skull Bash']},
  Flygon:{G:['Mud Shot','Dragon Claw','Earth Power'],U:['Mud Shot','Dragon Claw','Earth Power']},
  Electivire:{U:['Thunder Shock','Wild Charge','Ice Punch']},
  Magmortar:{U:['Fire Spin','Thunderbolt','Fire Punch']},
  Nidoqueen:{G:['Poison Jab','Poison Fang','Earth Power']},
  Politoed:{G:['Mud Shot','Weather Ball','Blizzard']},
  Victreebel:{G:['Razor Leaf','Leaf Blade','Acid Spray']},
  Hypno:{G:['Confusion','Shadow Ball','Focus Blast']},
};

// ═══════════════════════════════════════════════
// POKEMON CLASSIFICATIONS
// ═══════════════════════════════════════════════
const LEGENDARY = new Set(['Articuno','Zapdos','Moltres','Mewtwo','Raikou','Entei','Suicune',
  'Lugia','Ho-Oh','Regirock','Regice','Registeel','Latias','Latios','Kyogre','Groudon',
  'Rayquaza','Uxie','Mesprit','Azelf','Dialga','Palkia','Heatran','Regigigas','Giratina',
  'Cresselia','Cobalion','Terrakion','Virizion','Tornadus','Thundurus','Reshiram','Zekrom',
  'Landorus','Kyurem','Xerneas','Yveltal','Zygarde','Tapu Koko','Tapu Lele','Tapu Bulu',
  'Tapu Fini','Solgaleo','Lunala','Necrozma','Zacian','Zamazenta','Eternatus','Urshifu',
  'Regieleki','Regidrago','Glastrier','Spectrier','Calyrex','Enamorus','Koraidon','Miraidon',
  'Gouging Fire','Raging Bolt','Iron Boulder','Iron Crown','Terapagos']);
const MYTHICAL = new Set(['Mew','Celebi','Jirachi','Deoxys','Phione','Manaphy','Darkrai',
  'Shaymin','Arceus','Victini','Keldeo','Meloetta','Genesect','Diancie','Hoopa','Volcanion',
  'Magearna','Marshadow','Zeraora','Meltan','Melmetal','Zarude','Pecharunt']);
const ULTRA_BEAST = new Set(['Nihilego','Buzzwole','Pheromosa','Xurkitree','Celesteela',
  'Kartana','Guzzlord','Poipole','Naganadel','Stakataka','Blacephalon']);

// Species that have had Gigantamax released in Pokémon GO.
// Pokémon GO has released only specific species with Gigantamax forms.
// Dynamax is available for all regular (non-Legendary/Mythical/UB) species in GO — no separate list needed.
const GIGANTAMAX_SPECIES = new Set([
  // Gen 1 icons
  'Venusaur','Charizard','Blastoise','Butterfree','Pikachu','Meowth','Machamp','Gengar',
  'Kingler','Lapras','Eevee','Snorlax',
  // Gen 8 (Galar) — Gigantamax Sword/Shield species released in GO
  'Rillaboom','Cinderace','Inteleon','Corviknight','Orbeetle','Drednaw','Coalossal',
  'Flapple','Appletun','Sandaconda','Toxtricity','Centiskorch','Hatterene','Grimmsnarl',
  'Alcremie','Copperajah','Duraludon','Urshifu',
]);

function getPokeType(name) {
  if (LEGENDARY.has(name)) return 'Legendary';
  if (MYTHICAL.has(name)) return 'Mythical';
  if (ULTRA_BEAST.has(name)) return 'Ultra Beast';
  if (name.startsWith('Mega ') || name.endsWith(' Mega')) return 'Mega';
  return null;
}

// ── Best moves database ──────────────────────────────
const BEST_MOVES = {
  Feraligatr:{G:['Waterfall','Hydro Cannon','Ice Beam'],U:['Waterfall','Hydro Cannon','Ice Beam'],M:['Waterfall','Hydro Cannon','Crunch']},
  Croconaw:{G:['Waterfall','Aqua Tail'],L:['Waterfall','Aqua Tail']},
  Totodile:{L:['Water Gun','Aqua Tail']},
  Charizard:{G:['Fire Spin','Blast Burn','Dragon Claw'],U:['Fire Spin','Blast Burn','Dragon Claw'],M:['Fire Spin','Blast Burn','Overheat']},
  Blastoise:{G:['Water Gun','Hydro Cannon','Ice Beam'],U:['Water Gun','Hydro Cannon','Ice Beam']},
  Venusaur:{G:['Vine Whip','Frenzy Plant','Sludge Bomb'],U:['Vine Whip','Frenzy Plant','Sludge Bomb']},
  Umbreon:{G:['Snarl','Foul Play','Last Resort'],U:['Snarl','Foul Play','Last Resort']},
  Sylveon:{G:['Charm','Moonblast','Psyshock'],U:['Charm','Moonblast','Psyshock']},
  Espeon:{G:['Confusion','Psychic','Shadow Ball'],U:['Confusion','Psychic','Shadow Ball']},
  Vaporeon:{G:['Water Gun','Aqua Tail','Last Resort'],U:['Water Gun','Hydro Pump']},
  Glaceon:{G:['Ice Shard','Avalanche'],U:['Ice Shard','Avalanche']},
  Leafeon:{G:['Razor Leaf','Leaf Blade']},
  Jolteon:{G:['Thunder Shock','Discharge','Thunderbolt']},
  Flareon:{M:['Fire Spin','Flamethrower','Superpower']},
  Azumarill:{G:['Bubble','Ice Beam','Play Rough'],L:['Bubble','Ice Beam','Play Rough']},
  Machamp:{G:['Counter','Cross Chop','Rock Slide'],U:['Counter','Cross Chop','Rock Slide'],M:['Counter','Cross Chop','Rock Slide']},
  Gengar:{G:['Lick','Shadow Ball','Shadow Punch'],U:['Shadow Claw','Shadow Ball'],M:['Shadow Claw','Shadow Ball']},
  Swampert:{G:['Mud Shot','Hydro Cannon','Earthquake'],U:['Mud Shot','Hydro Cannon','Earthquake']},
  Medicham:{G:['Counter','Ice Punch','Psychic']},
  Registeel:{G:['Lock On','Flash Cannon','Focus Blast'],U:['Lock On','Flash Cannon','Focus Blast']},
  Giratina:{U:['Shadow Claw','Dragon Claw','Shadow Sneak'],G:['Shadow Claw','Dragon Claw','Shadow Sneak']},
  Garchomp:{M:['Mud Shot','Earth Power','Outrage']},
  Mewtwo:{M:['Confusion','Psystrike','Ice Beam']},
  Dragonite:{M:['Dragon Breath','Draco Meteor','Hurricane']},
  Tyranitar:{G:['Smack Down','Stone Edge','Crunch'],U:['Smack Down','Stone Edge','Crunch'],M:['Smack Down','Stone Edge','Crunch']},
  Lucario:{G:['Counter','Power-Up Punch','Shadow Ball'],M:['Counter','Aura Sphere','Shadow Ball']},
  Togekiss:{G:['Charm','Ancient Power','Aerial Ace'],U:['Charm','Ancient Power','Flamethrower']},
  Lickitung:{G:['Lick','Body Slam','Power Whip']},
  Walrein:{G:['Powder Snow','Icicle Spear','Earthquake']},
  Trevenant:{G:['Shadow Claw','Shadow Ball','Seed Bomb']},
  Obstagoon:{G:['Counter','Night Slash','Cross Chop']},
  Skarmory:{G:['Air Slash','Brave Bird','Flash Cannon']},
  Altaria:{G:['Dragon Breath','Sky Attack','Moonblast']},
  Pelipper:{G:['Wing Attack','Weather Ball','Hurricane']},
  Cresselia:{G:['Psycho Cut','Grass Knot','Moonblast'],U:['Psycho Cut','Grass Knot','Moonblast']},
  Gallade:{G:['Confusion','Leaf Blade','Close Combat'],U:['Confusion','Leaf Blade','Close Combat']},
  Stunfisk:{G:['Mud Shot','Discharge','Rock Slide']},
  Sableye:{G:['Shadow Claw','Foul Play','Return']},
  Whiscash:{G:['Mud Shot','Mud Bomb','Blizzard']},
  Dewgong:{G:['Ice Shard','Icy Wind','Water Pulse']},
  Arcanine:{G:['Snarl','Flamethrower','Wild Charge'],U:['Snarl','Fire Blast','Crunch']},
  Nidoqueen:{G:['Poison Jab','Poison Fang','Earth Power']},
  Ferrothorn:{G:['Bullet Seed','Power Whip','Flash Cannon'],U:['Bullet Seed','Power Whip','Flash Cannon']},
  Tropius:{G:['Razor Leaf','Leaf Blade','Aerial Ace']},
  Politoed:{G:['Mud Shot','Weather Ball','Blizzard']},
  Clefable:{G:['Charm','Moonblast','Meteor Mash']},
  Bastiodon:{G:['Smack Down','Stone Edge','Flamethrower'],L:['Smack Down','Stone Edge','Flamethrower']},
  Drifblim:{G:['Hex','Icy Wind','Shadow Ball']},
  Lugia:{U:['Dragon Tail','Aeroblast','Sky Attack'],M:['Dragon Tail','Aeroblast','Sky Attack']},
  Dialga:{M:['Dragon Breath','Iron Head','Thunder']},
  Rayquaza:{M:['Dragon Tail','Breaking Swipe','Aerial Ace']},
  Kyogre:{M:['Waterfall','Surf','Blizzard']},
  Groudon:{M:['Mud Shot','Precipice Blades','Fire Punch']},
  Zacian:{M:['Quick Attack','Close Combat','Play Rough']},
  Chandelure:{U:['Hex','Shadow Ball','Overheat']},
  Excadrill:{U:['Mud Shot','Drill Run','Rock Slide']},
  Conkeldurr:{U:['Counter','Dynamic Punch','Stone Edge']},
  Suicune:{G:['Ice Fang','Ice Beam','Bubble Beam']},
  Raikou:{U:['Thunder Shock','Wild Charge','Shadow Ball']},
  Entei:{U:['Fire Fang','Overheat','Iron Head']},
  Zapdos:{M:['Thunder Shock','Thunderbolt','Drill Peck'],G:['Thunder Shock','Ancient Power','Drill Peck']},
  Moltres:{M:['Fire Spin','Sky Attack','Ancient Power'],U:['Fire Spin','Sky Attack','Ancient Power']},
  Articuno:{G:['Ice Shard','Icy Wind','Ancient Power'],U:['Ice Shard','Icy Wind','Hurricane']},
  Golduck:{G:['Confusion','Hydro Pump','Psychic'],U:['Confusion','Hydro Pump','Psychic']},
  Oranguru:{U:['Confusion','Foul Play','Psychic']},
  Lycanroc:{G:['Rock Throw','Stone Edge','Crunch']},
  Rockruff:{L:['Rock Throw','Crunch']},
  Poliwrath:{G:['Counter','Ice Punch','Dynamic Punch']},
  Muk:{G:['Poison Jab','Gunk Shot','Thunder Punch']},
  Pidgeot:{G:['Gust','Feather Dance','Brave Bird']},
  Glimmora:{G:['Rollout','Power Gem','Sludge Bomb'],U:['Rollout','Power Gem','Sludge Bomb']},
  Cinderace:{G:['Quick Attack','Pyro Ball'],U:['Quick Attack','Pyro Ball'],M:['Quick Attack','Pyro Ball']},
};

// ═══════════════════════════════════════════════
// FORM UTILITIES
// ═══════════════════════════════════════════════
// Self-tagged forms (Mariellen sets these via the Set Forms modal) — Pokégenie leaves the CSV
// `Form` column blank for these species. See SPECIES_FORMS above for the other kind (real,
// Pokégenie-exported forms) and getMissingForms for how the two feed the dex "missing forms" view.
const FORM_DROPDOWNS = {
  Vivillon:   ['Unknown','Archipelago','Continental','Elegant','Fancy','Garden','High Plains','Icy Snow','Jungle','Marine','Meadow','Modern','Monsoon','Ocean','Polar','River','Sandstorm','Savanna','Sun','Tundra','Poké Ball'],
  Scatterbug: ['Unknown','Archipelago','Continental','Elegant','Fancy','Garden','High Plains','Icy Snow','Jungle','Marine','Meadow','Modern','Monsoon','Ocean','Polar','River','Sandstorm','Savanna','Sun','Tundra','Poké Ball'],
  Spewpa:     ['Unknown','Archipelago','Continental','Elegant','Fancy','Garden','High Plains','Icy Snow','Jungle','Marine','Meadow','Modern','Monsoon','Ocean','Polar','River','Sandstorm','Savanna','Sun','Tundra','Poké Ball'],
  'Flabébé':  ['Unknown','Red','Yellow','Orange','Blue','White'],
  Floette:    ['Unknown','Red','Yellow','Orange','Blue','White'],
  Florges:    ['Unknown','Red','Yellow','Orange','Blue','White'],
  Furfrou:    ['Unknown','Natural','Heart','Star','Diamond','Debutante','Matron','Dandy','La Reine','Kabuki','Pharaoh'],
  Shellos:    ['Unknown','West Sea','East Sea'],
  Gastrodon:  ['Unknown','West Sea','East Sea'],
  Burmy:      ['Unknown','Plant Cloak','Sandy Cloak','Trash Cloak'],
  // #48 — Pokégenie doesn't export these forms, so they're set manually here.
  // Decorative (no nick prefix, see #55) — selectable + tracked via COLLECTION_SETS.
  Deerling:     ['Unknown','Spring','Summer','Autumn','Winter'],
  Sawsbuck:     ['Unknown','Spring','Summer','Autumn','Winter'],
  Squawkabilly: ['Unknown','Green Plumage','Blue Plumage','Yellow Plumage','White Plumage'],
  // #77 — Pikachu costume family. Pokégenie does NOT export costume data; these are manual,
  // human-readable labels Mariellen sets herself (just need to be consistent). Deliberately NOT
  // in COLLECTION_SETS — no completeness tracking. Alphabetical, 'Unknown' pinned first (keep it
  // sorted on additions). Sources: theclick.gg tracker + GO Fest 2026 Global team hats (#77) + 10 costumes
  // found in the collection (#163, prereq for the #162 forms import).
  Pikachu: [
    'Unknown', 'None', 'Adventure Hat', 'Akari Kerchief', 'Amethyst Crown', 'Anniversary 2017',
    'Aquamarine Crown', 'Ash Hat', 'Astronaut', 'Batik Shirt', 'Beanie', 'Blue Shirt Citrus', 'Brendan Hat',
    'Cake', 'Calem Hat', 'Cap Hat', 'Captain', 'Charizard Hat', 'Cherry Blossom', 'Clone', 'Cosmog Spacesuit', 'Dapper Blue', 'Dapper Red',
    'Dapper Yellow', 'Dawn Hat', 'Detective', 'Detective 2023', 'Diamond Crown',
    'Egg Crown', 'Ethan Hat', 'Explorer Hat', 'Fall 2023', 'Flower Crown', 'Flower Hat', 'Flying',
    'Flying 5th Anniversary', 'Flying Black', 'Flying Green', 'Flying Orange', 'Flying Pink',
    'Flying Plain Balloons', 'Formal Blue', 'Formal Red', 'Formal Yellow', 'Fragment Hat',
    'GO Fest Goggles Blue', 'GO Fest Goggles Red', 'GO Fest Goggles Yellow', 'GO Tour 2024 A',
    'GO Tour 2024 B', 'GO Tour 2026 A', 'GO Tour 2026 B', 'Gracidea Flower', 'Green Shirt',
    'Halloween 2017', 'Halloween 2026', 'Halloween Mischief', 'Hilbert Hat', 'Hilda Hat', 'Holiday',
    'Indonesia Football', 'Kariyushi', 'Kurta', "Leaf's Hat", 'Lucario Hat', 'Lucas Hat', 'Lyra Hat',
    'Malachite Crown', 'Marathon Visor', 'May Bandana', 'Meloetta Hat', 'Mimikyu', 'Moon Crown', 'Nate Visor',
    'Party Hat Purple', 'Party Hat Red', 'Party Top Hat New Years', 'Party Top Hat Purple',
    'Pikachu Belle', 'Pikachu Libre', 'Pop Star', 'Professor Willow Assistant', 'Pumpkaboo', 'Purple Shirt',
    'Pyrite Crown', 'Quartz Crown', 'Rayquaza Hat', "Red's Hat", 'Rei Cap', 'Rock Star', 'Rosa Visor', 'Safari Cap',
    'Santa Hat', 'Saree', 'Scuba', 'Serena Hat', 'Shaymin Scarf', 'Straw Hat', 'Summer 2018',
    'Sun Crown', 'TCG Hat', 'Team Instinct Hat', 'Team Mystic Hat', 'Team Valor Hat',
    'Umbreon Hat', 'Varsity Jacket', 'Winter Carnival Outfit', 'Winter Holiday 2023', 'Witch Hat', 'World Cap 2022',
    'World Cap 2023', 'World Cap 2024', 'World Cap 2025',
  ],
  Pichu:  ['Unknown', 'None', 'Cherry Blossom', 'Fragment Hat', 'Meloetta Hat', 'Party Hat Red', 'Santa Hat', 'Witch Hat'],
  Raichu: ['Unknown', 'None', 'Pop Star', 'Rock Star'],
  // #77 GO Fest 2026 Global — Pikachu Visor survives evolution, so all three stages of each Kanto
  // starter carry it. (Focused dropdowns; add more labels here if these species get other costumes.)
  // #172 — the final stages also come as Clone Pokémon (Clone Raid Day, 19 Dec 2026). Pokégenie
  // exports every Clone as Form=Normal, so the tag is manual. Same convention as the Pikachu list:
  // 'Unknown' first, 'None' = confirmed plain, then alphabetical. These three are
  // COSTUME_KEEPER_SPECIES (best IV kept per tagged form), not COLLECTION_SETS.
  Bulbasaur:  ['Unknown', 'Pikachu Visor'],
  Ivysaur:    ['Unknown', 'Pikachu Visor'],
  Venusaur:   ['Unknown', 'None', 'Clone', 'Pikachu Visor'],
  Charmander: ['Unknown', 'Pikachu Visor'],
  Charmeleon: ['Unknown', 'Pikachu Visor'],
  Charizard:  ['Unknown', 'None', 'Clone', 'Pikachu Visor'],
  Squirtle:   ['Unknown', 'Pikachu Visor'],
  Wartortle:  ['Unknown', 'Pikachu Visor'],
  Blastoise:  ['Unknown', 'None', 'Clone', 'Pikachu Visor'],
  // #170 — Unown letters. Pokégenie leaves `Form` blank for every Unown, so the letter is
  // self-tagged (Set Forms modal / Import Forms). Canonical strings are the bare letter, '!' and
  // '?' (no "Unown " prefix). Decorative: no nick prefix (FORM_NICK_PREFIXES has no letter keys),
  // no FORM_SEARCH entry (in a GO search '!' means NOT, so a letter must never go into one).
  // Tracked as a full set via COLLECTION_SETS.Unown below.
  Unown: ['Unknown','A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y','Z','!','?'],
  // #194 — Genesect drives. Pokégenie's Form column is unreliable (most drives export as Normal),
  // so the drive is self-tagged. 'None' = no drive, and here it IS a collection form (the fifth
  // slot of COLLECTION_SETS.Genesect, see collectionCountsNone). In game the drive is the colour of
  // the block on top of its head: Chill lavender, Burn crimson, Douse blue, Shock gold, none orange.
  // Decorative: no nick prefix (#55) and no FORM_SEARCH entry (GO search can't find a drive).
  Genesect: ['Unknown','None','Burn','Chill','Douse','Shock'],
};

// #194: Pokégenie `Form` values that count as the self-tag when no manual tag is set (a manual
// tag, 'Unknown' included, always wins). Genesect: Pokégenie sometimes exports Burn/Chill/Douse/
// Shock correctly, but most drives come through as Normal, which is never treated as a tag.
const POKEGENIE_FORM_TAGS = {
  Genesect: ['Burn', 'Chill', 'Douse', 'Shock'],
};
// Also clears the same values from the league evo-target forms (Form (G/U/L)): a drive doesn't
// change a Genesect's stats, so a Burn-exported Genesect must compete in the same league pools as
// the Normal ones, not in a 'Genesect|Burn' pool of its own.
function applyPokegenieFormTag(p) {
  const list = p && POKEGENIE_FORM_TAGS[p.name];
  if (!list) return;
  ['evolvedFormG', 'evolvedFormU', 'evolvedFormL'].forEach(f => { if (list.includes(p[f])) p[f] = ''; });
  if (p.specialForm || p.vivillonPattern) return;
  if (list.includes(p.form)) {
    p.specialForm = p.form;
    p.specialFormFromExport = true;
  }
}

// #64: legacy form-string aliases. Before v3.5.64 the Poké Ball Vivillon pattern was stored
// inconsistently ('Poke Ball' / 'Pokéball'); applied on the override READ path so an
// already-set form still matches COLLECTION_SETS / FORM_NICK_PREFIXES (no Supabase migration
// needed). New writes from the Set Forms dropdown are already canonical.
const FORM_STRING_ALIASES = { 'Poke Ball': 'Poké Ball', 'Pokéball': 'Poké Ball' };
function normalizeFormString(s) { return (s && FORM_STRING_ALIASES[s]) || s; }

// #162 — Import forms file. Pure planner (no DOM, no network): takes the rows of a
// `stable_key,special_form` CSV (already split into header-keyed objects by app.js parseCSV,
// which handles BOM + CRLF) and the in-memory collection, and returns the preview buckets.
// Matching is on the post-processing `p.stableKey` (RULES.md §11), never on raw CSV values.
// Validation is per Pokémon against its own FORM_DROPDOWNS[p.name] list — unknown strings are
// rejected, never added. 'Unknown'/blank count as "no form set" (same as the Set Forms modal,
// #89); 'None' is a real, confirmed answer and counts as set.
const FORMS_IMPORT_KEY_COL = 'stable_key';
const FORMS_IMPORT_FORM_COL = 'special_form';
function formsImportCurrentForm(p) {
  const cur = normalizeFormString(p.specialForm || p.vivillonPattern || '');
  return cur && cur !== 'Unknown' ? cur : '';
}
function planFormsImport(records, pokemon, opts = {}) {
  const overwrite = !!opts.overwrite;
  const plan = {
    error: '', totalRows: 0,
    toSet: [], alreadySet: [], unchanged: [], invalid: [], notFound: [], duplicates: [],
  };
  const rows = Array.isArray(records) ? records : [];
  // Column lookup is case-insensitive; any other columns (cp, look, confidence…) are ignored.
  const colOf = (rec, want) => Object.keys(rec).find(k => k.replace(/^\uFEFF/, '').trim().toLowerCase() === want);
  if (rows.length && (!colOf(rows[0], FORMS_IMPORT_KEY_COL) || !colOf(rows[0], FORMS_IMPORT_FORM_COL))) {
    plan.error = 'The file needs a header row with stable_key and special_form columns.';
    return plan;
  }
  // Duplicate keys: last one wins (warned).
  const lastByKey = new Map();
  const seenCount = new Map();
  rows.forEach((rec, i) => {
    const key = String(rec[colOf(rec, FORMS_IMPORT_KEY_COL)] || '').trim();
    const form = normalizeFormString(String(rec[colOf(rec, FORMS_IMPORT_FORM_COL)] || '').trim());
    if (!key) return; // blank key line — nothing to match
    plan.totalRows++;
    seenCount.set(key, (seenCount.get(key) || 0) + 1);
    lastByKey.set(key, { key, form, line: i + 2 }); // +2: header is line 1
  });
  seenCount.forEach((n, key) => {
    if (n > 1) plan.duplicates.push({ key, count: n, form: lastByKey.get(key).form });
  });
  const byKey = new Map((pokemon || []).map(p => [p.stableKey, p]));
  lastByKey.forEach(({ key, form, line }) => {
    const p = byKey.get(key);
    if (!p) { plan.notFound.push({ key, form, line }); return; }
    const list = (typeof FORM_DROPDOWNS !== 'undefined' && FORM_DROPDOWNS[p.name]) || null;
    const item = { key, name: p.name, cp: p.cp, form, line, current: formsImportCurrentForm(p) };
    // 'Unknown' is the dropdown's "not identified yet" placeholder, not an answer — an import
    // must never set it (and with overwrite on it would wipe a real form), so it's rejected too.
    if (!form) { plan.invalid.push(Object.assign(item, { reason: 'blank' })); return; }
    if (!list) { plan.invalid.push(Object.assign(item, { reason: 'no form list for this species' })); return; }
    if (form === 'Unknown') { plan.invalid.push(Object.assign(item, { reason: 'Unknown is not a form' })); return; }
    if (!list.includes(form)) { plan.invalid.push(Object.assign(item, { reason: 'not in the list for this species' })); return; }
    if (item.current === form) { plan.unchanged.push(item); return; }
    if (item.current && !overwrite) { plan.alreadySet.push(item); return; }
    plan.toSet.push(item);
  });
  return plan;
}

// #155: real-form species — Pokégenie EXPORTS these in the CSV `Form` column (unlike
// FORM_DROPDOWNS species below, which Mariellen tags herself via the Set Forms modal, or
// COLLECTION_SETS further down, the trackable subset of FORM_DROPDOWNS). Used only for dex
// "missing forms" tracking (getMissingForms below) — do NOT add these to FORM_DROPDOWNS, and
// do NOT add FORM_DROPDOWNS species here (see the drift-guard tests in tests/dex_forms.test.js,
// which also cover FORM_SPLIT_FORMS in analyse.js). Values are verbatim Pokégenie `Form` strings,
// verified against a real export.
// Mewtwo Armored deliberately omitted — open question for Mariellen (issue #155 brief), not yet
// confirmed as a form she wants tracked; ship without it rather than guess.
const SPECIES_FORMS = {
  Giratina:  ['Altered','Origin'],
  Dialga:    ['Normal','Origin'],
  Palkia:    ['Normal','Origin'],
  Tornadus:  ['Normal','Therian'],
  Thundurus: ['Normal','Therian'],
  Landorus:  ['Normal','Therian'],
  Enamorus:  ['Incarnate','Therian'],
  Deoxys:    ['Normal','Attack','Defense','Speed'],
};

// One answer to "which form is this Pokémon?" — self-tagged (Set Forms modal) wins over
// Pokégenie's own Form column; 'Unknown'/'None'/blank are never a form. `speciesName` is only
// needed to resolve a blank/'Normal' Pokégenie form against SPECIES_FORMS (see #1 in the #155 brief).
function getFormKey(p, speciesName) {
  const tagged = normalizeFormString(p.specialForm || p.vivillonPattern);
  // #194: 'None' is a real form only for a set that lists it (Genesect: no drive).
  if (tagged === 'None' && collectionCountsNone(speciesName)) return 'None';
  if (tagged && tagged !== 'Unknown' && tagged !== 'None') return tagged;
  const raw = p.form || '';
  if (raw && raw !== 'Normal') return raw;
  return (SPECIES_FORMS[speciesName] || []).includes('Normal') ? 'Normal' : '';
}

// #194: true when COLLECTION_SETS[speciesName] lists 'None' as one of its forms (Genesect's
// no-drive slot). Everywhere else 'None' means "confirmed plain, no form" and is never a form.
function collectionCountsNone(speciesName) {
  const set = typeof COLLECTION_SETS !== 'undefined' && COLLECTION_SETS[speciesName];
  return !!(set && set.forms.includes('None'));
}

// Forms tracked for `speciesName` (COLLECTION_SETS ∪ SPECIES_FORMS) that no member of
// `members` holds while satisfying `predicate` — e.g. missing a SHINY Origin Giratina when
// predicate = isShiny, even if a non-shiny Origin is owned. A species in neither list returns [].
function getMissingForms(speciesName, members, predicate = () => true) {
  const collForms = (COLLECTION_SETS[speciesName] && COLLECTION_SETS[speciesName].forms) || [];
  const allForms = [...new Set([...collForms, ...(SPECIES_FORMS[speciesName] || [])])];
  if (!allForms.length) return [];
  const satisfied = new Set();
  members.forEach(p => {
    if (!predicate(p)) return;
    const key = getFormKey(p, speciesName);
    // getFormKey only returns 'None' for a set that lists it (#194 Genesect no-drive slot).
    if (key && key !== 'Unknown') satisfied.add(key);
  });
  return allForms.filter(f => !satisfied.has(f));
}

// #186: forms that can't be obtained in Pokémon GO, for the dex "✨ Available only" filter. A
// display filter only: Have counts and COLLECTION_SETS targets (e.g. Vivillon 20) are unchanged.
// Keyed by species, then form (the exact COLLECTION_SETS / SPECIES_FORMS string). Two kinds:
//   'form'  — the form itself can't be obtained (hidden in every Missing view with Available only)
//   'shiny' — the form exists but has no shiny yet (hidden only when the Shiny qualifier is on)
// Update this when Niantic releases a form or its shiny: delete the line (or change 'form' to
// 'shiny'). Only list what's confirmed; an unknown form stays listed. Every key is drift-guarded
// against COLLECTION_SETS ∪ SPECIES_FORMS in tests/dex_forms.test.js. Spewpa isn't here because it
// has no tracked form list (not in COLLECTION_SETS).
const UNAVAILABLE_FORMS = {
  Vivillon:   { 'Fancy': 'form', 'Poké Ball': 'form' },
  Scatterbug: { 'Fancy': 'form', 'Poké Ball': 'form' },
};

// #186: true when `form` of `speciesName` can't be obtained — always for kind 'form', and for kind
// 'shiny' only when the Shiny qualifier is on (shinyQualifier).
function isFormUnavailable(speciesName, form, shinyQualifier) {
  const kind = UNAVAILABLE_FORMS[speciesName] && UNAVAILABLE_FORMS[speciesName][form];
  if (kind === 'form') return true;
  if (kind === 'shiny') return !!shinyQualifier;
  return false;
}

const FORM_SEARCH = {
  'Polar':'polar','Marine':'marine','Savanna':'savanna','Jungle':'jungle',
  'Meadow':'meadow','Modern':'modern','Tundra':'tundra','Continental':'continental',
  'Garden':'garden','Elegant':'elegant','Icy Snow':'icysnow','Monsoon':'monsoon',
  'High Plains':'highplains','River':'river','Sandstorm':'sandstorm',
  'Sun':'sun','Archipelago':'archipelago','Ocean':'ocean','Fancy':'fancy',
  'Poké Ball':'pokeball','Red':'red flower','Yellow':'yellow flower',
  'Orange':'orange flower','Blue':'blue flower','White':'white flower',
  'West Sea':'west','East Sea':'east',
  'Plant Cloak':'plant','Sandy Cloak':'sandy','Trash Cloak':'trash',
  // #48 — Deerling/Sawsbuck seasons + Squawkabilly plumage
  'Spring':'spring','Summer':'summer','Autumn':'autumn','Winter':'winter',
  'Green Plumage':'green','Blue Plumage':'blue','Yellow Plumage':'yellow','White Plumage':'white',
};

const COSTUME_SPECIES = new Set([
  'Pikachu','Raichu','Pichu','Gengar','Haunter','Gastly',
  'Hoothoot','Noctowl','Squirtle','Wartortle','Blastoise',
  'Charmander','Charmeleon','Charizard','Bulbasaur','Ivysaur','Venusaur',
  'Eevee','Snorlax'
]);

// #83: species that get per-costume best-IV keepers (same per-form logic as the v3.5.64
// COLLECTION_SETS keepers) but WITHOUT a completeness set — too many costumes to track a
// "missing" badge. Keyed on the specialForm costume value; 'Unknown'/'None' are not costumes.
// #172: Venusaur/Charizard/Blastoise added for their Clone (and Pikachu Visor) forms. Untagged and
// 'None' members compete exactly as before; only a tagged member gets the per-form keeper.
const COSTUME_KEEPER_SPECIES = new Set(['Pikachu', 'Pichu', 'Raichu', 'Venusaur', 'Charizard', 'Blastoise']);

// #197: evolution lines whose cosmetic form carries through evolution (a Monsoon Scatterbug evolves
// into a Monsoon Vivillon). Their form keepers are chosen PER FAMILY, not per species: the single
// best Pokémon of each form across the whole line is kept, whichever stage it is (she evolves the
// keeper herself when she wants the evolved form). Each list runs earliest stage → final stage; the
// position is the "more evolved" tie-break. Spewpa has no COLLECTION_SETS entry (it's often never
// scanned), but a tagged Spewpa still competes in its line's bucket. Costume lines
// (COSTUME_KEEPER_SPECIES) stay per species and are NOT listed here.
const FAMILY_FORM_KEEPER_LINES = [
  ['Scatterbug', 'Spewpa', 'Vivillon'],
  ['Flabébé', 'Floette', 'Florges'],
  ['Deerling', 'Sawsbuck'],
];

// #197: { line, stage } for a species in FAMILY_FORM_KEEPER_LINES, else null. stage 0 = earliest.
function familyFormKeeperLine(name) {
  for (const line of FAMILY_FORM_KEEPER_LINES) {
    const stage = line.indexOf(name);
    if (stage >= 0) return { line, stage };
  }
  return null;
}

// #172: tagged forms that can NEVER evolve (no Evolve button in game), keyed by species. A member
// tagged with one of these is a FINAL-stage Pokémon: no evolution target (so no 'G→Raichu' hint and
// no RaichuⓇ nick), no league slot (G/U/L/M — Pokégenie's ranks for it describe the evolution it can
// never reach), and a collection-only per-form keeper nicked on its OWN name (PikachuⓇ{IV%}).
// Seeded with Clone only. Add a costume here once Mariellen has confirmed in game that it has no
// Evolve button — the engine reads only isFinalStageForm(), so a new entry needs no logic change.
const NON_EVOLVING_FORMS = {
  Pikachu: new Set(['Clone']),
};
function isFinalStageForm(p) {
  if (!p || !p.name || !NON_EVOLVING_FORMS[p.name]) return false;
  const form = normalizeFormString(p.specialForm || p.vivillonPattern || '');
  return !!form && NON_EVOLVING_FORMS[p.name].has(form);
}

// ═══════════════════════════════════════════════
// VALID EVOLUTIONS — the allow-list for Pokégenie's evolution targets (#176)
// Used to validate evolution targets and reject scan errors. A pre-evolution lists EVERY later
// stage ('Gible':['Gabite','Garchomp']), and every middle stage has its own entry. A species with
// no entry gets all its Name (G/U/L) targets dropped, so a missing entry is a bug — see RULES.md
// "Evolution table" and tests/valid-evolutions-completeness.test.js (checked against PokéAPI).
// ═══════════════════════════════════════════════
const VALID_EVOLUTIONS = {
  'Abra':['Kadabra','Alakazam'],'Aipom':['Ambipom'],'Amaura':['Aurorus'],
  'Anorith':['Armaldo'],'Applin':['Flapple','Appletun','Dipplin','Hydrapple'],
  'Archen':['Archeops'],'Aron':['Lairon','Aggron'],'Axew':['Fraxure','Haxorus'],
  'Azurill':['Marill','Azumarill'],'Bagon':['Shelgon','Salamence'],
  'Baltoy':['Claydol'],'Barboach':['Whiscash'],'Bayleef':['Meganium'],
  'Beldum':['Metang','Metagross'],'Bellsprout':['Weepinbell','Victreebel'],
  'Bergmite':['Avalugg'],'Bidoof':['Bibarel'],'Binacle':['Barbaracle'],
  'Bisharp':['Kingambit'],'Blipbug':['Dottler','Orbeetle'],'Blitzle':['Zebstrika'],
  'Boldore':['Gigalith'],'Bonsly':['Sudowoodo'],
  'Bounsweet':['Steenee','Tsareena'],'Braixen':['Delphox'],
  'Brionne':['Primarina'],'Bronzor':['Bronzong'],'Buizel':['Floatzel'],
  'Bulbasaur':['Ivysaur','Venusaur'],'Buneary':['Lopunny'],
  'Bunnelby':['Diggersby'],'Burmy':['Wormadam','Mothim'],
  'Cacnea':['Cacturne'],'Carvanha':['Sharpedo'],'Cascoon':['Dustox'],
  'Caterpie':['Metapod','Butterfree'],'Cetoddle':['Cetitan'],
  'Chansey':['Blissey'],'Charcadet':['Armarouge','Ceruledge'],
  'Charjabug':['Vikavolt'],'Charmander':['Charmeleon','Charizard'],
  'Charmeleon':['Charizard'],'Cherubi':['Cherrim'],
  'Chespin':['Quilladin','Chesnaught'],'Chikorita':['Bayleef','Meganium'],
  'Chimchar':['Monferno','Infernape'],'Chinchou':['Lanturn'],
  'Chingling':['Chimecho'],'Clamperl':['Huntail','Gorebyss'],
  'Clauncher':['Clawitzer'],'Clefairy':['Clefable'],'Cleffa':['Clefairy','Clefable'],
  'Clobbopus':['Grapploct'],'Combee':['Vespiquen'],'Corphish':['Crawdaunt'],
  'Corsola':['Cursola'],'Cosmoem':['Solgaleo','Lunala'],
  'Cottonee':['Whimsicott'],'Crabrawler':['Crabominable'],
  'Cranidos':['Rampardos'],'Croagunk':['Toxicroak'],'Crocalor':['Skeledirge'],'Croconaw':['Feraligatr'],
  'Cubchoo':['Beartic'],'Cubone':['Marowak'],'Cutiefly':['Ribombee'],
  'Cyndaquil':['Quilava','Typhlosion'],'Dartrix':['Decidueye'],
  'Darumaka':['Darmanitan'],'Deerling':['Sawsbuck'],
  'Deino':['Zweilous','Hydreigon'],'Dewott':['Samurott'],'Dewpider':['Araquanid'],
  'Diglett':['Dugtrio'],'Doduo':['Dodrio'],'Dolliv':['Arboliva'],
  'Dottler':['Orbeetle'],'Dragonair':['Dragonite'],'Dratini':['Dragonair','Dragonite'],
  'Dreepy':['Drakloak','Dragapult'],'Drifloon':['Drifblim'],'Drilbur':['Excadrill'],
  'Drizzile':['Inteleon'],'Drowzee':['Hypno'],'Ducklett':['Swanna'],
  'Dunsparce':['Dudunsparce'],'Dusclops':['Dusknoir'],
  'Duskull':['Dusclops','Dusknoir'],'Dwebble':['Crustle'],
  'Eelektrik':['Eelektross'],
  'Eevee':['Vaporeon','Jolteon','Flareon','Espeon','Umbreon','Leafeon','Glaceon','Sylveon'],
  'Ekans':['Arbok'],'Electabuzz':['Electivire'],'Electrike':['Manectric'],
  'Elekid':['Electabuzz','Electivire'],'Elgyem':['Beheeyem'],
  'Espurr':['Meowstic'],'Exeggcute':['Exeggutor'],
  // #175: straight apostrophe, same as the 'Farfetch\'d|Galar' entry below. Pokégenie's names are
  // normalised by normSpeciesName() before any lookup, so the curly ’ it sends for Sirfetch’d matches.
  'Farfetch\'d':['Sirfetch\'d'],'Feebas':['Milotic'],
  'Fennekin':['Braixen','Delphox'],'Ferroseed':['Ferrothorn'],
  'Fidough':['Dachsbun'],'Finneon':['Lumineon'],
  'Flaaffy':['Ampharos'],
  'Flabébé':['Floette','Florges'],'Fletchling':['Fletchinder','Talonflame'],
  'Floette':['Florges'],'Fomantis':['Lurantis'],'Foongus':['Amoonguss'],
  'Fraxure':['Haxorus'],'Frigibax':['Arctibax','Baxcalibur'],
  'Frillish':['Jellicent'],'Froakie':['Frogadier','Greninja'],
  'Frogadier':['Greninja'],'Fuecoco':['Crocalor','Skeledirge'],
  'Gastly':['Haunter','Gengar'],'Geodude':['Graveler','Golem'],
  'Gible':['Gabite','Garchomp'],'Gimmighoul':['Gholdengo'],
  'Girafarig':['Farigiraf'],'Glameow':['Purugly'],'Gligar':['Gliscor'],
  'Glimmet':['Glimmora'],'Gloom':['Vileplume','Bellossom'],
  'Golbat':['Crobat'],'Goldeen':['Seaking'],'Golett':['Golurk'],
  'Goomy':['Sliggoo','Goodra'],'Gossifleur':['Eldegoss'],
  'Gothita':['Gothorita','Gothitelle'],'Gothorita':['Gothitelle'],
  'Greavard':['Houndstone'],'Grimer':['Muk'],'Grookey':['Thwackey','Rillaboom'],
  'Grotle':['Torterra'],'Grovyle':['Sceptile'],'Growlithe':['Arcanine'],
  'Grubbin':['Charjabug','Vikavolt'],'Gulpin':['Swalot'],
  'Gurdurr':['Conkeldurr'],'Happiny':['Chansey','Blissey'],
  'Hatenna':['Hattrem','Hatterene'],'Haunter':['Gengar'],
  'Helioptile':['Heliolisk'],'Herdier':['Stoutland'],
  'Hippopotas':['Hippowdon'],'Honedge':['Doublade','Aegislash'],
  'Hoothoot':['Noctowl'],'Hoppip':['Skiploom','Jumpluff'],
  'Horsea':['Seadra','Kingdra'],'Houndour':['Houndoom'],
  'Igglybuff':['Jigglypuff','Wigglytuff'],'Impidimp':['Morgrem','Grimmsnarl'],
  'Inkay':['Malamar'],'Ivysaur':['Venusaur'],
  'Jangmo-o':['Hakamo-o','Kommo-o'],'Jigglypuff':['Wigglytuff'],
  'Joltik':['Galvantula'],'Kabuto':['Kabutops'],
  'Kadabra':['Alakazam'],'Kakuna':['Beedrill'],
  'Karrablast':['Escavalier'],'Kirlia':['Gardevoir','Gallade'],
  'Klang':['Klinklang'],'Klink':['Klang','Klinklang'],'Koffing':['Weezing'],
  'Krabby':['Kingler'],'Kricketot':['Kricketune'],'Kubfu':['Urshifu'],
  'Lampent':['Chandelure'],'Larvesta':['Volcarona'],
  'Larvitar':['Pupitar','Tyranitar'],'Lechonk':['Oinkologne'],
  'Ledyba':['Ledian'],'Lickitung':['Lickilicky'],'Lileep':['Cradily'],
  'Lillipup':['Herdier','Stoutland'],'Linoone':['Obstagoon'],
  'Litleo':['Pyroar'],'Litten':['Torracat','Incineroar'],
  'Litwick':['Lampent','Chandelure'],'Lombre':['Ludicolo'],
  'Lotad':['Lombre','Ludicolo'],'Loudred':['Exploud'],
  'Luxio':['Luxray'],'Machop':['Machoke','Machamp'],
  'Magby':['Magmar','Magmortar'],'Magikarp':['Gyarados'],
  'Magmar':['Magmortar'],'Magnemite':['Magneton','Magnezone'],
  'Magneton':['Magnezone'],'Makuhita':['Hariyama'],
  'Mankey':['Primeape','Annihilape'],'Mantyke':['Mantine'],
  'Mareanie':['Toxapex'],'Mareep':['Flaaffy','Ampharos'],
  'Marill':['Azumarill'],'Meditite':['Medicham'],'Meltan':['Melmetal'],
  'Meowth':['Persian','Perrserker'],'Metapod':['Butterfree'],
  'Mienfoo':['Mienshao'],'Mime Jr.':['Mr. Mime'],'Minccino':['Cinccino'],
  'Misdreavus':['Mismagius'],'Monferno':['Infernape'],
  'Morelull':['Shiinotic'],'Mr. Mime':['Mr. Rime'],
  'Mudkip':['Marshtomp','Swampert'],'Munchlax':['Snorlax'],
  'Munna':['Musharna'],'Murkrow':['Honchkrow'],
  'Nacli':['Naclstack','Garganacl'],'Natu':['Xatu'],'Nickit':['Thievul'],
  'Nidoran♀':['Nidorina','Nidoqueen'],
  'Nidoran♂':['Nidorino','Nidoking'],
  'Nidorino':['Nidoking'],'Nincada':['Ninjask','Shedinja'],
  'Noibat':['Noivern'],'Nosepass':['Probopass'],'Numel':['Camerupt'],
  'Nuzleaf':['Shiftry'],'Nymble':['Lokix'],
  'Oddish':['Gloom','Vileplume','Bellossom'],'Omanyte':['Omastar'],
  'Onix':['Steelix'],'Oshawott':['Dewott','Samurott'],
  'Palpitoad':['Seismitoad'],'Pancham':['Pangoro'],
  'Panpour':['Simipour'],'Pansage':['Simisage'],'Pansear':['Simisear'],
  'Paras':['Parasect'],'Patrat':['Watchog'],
  'Pawmi':['Pawmo','Pawmot'],'Pawmo':['Pawmot'],
  'Pawniard':['Bisharp','Kingambit'],'Petilil':['Lilligant'],
  'Phanpy':['Donphan'],'Phantump':['Trevenant'],
  'Pichu':['Pikachu','Raichu'],'Pidgeotto':['Pidgeot'],
  'Pidgey':['Pidgeotto','Pidgeot'],'Pidove':['Tranquill','Unfezant'],
  'Pignite':['Emboar'],'Pikachu':['Raichu'],
  'Pikipek':['Trumbeak','Toucannon'],'Piloswine':['Mamoswine'],
  'Pineco':['Forretress'],'Piplup':['Prinplup','Empoleon'],
  'Poliwag':['Poliwhirl','Poliwrath','Politoed'],
  'Ponyta':['Rapidash'],'Poochyena':['Mightyena'],
  'Popplio':['Brionne','Primarina'],'Porygon':['Porygon2','Porygon-Z'],
  'Porygon2':['Porygon-Z'],'Primeape':['Annihilape'],
  'Psyduck':['Golduck'],'Pumpkaboo':['Gourgeist'],
  'Purrloin':['Liepard'],'Quaxly':['Quaxwell','Quaquaval'],
  'Quaxwell':['Quaquaval'],'Qwilfish':['Overqwil'],
  'Raboot':['Cinderace'],'Ralts':['Kirlia','Gardevoir','Gallade'],
  'Rattata':['Raticate'],'Remoraid':['Octillery'],
  'Rhydon':['Rhyperior'],'Rhyhorn':['Rhydon','Rhyperior'],
  'Riolu':['Lucario'],'Rockruff':['Lycanroc'],
  'Roggenrola':['Boldore','Gigalith'],'Rolycoly':['Carkol','Coalossal'],
  'Rookidee':['Corvisquire','Corviknight'],'Corvisquire':['Corviknight'],'Roselia':['Roserade'],
  'Rowlet':['Dartrix','Decidueye'],'Rufflet':['Braviary'],
  'Salandit':['Salazzle'],'Sandile':['Krokorok','Krookodile'],
  'Sandshrew':['Sandslash'],'Sandygast':['Palossand'],
  'Scatterbug':['Spewpa','Vivillon'],'Scorbunny':['Raboot','Cinderace'],
  'Scraggy':['Scrafty'],'Scyther':['Scizor','Kleavor'],
  'Seadra':['Kingdra'],'Sealeo':['Walrein'],
  'Seedot':['Nuzleaf','Shiftry'],'Seel':['Dewgong'],
  'Sentret':['Furret'],'Servine':['Serperior'],
  'Sewaddle':['Swadloon','Leavanny'],'Shelgon':['Salamence'],
  'Shellder':['Cloyster'],'Shellos':['Gastrodon'],
  'Shelmet':['Accelgor'],'Shieldon':['Bastiodon'],
  'Shinx':['Luxio','Luxray'],'Shroodle':['Grafaiai'],
  'Shroomish':['Breloom'],'Shuppet':['Banette'],
  'Silcoon':['Beautifly'],'Sinistea':['Polteageist'],
  'Sizzlipede':['Centiskorch'],'Skiddo':['Gogoat'],
  'Skiploom':['Jumpluff'],'Skitty':['Delcatty'],
  'Skorupi':['Drapion'],'Skrelp':['Dragalge'],'Skwovet':['Greedent'],
  'Slakoth':['Vigoroth','Slaking'],'Sliggoo':['Goodra'],
  'Slowpoke':['Slowbro','Slowking'],'Slugma':['Magcargo'],
  'Smoliv':['Dolliv','Arboliva'],'Smoochum':['Jynx'],
  'Sneasel':['Weavile','Sneasler'],'Snivy':['Servine','Serperior'],
  'Snom':['Frosmoth'],'Snorunt':['Glalie','Froslass'],
  'Snover':['Abomasnow'],'Snubbull':['Granbull'],
  'Sobble':['Drizzile','Inteleon'],'Solosis':['Duosion','Reuniclus'],
  'Spearow':['Fearow'],'Spewpa':['Vivillon'],
  'Spheal':['Sealeo','Walrein'],'Spinarak':['Ariados'],
  'Spoink':['Grumpig'],'Sprigatito':['Floragato','Meowscarada'],
  'Spritzee':['Aromatisse'],'Squirtle':['Wartortle','Blastoise'],
  'Stantler':['Wyrdeer'],'Staravia':['Staraptor'],
  'Starly':['Staravia','Staraptor'],'Staryu':['Starmie'],
  'Steenee':['Tsareena'],'Stufful':['Bewear'],
  'Stunky':['Skuntank'],'Sunkern':['Sunflora'],
  'Surskit':['Masquerain'],'Swablu':['Altaria'],
  'Swadloon':['Leavanny'],'Swinub':['Piloswine','Mamoswine'],
  'Swirlix':['Slurpuff'],'Tadbulb':['Bellibolt'],
  'Taillow':['Swellow'],'Tandemaus':['Maushold'],
  'Tangela':['Tangrowth'],'Tarountula':['Spidops'],
  'Teddiursa':['Ursaring','Ursaluna'],'Tentacool':['Tentacruel'],
  'Tepig':['Pignite','Emboar'],'Thwackey':['Rillaboom'],
  'Timburr':['Gurdurr','Conkeldurr'],'Tinkatink':['Tinkatuff','Tinkaton'],
  'Tirtouga':['Carracosta'],'Toedscool':['Toedscruel'],
  'Togepi':['Togetic','Togekiss'],'Togetic':['Togekiss'],
  'Torchic':['Combusken','Blaziken'],'Torracat':['Incineroar'],
  'Totodile':['Croconaw','Feraligatr'],'Toxel':['Toxtricity'],
  'Tranquill':['Unfezant'],'Trapinch':['Vibrava','Flygon'],
  'Treecko':['Grovyle','Sceptile'],'Trubbish':['Garbodor'],
  'Trumbeak':['Toucannon'],'Turtwig':['Grotle','Torterra'],
  'Tympole':['Palpitoad','Seismitoad'],'Tynamo':['Eelektrik','Eelektross'],
  'Tyrogue':['Hitmonlee','Hitmonchan','Hitmontop'],
  'Tyrunt':['Tyrantrum'],'Ursaring':['Ursaluna'],
  'Vanillish':['Vanilluxe'],'Vanillite':['Vanillish','Vanilluxe'],
  'Varoom':['Revavroom'],'Venipede':['Whirlipede','Scolipede'],
  'Venonat':['Venomoth'],'Vigoroth':['Slaking'],
  'Voltorb':['Electrode'],'Vullaby':['Mandibuzz'],'Vulpix':['Ninetales'],
  'Wailmer':['Wailord'],'Wartortle':['Blastoise'],'Wattrel':['Kilowattrel'],
  'Weedle':['Kakuna','Beedrill'],'Weepinbell':['Victreebel'],
  'Whirlipede':['Scolipede'],'Whismur':['Loudred','Exploud'],
  'Wiglett':['Wugtrio'],'Wimpod':['Golisopod'],'Wingull':['Pelipper'],
  'Woobat':['Swoobat'],'Wooloo':['Dubwool'],
  'Wooper':['Quagsire','Clodsire'],
  // #110: Pokégenie exports the FINAL evolution directly in Name(G/U/L) for most leagues
  // (e.g. 'Beautifly'), not the intermediate cocoon — only Little often keeps 'Silcoon'/
  // 'Cascoon' (CP cap). Both stages must be listed or validateEvo() silently rejects the
  // CSV's evo target and the Wurmple never routes anywhere.
  'Wurmple':['Silcoon','Cascoon','Beautifly','Dustox'],
  'Wynaut':['Wobbuffet'],'Yamask':['Cofagrigus','Runerigus'],
  'Yamper':['Boltund'],'Yanma':['Yanmega'],'Yungoos':['Gumshoos'],
  'Zigzagoon':['Linoone','Obstagoon'],'Zorua':['Zoroark'],
  'Zubat':['Golbat','Crobat'],'Zweilous':['Hydreigon'],
  // #176: mid-stage and newer species found missing by the PokéAPI audit. Without an entry,
  // validateEvo() dropped Pokégenie's target (Gabite Name(U)=Garchomp → no evolvedNameU), so the
  // nick, the evo-target slot pool and terminalEvo all treated the Pokémon as a final stage.
  // tests/valid-evolutions-completeness.test.js now checks every GO species against PokéAPI.
  'Arctibax':['Baxcalibur'],'Arrokuda':['Barraskewda'],'Bramblin':['Brambleghast'],
  'Budew':['Roselia','Roserade'],'Capsakid':['Scovillain'],'Carkol':['Coalossal'],
  'Chewtle':['Drednaw'],'Combusken':['Blaziken'],'Cosmog':['Cosmoem','Solgaleo','Lunala'],
  'Cufant':['Copperajah'],'Dipplin':['Hydrapple'],'Doublade':['Aegislash'],
  'Drakloak':['Dragapult'],'Duosion':['Reuniclus'],'Duraludon':['Archaludon'],
  'Finizen':['Palafin'],'Fletchinder':['Talonflame'],'Flittle':['Espathra'],
  'Floragato':['Meowscarada'],'Gabite':['Garchomp'],'Graveler':['Golem'],
  'Hakamo-o':['Kommo-o'],'Hattrem':['Hatterene'],'Krokorok':['Krookodile'],
  'Lairon':['Aggron'],'Machoke':['Machamp'],'Marshtomp':['Swampert'],
  'Maschiff':['Mabosstiff'],'Metang':['Metagross'],'Milcery':['Alcremie'],
  'Morgrem':['Grimmsnarl'],'Mudbray':['Mudsdale'],'Naclstack':['Garganacl'],
  'Nidorina':['Nidoqueen'],'Poipole':['Naganadel'],'Poliwhirl':['Poliwrath','Politoed'],
  'Poltchageist':['Sinistcha'],'Prinplup':['Empoleon'],'Pupitar':['Tyranitar'],
  'Quilava':['Typhlosion'],'Quilladin':['Chesnaught'],'Rellor':['Rabsca'],
  'Silicobra':['Sandaconda'],'Tinkatuff':['Tinkaton'],'Type: Null':['Silvally'],
  'Vibrava':['Flygon'],
  // Empty entry = "never evolves in GO": Pokégenie sometimes names a target for these anyway (a
  // target from a different species — export 402: Genesect Name(G/U)=Shelgon/Salamence, Normal
  // Basculin Name(G/U/L)=Golisopod). The target is still dropped, but as a known non-evolver
  // rather than a missing entry. Only White-Striped (Hisui) Basculin evolves — see 'Basculin|Hisui'.
  'Basculin':[],'Genesect':[],
  // Not added on purpose: Mr. Rime under 'Mime Jr.' (Mime Jr. becomes Kanto Mr. Mime; only a
  // Galarian Mr. Mime becomes Mr. Rime). Listed as a GO exception in the completeness test.
  // ── Regional-form evolution entries (Finding B2 — broad scope) ──────────────
  // Keys: 'Name|Form', values: form-qualified evo targets where both pre-evo and evo
  // are regionally distinct. Entries where the evo is a unique species (Sirfetch'd,
  // Runerigus, Overqwil, Sneasler, Clodsire) have no form qualifier on the evo.
  // Hisuian lines
  'Growlithe|Hisui':['Arcanine|Hisui'],
  'Voltorb|Hisui':['Electrode|Hisui'],
  'Zorua|Hisui':['Zoroark|Hisui'],
  'Qwilfish|Hisui':['Overqwil'],
  'Sneasel|Hisui':['Sneasler'],
  'Basculin|Hisui':['Basculegion'], // White-Striped Hisui Basculin → Basculegion (gender form set by Pokégenie)
  // Alolan lines
  'Rattata|Alola':['Raticate|Alola'],
  'Sandshrew|Alola':['Sandslash|Alola'],
  'Vulpix|Alola':['Ninetales|Alola'],
  'Meowth|Alola':['Persian|Alola'],
  'Geodude|Alola':['Graveler|Alola','Golem|Alola'],
  'Graveler|Alola':['Golem|Alola'],
  'Diglett|Alola':['Dugtrio|Alola'],
  'Grimer|Alola':['Muk|Alola'],
  // Galarian lines
  'Meowth|Galar':['Perrserker'],
  'Ponyta|Galar':['Rapidash|Galar'],
  'Slowpoke|Galar':['Slowbro|Galar','Slowking|Galar'],
  'Farfetch\'d|Galar':['Sirfetch\'d'],
  'Zigzagoon|Galar':['Linoone|Galar','Obstagoon'],
  'Linoone|Galar':['Obstagoon'],
  'Yamask|Galar':['Runerigus'],
  'Corsola|Galar':['Cursola'],
  'Darumaka|Galar':['Darmanitan|Galar'],
  // Paldean lines
  'Wooper|Paldea':['Clodsire'],
};

// ═══════════════════════════════════════════════
// COLLECTION COMPLETION CONFIG
// Species where you want to collect all forms/patterns
// target: how many to keep (one per pattern/trim + spares)
// See SPECIES_FORMS and FORM_DROPDOWNS above, and getMissingForms, for the dex "missing forms"
// view — COLLECTION_SETS[x].forms duplicates FORM_DROPDOWNS[x] by hand (minus 'Unknown'); kept
// that way deliberately (see drift-guard tests in dex_forms.test.js), not restructured here.
// ═══════════════════════════════════════════════
const COLLECTION_SETS = {
  'Vivillon':   { forms: ['Archipelago','Continental','Elegant','Fancy','Garden','High Plains',
                          'Icy Snow','Jungle','Marine','Meadow','Modern','Monsoon','Ocean',
                          'Polar','River','Sandstorm','Savanna','Sun','Tundra','Poké Ball'],
                  target: 20, label: 'Vivillon patterns' },
  'Scatterbug': { forms: ['Archipelago','Continental','Elegant','Fancy','Garden','High Plains',
                          'Icy Snow','Jungle','Marine','Meadow','Modern','Monsoon','Ocean',
                          'Polar','River','Sandstorm','Savanna','Sun','Tundra','Poké Ball'],
                  target: 20, label: 'Scatterbug patterns' },
  'Furfrou':    { forms: ['Natural','Heart','Star','Diamond','Debutante','Matron',
                          'Dandy','La Reine','Kabuki','Pharaoh'],
                  target: 10, label: 'Furfrou trims' },
  'Flabébé':    { forms: ['Red','Yellow','Orange','Blue','White'], target: 5, label: 'Flabébé colours' },
  'Floette':    { forms: ['Red','Yellow','Orange','Blue','White'], target: 5, label: 'Floette colours' },
  'Florges':    { forms: ['Red','Yellow','Orange','Blue','White'], target: 5, label: 'Florges colours' },
  'Deerling':   { forms: ['Spring','Summer','Autumn','Winter'], target: 4, label: 'Deerling seasons' },
  'Sawsbuck':   { forms: ['Spring','Summer','Autumn','Winter'], target: 4, label: 'Sawsbuck seasons' },
  'Squawkabilly':{ forms: ['Green Plumage','Blue Plumage','Yellow Plumage','White Plumage'], target: 4, label: 'Squawkabilly plumage' },
  // #170 — 26 letters + '!' + '?': best IV% of each tagged letter kept (UnownⓇ{IV%}); untagged
  // Unown go to review until their letter is set (isUntaggedCollectionSpecies).
  'Unown':      { forms: ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y','Z','!','?'],
                  target: 28, label: 'Unown letters' },
  // #194 — best IV% of each drive kept; 'None' (no drive) is a real slot here. Untagged Genesect go
  // to review until the drive is set. keepMaster: Genesect is a real Master League / raid Pokémon,
  // so unlike the cosmetic sets its IV-based Master slot is NOT stripped (the overall best keeps
  // GenesectⓂ{IV%}); the best of each other drive is a GenesectⓇ{IV%} collection keeper.
  'Genesect':   { forms: ['None','Burn','Chill','Douse','Shock'], target: 5, label: 'Genesect drives', keepMaster: true },
};
