// ═══════════════════════════════════════════════
// PokéVault — Rendering Helpers
// HTML generation for table cells, badges, rows
// Depends on: config.js, analyse.js
// ═══════════════════════════════════════════════
'use strict';

// ═══════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════
let allPokemon=[], families=[], filteredFamilies=[];
let mergeCandidateKeys=new Set();
let decFilter='all', leagueFilters=new Set(), searchTerm='', page=1, sortMode='star', countThreshold=100;
let hundoMode=0; // 0=off, 1=all hundos, 2=star hundos (green/cyan only)
let practicalMode=false;     // Option B: hide expensive slot winners from main view
let cullPracticalMode=false; // same for Cull modal
const PER_PAGE=40;
const familySortState={};
// #88: persists the active form filter across full page re-renders (family sort mode changes
// rebuild the entire card, losing the <select> value). Key = famKey, value = active form ('') = all.
const formFilterActiveByKey={};

// ═══════════════════════════════════════════════
// RENDER HELPERS
// ═══════════════════════════════════════════════
const esc = s => String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

// ═══════════════════════════════════════════════
// BULK GO SEARCH (Feature Batch June 2026 — F1 🔍⭐ keepers, F2 🔍🔀 merge)
// Build a GO-compatible `species&cpNNN,species&cpNNN` string for a set of members.
// ═══════════════════════════════════════════════

// GO search matches on a substring of the dex name. Spaces and most punctuation
// break a comma-joined CP search, so reduce the species name to a safe token.
// Hyphens are kept — GO accepts them (Ho-Oh → "ho-oh"). Spaces, dots, colons and
// apostrophes are dropped ("Tapu Koko"→"tapukoko", "Mr. Mime"→"mrmime",
// "Type: Null"→"typenull", "Farfetch'd"→"farfetchd"); é is folded to e (Flabébé).
// #175: this is the ONLY way a species name gets into a GO search string — every builder
// (row 🔍, 🔍 Me, 🔍 + Fam, bulk, cull, merge, Collection Tracker copy) goes through it, so
// a token that GO doesn't accept is a one-line fix here. Curly apostrophes (Sirfetch’d) are
// dropped like straight ones, and a 'Name|Form' evo target keeps only the species name.
function goSpeciesToken(name){
  return String(name||'').split('|')[0].toLowerCase()
    .replace(/[.\s:'\u2018\u2019\u201B\u02BC\u0060\u00B4]/g,'')
    .replace(/é/g,'e');
}

// Join members into `token&cpNNN&atkX&defY&staZ,...`, de-duping identical
// name+cp+IV combos. IVs are included (not just CP) so two same-species,
// same-CP Pokémon with different IVs don't collide into one GO search hit —
// without them, bulk-deleting from a search result risks taking the wrong one.
function buildBulkCpSearch(members){
  const seen=new Set();
  const parts=[];
  (members||[]).forEach(p=>{
    const token=goSpeciesToken(p.name)+'&cp'+(p.cp||0)
      +'&atk'+(p.atkIV??0)+'&def'+(p.defIV??0)+'&sta'+(p.staIV??0);
    if(seen.has(token)) return;
    seen.add(token);
    parts.push(token);
  });
  return parts.join(',');
}

// F1: gold + green stars = keep members with suggestStar (gold = also isFavorite,
// green = not yet favorited). Both are suggestStar===true. Red stars
// (isFavorite && !suggestStar) are intentionally excluded — they are not keepers.
function familyStarKeepers(members){
  return (members||[]).filter(p=>p.decision==='keep' && p.suggestStar);
}

// F2: merge-scan candidates — reuse the module-level mergeCandidateKeys Set (🔀 icon).
function familyMergeCandidates(members){
  return (members||[]).filter(p=>mergeCandidateKeys.has(p.stableKey));
}

// #107 (v2): red-starred members — currently starred but shouldn't be (cull candidates).
function familyRedStars(members){
  return (members||[]).filter(p=>p.starType==='red');
}

function lrHTML(pct,num,dust,isLucky){
  if(!pct) return '<span class="lr-low">—</span>';
  const cls=pct>=90?'lr-90':pct>=70?'lr-70':'lr-low';
  let dustStr='';
  if(dust&&dust>0){
    const eff=isLucky?Math.round(dust/2):dust;
    const dc=eff>=200000?'var(--red)':eff>=150000?'var(--gold)':'var(--muted)';
    const dk=eff>=1000?(eff/1000).toFixed(0)+'k':String(eff);
    const ds=eff>=200000?'$$$':eff>=150000?'$$':eff>=100000?'$':'';
    dustStr=`<span style="color:${dc};font-size:9px;display:block">${dk}${ds}</span>`;
  }
  return `<span class="lrank"><span class="${cls}">${pct.toFixed(1)}%</span>${num?`<span class="lr-num">#${num}</span>`:''  }${dustStr}</span>`;
}

function dustHTML(dust,iv){
  if(!dust) return '<span style="color:var(--dim)">—</span>';
  const thr=iv>=99?RULES.dustWarnPerfect:RULES.dustWarnNormal;
  const cls=dust<=thr?'dust-ok':dust<=thr*1.5?'dust-warn':'dust-over';
  const d=dust>=RULES.dustTier3?'$$$':dust>=RULES.dustTier2?'$$':dust>=RULES.dustTier1?'$':'';
  return `<span class="${cls}">${(dust/1000).toFixed(0)}k${d}</span>`;
}

function moveHTML(p){
  if(!p.quickMove&&!p.chargeMove1) return '<span class="move-unknown">Not scanned</span>';
  const f=p.quickMove||'—',c1=p.chargeMove1||'—',c2=p.chargeMove2||'';
  const fc=p.bestFast?(f===p.bestFast?'move-good':'move-bad'):'';
  const c1c=p.bestC1?((c1===p.bestC1||c1===p.bestC2)?'move-good':'move-bad'):'';
  const c2c=p.bestC2?((c2===p.bestC2||c2===p.bestC1)?'move-good':'move-bad'):'';
  let h=`<div class="${fc}">${esc(f)}</div><div class="${c1c}">${esc(c1)}</div>`;
  if(c2) h+=`<div class="${c2c}">${esc(c2)}</div>`;
  (p.moveNotes||[]).forEach(n=>h+=`<div class="move-tm">⚡ ${esc(n)}</div>`);
  return h;
}

// #65 — per-family form filter dropdown. Rendered in the family header, but only for species
// that have a FORM_DROPDOWNS entry (Pikachu/Furfrou/Squawkabilly/…). Options are 'All forms' plus
// each real form (the 'Unknown' override sentinel is excluded). The actual show/hide runs
// client-side in filterFamilyByForm() (app.js) against each row's data-form attribute — no
// re-analysis. Returns '' for species without a dropdown so the header is unchanged.
// #185: options are the union of FORM_DROPDOWNS for every species in the family (speciesNames =
// the members' names), not just the primary's: the primary's own list first in its order, then
// the other species' forms alphabetically. 'Unknown' is never an option; no duplicates. Without
// speciesNames it falls back to the primary alone (old behaviour).
function familyFormFilterOptions(primaryName, speciesNames){
  if (typeof FORM_DROPDOWNS === 'undefined') return [];
  const keep = f => f && f !== 'Unknown';
  const primary = (FORM_DROPDOWNS[primaryName] || []).filter(keep);
  const seen = new Set(primary);
  const extra = [];
  [...new Set(speciesNames || [])].forEach(n => {
    (FORM_DROPDOWNS[n] || []).filter(keep).forEach(f => { if (!seen.has(f)) { seen.add(f); extra.push(f); } });
  });
  extra.sort((a, b) => a.localeCompare(b));
  return [...new Set(primary)].concat(extra);
}

function formFilterSelect(primaryName, key, speciesNames){
  const forms = familyFormFilterOptions(primaryName, speciesNames);
  if (!forms.length) return '';
  const active = (typeof formFilterActiveByKey !== 'undefined') ? (formFilterActiveByKey[key] || '') : '';
  const opts = [`<option value="__all__"${!active ? ' selected' : ''}>All forms</option>`].concat(
    forms.map(f =>
      `<option value="${esc(f)}"${active === f ? ' selected' : ''}>${esc(f)}</option>`)
  ).join('');
  // #109: key can contain an apostrophe (e.g. Oricorio's "Pa'u" form) — esc() doesn't escape
  // quotes, so escape separately for this single-quoted JS string literal argument.
  const keyEsc = esc(key).replace(/'/g,"\\'");
  return `<select class="fam-form-filter" title="Filter this family by form" aria-label="Filter ${esc(primaryName)} by form"`
    + ` onclick="event.stopPropagation()" onchange="event.stopPropagation();filterFamilyByForm('${keyEsc}',this.value)">${opts}</select>`
    + `<span class="fam-form-count" aria-live="polite"></span>`;
}

function slotBadges(p){
  const slots = p.slots || [];
  const m={L:['sl-L','Little'],G:['sl-G','Great'],U:['sl-U','Ultra'],M:['sl-M','Master'],
    L_affordable:['sl-L','Little (affordable)'],G_affordable:['sl-G','Great (affordable)'],
    U_affordable:['sl-U','Ultra (affordable)'],M_affordable:['sl-M','Master (affordable)'],
    shiny:['sl-shiny','Best Shiny'],shiny_lower:['sl-shiny','Shiny'],
    shadow:['sl-shadow','Best Shadow'],purified:['sl-purified','Best Purified'],
    lucky:['sl-lucky','Lucky'],nundo:['sl-nundo','Nundo'],
    collection_keep:['sl-lucky','Collection']};
  let html = slots.map(s=>`<span class="slot ${(m[s]||['sl-G',s])[0]}">${(m[s]||['',s])[1]}</span>`).join('');
  if (p.overBudget100) html += '<span class="slot" style="background:rgba(248,81,73,.15);color:var(--red)">$$$⚠</span>';
  return html;
}

function decBadge(d){
  const m={keep:'dec-keep',trade:'dec-trade',review:'dec-review',protected:'dec-protected'};
  const l={keep:'✓ Keep',trade:'↗ Trade',review:'⚠ Review',protected:'🛡 Protected'};
  return `<span class="dec ${m[d]||'dec-review'}">${l[d]||d}</span>`;
}

function starCell(p){
  const type=p.pokeType||'';
  const tc={Legendary:'st-legendary',Mythical:'st-mythical','Ultra Beast':'st-ub',Mega:'st-mega'}[type]||'';
  const st=p.isMlPlaceholder ? 'grey' : (p.starType||'none');
  let si;
  if(st==='gold') si='<span class="star-yellow" title="Starred correctly ✓">★</span>';
  else if(st==='green') si='<span class="star-green" title="Should be starred — action needed">★</span>';
  else if(st==='blue') si='<span class="star-blue" title="Recommended but costly — over affordable threshold">★</span>';
  else if(st==='cyan') si='<span class="star-cyan" title="Equivalent to your starred pick — check before acting">★</span>';
  else if(st==='shiny') si='<span class="star-shiny" title="Shiny — always keep">✨</span>';
  else if(st==='swirl') si='<span class="star-swirl" title="Unknown evo path — high PvP rank, consider evolving">🌀</span>';
  else if(st==='formset') si='<span class="star-formset" title="Form not set — record the Wormadam cloak in the override panel before evolving">📝</span>';
  else if(st==='grey') si='<span class="star-grey" title="ML placeholder — review before acting">★</span>';
  else if(st==='red') si='<span class="star-red" title="Currently starred — may not be needed">★</span>';
  else if(st==='visibility') si='<span class="star-visibility" title="Notable — tradeable but worth reviewing">★</span>';
  else si='<span class="star-none">·</span>';
  return `<div class="star-cell">
    <div class="star-icon">${si}</div>
    ${p.isHundo&&p.level?`<div style="font-size:9px;color:var(--gold);margin-top:2px">${p.dustToL40===0?'L40 done':'to L40: '+formatDust(p.dustToL40)}</div>`:''}
    ${type?`<div class="star-type ${tc}">${type}</div>`:''}
  </div>`;
}

function variantTags(p){
  let t='';
  if(p.isShiny) t+='<span class="vtag vt-shiny">✨ Shiny</span>';
  if(p.isLucky) t+='<span class="vtag vt-lucky">★ Lucky</span>';
  if(p.isShadow) t+='<span class="vtag vt-shadow">Shadow</span>';
  if(p.isPurified) t+='<span class="vtag vt-purified">Purified</span>';
  if(p.isCostumed) t+='<span class="vtag" style="background:rgba(255,166,87,.2);color:var(--master)">🎭 Costume</span>';
  if(p.isDynamax) t+='<span class="vtag" style="background:rgba(88,166,255,.2);color:var(--great)">Dmax</span>';
  if(p.isGigantamax) t+='<span class="vtag" style="background:rgba(168,85,247,.2);color:var(--ultra)">Gmax</span>';
  if(p.vivillonPattern) t+='<span class="vtag vt-form" style="background:rgba(255,166,87,.2);color:var(--master)">'+esc(p.vivillonPattern)+'</span>';
  if(p.manualDecision) t+='<span class="vtag" style="background:rgba(255,215,0,.15);color:var(--gold)">Manual</span>';
  if(p.isFavorite) t+='<span class="vt-fav">★</span>';
  return t;
}

// ═══════════════════════════════════════════════
// BUILD ROW (top-level so sortFamilyBy can use it)
// ═══════════════════════════════════════════════
function buildRow(p){
  if(p.hidden) return `<tr class="row-hidden" data-idx="${p.idx}"></tr>`;
  const iv=Math.round(p.ivAvg||0);
  const ivc=iv>=90?'var(--green)':iv>=70?'var(--cyan)':'var(--muted)';

  // Alt nicks for dual-league candidates
  const altNicks=(()=>{
    const alts=[];
    const mainEvo=p.targetEvo||p.evolvedNameG||'';
    if(p.evolvedNameG&&p.evolvedNameG!==p.name&&p.evolvedNameG!==mainEvo&&p.rankPctG>=90){
      const an=buildNickname(p,'G');
      if(an&&an!==p.nickname) alts.push({nick:an,col:'var(--great)',label:'G'});
    }
    if(p.evolvedNameU&&p.evolvedNameU!==p.name&&p.evolvedNameU!==mainEvo&&p.rankPctU>=90){
      const an=buildNickname(p,'U');
      if(an&&an!==p.nickname) alts.push({nick:an,col:'var(--ultra)',label:'U'});
    }
    return alts.map(a=>`<span style="display:block;font-size:9px;font-family:monospace;color:${a.col};opacity:0.8;cursor:pointer;white-space:nowrap"
      data-nick="${a.nick.replace(/"/g,'&quot;')}"
      onclick="event.stopPropagation();event.preventDefault();navigator.clipboard.writeText(this.dataset.nick).then(()=>{this.style.opacity='1';setTimeout(()=>this.style.opacity='0.8',800)}).catch(()=>{const t=document.createElement('textarea');t.value=this.dataset.nick;document.body.appendChild(t);t.select();document.execCommand('copy');document.body.removeChild(t);this.style.opacity='1';setTimeout(()=>this.style.opacity='0.8',800)})"
      title="Alt: ${a.label} League — click to copy">${esc(a.nick)}</span>`).join('');
  })();

  // Per-league evo indicators
  const evoIndicators=(()=>{
    if(p.targetEvo) return `<div class="target-evo">${p.evoIndicator||''}${esc(p.targetEvo)}</div>`;
    const seen=new Set();
    const parts=[];
    [[p.evolvedNameG,'var(--great)','G'],[p.evolvedNameU,'var(--ultra)','U'],[p.evolvedNameL,'var(--little)','L']].forEach(([evo,col,lg])=>{
      if(evo&&evo!==p.name&&!seen.has(evo)){
        seen.add(evo);
        parts.push(`<span style="color:${col};font-size:9px;opacity:0.6">${lg}→${esc(evo)}</span>`);
      }
    });
    return parts.length?`<div class="target-evo" style="font-style:italic">${parts.join(' ')}</div>`:'';
  })();

  const genderStr=p.gender==='♂'?' <span style="color:#6fa8dc;font-size:10px">♂</span>':p.gender==='♀'?' <span style="color:#ea9999;font-size:10px">♀</span>':'';
  const rowSearchEsc=(goSpeciesToken(p.name)+'&cp'+(p.cp||0)).replace(/&/g,'&amp;').replace(/"/g,'&quot;');
  // #107: red-starred / trade-decision rows get a clipboard icon that copies a Pokégenie
  // search string (CP + raw IVs) — the fastest way to find that exact individual to delete.
  const isCullCandidate=(p.starType==='red'||p.decision==='trade');
  const pokegenieSearchEsc=isCullCandidate
    ? `${p.cp||0} ${p.atkIV}/${p.defIV}/${p.staIV}`.replace(/&/g,'&amp;').replace(/"/g,'&quot;')
    : '';
  const evoSearchTag=p._evoSearchTag||'';
  const isMergeCandidate=mergeCandidateKeys.has(p.stableKey);

  return `<tr class="row-${p.decision}${p.isHundo?' row-hundo':''}${isMergeCandidate?' row-merge-candidate':''}" data-idx="${p.idx}" data-form="${esc((p.specialForm||p.vivillonPattern||'').trim())}">
    <td style="min-width:44px;white-space:nowrap">${starCell(p)}<button class="edit-btn" onclick="toggleOverride('${p.stableKey}')" title="Overrides">✎</button></td>
    <td class="poke-name-cell">
      <div class="poke-variants">${variantTags(p)}</div>
      <div class="poke-name">${esc(p.name)}${p.form?` <span class="poke-form">(${esc(p.form)})</span>`:''}${genderStr}${p.genderUnknownLocked?' <span title="Gender unknown — evo slot may be incorrect; rescan or set gender manually" style="color:var(--yellow);font-size:11px">⚠</span>':''}<button class="row-search-btn" data-search="${rowSearchEsc}" onclick="event.stopPropagation();copyGoSearch(this.dataset.search,this)" title="Copy GO/Pokégenie search for this Pokémon">🔍</button>${isCullCandidate?`<button class="row-search-btn" data-search="${pokegenieSearchEsc}" onclick="event.stopPropagation();copyGoSearch(this.dataset.search,this)" title="Copy Pokégenie search (CP + IVs) to find this individual">📋</button>`:''}${isMergeCandidate?`<button class="merge-icon-btn" onclick="event.stopPropagation();openMergeModal('${p.stableKey}')" title="Merge candidate — tap to review">🔀</button>`:''}</div>
      ${evoIndicators}
    </td>
    <td style="font-size:11px;color:var(--muted)">${p.cp||'--'}</td>
    <td class="${p.suggestStar?'nick-starred':'nick-suggested'}${p.nickOverridden?' nick-overridden':''}"
        data-nick="${esc(p.nickname)}" data-key="${esc(p.stableKey)}">
      <span class="main-nick" style="cursor:pointer" onclick="event.stopPropagation();copyNick(this,this.closest('td').dataset.nick)" title="Click to copy nickname">${esc(p.nickname)}</span>${p.nickOverridden?'<span class="nick-ovr-badge" title="Custom nick — your override">✏</span>':''}<button class="nick-edit-btn" onclick="event.stopPropagation();beginNickEdit(this.closest('td').dataset.key,this.closest('td'))" title="Edit nick">✎</button>${p.nickOverridden?`<button class="nick-reset-btn" onclick="event.stopPropagation();resetNick(this.closest('td').dataset.key)" title="Reset to suggested nick">↺</button>`:''}${altNicks}
      ${evoSearchTag?`<div style="margin-top:2px">${evoSearchTag}</div>`:''}
    </td>
    <td>
      <div class="iv-bar"><div class="iv-fill" style="width:${Math.max(2,iv*0.45)}px;background:${ivc}"></div><span class="iv-num" style="color:${ivc}">${iv}%</span></div>
      <div class="iv-ivs">${p.atkIV}/${p.defIV}/${p.staIV}</div>
    </td>
    <td>${lrHTML(p.rankPctL||null,p.rankNumL,p.dustL,p.isLucky)}</td>
    <td>${lrHTML(p.rankPctG||null,p.rankNumG,p.dustG,p.isLucky)}</td>
    <td>${lrHTML(p.rankPctU||null,p.rankNumU,p.dustU,p.isLucky)}</td>
    <td><span style="color:${iv>=90?'var(--green)':iv>=70?'var(--cyan)':'var(--muted)'};font-size:11px">${Math.round(p.rankPctM||0)}%</span></td>
    <td class="col-moves" data-moves-species="${esc(p.name)}" data-moves-idx="${p.idx}">${moveHTML(p)}</td>
    <td><button class="hide-btn" onclick="hideRow('${p.idx}')" title="Hide">&#10005;</button></td>
    <tr class="override-row" id="ov-${p.stableKey}" style="display:none">
      <td colspan="12" style="padding:8px 12px;background:var(--surf2)">
        <div class="override-panel" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:12px">
          <label style="display:flex;align-items:center;gap:4px"><input type="checkbox" onchange="setOverride('${p.stableKey}','is_shiny',this.checked)" ${p.isShiny?'checked':''}> ✨ Shiny</label>
          <label style="display:flex;align-items:center;gap:4px"><input type="checkbox" onchange="setOverride('${p.stableKey}','is_dynamax',this.checked)" ${p.isDynamax?'checked':''}> Dynamax</label>
          <label style="display:flex;align-items:center;gap:4px"><input type="checkbox" onchange="setOverride('${p.stableKey}','is_gigantamax',this.checked)" ${p.isGigantamax?'checked':''}> Gigantamax</label>
          <label style="display:flex;align-items:center;gap:4px"><input type="checkbox" onchange="setOverride('${p.stableKey}','is_costumed',this.checked)" ${p.isCostumed?'checked':''}> 🎭 Costumed</label>
          <label style="display:flex;align-items:center;gap:4px">Form:
            ${(typeof FORM_DROPDOWNS!=='undefined' && FORM_DROPDOWNS[p.name])
              ? `<select style="background:var(--surf);border:1px solid var(--border);border-radius:4px;padding:2px 6px;color:var(--text);font-size:11px" onchange="setOverride('${p.stableKey}','special_form',this.value)">${FORM_DROPDOWNS[p.name].map(f=>`<option value="${esc(f)}" ${(p.specialForm===f||p.vivillonPattern===f)?'selected':''}>${esc(f)}</option>`).join('')}</select>`
              : `<input type="text" value="${esc(p.vivillonPattern||p.specialForm||'')}" placeholder="e.g. Polar" style="width:80px;background:var(--surf);border:1px solid var(--border);border-radius:4px;padding:2px 6px;color:var(--text);font-size:11px" onchange="setOverride('${p.stableKey}','special_form',this.value)">`}
          </label>
          <label style="display:flex;align-items:center;gap:4px">Override:
            <select onchange="setOverride('${p.stableKey}','manual_decision',this.value)" style="background:var(--surf);border:1px solid var(--border);border-radius:4px;padding:2px 6px;color:var(--text);font-size:11px">
              <option value="" ${!p.manualDecision?'selected':''}>Auto</option>
              <option value="keep" ${p.manualDecision==='keep'?'selected':''}>Keep</option>
              <option value="trade" ${p.manualDecision==='trade'?'selected':''}>Trade</option>
              <option value="review" ${p.manualDecision==='review'?'selected':''}>Review</option>
            </select>
          </label>
          <label style="display:flex;align-items:center;gap:4px">Notes:
            <input type="text" value="${esc(p.notes)}" placeholder="Optional notes" style="width:140px;background:var(--surf);border:1px solid var(--border);border-radius:4px;padding:2px 6px;color:var(--text);font-size:11px" onchange="setOverride('${p.stableKey}','notes',this.value)">
          </label>
          <button class="btn" style="padding:2px 8px;font-size:10px" onclick="clearOverride('${p.stableKey}')">Clear overrides</button>
        </div>
      </td>
    </tr>
  </tr>`;
}