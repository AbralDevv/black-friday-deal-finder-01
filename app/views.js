// HTML builders and deal helpers for Deal Hawk. Every dynamic field is HTML-escaped.

export const escape = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const usd = (n) => {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r)
    ? `$${r.toLocaleString('en-US')}`
    : `$${r.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const percentOff = (d) => Math.round((1 - d.price / d.was) * 100);
export const dollarsSaved = (d) => Math.round((d.was - d.price) * 100) / 100;

const SIGNALS = [
  [50, 'new-low', 'NEW LOW', 'deep 50%+ markdown, well below typical sale prices.'],
  [35, 'strong', 'STRONG', 'substantial 35-49% Black Friday discount.'],
  [20, 'good', 'GOOD', 'solid 20-34% markdown if it is on your list.'],
  [0, 'fair', 'FAIR', 'modest under-20% discount; routine pricing rather than a deep drop.'],
];

export function dealSignal(d) {
  const pct = percentOff(d);
  const [, code, label, note] = SIGNALS.find(([min]) => pct >= min);
  return { code, label, why: `${pct}% off (${usd(dollarsSaved(d))} saved) — ${note}` };
}

export const formatChecked = (iso, short = false) =>
  new Date(iso).toLocaleString('en-US', {
    month: 'short', day: 'numeric', ...(short ? {} : { year: 'numeric' }),
    hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC',
  }) + ' UTC';

export const latestChecked = (all) =>
  all.reduce((best, d) => (d.checked > best ? d.checked : best), all[0]?.checked || '');

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
const byPct = (a, b) => percentOff(b) - percentOff(a) || dollarsSaved(b) - dollarsSaved(a);
const hrefOf = (id) => `#/deal/${encodeURIComponent(id)}`;
const pill = (cls, txt) => `<span class="pill ${cls}">${escape(txt)}</span>`;
const shopLink = (d, txt, cls = '') =>
  `<a class="btn btn-p ${cls}" href="${escape(d.url)}" target="_blank" rel="noopener noreferrer">${escape(txt)} &#8599;</a>`;

export function crossStoreMatches(all, d) {
  const k = d.title.trim().toLowerCase();
  return all.filter((x) => x.id !== d.id && x.title.trim().toLowerCase() === k);
}

export function similarDeals(all, d, limit = 3) {
  const picks = all.filter((x) => x.id !== d.id && x.category === d.category).sort(byPct).slice(0, limit);
  if (picks.length < limit) {
    const used = new Set([d.id, ...picks.map((x) => x.id)]);
    picks.push(...all.filter((x) => !used.has(x.id) && x.store === d.store).sort(byPct).slice(0, limit - picks.length));
  }
  return picks;
}

export function computeStats(all) {
  return {
    total: all.length,
    stores: new Set(all.map((d) => d.store)).size,
    categories: new Set(all.map((d) => d.category)).size,
    avgPct: Math.round(all.reduce((n, d) => n + percentOff(d), 0) / all.length),
    maxSave: Math.max(...all.map(dollarsSaved)),
    maxPct: Math.max(...all.map(percentOff)),
    newLows: all.filter((d) => percentOff(d) >= 50).length,
  };
}

export function renderStatsBar(all) {
  const s = computeStats(all);
  const tiles = [
    [s.total, 'Verified Deals', ''],
    [s.stores, 'Major Stores', ''],
    [s.categories, 'Categories', ''],
    [`${s.avgPct}%`, `Avg Discount (${s.newLows} New Lows)`, 'hi-g'],
    [usd(s.maxSave), `Top Saving (up to ${s.maxPct}% off)`, 'hi-y'],
  ];
  return `<section class="stats">${tiles.map(([v, l, c]) =>
    `<div class="stat"><span class="sv ${c}">${v}</span><span class="sl">${l}</span></div>`).join('')}</section>`;
}

export function renderFilters(all, st) {
  const tally = (fn) => {
    const m = new Map();
    for (const d of all) m.set(fn(d), (m.get(fn(d)) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const opt = (v, l, sel) => `<option value="${escape(v)}"${sel ? ' selected' : ''}>${escape(l)}</option>`;
  const stores = tally((d) => d.store).map(([k, n]) => opt(k, `${k} (${n})`, st.store === k)).join('');
  const mins = [[0, 'Any discount'], [20, '20%+ off'], [30, '30%+ off'], [40, '40%+ off'], [50, '50%+ off (New Low)']]
    .map(([v, l]) => opt(v, l, st.min === v)).join('');
  const sorts = [['pct', 'Biggest % off'], ['save', 'Highest saving ($)'], ['price', 'Lowest price'], ['discount', 'Biggest discount']]
    .map(([v, l]) => opt(v, l, st.sort === v)).join('');
  const chip = (k, l, n) =>
    `<button type="button" class="chip${st.cat === k ? ' active' : ''}" data-cat="${escape(k)}" aria-pressed="${st.cat === k}">${escape(l)} <span class="cn">${n}</span></button>`;
  const chips = [chip('', 'All', all.length), ...tally((d) => d.category).map(([k, n]) => chip(k, k, n))].join('');
  return `<section class="controls"><div class="ctl-row">
    <label class="fld"><span class="sr-only">Search</span><input id="f-q" type="search" value="${escape(st.q)}" placeholder="Search products, stores, or categories..."></label>
    <label class="fld"><span class="fl">Store</span><select id="f-store"><option value="">All stores</option>${stores}</select></label>
    <label class="fld"><span class="fl">Min off</span><select id="f-min">${mins}</select></label>
    <label class="fld"><span class="fl">Sort</span><select id="f-sort">${sorts}</select></label>
  </div><div class="chips" role="group" aria-label="Categories">${chips}</div></section>`;
}

export function renderResultBar(shown, total, st) {
  const tags = [
    st.q && `Search: &ldquo;${escape(st.q)}&rdquo;`,
    st.cat && `Category: ${escape(st.cat)}`,
    st.store && `Store: ${escape(st.store)}`,
    st.min > 0 && `Min: ${st.min}%+ off`,
  ].filter(Boolean);
  const right = tags.length
    ? `<span class="row">${tags.map((t) => `<span class="atag">${t}</span>`).join('')}<button type="button" class="bclear" data-clear="1">Clear filters</button></span>`
    : `<span class="row legend"><i class="dot s-new-low"></i>New Low 50%+ <i class="dot s-strong"></i>Strong 35&ndash;49% <i class="dot s-good"></i>Good 20&ndash;34% <i class="dot s-fair"></i>Fair &lt;20%</span>`;
  return `<div class="res-bar"><div>Showing <strong>${shown}</strong> of ${total} deals</div>${right}</div>`;
}

export function renderDealCard(d, all) {
  const sig = dealSignal(d);
  const peers = crossStoreMatches(all, d).sort((a, b) => a.price - b.price);
  const href = hrefOf(d.id);
  const more = peers.length > 1 ? ` +${peers.length - 1} more` : '';
  const peer = peers.length ? `<a class="peer" href="${href}">&#8644; Compare vs ${escape(peers[0].store)} (${usd(peers[0].price)})${more}</a>` : '';
  return `<article class="card">
  <div class="ctop"><div class="row">${pill(`st st-${slug(d.store)}`, d.store)}${pill('cat', d.category)}</div>${pill(`sig s-${sig.code}`, sig.label)}</div>
  <h2 class="ctitle"><a href="${href}">${escape(d.title)}</a></h2>
  <div class="prow"><span class="pnow">${usd(d.price)}</span><s class="pwas">${usd(d.was)}</s><span class="pct">-${percentOff(d)}%</span><span class="save">Save ${usd(dollarsSaved(d))}</span></div>
  ${peer}
  <div class="cmeta" title="${escape(d.source)}">${formatChecked(d.checked, true)} &middot; ${escape(d.source)}</div>
  <div class="cact"><a class="btn btn-g" href="${href}">View deal</a>${shopLink(d, `Shop ${d.store}`)}</div>
</article>`;
}

export function renderDealGrid(shown, all) {
  if (!shown.length) {
    return `<div class="empty-state"><h2>No deals match &mdash; clear filters</h2><p>Try widening your search, switching category, or lowering the minimum discount.</p><button type="button" class="btn btn-p" data-clear="1">Clear all filters</button></div>`;
  }
  return `<section class="grid">${shown.map((d) => renderDealCard(d, all)).join('')}</section>`;
}

export const renderListView = (all, shown, st) =>
  `${renderStatsBar(all)}${renderFilters(all, st)}<div id="results-region">${renderResultBar(shown.length, all.length, st)}${renderDealGrid(shown, all)}</div>`;

export function renderDetailView(d, all) {
  const sig = dealSignal(d);
  const peers = crossStoreMatches(all, d);
  const cmpAll = [d, ...peers].sort((a, b) => a.price - b.price || (a.id === d.id ? -1 : 1));
  const minP = cmpAll[0].price;
  const nextHigher = cmpAll.find((p) => p.price > minP);
  const tiedMin = cmpAll.filter((p) => p.price === minP).length;
  const cmp = peers.length ? `<section class="cmp">
  <div class="cmp-hd"><h2>${cmpAll.length > 2 ? `Same product across ${cmpAll.length} stores` : 'Same product, another store'}</h2><span>Cross-store price check</span></div>
  <div class="cmp-grid${cmpAll.length === 3 ? ' cmp-3' : ''}">${cmpAll.map((x) => {
    const cur = x.id === d.id;
    let note;
    if (x.price === minP) {
      if (!nextHigher) {
        note = '<span class="best">Matched lowest price</span>';
      } else {
        const gap = usd(Math.round((nextHigher.price - minP) * 100) / 100);
        note = tiedMin > 1
          ? `<span class="best">Tied lowest &middot; saves ${gap}</span>`
          : `<span class="best">Lowest price &middot; saves ${gap} more</span>`;
      }
    } else {
      note = `<span class="diff">+${usd(Math.round((x.price - minP) * 100) / 100)} vs ${escape(cmpAll[0].store)}</span>`;
    }
    return `<div class="cmp-item${cur ? ' cur' : ''}">
      <div class="row">${pill(`st st-${slug(x.store)}`, x.store)}${cur ? '<span class="ctag">Viewing</span>' : ''}${note}</div>
      <div class="prow"><strong class="cmp-p">${usd(x.price)}</strong><s class="pwas">${usd(x.was)}</s><span class="pct">-${percentOff(x)}%</span></div>
      <div class="cmeta">${formatChecked(x.checked, true)} &middot; ${escape(x.source)}</div>
      <div class="row">${cur ? '' : `<a class="btn btn-g" href="${hrefOf(x.id)}">View ${escape(x.store)} deal</a>`}${shopLink(x, `Shop ${x.store}`)}</div>
    </div>`;
  }).join('')}</div></section>` : '';

  return `<nav class="dnav"><a class="back" href="#/">&larr; All ${all.length} deals</a><span class="mut">${escape(d.category)} &rsaquo; ${escape(d.store)}</span></nav>
<article class="hero">
  <div class="hm">
    <div class="row">${pill(`st st-${slug(d.store)}`, d.store)}${pill('cat', d.category)}${pill(`sig s-${sig.code}`, sig.label)}</div>
    <h1 class="dtitle">${escape(d.title)}</h1>
    <div class="verdict s-${sig.code}"><div class="vh">Deal Signal: ${sig.label}</div><p>${escape(sig.why)}</p></div>
    <dl class="facts">
      <dt>Store</dt><dd>${escape(d.store)}</dd><dt>Category</dt><dd>${escape(d.category)}</dd>
      <dt>Checked</dt><dd>${formatChecked(d.checked)}</dd><dt>Source</dt><dd>${escape(d.source)}</dd>
      <dt>How to act</dt><dd>${d.direct
        ? `No code required &mdash; link opens the product page at ${escape(d.store)} in a new tab.`
        : `No code required &mdash; link opens ${escape(d.store)} search results to confirm live stock.`}</dd>
    </dl>
  </div>
  <aside class="hb">
    <div class="blbl">Verified Sale Price</div>
    <div class="bprice">${usd(d.price)}</div>
    <div class="mut">Usual price <s>${usd(d.was)}</s></div>
    <div class="row"><span class="pct">-${percentOff(d)}% OFF</span><span class="sp">Save ${usd(dollarsSaved(d))}</span></div>
    ${shopLink(d, `Shop at ${d.store}`, 'btn-lg')}
    <div class="bnote">${d.direct
      ? `Opens the product page at ${escape(d.store)} in a new tab`
      : `Opens ${escape(d.store)} search in a new tab`}</div>
  </aside>
</article>
${cmp}
<section class="sim"><h2>Similar deals</h2><div class="grid">${similarDeals(all, d, 3).map((x) => renderDealCard(x, all)).join('')}</div></section>`;
}

export const renderMissing = () =>
  `<div class="empty-state"><h1>Deal not found</h1><p>There is no deal matching this address.</p><a class="btn btn-p" href="#/">Back to all deals</a></div>`;
