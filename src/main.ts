import './style.css';
import branding from '../config/branding.json';
import {csvCell, download, foodValid, manifestValid, partnersValid, read, regionsValid, totalsValid} from './data';
import type {Key, Manifest, Partner, Total} from './data';
import {balance, concentration, exposure, foodRatios, growth, mirrorDiscrepancy, seriesGrowth, share, unitValue} from './metrics';
import {colours, diverging, drawMap, exportSvg, loadWorld, negativeColour, svg} from './map';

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
      <div class="year-filter"><div><label for="year">Year</label><select id="year"></select></div><button id="animate-year" type="button" aria-pressed="false" aria-label="Animate years">▶</button></div>
      <fieldset><legend>Trade flow</legend><div class="segments"><button type="button" data-flow="i">Imports</button><button type="button" data-flow="e">Exports</button></div></fieldset>
      <fieldset><legend>Measure</legend><div class="segments"><button type="button" data-measure="v">Value</button><button type="button" data-measure="q">Quantity</button></div></fieldset>
    </form>
    <div class="workspace">
      <section class="card map-card" aria-labelledby="map-heading">
        <div class="map-header">
          <div><h2 id="map-heading">Trade map</h2><p id="map-caption"></p></div>
          <div class="segments"><button type="button" data-view="flows">Flows</button><button type="button" data-view="totals">Totals</button><button type="button" data-view="change">Change</button></div>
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
        <div class="map-footer"><div id="legend"></div><div class="map-links"><button type="button" id="map-svg">Download map (SVG)</button><a href="https://www.naturalearthdata.com/">Natural Earth boundaries</a></div></div>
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
      <section class="card analytics" aria-labelledby="trend-heading"><h2 id="trend-heading">Annual trend</h2><p id="trend-caption"></p><div id="trend"></div><p id="trend-summary" class="trend-summary"></p><details><summary>Annual values</summary><div id="trend-table"></div></details></section>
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
        <details><summary>Other observed exporters</summary><div id="alternative-data"></div></details>
      </section>
    </div>

    <details class="card analytics observations" id="regions" hidden>
      <summary>Regional trade</summary><p id="regions-caption"></p><div id="region-data"></div>
    </details>

    <section class="card analytics observations" id="mirror" hidden aria-labelledby="mirror-heading">
      <h2 id="mirror-heading">Compare mirror declarations</h2><p id="mirror-caption"></p><div id="mirror-data"></div>
      <p>Differences can reflect freight and insurance, timing, partner attribution or re-exports. The selected reporting perspective still determines the map and CSV.</p>
    </section>

    <details class="card analytics observations" id="comparison">
      <summary>Compare up to four countries</summary><p id="comparison-caption"></p>
      <div class="compare-inputs">
        <label>Country 2<select id="compare-2"></select></label>
        <label>Country 3<select id="compare-3"></select></label>
        <label>Country 4<select id="compare-4"></select></label>
      </div><div id="comparison-data"></div>
    </details>

    <section id="observations" class="card observations" aria-labelledby="table-heading">
      <div class="table-header"><div><h2 id="table-heading">Trade observations</h2><p id="table-caption"></p></div><div class="download-actions"><button type="button" id="csv">Download CSV</button><button type="button" id="metadata">Metadata JSON</button><button type="button" id="brief">Country brief</button></div></div>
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
    <p>Value is nominal thousands of US dollars (1,000 USD). Quantities are tonnes (t). Matched unit values divide trade USD by positive tonnes from the same source records. Composition can change across countries and years. Rankings include numeric current-country and territory observations. Ties share rank and are ordered by FAOSTAT code. Historical, aggregate and special areas remain in the bilateral table and are excluded from country rankings and concentration. On the totals and change maps, hatching marks areas without an eligible observation and dark grey marks negative corrections. The selected country has an outline. The annual trend reports compound annual growth between the first and last numeric observations and states any missing intermediate years. Map downloads embed the title, legend, source, vintage and link.</p>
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
  view: 'flows' | 'totals' | 'change'; partner: string; scale: 'linear' | 'log'};
type Datum = {code: string; value: number | null; flag: string; note?: string};
let manifest: Manifest;
let state: State;
let world: Awaited<ReturnType<typeof loadWorld>> | undefined;
let active: AbortController | undefined;
let zoom = 1;
let pan: [number, number] = [0, 0];
let currentTotals: Total[] = [];
let currentPartners: Partner[] = [];
let previousTotals: Total[] = [];
let baselineYear: number | undefined;
let yearTimer: number | undefined;
let loaded: State | undefined;
let legendSummary = '';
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
    view: raw.view === 'totals' || raw.view === 'change' ? raw.view : 'flows', scale: raw.scale === 'linear' ? 'linear' : 'log',
    partner: raw.partner && Object.hasOwn(manifest.areas, raw.partner) ? raw.partner : ''};
}

function fromUrl() {
  const params = new URLSearchParams(location.search);
  return validState({...(Object.fromEntries(params) as Partial<State>), year: Number(params.get('year'))});
}

function change(update: Partial<State>) {
  stopAnimation();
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
  const totals = state.view !== 'flows';
  const changeMode = state.view === 'change';
  const mapNational = new Map(national.filter(row => row.value !== null && manifest.areas[row.code]?.kind === 'country')
    .flatMap(row => {
      const previous = previousTotals.find(record => record[0] === row.code && record[1] === keyFor())?.[2];
      if (changeMode && (previous == null || baselineYear !== state.year - 1)) return [];
      return [[row.code, changeMode ? row.value! - previous! : row.value!] as [string, number]];
    }));
  const worldIds = new Set(world.features.map(feature => feature.properties.id));
  const mapped = (code: string) => worldIds.has(manifest.areas[code]?.iso ?? '');
  const rendered = flows.filter(row => row.code !== state.country && mapped(row.code) && mapped(state.country));
  drawMap(map, {world, areas: manifest.areas, reporter: state.country, partner: state.partner,
    flows: rendered, national: mapNational, totals, change: changeMode, importing: state.flow === 'i', scale: state.scale, zoom, pan,
    describe: (code, mode) => {
      const row = (mode === 'bilateral' ? bilateral : national).find(candidate => candidate.code === code);
      const source = mode === 'bilateral' ? 'TM' : 'TCL';
      if (changeMode && mode === 'national') {
        const delta = mapNational.get(code);
        const previous = previousTotals.find(record => record[0] === code && record[1] === keyFor());
        const result = delta === undefined ? 'Change unavailable' : `${format(delta)} ${unit()}`;
        return `${label(code)} · ${state.year - 1}–${state.year} · ${result} · FAOSTAT TCL${previous && row ? ` · ${sourceFlag('TCL', previous[3])} / ${sourceFlag('TCL', row.flag)}` : ''}`;
      }
      return `${label(code)} · ${state.year} · ${row?.value == null ? 'Unavailable' : `${format(row.value)} ${unit()}`} · FAOSTAT ${source}${row ? ' · ' + sourceFlag(source, row.flag) : ''}`;
    },
    onSelect: code => change({country: code, partner: ''}), onPartner: code => change({partner: code})});
  const legend = get('legend');
  if (changeMode) {
    const steps = el('span', undefined, 'legend-steps');
    diverging.forEach(colour => {
      const chip = el('i');
      chip.style.backgroundColor = colour;
      steps.append(chip);
    });
    const max = Math.max(0, ...[...mapNational.values()].map(Math.abs));
    const labels = [`Decrease above ${format(max / 2)}`, `Decrease up to ${format(max / 2)}`, 'No change',
      `Increase up to ${format(max / 2)}`, `Increase above ${format(max / 2)}`];
    [...steps.children].forEach((chip, index) => { (chip as HTMLElement).title = `${labels[index]} ${unit()}`; });
    const range = mapNational.size ?
      `−${format(max)} to +${format(max)} ${unit()} · symmetric scale centred on zero` : 'No comparable previous-year observations';
    legend.replaceChildren(steps, el('span', range), missingKey());
    legendSummary = `${range}. Hatched: no comparable observation in both years.`;
  } else if (totals) {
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
    const range = `0–${format(highest)} ${unit()} · breaks vary by view`;
    legend.replaceChildren(steps, el('span', range), missingKey());
    const negatives = [...mapNational.values()].filter(value => value < 0).length;
    if (negatives) {
      const key = el('span', undefined, 'legend-key');
      const chip = el('i');
      chip.style.backgroundColor = negativeColour;
      key.append(chip, `Negative correction (${negatives})`);
      legend.append(key);
    }
    legend.append(scale);
    legendSummary = `${range}. ${state.scale === 'log' ? 'Logarithmic, log(1 + x)' : 'Linear'} scale, five equal intervals. Hatched: no data.${negatives ? ' Dark grey: negative correction.' : ''}`;
  } else {
    const displayed = rendered.reduce((sum, row) => sum + row.value, 0);
    const denominator = identified.filter(row => row.value !== null);
    const omitted = denominator.length && denominator.every(row => row.value! >= 0) ?
      share(displayed, denominator.reduce((sum, row) => sum + row.value!, 0)) : null;
    const links = `${rendered.length} mapped links · ${omitted === null ? 'omitted share unavailable' : `${pct(100 - omitted)} of identified trade omitted`}`;
    legend.replaceChildren(el('span', '⟶', 'line-key'), el('span', links));
    if (bilateral.length && !mapped(state.country)) legend.append(el('span', '· Reporter has no map geometry'));
    legendSummary = `${links}. Arrows point from ${state.flow === 'i' ? 'supplier to importer' : 'exporter to destination'}; width is proportional to the square root of the value. Lines are schematic links, not shipping routes.`;
  }
}

function missingKey() {
  const key = el('span', undefined, 'legend-key');
  key.append(el('i', undefined, 'legend-missing'), 'No data');
  return key;
}

function exportMap() {
  if (!world || loaded !== state) return;
  const vintage = `TM ${manifest.sources.TM.release.slice(0, 10)}, TCL ${manifest.sources.TCL.release.slice(0, 10)}`;
  const notes = [
    `Legend: ${legendSummary}`,
    `Source: FAO. FAOSTAT (${vintage}). Accessed ${manifest.retrieved?.slice(0, 10) ?? 'on an unrecorded date'}. ${manifest.licence}. Filtered and repackaged by ${branding.siteName}; no FAO endorsement.`,
    'Boundaries: Natural Earth; boundaries and names imply no position on legal status.',
    location.href,
  ];
  if (manifest.fixture) notes.unshift('SYNTHETIC TEST FIXTURE. These figures are not official statistics.');
  const title = `${get('map-heading').textContent} · ${label(state.country)}`;
  download(`faostat-map-${state.item}-${state.country}-${state.year}-${state.view}.svg`,
    exportSvg(map, title, get('map-caption').textContent ?? '', notes), 'image/svg+xml;charset=utf-8');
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
  const totals = state.view !== 'flows';
  const {bilateral, national, ranking, nationalTotal, identified} = tradeData();
  const chosen = nationalTotal?.value ?? null;
  const nationalValue = (key: Key) => currentTotals.find(row => row[0] === state.country && row[1] === key)?.[2] ?? null;
  const imports = nationalValue(`i${state.measure}`);
  const exports = nationalValue(`e${state.measure}`);
  const stats = concentration(identified.map(row => row.value), chosen);
  text('map-heading', state.view === 'change' ? 'Change since previous year' : totals ? 'National trade totals' : `Trade ${flowName()} map`);
  text('map-caption', `${manifest.items[state.item].label} · ${state.view === 'change' ? `${state.year - 1}–${state.year}` : state.year} · ${unit()} · FAOSTAT ${totals ? 'TCL' : 'TM'}`);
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
  else table.replaceChildren(makeTable([totals ? 'Reporting area' : 'Trading partner', 'Area type', `Observation (${unit()})`, 'National share', 'FAOSTAT flag', 'Matched USD/t', ...(totals ? ['Source note'] : []),
    ...(state.view === 'change' ? ['Previous year', 'Previous FAOSTAT flag', 'Change'] : [])],
    data.map(row => {
      const action = el('button', label(row.code), 'text-button');
      action.type = 'button';
      action.addEventListener('click', () => change(totals ? {country: row.code, partner: ''} : {partner: row.code}));
      const kind = manifest.areas[row.code]?.kind ?? 'unmapped';
      const prior = state.view === 'change' && baselineYear === state.year - 1 ?
        previousTotals.find(record => record[0] === row.code && record[1] === keyFor()) : undefined;
      return [totals && !['country', 'historical'].includes(kind) ? label(row.code) : action, kind, format(row.value),
        totals || kind !== 'country' ? '—' : pct(share(row.value, chosen)), sourceFlag(totals ? 'TCL' : 'TM', row.flag),
        observedUnitValue(row.code, totals), ...(totals ? [row.note ?? ''] : []),
        ...(state.view === 'change' ? [format(prior?.[2]), prior ? sourceFlag('TCL', prior[3]) : 'Unavailable',
          format(balance(row.value, prior?.[2] ?? null))] : [])];
    }), 'Trade observations'));
  get<HTMLButtonElement>('csv').disabled = !data.length;
  populateComparison();
  updateMap();
}

function observedUnitValue(code: string, totals: boolean) {
  const trade = (measure: 'v' | 'q') => {
    const key = `${state.flow}${measure}`;
    if (totals) {
      const row = currentTotals.find(row => row[0] === code && row[1] === key);
      return {value: row?.[2] ?? null, flag: row?.[3] ?? ''};
    }
    const row = currentPartners.find(row => row[0] === state.year && row[1] === key && row[2] === code);
    return {value: row?.[3] ?? null, flag: row?.[4] ?? ''};
  };
  const value = trade('v');
  const quantity = trade('q');
  const rate = unitValue(value.value, quantity.value);
  const span = el('span', format(rate));
  if (rate !== null) {
    const domain = totals ? 'TCL' : 'TM';
    span.title = `Value: ${sourceFlag(domain, value.flag)}. Quantity: ${sourceFlag(domain, quantity.flag)}.`;
  }
  return span;
}

const compareIds = ['compare-2', 'compare-3', 'compare-4'];

function populateComparison() {
  if (!get<HTMLDetailsElement>('comparison').open) return;
  const measure = keyFor();
  const measures = [`i${state.measure}`, `e${state.measure}`] as Key[];
  const selected = new Set([state.country, ...compareIds.map(id => get<HTMLSelectElement>(id).value).filter(Boolean)]);
  const rows = [...selected].map(code => {
    const totals = measures.map(key => currentTotals.find(row => row[0] === code && row[1] === key));
    const [imports, exports] = totals.map(row => row?.[2] ?? null);
    return {code, comparison: measure.startsWith('i') ? imports : exports, imports, exports, totals};
  });
  const maximum = Math.max(1, ...rows.map(row => row.comparison ?? 0));
  const body = get('comparison-data');
  text('comparison-caption', `${manifest.items[state.item].label} · ${state.year} · ${unit()} · FAOSTAT TCL`);
  body.replaceChildren(makeTable(['Reporter', 'Imports', 'Exports', 'Balance', `Relative ${flowName()}`, 'Import / export flags'],
    rows.map(({code, comparison, imports, exports, totals}) => {
      const bar = el('meter');
      bar.max = maximum;
      bar.value = Math.max(0, comparison ?? 0);
      bar.setAttribute('aria-label', `${label(code)} ${flowName()}`);
      return [label(code), format(imports), format(exports), format(balance(exports, imports)),
        comparison !== null && comparison >= 0 ? bar : '—',
        totals.map(row => row ? sourceFlag('TCL', row[3]) : 'Unavailable').join(' / ')];
    }), 'Compare country totals'));
}

async function renderRegions(snapshot: State, signal: AbortSignal) {
  const details = get<HTMLDetailsElement>('regions');
  const regions = manifest.regions;
  details.hidden = !regions;
  if (!regions || !details.open) return;
  const key = keyFor();
  const unitLabel = unit();
  text('regions-caption', `${manifest.items[snapshot.item].label} · ${snapshot.year} · ${flowName()} · ${unitLabel} · UN M49 regions and FAOSTAT TM/TCL`);
  const body = get('region-data');
  body.replaceChildren(el('p', 'Loading regional observations…'));
  const group = regions.years[snapshot.item]?.includes(snapshot.year) ?
    await read(`data/regions/${snapshot.item}/${snapshot.year}.json`, regionsValid, signal) : null;
  if (signal.aborted || snapshot !== state) return;
  body.replaceChildren();
  const flows = group?.flows.filter(row => row[0] === key) ?? [];
  if (!group || !flows.length) {
    body.append(el('p', 'No bilateral regional observations for these filters.'));
    return;
  }
  const regionNames = Object.entries(regions.names).sort((a, b) => a[1].localeCompare(b[1]));
  const rows = regionNames.map(([region, name]) => {
    const observed = flows.filter(row => row[1] === region);
    const within = observed.find(row => row[2] === region)?.[3] ?? null;
    const outside = observed.filter(row => row[2] !== region);
    const outsideSum = outside.length ? outside.reduce((sum, row) => sum + row[3], 0) : null;
    const total = observed.length ? observed.reduce((sum, row) => sum + row[3], 0) : null;
    const national = group.summaries.find(row => row[0] === key && row[1] === region);
    const eligible = observed.every(row => row[3] >= 0);
    return [name, format(within), format(outsideSum), pct(eligible ? share(within, total) : null),
      pct(eligible ? share(outsideSum, total) : null), pct(share(total, national?.[2] ?? null)),
      format(national?.[3])];
  });
  const notes = el('p', 'Shares use mapped bilateral TM observations. Coverage compares their sum with the sum of available TCL country totals. The figures use one declaration perspective and exclude self-pairs and FAOSTAT aggregate records.');
  body.append(makeTable(['Reporters in', 'Within region', 'Outside region', 'Within share', 'Outside share', 'TM / TCL coverage', 'TM reporters'],
    rows, 'Regional trade shares'), notes);
  const matrix = el('details');
  matrix.append(el('summary', 'Trade by partner region'),
    makeTable(['Reporting region', ...regionNames.map(([, name]) => name)], regionNames.map(([region, name]) =>
      [name, ...regionNames.map(([partner]) => format(flows.find(row => row[1] === region && row[2] === partner)?.[3]))]), 'Regional matrix'));
  body.append(matrix);
}

async function renderMirror(snapshot: State, signal: AbortSignal) {
  const panel = get('mirror');
  const partner = snapshot.partner;
  const chosen = currentPartners.find(row => row[0] === snapshot.year && row[1] === keyFor() && row[2] === partner);
  panel.hidden = snapshot.view !== 'flows' || !partner || !chosen || manifest.areas[partner]?.kind !== 'country';
  if (panel.hidden || !chosen) return;
  const importer = snapshot.flow === 'i' ? snapshot.country : partner;
  const exporter = snapshot.flow === 'e' ? snapshot.country : partner;
  text('mirror-caption', `${label(exporter)} → ${label(importer)} · ${manifest.items[snapshot.item].label} · ${snapshot.year} · ${unit()} · FAOSTAT TM`);
  const body = get('mirror-data');
  body.replaceChildren(el('p', 'Loading counterpart observations…'));
  const mirrorKey = `${snapshot.flow === 'i' ? 'e' : 'i'}${snapshot.measure}`;
  const counterpart = manifest.reporters[snapshot.item]?.includes(partner)
    ? await read(`data/partners/${snapshot.item}/${partner}.json`, partnersValid, signal) : [];
  if (signal.aborted || snapshot !== state) return;
  const opposite = counterpart.find(row => row[0] === snapshot.year && row[1] === mirrorKey && row[2] === snapshot.country);
  const imported = snapshot.flow === 'i' ? chosen : opposite;
  const exported = snapshot.flow === 'e' ? chosen : opposite;
  const difference = mirrorDiscrepancy(exported?.[3] ?? null, imported?.[3] ?? null);
  body.replaceChildren(makeTable(['Importer declaration', 'Exporter declaration', 'Absolute difference', 'Symmetric relative difference'],
    [[imported ? `${format(imported[3])} · ${sourceFlag('TM', imported[4])}` : 'Unavailable',
      exported ? `${format(exported[3])} · ${sourceFlag('TM', exported[4])}` : 'Unavailable',
      format(difference.absolute), pct(difference.relative)]], 'Mirror declarations'));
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
    const alternatives = currentTotals.filter(record => record[1] === `e${state.measure}` &&
      record[0] !== selected.value && record[0] !== state.country && manifest.areas[record[0]]?.kind === 'country' &&
      record[2] !== null && record[2] >= 0).sort((a, b) => b[2]! - a[2]! || a[0].localeCompare(b[0])).slice(0, 5);
    const candidateTable = makeTable(['Reporter', `Observed exports (${unit()})`, 'FAOSTAT flag'],
      alternatives.map(([code, , value, flag]) => [label(code), format(value), sourceFlag('TCL', flag)]), 'Observed alternative exporters');
    get('alternative-data').replaceChildren(el('p', 'Observed national exports in FAOSTAT TCL. Export volume does not measure available capacity.'),
      alternatives.length ? candidateTable : el('p', 'No eligible export totals for these filters.'));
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
  text('trend-summary', '');
  text('trend-caption', `${label(snapshot.country)} · ${manifest.items[snapshot.item].label} · ${unit()} · FAOSTAT TCL`);
  const years = availableYears(snapshot.item);
  const periods = Array.from({length: years[0] - years.at(-1)! + 1}, (_, index) => years.at(-1)! + index);
  const key = keyFor();
  const rows = manifest.nationalReporters[snapshot.item]?.includes(snapshot.country)
    ? await read(`data/history/${snapshot.item}/${snapshot.country}.json`, partnersValid, signal) : [];
  const byPeriod = new Map(rows.filter(row => row[1] === key).map(row => [row[0], row]));
  const partnerYears = new Map<number, (number | null)[]>();
  for (const [period, rowKey, partner, value] of currentPartners) {
    if (rowKey !== key || manifest.areas[partner]?.kind !== 'country') continue;
    const known = partnerYears.get(period) ?? [];
    known.push(value);
    partnerYears.set(period, known);
  }
  const observations = periods.map(period => {
    const row = byPeriod.get(period);
    const value = row?.[3] ?? null;
    const stats = concentration(partnerYears.get(period) ?? [], value);
    return {period, value, flag: row?.[4] ?? '', ...stats};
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
  const growthSummary = seriesGrowth(observations);
  text('trend-summary', growthSummary.rate === null ? 'Compound annual growth unavailable: it needs positive first and last observations in different years.' :
    `Compound annual growth ${growthSummary.start}–${growthSummary.end}: ${pct(growthSummary.rate)} a year` +
    (growthSummary.missing ? ` · ${growthSummary.missing} missing intermediate ${growthSummary.missing === 1 ? 'year' : 'years'}, so the rate spans a gap` : ''));
  get('trend-table').replaceChildren(makeTable(['Year', unit(), 'FAOSTAT flag', 'Year-on-year change', 'Known-partner coverage', 'Conditional HHI'],
    observations.map(({period, value, flag, coverage, hhi}, index) =>
      [String(period), format(value), sourceFlag('TCL', flag), pct(growth(value, observations[index - 1]?.value ?? null)),
        pct(coverage), hhi === null ? '—' : hhi.toFixed(3)]), 'Annual values'));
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
  const needsBaseline = state.view === 'change' && (needsLoad || baselineYear !== state.year - 1);
  if (needsLoad || needsBaseline) {
    get('explorer').classList.add('loading');
    get('explorer').setAttribute('aria-busy', 'true');
    get<HTMLButtonElement>('csv').disabled = true;
    text('status', 'Loading trade observations…');
  }
  try {
    if (needsLoad || needsBaseline) {
      const [totals, partners, earlier] = await Promise.all([
        needsLoad ? getTotals(snapshot.item, snapshot.year, signal) : currentTotals,
        needsLoad ? (manifest.reporters[snapshot.item]?.includes(snapshot.country)
          ? read(`data/partners/${snapshot.item}/${snapshot.country}.json`, partnersValid, signal) : []) : currentPartners,
        needsBaseline ? getTotals(snapshot.item, snapshot.year - 1, signal) : previousTotals,
      ]);
      if (signal.aborted) return;
      currentTotals = totals;
      currentPartners = partners;
      previousTotals = earlier;
      if (needsBaseline) baselineYear = snapshot.year - 1;
      else if (needsLoad) baselineYear = undefined;
    }
    populate();
    text('status', manifest.fixture ? 'Synthetic test fixture. These figures are not official statistics.' :
      `${manifest.items[state.item].label} · ${state.year} · ${label(state.country)}`);
    get('explorer').classList.remove('loading');
    get('explorer').removeAttribute('aria-busy');
    void renderRegions(snapshot, signal).catch(() => {
      if (!signal.aborted) text('region-data', 'Regional observations could not be loaded.');
    });
    void renderMirror(snapshot, signal).catch(() => {
      if (!signal.aborted) text('mirror-data', 'Counterpart observations could not be loaded.');
    });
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
  const totals = state.view !== 'flows';
  const {national, bilateral} = tradeData();
  const rows: (string | number | null)[][] = [['source', 'release', 'year', 'item_code', 'item', 'direction',
    'reporter_code', 'reporter', 'partner_code', 'partner', 'area_type', 'value', 'unit', 'flag', 'note']];
  if (state.view === 'change') rows[0].push('baseline_year', 'baseline_value', 'baseline_flag', 'change');
  for (const row of totals ? national : bilateral) {
    const domain = totals ? 'TCL' : 'TM';
    const reporter = totals ? row.code : state.country;
    const record = [`FAOSTAT ${domain}`, manifest.sources[domain].release, state.year, state.item,
      manifest.items[state.item].label, flowName(), reporter, label(reporter), totals ? '' : row.code,
      totals ? '' : label(row.code), manifest.areas[row.code]?.kind ?? 'unmapped', row.value, state.measure === 'v' ? '1000 USD' : 't', row.flag, row.note ?? ''];
    if (state.view === 'change') {
      const baseline = previousTotals.find(total => total[0] === row.code && total[1] === keyFor());
      record.push(state.year - 1, baseline?.[2] ?? null, baseline?.[3] ?? '', balance(row.value, baseline?.[2] ?? null));
    }
    rows.push(record);
  }
  download(`faostat-${state.item}-${state.year}-${state.view}.csv`,
    '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n', 'text/csv;charset=utf-8');
}

function stopAnimation() {
  window.clearInterval(yearTimer);
  yearTimer = undefined;
  const toggle = get<HTMLButtonElement>('animate-year');
  toggle.setAttribute('aria-pressed', 'false');
  toggle.setAttribute('aria-label', 'Animate years');
  toggle.textContent = '▶';
}

function toggleAnimation() {
  if (yearTimer !== undefined) {
    stopAnimation();
    return;
  }
  if (availableYears(state.item).length < 2) return;
  const toggle = get<HTMLButtonElement>('animate-year');
  toggle.setAttribute('aria-pressed', 'true');
  toggle.setAttribute('aria-label', 'Pause year animation');
  toggle.textContent = 'Ⅱ';
  const period = matchMedia('(prefers-reduced-motion: reduce)').matches ? 4000 : 2200;
  yearTimer = window.setInterval(() => {
    if (loaded !== state) return;
    const years = availableYears(state.item).reverse();
    const next = years[(years.indexOf(state.year) + 1) % years.length];
    const update = {...state, year: next, partner: ''};
    const params = new URLSearchParams(Object.entries(update).map(([key, value]) => [key, String(value)]));
    history.replaceState(null, '', `?${params}`);
    state = update;
    void render();
  }, period);
}

function wireUp() {
  wireUpDone = true;
  get('animate-year').addEventListener('click', toggleAnimation);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopAnimation(); });
  get('regions').addEventListener('toggle', () => {
    if (!active || loaded !== state) return;
    const signal = active.signal;
    void renderRegions(state, signal).catch(() => {
      if (!signal.aborted) text('region-data', 'Regional observations could not be loaded.');
    });
  });
  search(country, countryOptions, code => change({country: code, partner: ''}));
  search(commodity, itemOptions, code => change({item: code, year: 0, partner: ''}));
  document.querySelector('form')?.addEventListener('submit', event => event.preventDefault());
  year.addEventListener('change', () => change({year: Number(year.value), partner: ''}));
  for (const key of ['flow', 'measure', 'view'] as const) {
    document.querySelectorAll<HTMLButtonElement>(`[data-${key}]`).forEach(button =>
      button.addEventListener('click', () => change({[key]: button.dataset[key]})));
  }
  for (const id of compareIds) {
    const select = get<HTMLSelectElement>(id);
    options(select, [['', 'Choose a country'], ...countryOptions.filter(([code]) => manifest.areas[code].kind === 'country')]);
    select.addEventListener('change', populateComparison);
  }
  get('comparison').addEventListener('toggle', populateComparison);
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
  get('map-svg').addEventListener('click', exportMap);
  get('brief').addEventListener('click', () => {
    if (loaded !== state) return;
    const {identified, nationalTotal} = tradeData();
    const total = nationalTotal?.value ?? null;
    const stats = concentration(identified.map(row => row.value), total);
    const name = manifest.items[state.item].label;
    const totals = (direction: 'i' | 'e') => currentTotals.find(row => row[0] === state.country && row[1] === `${direction}${state.measure}`);
    const imports = totals('i');
    const exports = totals('e');
    const ranked = identified.filter(row => row.value !== null).slice(0, 10);
    const lines = [`${label(state.country)} — ${name} — ${state.year}`, '',
      `National imports: ${format(imports?.[2])} ${unit()} (${sourceFlag('TCL', imports?.[3] ?? '')})`,
      `National exports: ${format(exports?.[2])} ${unit()} (${sourceFlag('TCL', exports?.[3] ?? '')})`,
      `Balance: ${format(balance(exports?.[2] ?? null, imports?.[2] ?? null))} ${unit()}`,
      `Known-partner coverage for ${flowName()}: ${pct(stats.coverage)}`,
      `Conditional HHI: ${stats.hhi === null ? 'unavailable' : stats.hhi.toFixed(3)}`, '',
      `Top identified partners for reporter-declared ${flowName()}`,
      ...ranked.map(row => `- ${label(row.code)}: ${format(row.value)} ${unit()}, ${pct(share(row.value, total))} of national total (${sourceFlag('TM', row.flag)})`),
      ...(ranked.length ? [] : ['No eligible partner observations.']), '',
      `FAO FAOSTAT TM (${manifest.sources.TM.release}) and TCL (${manifest.sources.TCL.release})`,
      `Retrieved: ${manifest.retrieved ?? 'unrecorded'}. ${manifest.licence}.`,
      'Bilateral and national declarations may differ. Missing values are unavailable.', location.href];
    download(`country-brief-${state.country}-${state.item}-${state.year}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
  });
  get('metadata').addEventListener('click', () => download('faostat-metadata.json',
    JSON.stringify({...manifest, selection: state, unit: unit()}, null, 2), 'application/json'));
  window.addEventListener('popstate', () => { stopAnimation(); state = fromUrl(); void render(); });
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
