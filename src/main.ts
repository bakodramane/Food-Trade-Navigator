import './style.css';
import branding from '../config/branding.json';
import {csvCell, download, foodValid, manifestValid, partnersValid, read, totalsValid} from './data';
import type {Key, Manifest, Partner, Total} from './data';
import {balance, concentration, exposure, foodRatios, growth, share} from './metrics';
import {colours, drawMap, loadWorld, svg} from './map';

const root = document.querySelector<HTMLDivElement>('#app')!;
root.innerHTML = `
<header class="site-header">
  <a class="brand" id="brand-link" href="#explore" aria-label="Food Trade Navigator home">
    <svg viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#246346"/>
      <path d="M9 24c7 1 14-4 17-13-9 0-16 6-17 13Zm3 3c4-6 7-9 11-12" fill="none" stroke="#edf4e7" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <strong id="brand-name">Food Trade Navigator</strong>
  </a>
  <nav aria-label="Main navigation"><a class="current" href="#explore">Explore</a><a href="#methodology">Methodology</a></nav>
  <span class="source-tag"><i></i> FAOSTAT data</span>
</header>
<main id="explore">
  <section class="intro">
    <div class="eyebrow"><span></span> GLOBAL AGRICULTURAL TRADE</div>
    <h1 id="main-heading">Explore food trade</h1>
    <p id="main-description">Follow agricultural imports and exports across countries, commodities and years.</p>
    <div class="intro-actions"><button id="share" type="button"><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 9.5 9.5 6.5M5 10l-1 1a2 2 0 0 0 3 3l3-3a2 2 0 0 0 0-3m1-2 1-1a2 2 0 0 0-3-3L6 5a2 2 0 0 0 0 3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg> <span>Share view</span></button><button id="reset" type="button">Reset filters</button></div>
  </section>

  <div id="status" role="status" aria-live="polite">Loading the FAOSTAT snapshot…</div>
  <button id="retry" type="button" hidden>Retry loading</button>

  <div id="explorer" hidden>
    <form class="filters" aria-label="Trade filters" autocomplete="off">
      <label>Reporting country<input id="country" list="countries" spellcheck="false" placeholder="Search countries"><datalist id="countries"></datalist></label>
      <label>Commodity<input id="commodity" list="commodities" spellcheck="false" placeholder="Search commodities"><datalist id="commodities"></datalist></label>
      <label>Year<select id="year"></select></label>
      <fieldset><legend>Trade flow</legend><div class="segments"><button type="button" data-flow="i">Imports</button><button type="button" data-flow="e">Exports</button></div></fieldset>
      <fieldset><legend>Measure</legend><div class="segments"><button type="button" data-measure="v">Value</button><button type="button" data-measure="q">Quantity</button></div></fieldset>
    </form>
    <div class="workspace">
      <section class="card map-card" aria-labelledby="map-heading">
        <div class="map-header">
          <div><h2 id="map-heading">Trade map</h2><p id="map-caption"></p></div>
          <div class="segments"><button type="button" data-view="flows">Flows</button><button type="button" data-view="totals">Totals</button></div>
        </div>
        <div class="map-canvas">
          <svg id="map" viewBox="0 25 900 445" role="img" aria-label="Trade map. Use the reporting-country search and tables for a keyboard alternative."></svg>
          <div class="map-controls" aria-label="Map zoom and pan">
            <button type="button" id="zoom-in" aria-label="Zoom in">+</button>
            <button type="button" id="zoom-out" aria-label="Zoom out">−</button>
            <button type="button" id="map-reset" aria-label="Reset map position">⌂</button>
            <div class="pan-controls">
              <button type="button" data-pan="up" aria-label="Pan up">↑</button>
              <button type="button" data-pan="left" aria-label="Pan left">←</button>
              <button type="button" data-pan="down" aria-label="Pan down">↓</button>
              <button type="button" data-pan="right" aria-label="Pan right">→</button>
            </div>
          </div>
          <div id="map-error" hidden>Map unavailable. Use the tables below. <button id="retry-map" type="button">Retry map</button></div>
        </div>
        <div class="map-footer"><div id="legend"></div><a href="https://www.naturalearthdata.com/">Natural Earth boundaries</a></div>
      </section>

      <aside class="card profile" aria-labelledby="profile-country">
        <div class="profile-top"><div class="eyebrow">COUNTRY PROFILE</div><h2 id="profile-country"></h2><p id="profile-item"></p></div>
        <div id="national-figure"></div>
        <div id="summary" class="summary"></div>
        <div class="ranking"><div class="ranking-heading"><h3 id="ranking-title"></h3><label>Show <select id="limit"><option>5</option><option selected>10</option><option>20</option></select></label></div>
          <ol id="leaders"></ol>
          <p id="partner-detail" aria-live="polite"></p>
          <a id="table-jump" href="#observations">View all observations <span aria-hidden="true">↓</span></a>
        </div>
      </aside>
    </div>

    <div class="bottom-grid">
      <section class="card analytics" aria-labelledby="trend-heading"><h2 id="trend-heading">Annual trend</h2><p id="trend-caption"></p><div id="trend"></div><details><summary>Annual values</summary><div id="trend-table"></div></details></section>
      <section class="card analytics" aria-labelledby="coverage-heading"><h2 id="coverage-heading">Coverage and concentration</h2><p>How bilateral observations compare with the national series.</p><div id="coverage"></div></section>
    </div>

    <div class="bottom-grid" id="extensions">
      <section class="card analytics" id="food-panel" hidden aria-labelledby="food-heading">
        <h2 id="food-heading">Import dependency and self-sufficiency</h2><p id="food-caption"></p><div id="food-data"></div>
      </section>
      <section class="card analytics" id="scenario" hidden aria-labelledby="scenario-heading">
        <h2 id="scenario-heading">Supplier exposure</h2><p>Estimate the direct loss from a hypothetical cut in imports from one supplier.</p>
        <div class="scenario-inputs"><label>Supplier<select id="scenario-partner"></select></label><label for="scenario-reduction">Reduction <span id="scenario-percent">25%</span><input id="scenario-reduction" type="range" min="0" max="100" value="25"></label></div>
        <div id="scenario-result" aria-live="polite"></div>
        <p>Static scenario. It holds all other flows constant and excludes substitution, stocks and price effects.</p>
      </section>
    </div>

    <section id="observations" class="card observations" aria-labelledby="table-heading">
      <div class="table-header"><div><h2 id="table-heading">Trade observations</h2><p id="table-caption"></p></div><div class="download-actions"><button type="button" id="csv">Download CSV</button><button type="button" id="metadata">Metadata JSON</button></div></div>
      <div id="table"></div>
    </section>
    <details id="portfolio" class="card analytics observations">
      <summary>Pilot commodity portfolio</summary><p id="portfolio-caption"></p><div id="portfolio-data"></div>
    </details>
  </div>

  <section id="methodology" class="methodology" aria-labelledby="methodology-heading">
    <h2 id="methodology-heading">Sources and methodology</h2>
    <p id="vintage"></p>
    <p>Imports run from partner to reporting country. Exports run from reporting country to partner. The map uses one FAOSTAT Detailed Trade Matrix reporting perspective at a time. Lines are schematic great-circle links between representative points. FAO may estimate or impute source values. National figures come from FAOSTAT Crops and livestock products and may differ from the bilateral sum.</p>
    <p>Partner shares use the matching national total. Known-partner coverage sums identified current-country and territory observations, including those without map geometry. HHI uses the known-partner sum as its denominator. Concentration is withheld below 90% coverage, above 100%, or with negative partner values. Missing values are shown as unavailable. Zero is a reported numeric observation.</p>
    <p>Value is nominal thousands of US dollars (1,000 USD). Quantities are tonnes (t). Rankings include numeric current-country and territory observations. Ties share rank and are ordered by FAOSTAT code. Historical, aggregate and special areas remain in the bilateral table and are excluded from country rankings and concentration. Grey indicates missing data on the totals map. The selected country has an outline.</p>
    <p>Country boundaries are from Natural Earth and follow its default de facto depiction. The boundaries and names imply no position on legal status. This independent project uses public FAOSTAT statistics and carries no FAO endorsement.</p>
    <p><a href="https://www.fao.org/faostat/en/#data/TM">FAOSTAT Detailed Trade Matrix</a> · <a href="https://www.fao.org/faostat/en/#data/TCL">FAOSTAT Crops and livestock products</a> · <a href="https://www.fao.org/contact-us/terms/db-terms-of-use/en/">FAO database terms</a></p>
  </section>
</main>
<footer class="site-footer"><span id="footer-name">Food Trade Navigator</span><a href="https://github.com/bakodramane/Food-Trade-Navigator">Project repository ↗</a></footer>`;

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const country = get<HTMLInputElement>('country');
const commodity = get<HTMLInputElement>('commodity');
const year = get<HTMLSelectElement>('year');
const limit = get<HTMLSelectElement>('limit');
const map = document.querySelector<SVGSVGElement>('#map')!;
const number = new Intl.NumberFormat('en-GB', {maximumFractionDigits: 2});
const compact = new Intl.NumberFormat('en-GB', {notation: 'compact', maximumFractionDigits: 2});
const format = (value: number | null | undefined, formatter = number) => value == null ? '—' : formatter.format(value);
const pct = (value: number | null) => value === null ? '—' : `${format(value)}%`;
const text = (id: string, value: string) => { get(id).textContent = value; };
document.title = branding.siteName;
get('brand-link').setAttribute('aria-label', branding.siteName + ' home');
text('brand-name', branding.siteName);
text('footer-name', branding.siteName);
text('main-heading', branding.heading);
text('main-description', branding.description);
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, value?: string, className?: string) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
};

type State = {country: string; item: string; year: number; flow: 'i' | 'e'; measure: 'v' | 'q';
  view: 'flows' | 'totals'; partner: string; scale: 'linear' | 'log'};
type Datum = {code: string; value: number | null; flag: string; note?: string};
let manifest: Manifest;
let state: State;
let world: Awaited<ReturnType<typeof loadWorld>> | undefined;
let active: AbortController | undefined;
let zoom = 1;
let pan: [number, number] = [0, 0];
let currentTotals: Total[] = [];
let currentPartners: Partner[] = [];
let loaded: State | undefined;
const defaults: State = {country: '59', item: '15', year: 0, flow: 'i', measure: 'v', view: 'flows', partner: '', scale: 'log'};
const label = (code: string) => manifest.areas[code]?.label ?? code;
const keyFor = (): Key => `${state.flow}${state.measure}`;
const unit = () => state.measure === 'v' ? '1,000 USD' : 't';
const flowName = () => state.flow === 'i' ? 'imports' : 'exports';
const availableYears = (item: string) => [...new Set([...(manifest.years.TM[item] ?? []), ...(manifest.years.TCL[item] ?? [])])].sort((a, b) => b - a);

function validState(raw: Partial<State>): State {
  const item = raw.item && Object.hasOwn(manifest.items, raw.item) ? raw.item :
    Object.hasOwn(manifest.items, defaults.item) ? defaults.item : Object.keys(manifest.items)[0];
  const years = availableYears(item);
  const latestCommon = manifest.years.TM[item]?.filter(value => manifest.years.TCL[item]?.includes(value)).at(-1);
  const reporter = raw.country && Object.hasOwn(manifest.areas, raw.country) && ['country', 'historical'].includes(manifest.areas[raw.country].kind)
    ? raw.country : manifest.reporters[item]?.includes(defaults.country) ? defaults.country :
      manifest.reporters[item]?.find(code => manifest.areas[code].kind === 'country') ?? defaults.country;
  return {item, country: reporter, year: raw.year && years.includes(raw.year) ? raw.year : latestCommon ?? years[0],
    flow: raw.flow === 'e' ? 'e' : 'i', measure: raw.measure === 'q' ? 'q' : 'v',
    view: raw.view === 'totals' ? 'totals' : 'flows', scale: raw.scale === 'linear' ? 'linear' : 'log',
    partner: raw.partner && Object.hasOwn(manifest.areas, raw.partner) ? raw.partner : ''};
}

function fromUrl() {
  const params = new URLSearchParams(location.search);
  return validState({...(Object.fromEntries(params) as Partial<State>), year: Number(params.get('year'))});
}

function change(update: Partial<State>) {
  if (Object.entries(update).every(([key, value]) => state[key as keyof State] === value)) return;
  state = validState({...state, ...update});
  const params = new URLSearchParams(Object.entries(state).map(([key, value]) => [key, String(value)]));
  history.pushState(null, '', `?${params}`);
  void render();
}

function options(node: HTMLElement, values: [string, string][]) {
  node.replaceChildren(...values.map(([value, name]) => Object.assign(el('option', name), {value})));
}

let countryOptions: [string, string][];
let itemOptions: [string, string][];
let wireUpDone = false;

function search(input: HTMLInputElement, choices: [string, string][], onSelect: (code: string) => void) {
  const apply = () => {
    const query = input.value.trim().toLocaleLowerCase('en-GB');
    const match = choices.find(([, name]) => name.toLocaleLowerCase('en-GB') === query);
    if (match) {
      input.setCustomValidity('');
      onSelect(match[0]);
    } else {
      input.setCustomValidity('Choose a name from the search suggestions.');
      input.reportValidity();
    }
  };
  input.addEventListener('focus', () => input.select());
  input.addEventListener('input', () => input.setCustomValidity(''));
  input.addEventListener('change', apply);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (input.value !== input.defaultValue) apply();
    }
  });
}

function syncControls() {
  country.value = country.defaultValue = label(state.country);
  commodity.value = commodity.defaultValue = manifest.items[state.item].label;
  country.setCustomValidity('');
  commodity.setCustomValidity('');
  options(year, availableYears(state.item).map(value => {
    const both = ['TM', 'TCL'].every(domain => manifest.years[domain as 'TM' | 'TCL'][state.item]?.includes(value));
    return [String(value), `${value}${both ? '' : ' · partial'}`];
  }));
  year.value = String(state.year);
  for (const key of ['flow', 'measure', 'view'] as const) {
    document.querySelectorAll<HTMLButtonElement>(`[data-${key}]`).forEach(button =>
      button.setAttribute('aria-pressed', String(button.dataset[key] === state[key])));
  }
}

function tradeData() {
  const key = keyFor();
  const bilateral: Datum[] = currentPartners.filter(row => row[0] === state.year && row[1] === key)
    .map(([, , code, value, flag]) => ({code, value, flag}));
  const national: Datum[] = currentTotals.filter(row => row[1] === key)
    .map(([code, , value, flag, note]) => ({code, value, flag, note}));
  const eligible = (row: Datum) => manifest.areas[row.code]?.kind === 'country';
  const sorted = (a: Datum, b: Datum) => (b.value ?? -Infinity) - (a.value ?? -Infinity) ||
    a.code.localeCompare(b.code, 'en-GB', {numeric: true});
  const ranking = (state.view === 'flows' ? bilateral : national).filter(eligible)
    .filter(row => row.value !== null).sort(sorted);
  const nationalTotal = national.find(row => row.code === state.country);
  return {bilateral: bilateral.sort(sorted), national: national.sort(sorted), ranking, nationalTotal,
    identified: bilateral.filter(eligible)};
}

function updateMap() {
  if (!world || !loaded || loaded !== state) return;
  const {ranking, national, identified, bilateral} = tradeData();
  const flows = ranking.slice(0, Number(limit.value)).filter(row => (row.value ?? 0) > 0)
    .map(row => ({code: row.code, value: row.value!}));
  const totals = state.view === 'totals';
  const mapNational = new Map(national.filter(row => row.value !== null && manifest.areas[row.code]?.kind === 'country')
    .map(row => [row.code, row.value!]));
  const worldIds = new Set(world.features.map(feature => feature.properties.id));
  const mapped = (code: string) => worldIds.has(manifest.areas[code]?.iso ?? '');
  const rendered = flows.filter(row => row.code !== state.country && mapped(row.code) && mapped(state.country));
  drawMap(map, {world, areas: manifest.areas, reporter: state.country, partner: state.partner,
    flows: rendered, national: mapNational, totals, importing: state.flow === 'i', scale: state.scale, zoom, pan,
    describe: (code, mode) => {
      const row = (mode === 'bilateral' ? bilateral : national).find(candidate => candidate.code === code);
      const source = mode === 'bilateral' ? 'TM' : 'TCL';
      return `${label(code)} · ${state.year} · ${row?.value == null ? 'Unavailable' : `${format(row.value)} ${unit()}`} · FAOSTAT ${source}${row ? ' · ' + sourceFlag(source, row.flag) : ''}`;
    },
    onSelect: code => change({country: code, partner: ''}), onPartner: code => change({partner: code})});
  const legend = get('legend');
  if (totals) {
    const highest = Math.max(0, ...mapNational.values());
    const bounds = colours.map((_, index) => state.scale === 'log' ?
      Math.expm1(Math.log1p(highest) * (index + 1) / 5) : highest * (index + 1) / 5);
    const steps = el('span', undefined, 'legend-steps');
    colours.forEach((colour, index) => {
      const chip = el('i');
      chip.style.backgroundColor = colour;
      chip.title = `${format(index ? bounds[index - 1] : 0)} to ${format(bounds[index])} ${unit()}`;
      steps.append(chip);
    });
    const scale = el('select');
    scale.setAttribute('aria-label', 'Totals colour scale');
    options(scale, [['log', 'Logarithmic'], ['linear', 'Linear']]);
    scale.value = state.scale;
    scale.addEventListener('change', () => change({scale: scale.value as State['scale']}));
    legend.replaceChildren(steps, el('span', `0–${format(highest)} ${unit()} · breaks vary by view`), scale);
  } else {
    const displayed = rendered.reduce((sum, row) => sum + row.value, 0);
    const denominator = identified.filter(row => row.value !== null);
    const omitted = denominator.length && denominator.every(row => row.value! >= 0) ?
      share(displayed, denominator.reduce((sum, row) => sum + row.value!, 0)) : null;
    legend.replaceChildren(el('span', '⟶', 'line-key'), el('span', `${rendered.length} mapped links · ${omitted === null ? 'omitted share unavailable' : `${pct(100 - omitted)} of identified trade omitted`}`));
    if (bilateral.length && !mapped(state.country)) legend.append(el('span', '· Reporter has no map geometry'));
  }
}

function metric(parent: HTMLElement, name: string, value: string, detail?: string) {
  const box = el('div', undefined, 'metric');
  box.append(el('span', name), el('strong', value));
  if (detail) box.append(el('small', detail));
  parent.append(box);
}

function makeTable(headers: string[], rows: (string | HTMLElement)[][], caption: string) {
  const frame = el('div', undefined, 'table-scroll');
  frame.tabIndex = 0;
  frame.setAttribute('role', 'region');
  frame.setAttribute('aria-label', caption);
  const table = el('table');
  const head = table.createTHead().insertRow();
  headers.forEach(value => {
    const th = el('th', value);
    th.scope = 'col';
    head.append(th);
  });
  const body = table.createTBody();
  rows.forEach(values => {
    const row = body.insertRow();
    values.forEach(value => row.insertCell().append(value));
  });
  frame.append(table);
  return frame;
}

const sourceFlag = (domain: 'TM' | 'TCL', flag: string) =>
  flag ? `${flag} · ${manifest.flags[domain][flag] ?? 'Unknown flag'}` : 'No flag';

function populate() {
  loaded = state;
  const totals = state.view === 'totals';
  const {bilateral, national, ranking, nationalTotal, identified} = tradeData();
  const chosen = nationalTotal?.value ?? null;
  const nationalValue = (key: Key) => currentTotals.find(row => row[0] === state.country && row[1] === key)?.[2] ?? null;
  const imports = nationalValue(`i${state.measure}`);
  const exports = nationalValue(`e${state.measure}`);
  const stats = concentration(identified.map(row => row.value), chosen);
  text('map-heading', totals ? 'National trade totals' : `Trade ${flowName()} map`);
  text('map-caption', `${manifest.items[state.item].label} · ${state.year} · ${unit()} · FAOSTAT ${totals ? 'TCL' : 'TM'}`);
  text('profile-country', label(state.country));
  text('profile-item', `${manifest.items[state.item].label} · ${state.year} · ${manifest.items[state.item].stage} commodity`);
  const figure = get('national-figure');
  figure.replaceChildren(el('span', `Total ${flowName()} · FAOSTAT TCL`), el('strong', format(chosen)),
    el('small', `${unit()}${nationalTotal ? ' · ' + sourceFlag('TCL', nationalTotal.flag) : ' · unavailable'}`));
  if (nationalTotal?.note) figure.append(el('small', nationalTotal.note));
  const summary = get('summary');
  summary.replaceChildren();
  metric(summary, 'Imports', format(imports, compact));
  metric(summary, 'Exports', format(exports, compact));
  metric(summary, 'Balance', format(balance(exports, imports), compact));
  text('ranking-title', totals ? `Top ${state.flow === 'i' ? 'importers' : 'exporters'}` : state.flow === 'i' ? 'Top suppliers' : 'Top destinations');
  const leaders = get('leaders');
  leaders.replaceChildren();
  const max = Math.max(1, ranking[0]?.value ?? 0);
  ranking.slice(0, Number(limit.value)).forEach((row, index) => {
    const li = el('li');
    const button = el('button');
    button.type = 'button';
    button.setAttribute('aria-pressed', String((totals ? state.country : state.partner) === row.code));
    button.title = `${format(row.value)} ${unit()} · ${sourceFlag(totals ? 'TCL' : 'TM', row.flag)}`;
    const rank = ranking.findIndex(item => item.value === row.value) + 1;
    const bar = el('span', undefined, 'bar');
    bar.style.width = `${100 * Math.max(0, row.value!) / max}%`;
    button.append(el('span', String(rank || index + 1), 'rank'), el('span', label(row.code), 'rank-label'),
      el('span', format(row.value, compact), 'rank-value'), bar);
    button.addEventListener('click', () => change(totals ? {country: row.code, partner: ''} : {partner: row.code}));
    li.append(button);
    leaders.append(li);
  });
  if (!ranking.length) leaders.append(el('li', 'No numeric country observations for these filters.', 'empty'));
  const selected = bilateral.find(row => row.code === state.partner);
  renderScenario(identified, chosen);
  text('partner-detail', !totals && selected ?
    `${label(selected.code)} · ${format(selected.value)} ${unit()} · ${pct(share(selected.value, chosen))} of TCL · ${sourceFlag('TM', selected.flag)}` : '');

  const coverage = get('coverage');
  coverage.replaceChildren();
  metric(coverage, 'Known-partner coverage', pct(stats.coverage), stats.coverage !== null && stats.coverage > 100 ? 'TM exceeds the matching TCL total' : 'TM identified sum ÷ matching TCL total');
  metric(coverage, 'Top three share', pct(stats.topThree), 'Combined share of the national total');
  metric(coverage, 'Conditional HHI', stats.hhi === null ? '—' : stats.hhi.toFixed(3), 'Calculated among known partners');
  const special = bilateral.filter(row => ['historical', 'special'].includes(manifest.areas[row.code]?.kind))
    .filter(row => row.value !== null);
  metric(coverage, 'Historical and special partners', special.length ? format(special.reduce((sum, row) => sum + row.value!, 0)) + ' ' + unit() : '—', 'Excludes World and regional aggregates');
  const aggregate = national.find(row => row.code === '5000');
  if (totals) metric(coverage, 'FAOSTAT World total', format(aggregate?.value) + ' ' + unit(), aggregate ? sourceFlag('TCL', aggregate.flag) : 'Unavailable');

  const data = totals ? national : bilateral;
  text('table-caption', `${data.length} source rows · ${ranking.length} ranked countries and territories · ${unit()} · ${state.year} · FAOSTAT ${totals ? 'TCL' : 'TM'}`);
  const table = get('table');
  if (!data.length) table.replaceChildren(el('p', 'No observations for these filters.', 'empty'));
  else table.replaceChildren(makeTable([totals ? 'Reporting area' : 'Trading partner', 'Area type', `Observation (${unit()})`, 'National share', 'FAOSTAT flag', ...(totals ? ['Source note'] : [])],
    data.map(row => {
      const action = el('button', label(row.code), 'text-button');
      action.type = 'button';
      action.addEventListener('click', () => change(totals ? {country: row.code, partner: ''} : {partner: row.code}));
      const kind = manifest.areas[row.code]?.kind ?? 'unmapped';
      return [totals && !['country', 'historical'].includes(kind) ? label(row.code) : action, kind, format(row.value),
        totals || kind !== 'country' ? '—' : pct(share(row.value, chosen)), sourceFlag(totals ? 'TCL' : 'TM', row.flag),
        ...(totals ? [row.note ?? ''] : [])];
    }), 'Trade observations'));
  get<HTMLButtonElement>('csv').disabled = !data.length;
  updateMap();
}

function renderScenario(identified: Datum[], total: number | null) {
  const candidates = identified.filter(row => row.value !== null && row.value > 0);
  const panel = get('scenario');
  panel.hidden = state.view !== 'flows' || state.flow !== 'i' || !candidates.length;
  if (panel.hidden) return;
  const selected = get<HTMLSelectElement>('scenario-partner');
  const previous = selected.value;
  options(selected, candidates.map(row => [row.code, label(row.code)]));
  if (candidates.some(row => row.code === state.partner)) selected.value = state.partner;
  else if (candidates.some(row => row.code === previous)) selected.value = previous;
  const slider = get<HTMLInputElement>('scenario-reduction');
  const update = () => {
    const row = candidates.find(row => row.code === selected.value);
    const result = exposure(row?.value ?? null, Number(slider.value), total);
    text('scenario-percent', slider.value + '%');
    const box = get('scenario-result');
    box.replaceChildren();
    metric(box, 'Direct import loss', format(result.amount) + ' ' + unit(), row ? sourceFlag('TM', row.flag) : undefined);
    metric(box, 'Share of national imports', pct(result.share), 'FAOSTAT TCL denominator');
  };
  selected.onchange = slider.oninput = update;
  update();
}

async function renderFoodBalances(snapshot: State, signal: AbortSignal) {
  const food = manifest.foodBalances;
  const product = food?.products[snapshot.item];
  const panel = get('food-panel');
  panel.hidden = !food || !product;
  if (!food || !product) return;
  text('food-caption', `${product.label} · ${snapshot.year} · ${food.unit} · FAOSTAT FBS (${manifest.sources.FBS?.release.slice(0, 10)})`);
  const body = get('food-data');
  body.replaceChildren(el('p', 'Loading food balance quantities…'));
  const all = food.years[product.code]?.includes(snapshot.year) ?
    await read(`data/food-balances/${product.code}/${snapshot.year}.json`, foodValid, signal) : {};
  if (signal.aborted || snapshot !== state) return;
  const row = all[snapshot.country];
  body.replaceChildren();
  if (!row) {
    body.append(el('p', 'No Food Balances observation for this country and year.'));
    return;
  }
  const {supply, dependency, selfSufficiency} = foodRatios(row.P?.[0] ?? null, row.M?.[0] ?? null, row.X?.[0] ?? null);
  const figures = el('div', undefined, 'food-metrics');
  metric(figures, 'Import dependency', pct(dependency));
  metric(figures, 'Self-sufficiency', pct(selfSufficiency));
  body.append(figures);
  if ((dependency ?? 0) > 100 || (selfSufficiency ?? 0) > 100) body.append(el('p', 'A ratio above 100% can occur when exports reduce apparent supply.'));
  const details = el('details');
  details.append(el('summary', 'Quantities, flags and denominator'));
  const fields = [['P', 'Production'], ['M', 'Imports'], ['X', 'Exports'], ['S', 'Domestic supply'], ['V', 'Stock variation']] as const;
  const amounts = fields.map(([key, name]) => [name, format(row[key]?.[0]), food.flags[row[key]?.[1] ?? ''] ?? '—']);
  amounts.push(['Apparent supply (P + M − X)', format(supply), 'Calculated']);
  details.append(makeTable(['Food Balances element', food.unit, 'Source flag'], amounts, 'Food balance quantities'),
    el('p', 'Both ratios divide by apparent supply when it is positive and all three inputs are nonnegative. Stock movements can make apparent supply differ from FAOSTAT domestic supply. Food-balance product groups can include processed equivalents. These ratios measure supply composition.'));
  body.append(details);
}

async function renderPortfolio(snapshot: State, signal: AbortSignal) {
  const portfolio = get<HTMLDetailsElement>('portfolio');
  if (!portfolio.open) return;
  const measure = `${snapshot.flow}${snapshot.measure}`;
  const body = get('portfolio-data');
  text('portfolio-caption', `${label(snapshot.country)} · ${snapshot.year} · ${flowName()} · ${unit()} · FAOSTAT TCL`);
  body.replaceChildren(el('p', 'Loading commodity totals…'));
  const items = await Promise.all(Object.entries(manifest.items).map(async ([code, item]) => {
    const totals = await getTotals(code, snapshot.year, signal);
    const row = totals.find(row => row[0] === snapshot.country && row[1] === measure);
    return {code, item: item.label, value: row?.[2] ?? null, flag: row?.[3] ?? ''};
  }));
  if (signal.aborted || snapshot !== state) return;
  items.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || a.item.localeCompare(b.item));
  body.replaceChildren(makeTable(['Commodity', unit(), 'FAOSTAT flag'], items.map(item => {
    const button = el('button', item.item, 'text-button');
    button.type = 'button';
    button.addEventListener('click', () => change({item: item.code, partner: ''}));
    return [button, format(item.value), sourceFlag('TCL', item.flag)];
  }), 'Pilot commodity portfolio'));
}

async function getTotals(item: string, period: number, signal: AbortSignal) {
  if (!manifest.years.TCL[item]?.includes(period)) return [];
  return read(`data/totals/${item}/${period}.json`, totalsValid, signal);
}

async function renderTrend(snapshot: State, signal: AbortSignal) {
  const trend = get('trend');
  trend.replaceChildren(el('p', 'Loading annual totals…'));
  get('trend-table').replaceChildren();
  text('trend-caption', `${label(snapshot.country)} · ${manifest.items[snapshot.item].label} · ${unit()} · FAOSTAT TCL`);
  const years = availableYears(snapshot.item);
  const periods = Array.from({length: years[0] - years.at(-1)! + 1}, (_, index) => years.at(-1)! + index);
  const key = keyFor();
  const rows = manifest.nationalReporters[snapshot.item]?.includes(snapshot.country)
    ? await read(`data/history/${snapshot.item}/${snapshot.country}.json`, partnersValid, signal) : [];
  const byPeriod = new Map(rows.filter(row => row[1] === key).map(row => [row[0], row]));
  const observations = periods.map(period => {
    const row = byPeriod.get(period);
    return {period, value: row?.[3] ?? null, flag: row?.[4] ?? ''};
  });
  if (signal.aborted || snapshot !== state) return;
  const values = observations.flatMap(row => row.value === null ? [] : [row.value]);
  if (!values.length) {
    trend.replaceChildren(el('p', 'No national series for these filters.'));
    return;
  }
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const x = (index: number) => 58 + index * 492 / Math.max(1, periods.length - 1);
  const y = (value: number) => 115 - 91 * (value - low) / (high - low || 1);
  const chart = svg('svg', {viewBox: '0 0 572 146', role: 'img', 'aria-label': 'Annual trade totals with gaps for missing observations'});
  for (const value of new Set([low, (low + high) / 2, high])) {
    chart.append(svg('line', {x1: 58, x2: 550, y1: y(value), y2: y(value), class: 'chart-grid'}));
    const tick = svg('text', {x: 50, y: y(value) + 4, 'text-anchor': 'end', class: 'chart-label'});
    tick.textContent = format(value, compact);
    chart.append(tick);
  }
  let previous: number | null = null;
  observations.forEach(({period, value, flag}, index) => {
    if (index % Math.max(1, Math.ceil(periods.length / 6)) === 0 || index === periods.length - 1) {
      const tick = svg('text', {x: x(index), y: 138, 'text-anchor': 'middle', class: 'chart-label'});
      tick.textContent = String(period);
      chart.append(tick);
    }
    if (value !== null) {
      if (previous !== null) chart.append(svg('line', {x1: x(index - 1), y1: y(previous), x2: x(index), y2: y(value), class: 'trend-line'}));
      const dot = svg('circle', {cx: x(index), cy: y(value), r: period === snapshot.year ? 5 : 3, class: 'trend-dot'});
      const title = svg('title');
      title.textContent = `${period} · ${format(value)} ${unit()} · ${sourceFlag('TCL', flag)}`;
      dot.append(title);
      chart.append(dot);
    }
    previous = value;
  });
  trend.replaceChildren(chart);
  get('trend-table').replaceChildren(makeTable(['Year', unit(), 'FAOSTAT flag', 'Year-on-year change'],
    observations.map(({period, value, flag}, index) =>
      [String(period), format(value), sourceFlag('TCL', flag), pct(growth(value, observations[index - 1]?.value ?? null))]), 'Annual values'));
}

async function render() {
  active?.abort();
  active = new AbortController();
  const {signal} = active;
  const snapshot = state;
  syncControls();
  get('retry').hidden = true;
  get('explorer').hidden = false;
  const needsLoad = !loaded || loaded.item !== state.item || loaded.year !== state.year || loaded.country !== state.country;
  if (needsLoad) {
    get('explorer').classList.add('loading');
    get('explorer').setAttribute('aria-busy', 'true');
    get<HTMLButtonElement>('csv').disabled = true;
    text('status', 'Loading trade observations…');
  }
  try {
    if (needsLoad) {
      const [totals, partners] = await Promise.all([getTotals(snapshot.item, snapshot.year, signal),
        manifest.reporters[snapshot.item]?.includes(snapshot.country)
          ? read(`data/partners/${snapshot.item}/${snapshot.country}.json`, partnersValid, signal) : []]);
      if (signal.aborted) return;
      currentTotals = totals;
      currentPartners = partners;
    }
    populate();
    text('status', manifest.fixture ? 'Synthetic test fixture. These figures are not official statistics.' :
      `${manifest.items[state.item].label} · ${state.year} · ${label(state.country)}`);
    get('explorer').classList.remove('loading');
    get('explorer').removeAttribute('aria-busy');
    void renderFoodBalances(snapshot, signal).catch(() => {
      if (!signal.aborted) text('food-data', 'Food Balances could not be loaded.');
    });
    void renderPortfolio(snapshot, signal).catch(() => {
      if (!signal.aborted) text('portfolio-data', 'Commodity totals could not be loaded.');
    });
    void renderTrend(snapshot, signal).catch(() => {
      if (!signal.aborted) get('trend').replaceChildren(el('p', 'Annual totals could not be loaded.'));
    });
  } catch (error) {
    if (signal.aborted) return;
    get('explorer').removeAttribute('aria-busy');
    text('status', error instanceof Error ? error.message : 'Trade data could not be loaded.');
    get('retry').hidden = false;
  }
}

function exportData() {
  if (loaded !== state) return;
  const totals = state.view === 'totals';
  const {national, bilateral} = tradeData();
  const rows: (string | number | null)[][] = [['source', 'release', 'year', 'item_code', 'item', 'direction',
    'reporter_code', 'reporter', 'partner_code', 'partner', 'area_type', 'value', 'unit', 'flag', 'note']];
  for (const row of totals ? national : bilateral) {
    const domain = totals ? 'TCL' : 'TM';
    const reporter = totals ? row.code : state.country;
    rows.push([`FAOSTAT ${domain}`, manifest.sources[domain].release, state.year, state.item,
      manifest.items[state.item].label, flowName(), reporter, label(reporter), totals ? '' : row.code,
      totals ? '' : label(row.code), manifest.areas[row.code]?.kind ?? 'unmapped', row.value, state.measure === 'v' ? '1000 USD' : 't', row.flag, row.note ?? '']);
  }
  download(`faostat-${state.item}-${state.year}-${state.view}.csv`,
    '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n', 'text/csv;charset=utf-8');
}

function wireUp() {
  wireUpDone = true;
  search(country, countryOptions, code => change({country: code, partner: ''}));
  search(commodity, itemOptions, code => change({item: code, year: 0, partner: ''}));
  document.querySelector('form')?.addEventListener('submit', event => event.preventDefault());
  year.addEventListener('change', () => change({year: Number(year.value), partner: ''}));
  for (const key of ['flow', 'measure', 'view'] as const) {
    document.querySelectorAll<HTMLButtonElement>(`[data-${key}]`).forEach(button =>
      button.addEventListener('click', () => change({[key]: button.dataset[key]})));
  }
  get('portfolio').addEventListener('toggle', () => {
    if (active && loaded === state) {
      const signal = active.signal;
      void renderPortfolio(state, signal).catch(() => {
        if (!signal.aborted) text('portfolio-data', 'Commodity totals could not be loaded.');
      });
    }
  });
  limit.addEventListener('change', () => { if (loaded === state) populate(); });
  get('reset').addEventListener('click', () => {
    zoom = 1;
    pan = [0, 0];
    change(defaults);
  });
  get('share').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      text('status', 'Link copied to clipboard.');
    } catch {
      const field = el('input');
      field.value = location.href;
      field.readOnly = true;
      field.setAttribute('aria-label', 'Shareable link');
      get('status').replaceChildren(field);
      field.select();
    }
  });
  get('zoom-in').addEventListener('click', () => { zoom = Math.min(5, zoom * 1.3); updateMap(); });
  get('zoom-out').addEventListener('click', () => { zoom = Math.max(1, zoom / 1.3); updateMap(); });
  get('map-reset').addEventListener('click', () => { zoom = 1; pan = [0, 0]; updateMap(); });
  const pans: Record<string, [number, number]> = {up: [0, 55], left: [55, 0], down: [0, -55], right: [-55, 0]};
  document.querySelectorAll<HTMLButtonElement>('[data-pan]').forEach(button => button.addEventListener('click', () => {
    const [x, y] = pans[button.dataset.pan!];
    pan = [Math.max(-900, Math.min(900, pan[0] + x)), Math.max(-460, Math.min(460, pan[1] + y))];
    updateMap();
  }));
  get('csv').addEventListener('click', exportData);
  get('metadata').addEventListener('click', () => download('faostat-metadata.json',
    JSON.stringify({...manifest, selection: state, unit: unit()}, null, 2), 'application/json'));
  window.addEventListener('popstate', () => { state = fromUrl(); void render(); });
}

async function initMap() {
  try {
    world = await loadWorld();
    get('map-error').hidden = true;
    updateMap();
  } catch {
    get('map-error').hidden = false;
  }
}

async function init() {
  get('retry').hidden = true;
  try {
    manifest = await read('data/manifest.json', manifestValid);
    state = fromUrl();
    countryOptions = Object.entries(manifest.areas).filter(([, area]) => ['country', 'historical'].includes(area.kind))
      .map(([code, area]): [string, string] => [code, area.label]).sort((a, b) => a[1].localeCompare(b[1]));
    itemOptions = Object.entries(manifest.items).map(([code, item]): [string, string] => [code, item.label])
      .sort((a, b) => a[1].localeCompare(b[1]));
    options(get('countries'), countryOptions.map(([, name]) => [name, name]));
    options(get('commodities'), itemOptions.map(([, name]) => [name, name]));
    text('vintage', `FAO. FAOSTAT: Detailed Trade Matrix (${manifest.sources.TM.release.slice(0, 10)}) and Crops and livestock products (${manifest.sources.TCL.release.slice(0, 10)}). Accessed ${manifest.retrieved?.slice(0, 10) ?? 'on an unrecorded date'}. Licence: ${manifest.licence}. Filtered and repackaged for this explorer.`);
    if (!wireUpDone) wireUp();
    void initMap();
    await render();
  } catch (error) {
    text('status', error instanceof Error ? `${error.message}. A built FAOSTAT snapshot is required.` : 'Could not initialise the explorer.');
    get('retry').hidden = false;
  }
}

get('retry').addEventListener('click', () => { void (manifest ? render() : init()); });
get('retry-map').addEventListener('click', () => { void initMap(); });
void init();
