// Hash routing (#/ and #/deal/<id>), query-preset parsing, search/filter/sort state,
// and window.__shotReady synchronization for Deal Hawk.

import { deals } from './data.js';
import {
  dollarsSaved,
  formatChecked,
  latestChecked,
  percentOff,
  renderDealGrid,
  renderDetailView,
  renderListView,
  renderMissing,
  renderResultBar,
} from './views.js';

const app = document.getElementById('app');
const headerCount = document.getElementById('header-count');
const headerChecked = document.getElementById('header-checked');
if (headerCount) headerCount.textContent = `${deals.length} verified deals`;
if (headerChecked) headerChecked.textContent = `Prices checked ${formatChecked(latestChecked(deals))}`;

const VALID_SORTS = new Set(['pct', 'save', 'price', 'discount']);

export function parseHashRoute(hash) {
  const clean = (hash || '#/').replace(/^#/, '');
  const [rawPath, rawQuery = ''] = clean.split('?');
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const dealMatch = path.match(/^\/deal\/([^/]+)$/);
  if (dealMatch) {
    return { view: 'deal', id: decodeURIComponent(dealMatch[1]) };
  }
  const params = new URLSearchParams(rawQuery);
  const rawMin = Number(params.get('min') || 0);
  const rawSort = params.get('sort') || 'pct';
  return {
    view: 'list',
    state: {
      q: params.get('q') || '',
      cat: params.get('cat') || '',
      store: params.get('store') || '',
      min: Number.isFinite(rawMin) && rawMin > 0 ? rawMin : 0,
      sort: VALID_SORTS.has(rawSort) ? rawSort : 'pct',
    },
  };
}

export function filterDeals(allDeals, state) {
  const q = state.q.trim().toLowerCase();
  const catLower = state.cat.trim().toLowerCase();
  const storeLower = state.store.trim().toLowerCase();
  return allDeals.filter((d) => {
    if (catLower && d.category.toLowerCase() !== catLower) return false;
    if (storeLower && d.store.toLowerCase() !== storeLower) return false;
    if (state.min > 0 && percentOff(d) < state.min) return false;
    if (q && !`${d.title} ${d.store} ${d.category} ${d.source}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function sortDeals(list, sortKey) {
  const out = [...list];
  if (sortKey === 'price') {
    out.sort((a, b) => a.price - b.price || percentOff(b) - percentOff(a));
  } else if (sortKey === 'save') {
    out.sort((a, b) => dollarsSaved(b) - dollarsSaved(a) || percentOff(b) - percentOff(a));
  } else if (sortKey === 'discount') {
    out.sort((a, b) => percentOff(b) * dollarsSaved(b) - percentOff(a) * dollarsSaved(a));
  } else {
    out.sort((a, b) => percentOff(b) - percentOff(a) || dollarsSaved(b) - dollarsSaved(a));
  }
  return out;
}

function buildListHash(state) {
  const params = new URLSearchParams();
  if (state.q.trim()) params.set('q', state.q.trim());
  if (state.cat) params.set('cat', state.cat);
  if (state.store) params.set('store', state.store);
  if (state.min > 0) params.set('min', String(state.min));
  if (state.sort && state.sort !== 'pct') params.set('sort', state.sort);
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
    const shown = sortDeals(filterDeals(deals, state), state.sort);
    resultsRegion.innerHTML = `${renderResultBar(shown.length, deals.length, state)}${renderDealGrid(shown, deals)}`;
    syncHash(state);
    for (const chip of app.querySelectorAll('.chip')) {
      const active = chip.dataset.cat === state.cat;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', String(active));
    }
  };

  const resetAll = () => {
    state.q = '';
    state.cat = '';
    state.store = '';
    state.min = 0;
    state.sort = 'pct';
    qInput.value = '';
    storeSelect.value = '';
    minSelect.value = '0';
    sortSelect.value = 'pct';
    refreshResults();
  };

  qInput.addEventListener('input', () => {
    state.q = qInput.value;
    refreshResults();
  });
  storeSelect.addEventListener('change', () => {
    state.store = storeSelect.value;
    refreshResults();
  });
  minSelect.addEventListener('change', () => {
    state.min = Number(minSelect.value) || 0;
    refreshResults();
  });
  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    refreshResults();
  });
  app.onclick = (event) => {
    const chip = event.target.closest('.chip');
    if (chip) {
      state.cat = chip.dataset.cat || '';
      refreshResults();
      return;
    }
    if (event.target.closest('[data-clear]')) resetAll();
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
    document.title = 'Deal Hawk — Black Friday Deal Finder';
    const shown = sortDeals(filterDeals(deals, route.state), route.state.sort);
    app.innerHTML = renderListView(deals, shown, route.state);
    wireListControls(route.state);
  }
  window.scrollTo(0, 0);
  window.__shotReady = true;
}

window.addEventListener('hashchange', render);
render();
