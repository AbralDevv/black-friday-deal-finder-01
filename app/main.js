// Deal Hawk v4 — hash routing (#/ and #/deal/<id>), query-preset parsing,
// search/filter/sort/multi-store/budget/Cyber Monday state, and window.__shotReady sync.

import { deals } from './data.js';
import {
  budgetOf,
  crossStoreMatches,
  dollarsSaved,
  formatChecked,
  latestChecked,
  percentOff,
  pickTopDeals,
  renderDealGrid,
  renderDetailView,
  renderListView,
  renderMissing,
  renderResultBar,
} from './views.js';

const app = document.getElementById('app');
const headerCount = document.getElementById('header-count');
const headerChecked = document.getElementById('header-checked');

if (headerCount) headerCount.textContent = `${deals.length} Direct-Link Deals`;
if (headerChecked) headerChecked.textContent = `Checked ${formatChecked(latestChecked(deals))}`;

const VALID_SORTS = new Set(['top', 'pct', 'save', 'price', 'discount']);
const VALID_BUDGETS = new Set(['under-50', '50-200', '200-plus']);
const DEFAULT_SORT = 'top';

export function parseHashRoute(hash) {
  const clean = (hash || '#/').replace(/^#/, '');
  const [rawPath, rawQuery = ''] = clean.split('?');
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;

  const dealMatch = path.match(/^\/deal\/([^/]+)$/);
  if (dealMatch) {
    let id = dealMatch[1];
    try {
      id = decodeURIComponent(id);
    } catch {
      /* retain raw slug if malformed */
    }
    return { view: 'deal', id };
  }

  const params = new URLSearchParams(rawQuery);
  const rawMin = Number(params.get('min') || 0);
  const rawSort = params.get('sort') || DEFAULT_SORT;
  const rawBudget = params.get('budget') || '';
  const rawCat = params.get('cat') || '';

  return {
    view: 'list',
    state: {
      q: params.get('q') || '',
      cat: rawCat.toLowerCase() === 'all' ? '' : rawCat,
      store: params.get('store') || '',
      min: Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0,
      sort: VALID_SORTS.has(rawSort) ? rawSort : DEFAULT_SORT,
      budget: VALID_BUDGETS.has(rawBudget) ? rawBudget : '',
      cm: params.get('cm') === '1',
    },
  };
}

export function budgetCounts(all) {
  const counts = { 'under-50': 0, '50-200': 0, '200-plus': 0 };
  for (const d of all) {
    const key = budgetOf(d);
    if (key in counts) counts[key] += 1;
  }
  return counts;
}

export function cmCount(all) {
  return all.filter((d) => d.cyberMonday === true && d.cmVerified === 'explicit').length;
}

export function filterDeals(allDeals, state) {
  const q = (state.q || '').trim().toLowerCase();
  const catLower = (state.cat || '').trim().toLowerCase();
  const storeLower = (state.store || '').trim().toLowerCase();
  const min = Number(state.min) || 0;
  const budget = state.budget || '';

  return allDeals.filter((d) => {
    if (state.cm && !(d.cyberMonday === true && d.cmVerified === 'explicit')) return false;
    if (budget && budgetOf(d) !== budget) return false;
    if (catLower && String(d.category).toLowerCase() !== catLower) return false;
    if (storeLower === 'multi') {
      if (crossStoreMatches(allDeals, d).length === 0) return false;
    } else if (storeLower && String(d.store).toLowerCase() !== storeLower) {
      return false;
    }
    if (min > 0 && percentOff(d) < min) return false;
    if (q) {
      const hay = `${d.title} ${d.store} ${d.category} ${d.source} ${d.condition || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function sortDeals(list, sortKey, all = deals) {
  const out = [...list];
  if (sortKey === 'price') {
    return out.sort((a, b) => a.price - b.price || percentOff(b) - percentOff(a));
  }
  if (sortKey === 'save') {
    return out.sort((a, b) => dollarsSaved(b) - dollarsSaved(a) || percentOff(b) - percentOff(a));
  }
  if (sortKey === 'discount') {
    return out.sort((a, b) => percentOff(b) * dollarsSaved(b) - percentOff(a) * dollarsSaved(a));
  }
  if (sortKey === 'pct') {
    return out.sort((a, b) => percentOff(b) - percentOff(a) || dollarsSaved(b) - dollarsSaved(a));
  }

  const picks = pickTopDeals(all, 12);
  const rank = new Map(picks.map((d, idx) => [d.id, idx]));
  const tail = Number.MAX_SAFE_INTEGER;
  return out.sort((a, b) => {
    const ra = rank.has(a.id) ? rank.get(a.id) : tail;
    const rb = rank.has(b.id) ? rank.get(b.id) : tail;
    if (ra !== rb) return ra - rb;
    return percentOff(b) - percentOff(a) || dollarsSaved(b) - dollarsSaved(a);
  });
}

function anyFilterActive(state) {
  return Boolean(
    (state.q || '').trim() ||
    state.cat ||
    state.store ||
    Number(state.min) > 0 ||
    state.budget ||
    state.cm
  );
}

function buildListHash(state) {
  const params = new URLSearchParams();
  if ((state.q || '').trim()) params.set('q', state.q.trim());
  if (state.cat) params.set('cat', state.cat);
  if (state.store) params.set('store', state.store);
  if (Number(state.min) > 0) params.set('min', String(state.min));
  if (state.budget) params.set('budget', state.budget);
  if (state.cm) params.set('cm', '1');
  if (state.sort && state.sort !== DEFAULT_SORT) params.set('sort', state.sort);
  const qs = params.toString();
  return qs ? `#/?${qs}` : '#/';
}

function syncHash(state) {
  const next = buildListHash(state);
  if (location.hash !== next) history.replaceState(null, '', next);
}

function wireListControls(state) {
  const qInput = app.querySelector('#f-q');
  const storeSelect = app.querySelector('#f-store');
  const minSelect = app.querySelector('#f-min');
  const sortSelect = app.querySelector('#f-sort');
  const resultsRegion = app.querySelector('#results-region');

  const refreshResults = () => {
    const shown = sortDeals(filterDeals(deals, state), state.sort, deals);
    const hidden = anyFilterActive(state);
    const allHeading = hidden ? '' : `<div class="all-hd"><h2>All ${deals.length} Direct-Link Deals</h2></div>`;

    if (resultsRegion) {
      resultsRegion.innerHTML = `${allHeading}${renderResultBar(shown.length, deals.length, state)}${renderDealGrid(shown, deals)}`;
    }

    const topPicks = app.querySelector('.top-picks');
    if (topPicks) {
      topPicks.hidden = hidden;
      topPicks.classList.toggle('is-hidden', hidden);
    }

    for (const chip of app.querySelectorAll('.chip[data-cat]')) {
      const active = (chip.dataset.cat || '') === state.cat;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    }

    for (const chip of app.querySelectorAll('[data-budget]')) {
      const active = (chip.dataset.budget || '') === state.budget;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    }

    for (const chip of app.querySelectorAll('[data-cm]')) {
      const active = Boolean(state.cm);
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    }

    syncHash(state);
  };

  const resetAll = () => {
    state.q = '';
    state.cat = '';
    state.store = '';
    state.min = 0;
    state.budget = '';
    state.cm = false;
    state.sort = DEFAULT_SORT;
    if (qInput) qInput.value = '';
    if (storeSelect) storeSelect.value = '';
    if (minSelect) minSelect.value = '0';
    if (sortSelect) sortSelect.value = DEFAULT_SORT;
    refreshResults();
  };

  if (qInput) {
    qInput.addEventListener('input', () => {
      state.q = qInput.value;
      refreshResults();
    });
  }
  if (storeSelect) {
    storeSelect.addEventListener('change', () => {
      state.store = storeSelect.value;
      refreshResults();
    });
  }
  if (minSelect) {
    minSelect.addEventListener('change', () => {
      state.min = Number(minSelect.value) || 0;
      refreshResults();
    });
  }
  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      state.sort = VALID_SORTS.has(sortSelect.value) ? sortSelect.value : DEFAULT_SORT;
      refreshResults();
    });
  }

  app.onclick = (event) => {
    const target = event.target;
    if (!target || typeof target.closest !== 'function') return;

    const budgetChip = target.closest('[data-budget]');
    if (budgetChip) {
      const key = budgetChip.dataset.budget || '';
      state.budget = state.budget === key ? '' : key;
      refreshResults();
      return;
    }

    const cmChip = target.closest('[data-cm]');
    if (cmChip) {
      state.cm = !state.cm;
      refreshResults();
      return;
    }

    const catChip = target.closest('.chip[data-cat]');
    if (catChip) {
      state.cat = catChip.dataset.cat || '';
      refreshResults();
      return;
    }

    if (target.closest('[data-clear]')) resetAll();
  };
}

export function render() {
  window.__shotReady = false;
  app.onclick = null;

  const route = parseHashRoute(location.hash);
  if (route.view === 'deal') {
    const found = deals.find((d) => d.id === route.id);
    document.title = `${found ? found.title : 'Not found'} — Deal Hawk`;
    app.innerHTML = found ? renderDetailView(found, deals) : renderMissing();
  } else {
    document.title = 'Deal Hawk — Black Friday & Cyber Monday Deal Finder';
    const state = route.state;
    const shown = sortDeals(filterDeals(deals, state), state.sort, deals);
    const picksHidden = anyFilterActive(state);
    app.innerHTML = renderListView(deals, shown, state, picksHidden);
    wireListControls(state);
  }

  window.scrollTo(0, 0);
  window.__shotReady = true;
}

window.addEventListener('hashchange', render);
render();
