// Deal Hawk v4 — evidence-backed deal signals, Markup Buster, Top Picks curation,
// multi-store/budget/Cyber Monday filters, and HTML view builders. Every dynamic string is HTML-escaped.

export const escape = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const usd = (n) => {
  const r = Math.round(Number(n) * 100) / 100;
  return Number.isInteger(r)
    ? `$${r.toLocaleString('en-US')}`
    : `$${r.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const percentOff = (d) => Math.round((1 - d.price / d.was) * 100);
export const dollarsSaved = (d) => Math.round((d.was - d.price) * 100) / 100;

export const formatChecked = (iso, short = false) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(short ? {} : { year: 'numeric' }),
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }) + ' UTC';

export const latestChecked = (all) =>
  all.reduce((best, d) => (d.checked > best ? d.checked : best), all[0]?.checked || '');

export const BUDGET_TIERS = [
  { key: 'under-50', label: 'Under $50' },
  { key: '50-200', label: '$50–200' },
  { key: '200-plus', label: '$200+' },
];

export function budgetOf(d) {
  const p = Number(d?.price);
  if (!Number.isFinite(p)) return '200-plus';
  if (p < 50) return 'under-50';
  if (p <= 200) return '50-200';
  return '200-plus';
}

export function crossStoreMatches(all, d) {
  const key = String(d?.title || '').trim().toLowerCase();
  if (!key) return [];
  return (all || []).filter((x) => x.id !== d.id && String(x.title || '').trim().toLowerCase() === key);
}

// Cross-store and MSRP verification to distinguish genuine markdowns from inflated list prices.
export function markupCheck(d, all) {
  const peers = crossStoreMatches(all, d);
  const group = [d, ...peers];

  if (peers.length > 0) {
    const minPrice = Math.min(...group.map((x) => x.price));
    const minWasItem = group.reduce((best, x) => (x.was < best.was ? x : best), group[0]);
    const minWas = minWasItem.was;
    const wasGap = Math.round((d.was - minWas) * 100) / 100;
    const wasRatio = minWas > 0 ? d.was / minWas : 1;
    const lowestGroup = group.filter((x) => x.price === minPrice);
    const isLowestStore = d.price === minPrice;
    const isStrictLowest = isLowestStore && lowestGroup.length === 1;
    const nextPeerPrice = Math.min(...peers.map((x) => x.price));
    const leadGap = Math.round((nextPeerPrice - d.price) * 100) / 100;
    const realPct = Math.max(0, Math.round((1 - d.price / minWas) * 100));

    const inflatedMatch = peers.find((p) => minWas > 0 && p.was / minWas >= 1.12 && p.price > minPrice);
    const inflatedPeer = inflatedMatch
      ? {
          store: inflatedMatch.store,
          was: inflatedMatch.was,
          wasGap: Math.round((inflatedMatch.was - minWas) * 100) / 100,
        }
      : null;

    if (wasRatio >= 1.12 && !isLowestStore) {
      return {
        status: 'inflated',
        badge: `Markup alert: Was +${usd(wasGap)} vs ${minWasItem.store}`,
        detail: `Usual price ${usd(d.was)} sits ${usd(wasGap)} above ${minWasItem.store} (${usd(minWas)}); effective cut against the lowest store list price is ${realPct}%.`,
        peerCount: peers.length,
        isLowestStore,
        isStrictLowest,
        leadGap,
        minWas,
        wasGap,
        realPct,
        refStore: minWasItem.store,
        inflatedPeer: null,
      };
    }

    if (wasRatio > 1.03) {
      return {
        status: 'higher-was',
        badge: `Was ${usd(d.was)} vs ${minWasItem.store} ${usd(minWas)}`,
        detail: `List price is ${usd(wasGap)} above ${minWasItem.store} (${usd(minWas)}); compare final sale prices across all ${group.length} stores.`,
        peerCount: peers.length,
        isLowestStore,
        isStrictLowest,
        leadGap,
        minWas,
        wasGap,
        realPct,
        refStore: minWasItem.store,
        inflatedPeer,
      };
    }

    const storePos = isStrictLowest
      ? `Lowest of ${group.length} stores`
      : isLowestStore
        ? `Tied lowest (${lowestGroup.length} of ${group.length} stores)`
        : `+${usd(Math.round((d.price - minPrice) * 100) / 100)} vs best store`;
    const peerList = peers.map((p) => `${p.store} (${usd(p.was)})`).join(', ');
    const allMatchWas = peers.every((p) => Math.abs(p.was - d.was) <= 1);
    const detail = inflatedPeer
      ? `Usual price ${usd(d.was)} is verified non-inflated; ${inflatedPeer.store} lists ${usd(inflatedPeer.was)} (+${usd(inflatedPeer.wasGap)} markup alert — rated FAIR).`
      : allMatchWas
        ? `Usual price ${usd(d.was)} matches ${peerList} — verified non-inflated list price.`
        : `Usual price ${usd(d.was)} is at or below all peers (${peerList}) — verified non-inflated list price.`;

    return {
      status: 'verified',
      badge: `${storePos} · Was verified`,
      detail,
      peerCount: peers.length,
      isLowestStore,
      isStrictLowest,
      leadGap,
      minWas,
      wasGap,
      realPct,
      refStore: minWasItem.store,
      inflatedPeer,
    };
  }

  if (d.msrpRef) {
    return {
      status: 'msrp',
      badge: `Was ${usd(d.was)} · MSRP verified`,
      detail: `Usual price ${usd(d.was)} cross-checked: ${d.msrpRef}.`,
      peerCount: 0,
      isLowestStore: false,
      isStrictLowest: false,
      leadGap: 0,
      minWas: d.was,
      wasGap: 0,
      realPct: percentOff(d),
      refStore: '',
      inflatedPeer: null,
    };
  }

  return {
    status: 'unchecked',
    badge: `Single-store list (${usd(d.was)})`,
    detail: `No second-store listing in catalog; usual price ${usd(d.was)} comes from ${d.source}.`,
    peerCount: 0,
    isLowestStore: false,
    isStrictLowest: false,
    leadGap: 0,
    minWas: d.was,
    wasGap: 0,
    realPct: percentOff(d),
    refStore: '',
    inflatedPeer: null,
  };
}

// Four-tier evidence-backed signal. NEW LOW requires explicit source proof, a strict cross-store lead,
// or a 60%+ documented record cut — and is blocked if a peer store is cheaper or the list price is inflated.
export function evidenceSignal(d, all) {
  const markup = markupCheck(d, all);
  const pct = percentOff(d);
  const saved = dollarsSaved(d);
  const peers = crossStoreMatches(all, d);
  const groupCount = peers.length + 1;

  const lowProof = typeof d.lowProof === 'string' ? d.lowProof.trim() : '';
  const recordNote = typeof d.recordNote === 'string' ? d.recordNote.trim() : '';

  const minPeerPrice = peers.length ? Math.min(...peers.map((p) => p.price)) : Infinity;
  const beatenByPeer = peers.length > 0 && d.price > minPeerPrice;
  const leadGap = peers.length ? Math.round((minPeerPrice - d.price) * 100) / 100 : 0;
  const isStrictLowest = peers.length > 0 && peers.every((p) => d.price < p.price);
  const gapQualifies = leadGap >= 1 || (peers.length >= 2 && leadGap >= 0.5);

  const sourceLow = lowProof !== '' && !beatenByPeer && (pct >= 35 || (pct >= 25 && isStrictLowest));
  const crossStoreLow = isStrictLowest && pct >= 25 && gapQualifies;
  const recordLow = pct >= 60 && recordNote !== '' && !beatenByPeer;
  const inflated = markup.status === 'inflated';

  if (inflated) {
    return {
      code: 'fair',
      label: 'FAIR',
      why: `Flagged by Markup Buster: usual price ${usd(d.was)} exceeds ${markup.refStore} (${usd(markup.minWas)}) by ${usd(markup.wasGap)} — effective discount against the lowest list price is ${markup.realPct}%.`,
      proof: markup.badge,
    };
  }

  if (sourceLow || crossStoreLow || recordLow) {
    if (sourceLow) {
      return {
        code: 'new-low',
        label: 'NEW LOW',
        why: `${pct}% off (${usd(saved)} saved) — ${lowProof}.`,
        proof: lowProof,
      };
    }
    if (crossStoreLow) {
      return {
        code: 'new-low',
        label: 'NEW LOW',
        why: `${pct}% off (${usd(saved)} saved) — strictly the cheapest across ${groupCount} stores, ${usd(leadGap)} under the next store.`,
        proof: `Lowest of ${groupCount} stores (−${usd(leadGap)} vs next)`,
      };
    }
    return {
      code: 'new-low',
      label: 'NEW LOW',
      why: `${pct}% off (${usd(saved)} saved) — ${recordNote}.`,
      proof: recordNote,
    };
  }

  if (pct >= 35 || (pct >= 25 && saved >= 150)) {
    if (beatenByPeer) {
      const gap = usd(Math.round((d.price - minPeerPrice) * 100) / 100);
      return {
        code: 'strong',
        label: 'STRONG',
        why: `${pct}% off (${usd(saved)} saved) — strong discount, rated STRONG because another tracked store is ${gap} cheaper.`,
        proof: markup.badge,
      };
    }
    if (pct >= 50) {
      return {
        code: 'strong',
        label: 'STRONG',
        why: `${pct}% off (${usd(saved)} saved) — deep markdown, rated STRONG because no independent record-low citation was verified.`,
        proof: `Deep −${pct}% cut · no record-low source`,
      };
    }
    return {
      code: 'strong',
      label: 'STRONG',
      why: `${pct}% off (${usd(saved)} saved) — substantial discount without an independent record-low citation or strict cross-store lead.`,
      proof: markup.badge,
    };
  }

  if (pct >= 20) {
    const extra = lowProof ? ` (${lowProof}; rated GOOD below the 35% NEW LOW cut)` : '';
    return {
      code: 'good',
      label: 'GOOD',
      why: `${pct}% off (${usd(saved)} saved) — solid 20–34% discount${extra}.`,
      proof: lowProof || markup.badge,
    };
  }

  const fairExtra = lowProof ? ` (${lowProof}; rated FAIR because the cut is under 20%)` : '';
  return {
    code: 'fair',
    label: 'FAIR',
    why: `${pct}% off (${usd(saved)} saved) — modest under-20% discount${fairExtra}.`,
    proof: lowProof || markup.badge,
  };
}

export function topPickScore(d, all) {
  if (!d) return -Infinity;
  const mk = markupCheck(d, all);
  if (mk.status === 'inflated') return -Infinity;
  const sig = evidenceSignal(d, all);
  if (sig.code === 'fair') return -Infinity;

  let score = 0;
  if (sig.code === 'new-low') score += 45;
  else if (sig.code === 'strong') score += 24;
  else if (sig.code === 'good') score += 10;

  if (mk.peerCount > 0) {
    if (mk.isStrictLowest) score += 22;
    else if (mk.isLowestStore) score += 14;
  }

  if (d.topPick === true) score += 25;
  const saved = Math.max(0, dollarsSaved(d));
  score += Math.min(25, Math.round(Math.log10(saved + 1) * 10));
  score += Math.min(20, Math.max(0, percentOff(d)) / 5);
  return score;
}

// Selects top curated deals (1 store per product, cheapest store wins) and ensures
// the 4 above-the-fold hero slots span at least 3 categories and 3 stores.
export function pickTopDeals(all, limit = 12) {
  const list = Array.isArray(all) ? all : [];
  const cap = Math.max(0, Math.floor(Number(limit) || 12));
  if (!cap) return [];

  const scored = list
    .map((deal) => ({ deal, score: topPickScore(deal, list) }))
    .filter((x) => Number.isFinite(x.score))
    .sort((a, b) => b.score - a.score || percentOff(b.deal) - percentOff(a.deal) || dollarsSaved(b.deal) - dollarsSaved(a.deal));

  const bestByTitle = new Map();
  for (const item of scored) {
    const key = String(item.deal.title || '').trim().toLowerCase();
    const prev = bestByTitle.get(key);
    if (!prev || item.deal.price < prev.deal.price) {
      bestByTitle.set(key, item);
    }
  }

  const deduped = [];
  const seenTitles = new Set();
  for (const item of scored) {
    const key = String(item.deal.title || '').trim().toLowerCase();
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    deduped.push(bestByTitle.get(key));
  }

  if (cap <= 4 || deduped.length <= 4) {
    return deduped.slice(0, cap).map((x) => x.deal);
  }

  const hero = [];
  const remaining = [...deduped];
  const heroCats = new Set();
  const heroStores = new Set();

  while (hero.length < 4 && remaining.length > 0) {
    const slotsLeft = 4 - hero.length;
    const needCat = Math.max(0, 3 - heroCats.size);
    const needStore = Math.max(0, 3 - heroStores.size);
    let idx = 0;

    if (needCat >= slotsLeft || needStore >= slotsLeft) {
      const found = remaining.findIndex(({ deal }) => {
        const addsCat = !heroCats.has(deal.category);
        const addsStore = !heroStores.has(deal.store);
        if (needCat >= slotsLeft && needStore >= slotsLeft) return addsCat && addsStore;
        if (needCat >= slotsLeft) return addsCat;
        return addsStore;
      });
      if (found >= 0) idx = found;
    }

    const [chosen] = remaining.splice(idx, 1);
    hero.push(chosen.deal);
    heroCats.add(chosen.deal.category);
    heroStores.add(chosen.deal.store);
  }

  return [...hero, ...remaining.slice(0, Math.max(0, cap - hero.length)).map((x) => x.deal)];
}

const slug = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const byPct = (a, b) => percentOff(b) - percentOff(a) || dollarsSaved(b) - dollarsSaved(a);
const hrefOf = (id) => `#/deal/${encodeURIComponent(id)}`;
const pill = (cls, txt) => `<span class="pill ${cls}">${escape(txt)}</span>`;
const shopLink = (d, txt, cls = '') =>
  `<a class="btn btn-p${cls ? ` ${cls}` : ''}" href="${escape(d.url)}" target="_blank" rel="noopener noreferrer">${escape(txt)} &#8599;</a>`;

export function similarDeals(all, d, limit = 3) {
  const picks = all.filter((x) => x.id !== d.id && x.category === d.category).sort(byPct).slice(0, limit);
  if (picks.length < limit) {
    const used = new Set([d.id, ...picks.map((x) => x.id)]);
    picks.push(...all.filter((x) => !used.has(x.id) && x.store === d.store).sort(byPct).slice(0, limit - picks.length));
  }
  return picks;
}

export function computeStats(all) {
  const deals = Array.isArray(all) ? all : [];
  const stores = new Set();
  const categories = new Set();
  const storesByTitle = new Map();
  let pctSum = 0;
  let maxSave = 0;
  let maxPct = 0;
  let newLows = 0;

  for (const d of deals) {
    stores.add(d.store);
    categories.add(d.category);
    const pct = percentOff(d);
    const saved = dollarsSaved(d);
    pctSum += pct;
    if (pct > maxPct) maxPct = pct;
    if (saved > maxSave) maxSave = saved;
    if (evidenceSignal(d, deals).code === 'new-low') newLows += 1;

    const k = d.title.trim().toLowerCase();
    if (!storesByTitle.has(k)) storesByTitle.set(k, new Set());
    storesByTitle.get(k).add(d.store);
  }

  let crossStoreGroups = 0;
  for (const s of storesByTitle.values()) {
    if (s.size >= 2) crossStoreGroups += 1;
  }

  return {
    total: deals.length,
    stores: stores.size,
    categories: categories.size,
    avgPct: deals.length ? Math.round(pctSum / deals.length) : 0,
    maxSave,
    maxPct,
    newLows,
    crossStoreGroups,
  };
}

export function renderStatsBar(all) {
  const s = computeStats(all);
  const tiles = [
    [String(s.total), 'Direct-Link Deals', ''],
    [String(s.newLows), 'Evidence-Backed New Lows', 'hi-g'],
    [usd(s.maxSave), `Top Saving (up to ${s.maxPct}% off)`, 'hi-y'],
    [String(s.crossStoreGroups), 'Markup-Checked Compares', 'hi-c'],
  ];
  return `<section class="stats">${tiles
    .map(([v, l, c]) => `<div class="stat"><span class="sv${c ? ` ${c}` : ''}">${escape(v)}</span><span class="sl">${escape(l)}</span></div>`)
    .join('')}</section>`;
}

export function renderCyberBadge(d, showEnd = false) {
  if (!d || d.cyberMonday !== true || d.cmVerified !== 'explicit') return '';
  let out = '<span class="pill cm-tag">CYBER MON</span>';
  if (showEnd && /\b(?:Nov 30|30 Nov)\b/i.test(d.cmNote || '')) {
    out += '<span class="pill cm-end">Thru Mon Nov 30</span>';
  }
  return out;
}

export function renderFilters(all, st) {
  const tally = (fn) => {
    const m = new Map();
    for (const d of all) {
      const k = fn(d);
      if (k != null && k !== '') m.set(k, (m.get(k) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };

  const opt = (v, l, sel) => `<option value="${escape(v)}"${sel ? ' selected' : ''}>${escape(l)}</option>`;
  const multiCount = all.filter((d) => crossStoreMatches(all, d).length > 0).length;
  const storeOpts = [
    opt('multi', `Multi-store (${multiCount})`, st.store === 'multi'),
    ...tally((d) => d.store).map(([k, n]) => opt(k, `${k} (${n})`, st.store === k)),
  ].join('');
  const minOpts = [
    [0, 'Any discount'],
    [20, '20%+ off'],
    [30, '30%+ off'],
    [40, '40%+ off'],
    [50, '50%+ off'],
  ]
    .map(([v, l]) => opt(v, l, Number(st.min) === v))
    .join('');
  const sortOpts = [
    ['top', 'Top picks'],
    ['pct', 'Biggest % off'],
    ['save', 'Highest saving ($)'],
    ['price', 'Lowest price'],
    ['discount', 'Biggest discount'],
  ]
    .map(([v, l]) => opt(v, l, st.sort === v))
    .join('');

  const budgets = new Map(tally((d) => budgetOf(d)));
  const cmCount = all.filter((d) => d.cyberMonday === true && d.cmVerified === 'explicit').length;
  const budgetChips = BUDGET_TIERS.map(({ key, label }) => {
    const active = st.budget === key;
    return `<button type="button" class="chip${active ? ' active' : ''}" data-budget="${key}" aria-pressed="${active}">${escape(label)} <span class="cn">${budgets.get(key) || 0}</span></button>`;
  }).join('');

  const catChip = (k, label, count) => {
    const active = st.cat === k;
    return `<button type="button" class="chip${active ? ' active' : ''}" data-cat="${escape(k)}" aria-pressed="${active}">${escape(label)} <span class="cn">${count}</span></button>`;
  };
  const catChips = [
    catChip('', 'All', all.length),
    ...tally((d) => d.category).map(([k, n]) => catChip(k, k, n)),
  ].join('');

  return `<section class="controls">
  <div class="ctl-row">
    <label class="fld"><span class="sr-only">Search</span><input id="f-q" type="search" value="${escape(st.q || '')}" placeholder="Search products, stores, or categories..."></label>
    <label class="fld"><span class="fl">Store</span><select id="f-store"><option value="">All stores</option>${storeOpts}</select></label>
    <label class="fld"><span class="fl">Min off</span><select id="f-min">${minOpts}</select></label>
    <label class="fld"><span class="fl">Sort</span><select id="f-sort">${sortOpts}</select></label>
  </div>
  <div class="chips chips-quick" role="group" aria-label="Cyber Monday and Budget">
    <button type="button" class="chip cm-chip${st.cm ? ' active' : ''}" data-cm="1" aria-pressed="${Boolean(st.cm)}">Cyber Monday <span class="cn">${cmCount}</span></button>
    <span class="chip-sep" aria-hidden="true"></span>
    <span class="fl">Budget:</span>
    ${budgetChips}
  </div>
  <div class="chips chips-cats" role="group" aria-label="Categories">${catChips}</div>
</section>`;
}

export function renderResultBar(shown, total, st = {}) {
  const budgetLabel = BUDGET_TIERS.find((t) => t.key === st.budget)?.label || st.budget;
  const tags = [
    st.q && `Search: &ldquo;${escape(st.q)}&rdquo;`,
    st.cm && 'Cyber Monday',
    st.budget && `Budget: ${escape(budgetLabel)}`,
    st.cat && `Category: ${escape(st.cat)}`,
    st.store && `Store: ${escape(st.store === 'multi' ? 'Multi-store' : st.store)}`,
    st.min > 0 && `Min: ${escape(st.min)}%+ off`,
  ].filter(Boolean);

  const cmNote = st.cm
    ? '<span class="cm-sub">Source-confirmed Cyber Monday / Cyber Week deals, prices re-checked 28 Nov</span>'
    : '';
  const right = tags.length
    ? `<span class="row">${tags.map((t) => `<span class="atag">${t}</span>`).join('')}<button type="button" class="bclear" data-clear="1">Clear filters</button></span>`
    : '<span class="row legend"><i class="dot s-new-low"></i>New Low = verified low <i class="dot s-strong"></i>Strong 35%+ <i class="dot s-good"></i>Good 20&ndash;34% <i class="dot s-fair"></i>Fair &lt;20% / markup</span>';

  return `<div class="res-bar"><div class="res-left">Showing <strong>${shown}</strong> of ${total} deals${cmNote}</div>${right}</div>`;
}

export function compactCardProof(d, sig, markup, peers, hero = false) {
  if (markup.status === 'inflated') {
    return hero
      ? `Markup alert: Was +${usd(markup.wasGap)} vs ${markup.refStore} (${markup.realPct}% real off)`
      : `Markup alert: Was +${usd(markup.wasGap)} vs ${markup.refStore}`;
  }

  let base = String(sig.proof || '');
  base = base
    .replace(/^First time ever below (\$[\d,]+) for a new pair per ([^(]+) \(([^)]+)\)$/i, (_, p, src, dt) => `${src.trim()} ${dt.trim()}: first <${p}`)
    .replace(/^All-time low \((\$[\d,.]+),[^)]+\) per ([^(]+) \(([^)]+)\)$/i, (_, p, src, dt) => `${src.trim()} ${dt.trim()}: ${p} all-time low`)
    .replace(/^Lowest tracked 2026 price \((\$[\d,.]+ off) \$[\d,.]+ MSRP\) per ([^(]+) \(([^)]+)\)$/i, (_, off, src, dt) => `Lowest tracked 2026 (${off} MSRP) · ${src.trim()} (${dt.trim()})`)
    .replace(/^Lowest price ever per ([^+]+)\+ all-time low per ([^(]+) \(([^)]+)\)$/i, (_, a, b, dt) => `${a.trim()} & ${b.trim()} (${dt.trim()}): all-time low`);

  if (peers.length > 0 && markup.status === 'verified') {
    const groupCount = peers.length + 1;
    if (base.startsWith('Lowest of')) {
      const storePart = hero && peers[0]
        ? base.replace(' vs next', ` vs ${peers[0].store}`)
        : base.replace(' vs next', '');
      return `${storePart} · Was verified`;
    }
    if (!base.includes('Was verified') && !base.includes('Lowest of') && !base.includes('Tied lowest')) {
      const pos = markup.isStrictLowest
        ? `Lowest of ${groupCount} stores`
        : markup.isLowestStore
          ? `Tied lowest (${groupCount} stores)`
          : '';
      if (hero) return [base, pos, 'Was verified'].filter(Boolean).join(' · ');
      return pos ? `${base} · ${pos}` : base;
    }
  }

  return base;
}

export function renderDealCard(d, all, hero = false) {
  const sig = evidenceSignal(d, all);
  const markup = markupCheck(d, all);
  const peers = crossStoreMatches(all, d).sort((a, b) => a.price - b.price);
  const href = hrefOf(d.id);

  const more = peers.length > 1 ? ` +${peers.length - 1} more` : '';
  const peer = peers.length
    ? `<a class="peer" href="${href}">&#8644; Compare vs ${escape(peers[0].store)} (${usd(peers[0].price)})${more}</a>`
    : '';

  const pickText = d.topPick && d.pickReason
    ? (hero ? d.pickReason : d.pickReason.split(/\s[·—]\s/)[0])
    : '';
  const pickWhy = pickText ? `<div class="pick-why">&#9733; ${escape(pickText)}</div>` : '';

  const isInflated = markup.status === 'inflated';
  const icon = isInflated ? '&#9888;' : sig.code === 'new-low' || markup.status === 'verified' ? '&#10003;' : '&bull;';
  const evText = compactCardProof(d, sig, markup, peers, hero);
  const evCls = isInflated ? 'ev-line ev-warn' : sig.code === 'new-low' ? 'ev-line ev-low' : 'ev-line';
  const evLine = `<div class="${evCls}">${icon} ${escape(evText)}</div>`;

  const condNote = hero && !peers.length && d.condition
    ? `<div class="cond-line">${escape(d.condition)}</div>`
    : '';

  const sigGroup = isInflated
    ? `<div class="row sig-group"><span class="pill mk-alert-pill">&#9888; MARKUP +${usd(markup.wasGap)}</span>${pill(`sig s-${sig.code} sig-warn`, sig.label)}</div>`
    : pill(`sig s-${sig.code}`, sig.label);

  return `<article class="card${hero ? ' hero-card' : ''}${isInflated ? ' card-warn' : ''}">
  <div class="ctop"><div class="row">${pill(`st st-${slug(d.store)}`, d.store)}${pill('cat', d.category)}${renderCyberBadge(d)}</div>${sigGroup}</div>
  <h2 class="ctitle"><a href="${href}">${escape(d.title)}</a></h2>
  <div class="prow"><span class="pnow">${usd(d.price)}</span><s class="pwas">${usd(d.was)}</s><span class="pct">-${percentOff(d)}%</span><span class="save">Save ${usd(dollarsSaved(d))}</span></div>
  ${pickWhy}
  ${evLine}
  ${peer || condNote}
  <div class="cmeta" title="${escape(d.source)}">${formatChecked(d.checked, true)} &middot; ${escape(d.source)}</div>
  <div class="cact"><a class="btn btn-g" href="${href}">View deal</a>${shopLink(d, `Shop ${d.store}`)}</div>
</article>`;
}

export function renderDealGrid(shown, all) {
  if (!shown.length) {
    return '<div class="empty-state"><h2>No deals match &mdash; clear filters</h2><p>Try widening your search, switching budget or category, or lowering the minimum discount.</p><button type="button" class="btn btn-p" data-clear="1">Clear all filters</button></div>';
  }
  return `<section class="grid">${shown.map((d) => renderDealCard(d, all)).join('')}</section>`;
}

export function renderTopPicks(all, hidden = false) {
  const picks = pickTopDeals(all, 12);
  const heroPicks = picks.slice(0, 4);
  const morePicks = picks.slice(4);
  return `<section class="top-picks${hidden ? ' is-hidden' : ''}"${hidden ? ' hidden' : ''}>
  <div class="tp-hd">
    <div class="row"><h2>&#9733; Top Picks</h2><span class="pill tp-pill">${picks.length} Curated of ${all.length} Deals</span></div>
    <span class="row legend"><i class="dot s-new-low"></i>NEW LOW <i class="dot s-strong"></i>STRONG <i class="dot s-good"></i>GOOD <i class="dot s-fair"></i>FAIR</span>
  </div>
  <div class="hero-grid">${heroPicks.map((d) => renderDealCard(d, all, true)).join('')}</div>
  ${morePicks.length ? `<div class="tp-sub"><h3>More Curated Top Picks (#5&ndash;#${picks.length})</h3></div><div class="grid">${morePicks.map((d) => renderDealCard(d, all, false)).join('')}</div>` : ''}
</section>`;
}

export function renderListView(all, shown, st, picksHidden = false) {
  const allHeading = picksHidden ? '' : `<div class="all-hd"><h2>All ${all.length} Direct-Link Deals</h2></div>`;
  return `${renderStatsBar(all)}${renderFilters(all, st)}${renderTopPicks(all, picksHidden)}<div id="results-region">${allHeading}${renderResultBar(shown.length, all.length, st)}${renderDealGrid(shown, all)}</div>`;
}

export function renderDetailView(d, all) {
  const sig = evidenceSignal(d, all);
  const markup = markupCheck(d, all);
  const peers = crossStoreMatches(all, d);
  const cmpAll = [d, ...peers].sort((a, b) => a.price - b.price || (a.id === d.id ? -1 : 1));
  const minP = cmpAll[0].price;
  const nextHigher = cmpAll.find((p) => p.price > minP);
  const tiedMin = cmpAll.filter((p) => p.price === minP).length;

  const cmp = peers.length
    ? `<section class="cmp">
  <div class="cmp-hd"><h2>${cmpAll.length > 2 ? `Same product across ${cmpAll.length} stores` : 'Same product, another store'}</h2><span>Direct product-page cross-check &middot; Markup Buster active</span></div>
  <div class="cmp-grid${cmpAll.length === 3 ? ' cmp-3' : ''}">${cmpAll
    .map((x) => {
      const cur = x.id === d.id;
      const mk = markupCheck(x, all);
      const xSig = evidenceSignal(x, all);
      const isInflated = mk.status === 'inflated';
      let note;
      if (x.price === minP) {
        if (!nextHigher) {
          note = '<span class="best">Matched lowest price</span>';
        } else {
          const gap = usd(Math.round((nextHigher.price - minP) * 100) / 100);
          note = tiedMin > 1
            ? `<span class="best">Tied lowest &middot; saves ${gap}</span>`
            : `<span class="best">Lowest &middot; saves ${gap}</span>`;
        }
      } else {
        note = `<span class="diff">+${usd(Math.round((x.price - minP) * 100) / 100)} vs ${escape(cmpAll[0].store)}</span>`;
      }
      const mkBlock = isInflated
        ? `<div class="mk-alert-row"><span class="pill mk-alert-pill">&#9888; MARKUP ALERT +${usd(mk.wasGap)}</span><span class="mk-alert-sub">Real off: ${mk.realPct}% vs ${escape(mk.refStore)} ${usd(mk.minWas)}</span></div>`
        : `<div class="mk-line"><strong>${escape(mk.badge)}</strong></div>`;
      return `<div class="cmp-item${cur ? ' cur' : ''}${isInflated ? ' mk-warn' : ''}">
      <div class="ctop"><div class="row">${pill(`st st-${slug(x.store)}`, x.store)}${cur ? '<span class="ctag">Viewing</span>' : ''}${note}</div>${pill(`sig s-${xSig.code}${isInflated ? ' sig-warn' : ''}`, xSig.label)}</div>
      <div class="prow"><strong class="cmp-p">${usd(x.price)}</strong><s class="pwas">${usd(x.was)}</s><span class="pct">-${percentOff(x)}%</span></div>
      ${mkBlock}
      <div class="cmeta">${formatChecked(x.checked, true)} &middot; Direct product page &middot; ${escape(x.source)}</div>
      <div class="row">${cur ? '' : `<a class="btn btn-g" href="${hrefOf(x.id)}">View ${escape(x.store)} deal</a>`}${shopLink(x, `Shop ${x.store}`)}</div>
    </div>`;
    })
    .join('')}</div></section>`
    : '';

  const saleWindow = d.cyberMonday === true && d.cmVerified === 'explicit'
    ? (d.cmNote ? `Cyber Monday &mdash; ${escape(d.cmNote)}` : 'Cyber Monday &mdash; source-confirmed 28 Nov')
    : 'Price re-checked 28 Nov &mdash; active entering Cyber Monday weekend';

  const howToAct = d.condition || 'No code required — standard sale price';
  const pickBanner = d.topPick && d.pickReason
    ? `<div class="pick-why detail-why">&#9733; Top Pick: ${escape(d.pickReason)}</div>`
    : '';
  const mkAlertBadge = markup.status === 'inflated'
    ? `<span class="pill mk-alert-pill">&#9888; MARKUP ALERT +${usd(markup.wasGap)}</span>`
    : markup.inflatedPeer
      ? `<span class="pill mk-alert-pill">&#9888; ${escape(markup.inflatedPeer.store)} MARKUP ALERT +${usd(markup.inflatedPeer.wasGap)}</span>`
      : '';

  return `<nav class="dnav"><a class="back" href="#/">&larr; All ${all.length} direct-link deals</a><span class="mut">${escape(d.category)} &rsaquo; ${escape(d.store)}</span></nav>
<article class="hero">
  <div class="hm">
    <div class="row">${pill(`st st-${slug(d.store)}`, d.store)}${pill('cat', d.category)}${renderCyberBadge(d, true)}${pill(`sig s-${sig.code}${markup.status === 'inflated' ? ' sig-warn' : ''}`, sig.label)}</div>
    <h1 class="dtitle">${escape(d.title)}</h1>
    ${pickBanner}
    <div class="verdict s-${sig.code}">
      <div class="vh">Deal Signal: ${sig.label}</div>
      <p>${escape(sig.why)}</p>
    </div>
    <section class="markup-box mk-${markup.status}">
      <div class="mk-hd"><div class="row"><strong>Markup Buster</strong>${mkAlertBadge}</div><span>${escape(markup.badge)}</span></div>
      <p>${escape(markup.detail)}</p>
    </section>
    <dl class="facts">
      <dt>Store</dt><dd>${escape(d.store)} (Direct product page)</dd>
      <dt>Category</dt><dd>${escape(d.category)}</dd>
      <dt>Checked</dt><dd>${formatChecked(d.checked)}</dd>
      <dt>Source</dt><dd>${escape(d.source)}</dd>
      <dt>Sale window</dt><dd>${saleWindow}</dd>
      <dt>How to act</dt><dd>${escape(howToAct)}</dd>
    </dl>
  </div>
  <aside class="hb">
    <div class="blbl">Verified Sale Price</div>
    <div class="bprice">${usd(d.price)}</div>
    <div class="mut">Usual price <s>${usd(d.was)}</s></div>
    <div class="row"><span class="pct">-${percentOff(d)}% OFF</span><span class="sp">Save ${usd(dollarsSaved(d))}</span></div>
    ${shopLink(d, `Shop at ${d.store}`, 'btn-lg')}
    <div class="bnote">Opens ${escape(d.store)} product page in a new tab &middot; Direct product page</div>
  </aside>
</article>
${cmp}
<section class="sim"><h2>Similar deals</h2><div class="grid">${similarDeals(all, d, 3).map((x) => renderDealCard(x, all)).join('')}</div></section>`;
}

export const renderMissing = () =>
  '<div class="empty-state"><h1>Deal not found</h1><p>There is no deal matching this address.</p><a class="btn btn-p" href="#/">Back to all deals</a></div>';
