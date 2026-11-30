import './style.css';
import branding from '../config/branding.json';
import {csvCell, DataError, download, downloadBlob, foodValid, manifestValid, partnersValid, read, regionsValid, totalsValid} from './data';
import type {Key, Manifest, Partner, Total} from './data';
import {defaultLocale, locales, localisedBranding, resolveLocale} from './i18n';
import type {Locale} from './i18n';
import {balance, concentration, exposure, foodRatios, growth, mirrorDiscrepancy, seriesGrowth, share, unitValue} from './metrics';
import {applyView, colours, diverging, drawMap, exportSvg, loadWorld, negativeColour, svg} from './map';
import {categorical, columnsTooltip, drawColumns, drawRace, otherColour} from './charts';
import type {Entity} from './charts';
import {recordingType, recordSvgFrames, videoExtension} from './recorder';
import {colourSlots, ranked, rankingYear, ranks, raceRows, seriesFromPartners, seriesFromTotals, topCodes} from './topfive';
import type {Series} from './topfive';
import {matchChoice} from './text';
import {attachNavigation, initialView, panBy, zoomAt} from './viewport';
import type {View} from './viewport';

const lang = resolveLocale(location.search);
const t = locales[lang];
const brand = localisedBranding(branding, lang);
document.documentElement.lang = t.htmlLang;
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, character => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[character]!);
// Interface strings are trusted constants, but escaping keeps the template safe if a translation adds markup characters.
const h = (strings: TemplateStringsArray, ...values: string[]) =>
  strings.reduce((html, part, index) => html + part + (index < values.length ? escapeHtml(values[index]) : ''), '');
const languageQuery = () => {
  const params = new URLSearchParams(location.search);
  if (t.switchToLang === defaultLocale) params.delete('lang');
  else params.set('lang', t.switchToLang);
  return `?${params}`;
};

const root = document.querySelector<HTMLDivElement>('#app')!;
root.innerHTML = h`
<header class="site-header">
  <a class="brand" id="brand-link" href="#explore" aria-label="${t.home(brand.siteName)}">
    <svg viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#246346"/>
      <path d="M9 24c7 1 14-4 17-13-9 0-16 6-17 13Zm3 3c4-6 7-9 11-12" fill="none" stroke="#edf4e7" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
    <strong id="brand-name">${brand.siteName}</strong>
  </a>
  <nav aria-label="${t.mainNavigation}"><a class="current" href="#explore">${t.navExplore}</a><a href="#methodology">${t.navMethodology}</a></nav>
  <a id="language" class="language" href="${languageQuery()}" lang="${t.switchToLang}" hreflang="${t.switchToLang}" title="${t.switchToLabel}">${t.switchTo}</a>
  <span class="source-tag"><i></i> ${t.sourceTag}</span>
</header>
<main id="explore">
  <section class="intro">
    <div class="eyebrow"><span></span> ${t.eyebrow}</div>
    <h1 id="main-heading">${brand.heading}</h1>
    <p id="main-description">${brand.description}</p>
    <div class="intro-actions"><button id="share" type="button"><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M6.5 9.5 9.5 6.5M5 10l-1 1a2 2 0 0 0 3 3l3-3a2 2 0 0 0 0-3m1-2 1-1a2 2 0 0 0-3-3L6 5a2 2 0 0 0 0 3" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg> <span>${t.shareView}</span></button><button id="reset" type="button">${t.resetFilters}</button></div>
  </section>

  <div id="status" role="status" aria-live="polite">${t.loadingSnapshot}</div>
  <button id="retry" type="button" hidden>${t.retryLoading}</button>

  <div id="explorer" hidden>
    <form class="filters" aria-label="${t.tradeFilters}" autocomplete="off">
      <label>${t.reportingCountry}<input id="country" list="countries" spellcheck="false" placeholder="${t.searchCountries}"><datalist id="countries"></datalist></label>
      <label>${t.commodity}<input id="commodity" list="commodities" spellcheck="false" placeholder="${t.searchCommodities}"><datalist id="commodities"></datalist></label>
      <div class="year-filter"><div><label for="year">${t.year}</label><select id="year"></select></div><button id="animate-year" type="button" aria-pressed="false" aria-label="${t.animateYears}">▶</button></div>
      <fieldset><legend>${t.tradeFlow}</legend><div class="segments"><button type="button" data-flow="i">${t.imports}</button><button type="button" data-flow="e">${t.exports}</button></div></fieldset>
      <fieldset><legend>${t.measure}</legend><div class="segments"><button type="button" data-measure="v">${t.value}</button><button type="button" data-measure="q">${t.quantity}</button></div></fieldset>
    </form>
    <div class="workspace">
      <section class="card map-card" aria-labelledby="map-heading">
        <div class="map-header">
          <div><h2 id="map-heading">${t.tradeMap}</h2><p id="map-caption"></p></div>
          <div class="segments" role="group" aria-label="${t.mapViews}"><button type="button" data-view="flows">${t.viewFlows}</button><button type="button" data-view="totals">${t.viewTotals}</button><button type="button" data-view="change">${t.viewChange}</button></div>
        </div>
        <div class="map-canvas">
          <svg id="map" viewBox="0 25 900 445" role="img" aria-label="${t.mapLabel}"></svg>
          <div class="map-controls" role="group" aria-label="${t.mapControls}">
            <button type="button" id="zoom-in" aria-label="${t.zoomIn}">+</button>
            <button type="button" id="zoom-out" aria-label="${t.zoomOut}">−</button>
            <button type="button" id="map-reset" aria-label="${t.resetMap}">⌂</button>
            <div class="pan-controls">
              <button type="button" data-pan="up" aria-label="${t.panUp}">↑</button>
              <button type="button" data-pan="left" aria-label="${t.panLeft}">←</button>
              <button type="button" data-pan="down" aria-label="${t.panDown}">↓</button>
              <button type="button" data-pan="right" aria-label="${t.panRight}">→</button>
            </div>
          </div>
          <div id="map-error" hidden>${t.mapUnavailable} <button id="retry-map" type="button">${t.retryMap}</button></div>
        </div>
        <div class="map-footer"><div id="legend"></div><div class="map-links"><span class="map-hint">${t.mapHint}</span><button type="button" id="map-labels" aria-pressed="true">${t.mapLabels}</button><button type="button" id="map-svg">${t.downloadMap}</button><button type="button" id="map-video" title="${t.recordVideoTitle}">${t.recordVideo}</button><a href="https://www.naturalearthdata.com/">${t.boundariesLink}</a></div></div>
      </section>

      <aside class="card profile" aria-labelledby="profile-country">
        <div class="profile-top"><div class="eyebrow">${t.countryProfile}</div><h2 id="profile-country"></h2><p id="profile-item"></p></div>
        <div id="national-figure"></div>
        <div id="summary" class="summary"></div>
        <div class="ranking"><div class="ranking-heading"><h3 id="ranking-title"></h3><label>${t.show} <select id="limit"><option>5</option><option selected>10</option><option>20</option></select></label></div>
          <ol id="leaders"></ol>
          <p id="partner-detail" aria-live="polite"></p>
          <a id="table-jump" href="#observations">${t.viewAllObservations} <span aria-hidden="true">↓</span></a>
        </div>
      </aside>
    </div>

    <section class="card top-five" id="top-five" aria-labelledby="top-heading">
      <div class="top-header">
        <div><h2 id="top-heading">${t.topImportersTitle}</h2><p id="top-caption"></p></div>
        <div class="segments" role="group" aria-label="${t.topChartType}"><button type="button" data-top="columns" aria-pressed="true">${t.topColumns}</button><button type="button" data-top="race" aria-pressed="false">${t.topRace}</button></div>
      </div>
      <div id="top-legend" class="top-legend" role="group" aria-label="${t.topLegend}"></div>
      <div class="top-chart" tabindex="0" role="region" aria-label="${t.topChartRegion}"><svg id="top-chart" viewBox="0 0 900 250" role="img"></svg><div id="top-tip" class="chart-tip" hidden></div></div>
      <div id="race-controls" class="race-controls" hidden><button type="button" id="race-play" aria-pressed="false" aria-label="${t.playRace}">▶</button><label for="race-year">${t.raceYear}</label><input id="race-year" type="range" step="1"><output id="race-output" for="race-year"></output></div>
      <p id="top-note" class="top-note"></p>
      <div class="top-footer"><details><summary>${t.topTable}</summary><div id="top-table"></div></details><div class="download-actions"><button type="button" id="top-svg">${t.downloadChart}</button><button type="button" id="top-csv">${t.topCsv}</button><button type="button" id="top-video" title="${t.recordChartTitle}">${t.recordChartVideo}</button></div></div>
    </section>

    <div class="bottom-grid">
      <section class="card analytics" aria-labelledby="trend-heading"><h2 id="trend-heading">${t.annualTrend}</h2><p id="trend-caption"></p><div id="trend"></div><p id="trend-summary" class="trend-summary"></p><details><summary>${t.annualValues}</summary><div id="trend-table"></div></details></section>
      <section class="card analytics" aria-labelledby="coverage-heading"><h2 id="coverage-heading">${t.coverageHeading}</h2><p>${t.coverageIntro}</p><div id="coverage"></div></section>
    </div>

    <div class="bottom-grid" id="extensions">
      <section class="card analytics" id="food-panel" hidden aria-labelledby="food-heading">
        <h2 id="food-heading">${t.foodHeading}</h2><p id="food-caption"></p><div id="food-data"></div>
      </section>
      <section class="card analytics" id="scenario" hidden aria-labelledby="scenario-heading">
        <h2 id="scenario-heading">${t.scenarioHeading}</h2><p>${t.scenarioIntro}</p>
        <div class="scenario-inputs"><label>${t.supplier}<select id="scenario-partner"></select></label><label for="scenario-reduction">${t.reduction} <span id="scenario-percent">${t.percent('25')}</span><input id="scenario-reduction" type="range" min="0" max="100" value="25"></label></div>
        <div id="scenario-result" aria-live="polite"></div>
        <p>${t.scenarioNote}</p>
        <details><summary>${t.otherExporters}</summary><div id="alternative-data"></div></details>
      </section>
    </div>

    <details class="card analytics observations" id="regions" hidden>
      <summary>${t.regionalTrade}</summary><p id="regions-caption"></p><div id="region-data"></div>
    </details>

    <section class="card analytics observations" id="mirror" hidden aria-labelledby="mirror-heading">
      <h2 id="mirror-heading">${t.mirrorHeading}</h2><p id="mirror-caption"></p><div id="mirror-data"></div>
      <p>${t.mirrorNote}</p>
    </section>

    <details class="card analytics observations" id="comparison">
      <summary>${t.compareCountries}</summary><p id="comparison-caption"></p>
      <div class="compare-inputs">
        <label>${t.countryNumber(2)}<select id="compare-2"></select></label>
        <label>${t.countryNumber(3)}<select id="compare-3"></select></label>
        <label>${t.countryNumber(4)}<select id="compare-4"></select></label>
      </div><div id="comparison-data"></div>
    </details>

    <section id="observations" class="card observations" aria-labelledby="table-heading">
      <div class="table-header"><div><h2 id="table-heading">${t.tradeObservations}</h2><p id="table-caption"></p></div><div class="download-actions"><button type="button" id="csv">${t.downloadCsv}</button><button type="button" id="metadata">${t.metadataJson}</button><button type="button" id="brief">${t.countryBrief}</button></div></div>
      <div id="table"></div>
    </section>
    <details id="portfolio" class="card analytics observations">
      <summary>${t.pilotPortfolio}</summary><p id="portfolio-caption"></p><div id="portfolio-data"></div>
    </details>
  </div>

  <section id="methodology" class="methodology" aria-labelledby="methodology-heading">
    <h2 id="methodology-heading">${t.methodologyHeading}</h2>
    <p id="vintage"></p>
    <div id="methodology-text"></div>
    <p><a href="https://www.fao.org/faostat/en/#data/TM">${t.linkTradeMatrix}</a> · <a href="https://www.fao.org/faostat/en/#data/TCL">${t.linkCropsLivestock}</a> · <a href="https://www.fao.org/contact-us/terms/db-terms-of-use/en/">${t.linkTerms}</a></p>
  </section>
</main>
<footer class="site-footer"><span id="footer-name">${brand.siteName}</span><a href="https://github.com/bakodramane/Food-Trade-Navigator">${t.projectRepository}</a></footer>`;

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const country = get<HTMLInputElement>('country');
const commodity = get<HTMLInputElement>('commodity');
const year = get<HTMLSelectElement>('year');
const limit = get<HTMLSelectElement>('limit');
const map = document.querySelector<SVGSVGElement>('#map')!;
const number = new Intl.NumberFormat(t.locale, {maximumFractionDigits: 2});
const compact = new Intl.NumberFormat(t.locale, {notation: 'compact', maximumFractionDigits: 2});
const collator = new Intl.Collator(t.locale);
const format = (value: number | null | undefined, formatter = number) => (value == null ? '—' : formatter.format(value));
const pct = (value: number | null) => (value === null ? '—' : t.percent(format(value)));
const text = (id: string, value: string) => {
  get(id).textContent = value;
};
document.title = brand.siteName;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, value?: string, className?: string) => {
  const node = document.createElement(tag);
  if (value !== undefined) node.textContent = value;
  if (className) node.className = className;
  return node;
};
get('methodology-text').replaceChildren(...[...t.methodology, t.dataLabelsNote].filter(Boolean).map(paragraph => el('p', paragraph)));
/** Translate data-layer errors; other errors keep their own message. */
const errorText = (error: unknown) =>
  error instanceof DataError
    ? error.status === null
      ? t.unexpectedFormat(error.path)
      : t.couldNotLoad(error.path, error.status)
    : error instanceof Error
      ? error.message
      : null;

type State = {
  country: string;
  item: string;
  year: number;
  flow: 'i' | 'e';
  measure: 'v' | 'q';
  view: 'flows' | 'totals' | 'change';
  partner: string;
  scale: 'linear' | 'log';
};
type Datum = {code: string; value: number | null; flag: string; note?: string};
let manifest: Manifest;
let state: State;
let world: Awaited<ReturnType<typeof loadWorld>> | undefined;
let active: AbortController | undefined;
let mapView: View = initialView();
let currentTotals: Total[] = [];
let currentPartners: Partner[] = [];
let previousTotals: Total[] = [];
let baselineYear: number | undefined;
let yearTimer: number | undefined;
let loaded: State | undefined;
let legendSummary = '';
/** Country names beside the dots and values beside the arrows; an interface preference, not part of the shared view. */
let showLabels = true;
/** Video type the browser can record, or null; and the recording in progress, if any. */
const videoType = recordingType();
let recording: AbortController | undefined;
/** The "Top 5 over time" card: its data for the loaded view, chart type and race position. */
type TopFive = {
  snapshot: State;
  series: Series;
  years: number[];
  rankYear: number | null;
  slots: Map<string, number | null>;
  source: 'TM' | 'TCL';
  entities: Entity[];
  max: number;
};
let topFive: TopFive | undefined;
let topMode: 'columns' | 'race' = 'columns';
let raceYear = 0;
let raceTimer: number | undefined;
const topChart = () => document.querySelector<SVGSVGElement>('#top-chart')!;
const hhiFormat = new Intl.NumberFormat(t.locale, {minimumFractionDigits: 3, maximumFractionDigits: 3});
/** Move or zoom the map in place; a full redraw is only needed when the data or filters change. */
function setView(view: View) {
  mapView = view;
  applyView(map, view);
}
const defaults: State = {country: '59', item: '15', year: 0, flow: 'i', measure: 'v', view: 'flows', partner: '', scale: 'log'};
const label = (code: string) => manifest.areas[code]?.label ?? code;
const keyFor = (): Key => `${state.flow}${state.measure}`;
const unit = () => (state.measure === 'v' ? t.unitValue : t.unitQuantity);
const flowName = () => t.flowName(state.flow);
/** Query string for a state; the interface language rides along so shared links keep it. */
function query(next: State, locale: Locale = lang) {
  const params = new URLSearchParams(Object.entries(next).map(([key, value]) => [key, String(value)]));
  if (locale !== defaultLocale) params.set('lang', locale);
  return `?${params}`;
}
const availableYears = (item: string) =>
  [...new Set([...(manifest.years.TM[item] ?? []), ...(manifest.years.TCL[item] ?? [])])].sort((a, b) => b - a);

function validState(raw: Partial<State>): State {
  const item =
    raw.item && Object.hasOwn(manifest.items, raw.item)
      ? raw.item
      : Object.hasOwn(manifest.items, defaults.item)
        ? defaults.item
        : Object.keys(manifest.items)[0];
  const years = availableYears(item);
  const latestCommon = manifest.years.TM[item]?.filter(value => manifest.years.TCL[item]?.includes(value)).at(-1);
  const reporter =
    raw.country && Object.hasOwn(manifest.areas, raw.country) && ['country', 'historical'].includes(manifest.areas[raw.country].kind)
      ? raw.country
      : manifest.reporters[item]?.includes(defaults.country)
        ? defaults.country
        : (manifest.reporters[item]?.find(code => manifest.areas[code].kind === 'country') ?? defaults.country);
  return {
    item,
    country: reporter,
    year: raw.year && years.includes(raw.year) ? raw.year : (latestCommon ?? years[0]),
    flow: raw.flow === 'e' ? 'e' : 'i',
    measure: raw.measure === 'q' ? 'q' : 'v',
    view: raw.view === 'totals' || raw.view === 'change' ? raw.view : 'flows',
    scale: raw.scale === 'linear' ? 'linear' : 'log',
    partner: raw.partner && Object.hasOwn(manifest.areas, raw.partner) ? raw.partner : '',
  };
}

function fromUrl() {
  const params = new URLSearchParams(location.search);
  return validState({...(Object.fromEntries(params) as Partial<State>), year: Number(params.get('year'))});
}

function change(update: Partial<State>) {
  stopAnimation();
  if (Object.entries(update).every(([key, value]) => state[key as keyof State] === value)) return;
  state = validState({...state, ...update});
  history.pushState(null, '', query(state));
  void render();
}

function options(node: HTMLElement, values: [string, string][]) {
  node.replaceChildren(...values.map(([value, name]) => Object.assign(el('option', name), {value})));
}

let countryOptions: [string, string][];
let itemOptions: [string, string][];
let wireUpDone = false;
const choiceNames = (input: HTMLInputElement) => (input === country ? countryOptions : itemOptions).map(([, name]) => name);

/**
 * Searchable field backed by a native suggestion list. Browsers only suggest names matching the
 * text already in the box, so the field empties on focus (showing the current choice as a
 * placeholder) to list every name, and restores the choice if the user leaves it empty.
 * Picking a suggestion applies at once; typed text applies on Enter or when leaving the field.
 */
function search(input: HTMLInputElement, choices: [string, string][], onSelect: (code: string) => void) {
  const placeholder = input.placeholder;
  const apply = () => {
    const code = matchChoice(choices, input.value, t.locale);
    if (code) {
      input.setCustomValidity('');
      input.value = choices.find(([value]) => value === code)![1];
      onSelect(code);
    } else {
      input.setCustomValidity(t.chooseSuggestion);
      input.reportValidity();
    }
  };
  const reveal = () => {
    if (input.value !== input.defaultValue) return;
    input.placeholder = input.defaultValue || placeholder;
    input.value = '';
  };
  const restore = () => {
    input.placeholder = placeholder;
    if (!input.value.trim()) {
      input.value = input.defaultValue;
      input.setCustomValidity('');
    }
  };
  input.addEventListener('focus', reveal);
  input.addEventListener('pointerdown', () => {
    if (document.activeElement === input) reveal();
  });
  input.addEventListener('blur', restore);
  input.addEventListener('input', event => {
    input.setCustomValidity('');
    // Choosing from the suggestion list replaces the whole value: apply it without waiting for Enter.
    const picked = !(event instanceof InputEvent) || event.inputType === 'insertReplacementText';
    if (picked && choices.some(([, name]) => name === input.value)) apply();
  });
  input.addEventListener('change', () => {
    if (input.value.trim() && input.value !== input.defaultValue) apply();
  });
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (input.value.trim() && input.value !== input.defaultValue) apply();
    } else if (event.key === 'Escape') {
      input.value = '';
      restore();
      input.select();
    }
  });
}

function syncControls() {
  // Do not overwrite what the user is typing, for example while years are animating.
  for (const [input, value] of [
    [country, label(state.country)],
    [commodity, manifest.items[state.item].label],
  ] as const) {
    input.defaultValue = value;
    if (document.activeElement !== input || choiceNames(input).includes(input.value)) input.value = value;
    else if (input.value === '') input.placeholder = value;
  }
  country.setCustomValidity('');
  commodity.setCustomValidity('');
  options(
    year,
    availableYears(state.item).map(value => {
      const both = ['TM', 'TCL'].every(domain => manifest.years[domain as 'TM' | 'TCL'][state.item]?.includes(value));
      return [String(value), both ? String(value) : t.partialYear(value)];
    }),
  );
  year.value = String(state.year);
  for (const key of ['flow', 'measure', 'view'] as const) {
    document
      .querySelectorAll<HTMLButtonElement>(`[data-${key}]`)
      .forEach(button => button.setAttribute('aria-pressed', String(button.dataset[key] === state[key])));
  }
  get<HTMLAnchorElement>('language').href = query(state, t.switchToLang as Locale);
}

function tradeData() {
  const key = keyFor();
  const bilateral: Datum[] = currentPartners
    .filter(row => row[0] === state.year && row[1] === key)
    .map(([, , code, value, flag]) => ({code, value, flag}));
  const national: Datum[] = currentTotals.filter(row => row[1] === key).map(([code, , value, flag, note]) => ({code, value, flag, note}));
  const eligible = (row: Datum) => manifest.areas[row.code]?.kind === 'country';
  const sorted = (a: Datum, b: Datum) =>
    (b.value ?? -Infinity) - (a.value ?? -Infinity) || a.code.localeCompare(b.code, 'en-GB', {numeric: true});
  const ranking = (state.view === 'flows' ? bilateral : national)
    .filter(eligible)
    .filter(row => row.value !== null)
    .sort(sorted);
  const nationalTotal = national.find(row => row.code === state.country);
  return {
    bilateral: bilateral.sort(sorted),
    national: national.sort(sorted),
    ranking,
    nationalTotal,
    identified: bilateral.filter(eligible),
  };
}

function updateMap() {
  if (!world || !loaded || loaded !== state) return;
  const {ranking, national, identified, bilateral} = tradeData();
  const flows = ranking
    .slice(0, Number(limit.value))
    .filter(row => (row.value ?? 0) > 0)
    .map(row => ({code: row.code, value: row.value!, name: label(row.code), valueText: format(row.value, compact)}));
  const totals = state.view !== 'flows';
  const changeMode = state.view === 'change';
  const mapNational = new Map(
    national
      .filter(row => row.value !== null && manifest.areas[row.code]?.kind === 'country')
      .flatMap(row => {
        const previous = previousTotals.find(record => record[0] === row.code && record[1] === keyFor())?.[2];
        if (changeMode && (previous == null || baselineYear !== state.year - 1)) return [];
        return [[row.code, changeMode ? row.value! - previous! : row.value!] as [string, number]];
      }),
  );
  const worldIds = new Set(world.features.map(feature => feature.properties.id));
  const mapped = (code: string) => worldIds.has(manifest.areas[code]?.iso ?? '');
  const rendered = flows.filter(row => row.code !== state.country && mapped(row.code) && mapped(state.country));
  drawMap(map, {
    world,
    areas: manifest.areas,
    reporter: state.country,
    partner: state.partner,
    flows: rendered,
    labels: showLabels,
    reporterName: label(state.country),
    avoid: () => [...document.querySelectorAll('.map-controls')],
    national: mapNational,
    totals,
    change: changeMode,
    importing: state.flow === 'i',
    scale: state.scale,
    view: mapView,
    describe: (code, mode) => {
      const row = (mode === 'bilateral' ? bilateral : national).find(candidate => candidate.code === code);
      const source = mode === 'bilateral' ? 'TM' : 'TCL';
      if (changeMode && mode === 'national') {
        const delta = mapNational.get(code);
        const previous = previousTotals.find(record => record[0] === code && record[1] === keyFor());
        const result = delta === undefined ? t.changeUnavailable : `${format(delta)} ${unit()}`;
        return `${label(code)} · ${state.year - 1}–${state.year} · ${result} · FAOSTAT TCL${previous && row ? ` · ${sourceFlag('TCL', previous[3])} / ${sourceFlag('TCL', row.flag)}` : ''}`;
      }
      return `${label(code)} · ${state.year} · ${row?.value == null ? t.unavailable : `${format(row.value)} ${unit()}`} · FAOSTAT ${source}${row ? ' · ' + sourceFlag(source, row.flag) : ''}`;
    },
    onSelect: code => change({country: code, partner: ''}),
    onPartner: code => change({partner: code}),
  });
  const legend = get('legend');
  get('map-labels').hidden = totals;
  if (changeMode) {
    const steps = el('span', undefined, 'legend-steps');
    diverging.forEach(colour => {
      const chip = el('i');
      chip.style.backgroundColor = colour;
      steps.append(chip);
    });
    const max = Math.max(0, ...[...mapNational.values()].map(Math.abs));
    const half = format(max / 2);
    const labels = [
      t.legendDecreaseAbove(half),
      t.legendDecreaseUpTo(half),
      t.legendNoChange,
      t.legendIncreaseUpTo(half),
      t.legendIncreaseAbove(half),
    ];
    [...steps.children].forEach((chip, index) => {
      (chip as HTMLElement).title = `${labels[index]} ${unit()}`;
    });
    const range = mapNational.size ? t.changeRange(format(max), unit()) : t.noComparable;
    legend.replaceChildren(steps, el('span', range), missingKey());
    legendSummary = t.changeSummary(range);
  } else if (totals) {
    const highest = Math.max(0, ...mapNational.values());
    const bounds = colours.map((_, index) =>
      state.scale === 'log' ? Math.expm1((Math.log1p(highest) * (index + 1)) / 5) : (highest * (index + 1)) / 5,
    );
    const steps = el('span', undefined, 'legend-steps');
    colours.forEach((colour, index) => {
      const chip = el('i');
      chip.style.backgroundColor = colour;
      chip.title = t.chipRange(format(index ? bounds[index - 1] : 0), format(bounds[index]), unit());
      steps.append(chip);
    });
    const scale = el('select');
    scale.setAttribute('aria-label', t.totalsScale);
    options(scale, [
      ['log', t.logarithmic],
      ['linear', t.linear],
    ]);
    scale.value = state.scale;
    scale.addEventListener('change', () => change({scale: scale.value as State['scale']}));
    const range = t.totalsRange(format(highest), unit());
    legend.replaceChildren(steps, el('span', range), missingKey());
    const negatives = [...mapNational.values()].filter(value => value < 0).length;
    if (negatives) {
      const key = el('span', undefined, 'legend-key');
      const chip = el('i');
      chip.style.backgroundColor = negativeColour;
      key.append(chip, t.negativeCorrection(negatives));
      legend.append(key);
    }
    legend.append(scale);
    legendSummary = t.totalsSummary(range, state.scale === 'log', negatives > 0);
  } else {
    const displayed = rendered.reduce((sum, row) => sum + row.value, 0);
    const denominator = identified.filter(row => row.value !== null);
    const omitted =
      denominator.length && denominator.every(row => row.value! >= 0)
        ? share(
            displayed,
            denominator.reduce((sum, row) => sum + row.value!, 0),
          )
        : null;
    const links = t.mappedLinks(rendered.length, omitted === null ? null : pct(100 - omitted));
    legend.replaceChildren(el('span', '⟶', 'line-key'), el('span', links));
    const labelled = showLabels && rendered.length > 0;
    if (labelled) legend.append(el('span', t.arrowLabels(unit())));
    if (bilateral.length && !mapped(state.country)) legend.append(el('span', t.noReporterGeometry));
    legendSummary = t.flowsSummary(links, state.flow === 'i') + (labelled ? ` ${t.arrowLabels(unit())}.` : '');
  }
}

function missingKey() {
  const key = el('span', undefined, 'legend-key');
  key.append(el('i', undefined, 'legend-missing'), t.noData);
  return key;
}

/** The map as a standalone SVG with title, caption, legend and provenance; `stamp` marks a video frame's year. */
function mapSvg(stamp?: string) {
  const vintage = `TM ${manifest.sources.TM.release.slice(0, 10)}, TCL ${manifest.sources.TCL.release.slice(0, 10)}`;
  const notes = [
    t.exportLegend(legendSummary),
    t.exportSource(vintage, manifest.retrieved?.slice(0, 10) ?? null, manifest.licence, brand.siteName),
    t.exportBoundaries,
    location.href,
  ];
  if (manifest.fixture) notes.unshift(t.syntheticExport);
  const title = `${get('map-heading').textContent} · ${label(state.country)}`;
  return exportSvg(map, title, get('map-caption').textContent ?? '', notes, {stamp});
}

function exportMap() {
  if (!world || loaded !== state) return;
  download(`faostat-map-${state.item}-${state.country}-${state.year}-${state.view}.svg`, mapSvg(), 'image/svg+xml;charset=utf-8');
}

/** Lock the filters, view and chart controls while frames are captured, so every frame shows the same view. */
function setRecordingControls(active: boolean, id: 'map-video' | 'top-video') {
  const names = {'map-video': t.recordVideo, 'top-video': t.recordChartVideo};
  for (const [key, name] of Object.entries(names)) {
    const button = get<HTMLButtonElement>(key);
    if (key === id) button.textContent = active ? t.stopRecording : name;
    else button.disabled = active || !videoType;
  }
  for (const node of [
    document.querySelector<HTMLElement>('form.filters'),
    document.querySelector<HTMLElement>('.map-header .segments'),
    document.querySelector<HTMLElement>('.top-header .segments'),
    get('map-labels'),
    get('race-controls'),
  ])
    if (node) node.inert = active;
}

async function showState(next: State) {
  state = next;
  history.replaceState(null, '', query(state));
  await render();
}

/**
 * Record the current view year by year as a video. Frames are prepared first by stepping through
 * the years (as the animation does), then the user's view is restored while the video is encoded
 * in real time. Stopping, changing the view or hiding the tab cancels and discards the recording.
 */
async function recordMap() {
  if (recording) {
    recording.abort('stopped');
    return;
  }
  if (!videoType || !world || loaded !== state) return;
  stopAnimation();
  const controller = new AbortController();
  recording = controller;
  const {signal} = controller;
  const original = state;
  const years = availableYears(state.item).slice().reverse();
  setRecordingControls(true, 'map-video');
  let restored = false;
  try {
    const frames: string[] = [];
    for (const [index, year] of years.entries()) {
      text('status', t.preparingFrames(year, index + 1, years.length));
      await showState({...original, year, partner: ''});
      if (signal.aborted) throw signal.reason;
      if (loaded !== state) throw new Error('Frame not rendered');
      frames.push(mapSvg(String(year)));
    }
    await showState(original);
    restored = true;
    const blob = await recordSvgFrames(frames, {
      type: videoType,
      signal,
      onFrame: index => text('status', t.recordingFrame(years[index], index + 1, years.length)),
    });
    const filename = `faostat-map-animation-${original.item}-${original.country}-${original.view}-${years[0]}-${years.at(-1)}.${videoExtension(videoType)}`;
    downloadBlob(filename, blob);
    text('status', t.recordingSaved(filename));
  } catch {
    // A change of view supersedes the recording and keeps the new view; otherwise restore the original.
    const superseded = signal.reason === 'superseded';
    if (!restored && !superseded) await showState(original);
    text('status', signal.aborted ? (superseded ? t.recordingCancelled : t.recordingStopped) : t.recordingFailed);
  } finally {
    if (recording === controller) recording = undefined;
    setRecordingControls(false, 'map-video');
  }
}

const topEntity = (code: string): Entity => {
  const slot = topFive?.slots.get(code);
  return {code, name: label(code), colour: slot == null ? otherColour : categorical[slot]};
};

/** Load the series behind the "Top 5 over time" card: partners in the Flows view, reporters otherwise. */
async function renderTopFive(snapshot: State, signal: AbortSignal) {
  const flows = snapshot.view === 'flows';
  const key = keyFor();
  const years = availableYears(snapshot.item).slice().reverse();
  const isCountry = (code: string) => manifest.areas[code]?.kind === 'country';
  let series: Series;
  if (flows) series = seriesFromPartners(currentPartners, key, code => isCountry(code) && code !== snapshot.country);
  else {
    if (!topFive || topFive.source !== 'TCL') text('top-note', t.loadingTop);
    const partitions = await Promise.all(years.map(async year => [year, await getTotals(snapshot.item, year, signal)] as const));
    if (signal.aborted || snapshot !== state) return;
    series = seriesFromTotals(new Map(partitions), key, isCountry);
  }
  const previous = topFive?.snapshot;
  // Keep the race moving smoothly when only the year changed, as during playback.
  const sameSeries =
    !!previous && (['item', 'country', 'view', 'flow', 'measure'] as const).every(field => previous[field] === snapshot[field]);
  const rankYear = rankingYear(series, years, snapshot.year);
  topFive = {
    snapshot,
    series,
    years,
    rankYear,
    slots: rankYear === null ? new Map() : colourSlots(series, years, rankYear),
    source: flows ? 'TM' : 'TCL',
    entities: [],
    max: Math.max(0, ...years.map(year => ranked(series, year)[0]?.value ?? 0)),
  };
  topFive.entities = rankYear === null ? [] : topCodes(series, rankYear).map(topEntity);
  stopRace();
  raceYear = snapshot.year;
  drawTopFive(sameSeries && topMode === 'race');
}

function topTitle(data: TopFive) {
  const importing = data.snapshot.flow === 'i';
  if (data.source === 'TM') return (importing ? t.topSuppliersTitle : t.topDestinationsTitle)(label(data.snapshot.country));
  return importing ? t.topImportersTitle : t.topExportersTitle;
}

function drawTopFive(animate: boolean) {
  const data = topFive;
  if (!data) return;
  const {snapshot, entities, years, series} = data;
  text('top-heading', topTitle(data));
  text('top-caption', t.topCaption(manifest.items[snapshot.item].label, data.rankYear ?? snapshot.year, unit(), data.source));
  document
    .querySelectorAll<HTMLButtonElement>('[data-top]')
    .forEach(button => button.setAttribute('aria-pressed', String(button.dataset.top === topMode)));
  const chart = topChart();
  chart.setAttribute('aria-label', t.topChartLabel(topTitle(data)));
  const empty = !entities.length;
  for (const id of ['top-svg', 'top-csv']) get<HTMLButtonElement>(id).disabled = empty;
  get<HTMLButtonElement>('top-video').disabled = empty || !videoType || (!!recording && get('top-video').textContent !== t.stopRecording);
  get('race-controls').hidden = empty || topMode !== 'race';
  if (empty) {
    chart.replaceChildren();
    get('top-legend').replaceChildren();
    get('top-table').replaceChildren();
    text('top-note', t.topEmpty);
    return;
  }
  const selected = data.source === 'TM' ? snapshot.partner : snapshot.country;
  get('top-legend').replaceChildren(
    ...entities.map(entity => {
      const button = el('button');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(entity.code === selected));
      const swatch = el('i');
      swatch.style.backgroundColor = entity.colour;
      button.append(swatch, entity.name);
      button.addEventListener('click', () => change(data.source === 'TM' ? {partner: entity.code} : {country: entity.code, partner: ''}));
      return button;
    }),
  );
  const fallback = data.rankYear !== snapshot.year && data.rankYear !== null ? `${t.topFallback(snapshot.year, data.rankYear)} ` : '';
  text('top-note', fallback + (topMode === 'columns' ? t.topColumnsNote : t.topRaceNote));
  if (topMode === 'columns') drawColumns(chart, {years, highlight: snapshot.year, entities, series, tick: value => format(value, compact)});
  else drawRaceYear(animate);
  const codes = [...data.slots.keys()];
  get('top-table').replaceChildren(
    makeTable(
      [t.year, ...codes.map(label)],
      years.map(year => [String(year), ...codes.map(code => format(series.get(code)?.get(year)?.value))]),
      t.topTable,
    ),
  );
}

function describeTop(code: string, year: number) {
  const observation = topFive?.series.get(code)?.get(year);
  const domain = topFive?.source ?? 'TM';
  return `${label(code)} · ${year} · ${observation?.value == null ? t.unavailable : `${format(observation.value)} ${unit()}`} · FAOSTAT ${domain}${observation ? ' · ' + sourceFlag(domain, observation.flag) : ''}`;
}

function drawRaceYear(animate: boolean, year = raceYear, root = topChart()) {
  const data = topFive!;
  const slider = get<HTMLInputElement>('race-year');
  slider.min = String(data.years[0]);
  slider.max = String(data.years.at(-1));
  slider.value = String(year);
  text('race-output', String(year));
  drawRace(
    root,
    {
      rows: raceRows(data.series, year),
      year,
      max: data.max,
      count: 5,
      entity: topEntity,
      value: value => format(value, compact),
      describe: describeTop,
      empty: t.raceEmpty(year),
    },
    animate,
  );
}

function stopRace() {
  window.clearInterval(raceTimer);
  raceTimer = undefined;
  const button = get<HTMLButtonElement>('race-play');
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', t.playRace);
  button.textContent = '▶';
}

/** Play the race from the current year to the last; a finished race restarts from the first year. */
function toggleRace() {
  if (raceTimer !== undefined) return stopRace();
  const years = topFive?.years ?? [];
  if (years.length < 2) return;
  window.clearInterval(yearTimer);
  if (raceYear >= years.at(-1)!) {
    raceYear = years[0];
    drawRaceYear(false);
  }
  const button = get<HTMLButtonElement>('race-play');
  button.setAttribute('aria-pressed', 'true');
  button.setAttribute('aria-label', t.pauseRace);
  button.textContent = 'Ⅱ';
  const period = matchMedia('(prefers-reduced-motion: reduce)').matches ? 2500 : 1500;
  raceTimer = window.setInterval(() => {
    const next = years[years.indexOf(raceYear) + 1];
    if (next === undefined) return stopRace();
    raceYear = next;
    drawRaceYear(true);
    if (next === years.at(-1)) stopRace();
  }, period);
}

/** The chart as a standalone SVG with title, caption, legend and provenance, for one year. */
function topSvg(year: number) {
  const data = topFive!;
  const root = topChart();
  if (topMode === 'columns')
    drawColumns(root, {
      years: data.years,
      highlight: year,
      entities: data.entities,
      series: data.series,
      tick: value => format(value, compact),
      legend: true,
    });
  else drawRaceYear(false, year, root);
  const release = manifest.sources[data.source].release.slice(0, 10);
  const notes = [
    get('top-note').textContent ?? '',
    t.exportSource(`${data.source} ${release}`, manifest.retrieved?.slice(0, 10) ?? null, manifest.licence, brand.siteName),
    location.href,
  ];
  if (manifest.fixture) notes.unshift(t.syntheticExport);
  return exportSvg(root, topTitle(data), get('top-caption').textContent ?? '', notes);
}

const topScope = (data: TopFive) => (data.source === 'TM' ? `${data.snapshot.country}-partners` : 'countries');

function exportTopSvg() {
  const data = topFive;
  if (!data || data.snapshot !== state || !data.entities.length) return;
  const year = topMode === 'race' ? raceYear : state.year;
  const image = topSvg(year);
  drawTopFive(false);
  download(`faostat-top5-${topMode}-${state.item}-${topScope(data)}-${keyFor()}-${year}.svg`, image, 'image/svg+xml;charset=utf-8');
}

function exportTopCsv() {
  const data = topFive;
  if (!data || data.snapshot !== state || !data.entities.length) return;
  const flows = data.source === 'TM';
  const rows: (string | number | null)[][] = [
    [
      'source',
      'release',
      'item_code',
      'item',
      'direction',
      'reporter_code',
      'reporter',
      'year',
      'rank_in_year',
      'area_code',
      'area',
      'value',
      'unit',
      'flag',
      'top5_in_ranking_year',
    ],
  ];
  const chosen = new Set(data.entities.map(entity => entity.code));
  for (const year of data.years) {
    const order = ranks(data.series, year);
    for (const code of data.slots.keys()) {
      const observation = data.series.get(code)?.get(year);
      rows.push([
        `FAOSTAT ${data.source}`,
        manifest.sources[data.source].release,
        state.item,
        manifest.items[state.item].label,
        state.flow === 'i' ? 'imports' : 'exports',
        flows ? state.country : '',
        flows ? label(state.country) : '',
        year,
        order.get(code) ?? null,
        code,
        label(code),
        observation?.value ?? null,
        state.measure === 'v' ? '1000 USD' : 't',
        observation?.flag ?? '',
        chosen.has(code) ? 'yes' : 'no',
      ]);
    }
  }
  download(
    `faostat-top5-${state.item}-${topScope(data)}-${keyFor()}-${data.years[0]}-${data.years.at(-1)}.csv`,
    '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n',
    'text/csv;charset=utf-8',
  );
}

/** Record the chart year by year as a video: columns move their year band, the race re-ranks. */
async function recordTop() {
  if (recording) {
    recording.abort('stopped');
    return;
  }
  const data = topFive;
  if (!videoType || !data || data.snapshot !== state || !data.entities.length) return;
  stopAnimation();
  const controller = new AbortController();
  recording = controller;
  const {signal} = controller;
  setRecordingControls(true, 'top-video');
  try {
    const frames = data.years.map(topSvg);
    drawTopFive(false);
    const blob = await recordSvgFrames(frames, {
      type: videoType,
      signal,
      onFrame: index => text('status', t.recordingFrame(data.years[index], index + 1, data.years.length)),
    });
    const filename = `faostat-top5-${topMode}-${state.item}-${topScope(data)}-${keyFor()}-${data.years[0]}-${data.years.at(-1)}.${videoExtension(videoType)}`;
    downloadBlob(filename, blob);
    text('status', t.recordingSaved(filename));
  } catch {
    drawTopFive(false);
    text('status', signal.aborted ? (signal.reason === 'superseded' ? t.recordingCancelled : t.recordingStopped) : t.recordingFailed);
  } finally {
    if (recording === controller) recording = undefined;
    setRecordingControls(false, 'top-video');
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

const sourceFlag = (domain: 'TM' | 'TCL', flag: string) => (flag ? `${flag} · ${manifest.flags[domain][flag] ?? t.unknownFlag}` : t.noFlag);

function populate() {
  loaded = state;
  const totals = state.view !== 'flows';
  const {bilateral, national, ranking, nationalTotal, identified} = tradeData();
  const chosen = nationalTotal?.value ?? null;
  const nationalValue = (key: Key) => currentTotals.find(row => row[0] === state.country && row[1] === key)?.[2] ?? null;
  const imports = nationalValue(`i${state.measure}`);
  const exports = nationalValue(`e${state.measure}`);
  const stats = concentration(
    identified.map(row => row.value),
    chosen,
  );
  text('map-heading', state.view === 'change' ? t.headingChange : totals ? t.headingTotals : t.headingFlows(flowName()));
  text(
    'map-caption',
    `${manifest.items[state.item].label} · ${state.view === 'change' ? `${state.year - 1}–${state.year}` : state.year} · ${unit()} · FAOSTAT ${totals ? 'TCL' : 'TM'}`,
  );
  text('profile-country', label(state.country));
  const stage = manifest.items[state.item].stage;
  text('profile-item', t.profileItem(manifest.items[state.item].label, state.year, t.stage[stage] ?? stage));
  const figure = get('national-figure');
  figure.replaceChildren(
    el('span', t.nationalFigure(flowName())),
    el('strong', format(chosen)),
    el('small', `${unit()}${nationalTotal ? ' · ' + sourceFlag('TCL', nationalTotal.flag) : t.unavailableSuffix}`),
  );
  if (nationalTotal?.note) figure.append(el('small', nationalTotal.note));
  const summary = get('summary');
  summary.replaceChildren();
  metric(summary, t.imports, format(imports, compact));
  metric(summary, t.exports, format(exports, compact));
  metric(summary, t.balance, format(balance(exports, imports), compact));
  text(
    'ranking-title',
    totals ? (state.flow === 'i' ? t.topImporters : t.topExporters) : state.flow === 'i' ? t.topSuppliers : t.topDestinations,
  );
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
    bar.style.width = `${(100 * Math.max(0, row.value!)) / max}%`;
    button.append(
      el('span', String(rank || index + 1), 'rank'),
      el('span', label(row.code), 'rank-label'),
      el('span', format(row.value, compact), 'rank-value'),
      bar,
    );
    button.addEventListener('click', () => change(totals ? {country: row.code, partner: ''} : {partner: row.code}));
    li.append(button);
    leaders.append(li);
  });
  if (!ranking.length) leaders.append(el('li', t.noRanking, 'empty'));
  const selected = bilateral.find(row => row.code === state.partner);
  renderScenario(identified, chosen);
  text(
    'partner-detail',
    !totals && selected
      ? t.partnerDetail(
          label(selected.code),
          format(selected.value),
          unit(),
          pct(share(selected.value, chosen)),
          sourceFlag('TM', selected.flag),
        )
      : '',
  );

  const coverage = get('coverage');
  coverage.replaceChildren();
  metric(
    coverage,
    t.knownCoverage,
    pct(stats.coverage),
    stats.coverage !== null && stats.coverage > 100 ? t.coverageExceeds : t.coverageDetail,
  );
  metric(coverage, t.topThree, pct(stats.topThree), t.topThreeDetail);
  metric(coverage, t.hhi, stats.hhi === null ? '—' : format(stats.hhi, hhiFormat), t.hhiDetail);
  const special = bilateral
    .filter(row => ['historical', 'special'].includes(manifest.areas[row.code]?.kind))
    .filter(row => row.value !== null);
  metric(
    coverage,
    t.specialPartners,
    special.length ? format(special.reduce((sum, row) => sum + row.value!, 0)) + ' ' + unit() : '—',
    t.specialDetail,
  );
  const aggregate = national.find(row => row.code === '5000');
  if (totals)
    metric(coverage, t.worldTotal, format(aggregate?.value) + ' ' + unit(), aggregate ? sourceFlag('TCL', aggregate.flag) : t.unavailable);

  const data = totals ? national : bilateral;
  text('table-caption', t.tableCaption(data.length, ranking.length, unit(), state.year, totals ? 'TCL' : 'TM'));
  const table = get('table');
  if (!data.length) table.replaceChildren(el('p', t.noObservations, 'empty'));
  else
    table.replaceChildren(
      makeTable(
        [
          totals ? t.reportingArea : t.tradingPartner,
          t.areaType,
          t.observation(unit()),
          t.nationalShare,
          t.faostatFlag,
          t.matchedUnitValue,
          ...(totals ? [t.sourceNote] : []),
          ...(state.view === 'change' ? [t.previousYear, t.previousFlag, t.change] : []),
        ],
        data.map(row => {
          const action = el('button', label(row.code), 'text-button');
          action.type = 'button';
          action.addEventListener('click', () => change(totals ? {country: row.code, partner: ''} : {partner: row.code}));
          const kind = manifest.areas[row.code]?.kind ?? 'unmapped';
          const prior =
            state.view === 'change' && baselineYear === state.year - 1
              ? previousTotals.find(record => record[0] === row.code && record[1] === keyFor())
              : undefined;
          return [
            totals && !['country', 'historical'].includes(kind) ? label(row.code) : action,
            t.areaKind[kind] ?? kind,
            format(row.value),
            totals || kind !== 'country' ? '—' : pct(share(row.value, chosen)),
            sourceFlag(totals ? 'TCL' : 'TM', row.flag),
            observedUnitValue(row.code, totals),
            ...(totals ? [row.note ?? ''] : []),
            ...(state.view === 'change'
              ? [format(prior?.[2]), prior ? sourceFlag('TCL', prior[3]) : t.unavailable, format(balance(row.value, prior?.[2] ?? null))]
              : []),
          ];
        }),
        t.tradeObservations,
      ),
    );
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
    span.title = t.unitValueTitle(sourceFlag(domain, value.flag), sourceFlag(domain, quantity.flag));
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
  text('comparison-caption', t.comparisonCaption(manifest.items[state.item].label, state.year, unit()));
  body.replaceChildren(
    makeTable(
      [t.reporter, t.imports, t.exports, t.balance, t.relative(flowName()), t.importExportFlags],
      rows.map(({code, comparison, imports, exports, totals}) => {
        const bar = el('meter');
        bar.max = maximum;
        bar.value = Math.max(0, comparison ?? 0);
        bar.setAttribute('aria-label', t.meterLabel(label(code), flowName()));
        return [
          label(code),
          format(imports),
          format(exports),
          format(balance(exports, imports)),
          comparison !== null && comparison >= 0 ? bar : '—',
          totals.map(row => (row ? sourceFlag('TCL', row[3]) : t.unavailable)).join(' / '),
        ];
      }),
      t.compareTotals,
    ),
  );
}

async function renderRegions(snapshot: State, signal: AbortSignal) {
  const details = get<HTMLDetailsElement>('regions');
  const regions = manifest.regions;
  details.hidden = !regions;
  if (!regions || !details.open) return;
  const key = keyFor();
  const unitLabel = unit();
  text('regions-caption', t.regionsCaption(manifest.items[snapshot.item].label, snapshot.year, flowName(), unitLabel));
  const body = get('region-data');
  body.replaceChildren(el('p', t.loadingRegions));
  const group = regions.years[snapshot.item]?.includes(snapshot.year)
    ? await read(`data/regions/${snapshot.item}/${snapshot.year}.json`, regionsValid, signal)
    : null;
  if (signal.aborted || snapshot !== state) return;
  body.replaceChildren();
  const flows = group?.flows.filter(row => row[0] === key) ?? [];
  if (!group || !flows.length) {
    body.append(el('p', t.noRegions));
    return;
  }
  const regionNames = Object.entries(regions.names).sort((a, b) => collator.compare(a[1], b[1]));
  const rows = regionNames.map(([region, name]) => {
    const observed = flows.filter(row => row[1] === region);
    const within = observed.find(row => row[2] === region)?.[3] ?? null;
    const outside = observed.filter(row => row[2] !== region);
    const outsideSum = outside.length ? outside.reduce((sum, row) => sum + row[3], 0) : null;
    const total = observed.length ? observed.reduce((sum, row) => sum + row[3], 0) : null;
    const national = group.summaries.find(row => row[0] === key && row[1] === region);
    const eligible = observed.every(row => row[3] >= 0);
    return [
      name,
      format(within),
      format(outsideSum),
      pct(eligible ? share(within, total) : null),
      pct(eligible ? share(outsideSum, total) : null),
      pct(share(total, national?.[2] ?? null)),
      format(national?.[3]),
    ];
  });
  const notes = el('p', t.regionsNote);
  body.append(
    makeTable(
      [t.reportersIn, t.withinRegion, t.outsideRegion, t.withinShare, t.outsideShare, t.regionCoverage, t.tmReporters],
      rows,
      t.regionalShares,
    ),
    notes,
  );
  const matrix = el('details');
  matrix.append(
    el('summary', t.partnerRegions),
    makeTable(
      [t.reportingRegion, ...regionNames.map(([, name]) => name)],
      regionNames.map(([region, name]) => [
        name,
        ...regionNames.map(([partner]) => format(flows.find(row => row[1] === region && row[2] === partner)?.[3])),
      ]),
      t.regionalMatrix,
    ),
  );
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
  text('mirror-caption', t.mirrorCaption(label(exporter), label(importer), manifest.items[snapshot.item].label, snapshot.year, unit()));
  const body = get('mirror-data');
  body.replaceChildren(el('p', t.loadingCounterpart));
  const mirrorKey = `${snapshot.flow === 'i' ? 'e' : 'i'}${snapshot.measure}`;
  const counterpart = manifest.reporters[snapshot.item]?.includes(partner)
    ? await read(`data/partners/${snapshot.item}/${partner}.json`, partnersValid, signal)
    : [];
  if (signal.aborted || snapshot !== state) return;
  const opposite = counterpart.find(row => row[0] === snapshot.year && row[1] === mirrorKey && row[2] === snapshot.country);
  const imported = snapshot.flow === 'i' ? chosen : opposite;
  const exported = snapshot.flow === 'e' ? chosen : opposite;
  const difference = mirrorDiscrepancy(exported?.[3] ?? null, imported?.[3] ?? null);
  body.replaceChildren(
    makeTable(
      [t.importerDeclaration, t.exporterDeclaration, t.absoluteDifference, t.relativeDifference],
      [
        [
          imported ? `${format(imported[3])} · ${sourceFlag('TM', imported[4])}` : t.unavailable,
          exported ? `${format(exported[3])} · ${sourceFlag('TM', exported[4])}` : t.unavailable,
          format(difference.absolute),
          pct(difference.relative),
        ],
      ],
      t.mirrorDeclarations,
    ),
  );
}

function renderScenario(identified: Datum[], total: number | null) {
  const candidates = identified.filter(row => row.value !== null && row.value > 0);
  const panel = get('scenario');
  panel.hidden = state.view !== 'flows' || state.flow !== 'i' || !candidates.length;
  if (panel.hidden) return;
  const selected = get<HTMLSelectElement>('scenario-partner');
  const previous = selected.value;
  options(
    selected,
    candidates.map(row => [row.code, label(row.code)]),
  );
  if (candidates.some(row => row.code === state.partner)) selected.value = state.partner;
  else if (candidates.some(row => row.code === previous)) selected.value = previous;
  const slider = get<HTMLInputElement>('scenario-reduction');
  const update = () => {
    const row = candidates.find(row => row.code === selected.value);
    const result = exposure(row?.value ?? null, Number(slider.value), total);
    text('scenario-percent', t.percent(slider.value));
    const box = get('scenario-result');
    box.replaceChildren();
    metric(box, t.directLoss, format(result.amount) + ' ' + unit(), row ? sourceFlag('TM', row.flag) : undefined);
    metric(box, t.nationalImportShare, pct(result.share), t.tclDenominator);
    const alternatives = currentTotals
      .filter(
        record =>
          record[1] === `e${state.measure}` &&
          record[0] !== selected.value &&
          record[0] !== state.country &&
          manifest.areas[record[0]]?.kind === 'country' &&
          record[2] !== null &&
          record[2] >= 0,
      )
      .sort((a, b) => b[2]! - a[2]! || a[0].localeCompare(b[0]))
      .slice(0, 5);
    const candidateTable = makeTable(
      [t.reporter, t.observedExports(unit()), t.faostatFlag],
      alternatives.map(([code, , value, flag]) => [label(code), format(value), sourceFlag('TCL', flag)]),
      t.alternativeExporters,
    );
    get('alternative-data').replaceChildren(el('p', t.alternativesNote), alternatives.length ? candidateTable : el('p', t.noAlternatives));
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
  text('food-caption', t.foodCaption(product.label, snapshot.year, food.unit, manifest.sources.FBS?.release.slice(0, 10) ?? '—'));
  const body = get('food-data');
  body.replaceChildren(el('p', t.loadingFood));
  const all = food.years[product.code]?.includes(snapshot.year)
    ? await read(`data/food-balances/${product.code}/${snapshot.year}.json`, foodValid, signal)
    : {};
  if (signal.aborted || snapshot !== state) return;
  const row = all[snapshot.country];
  // Several traded forms (such as paddy and milled rice) can share one Food Balances group.
  const sharing = Object.entries(food.products)
    .filter(([code, other]) => code !== snapshot.item && other.code === product.code && manifest.items[code])
    .map(([code]) => manifest.items[code].label);
  body.replaceChildren(el('p', t.foodGroupNote(product.label, manifest.items[snapshot.item].label, sharing), 'food-note'));
  if (!row) {
    body.append(el('p', t.noFood));
    return;
  }
  const {supply, dependency, selfSufficiency} = foodRatios(row.P?.[0] ?? null, row.M?.[0] ?? null, row.X?.[0] ?? null);
  const figures = el('div', undefined, 'food-metrics');
  metric(figures, t.importDependency, pct(dependency));
  metric(figures, t.selfSufficiency, pct(selfSufficiency));
  body.append(figures);
  if ((dependency ?? 0) > 100 || (selfSufficiency ?? 0) > 100) body.append(el('p', t.ratioAbove100));
  const details = el('details');
  details.append(el('summary', t.foodQuantities));
  const fields = ['P', 'M', 'X', 'S', 'V'] as const;
  const amounts = fields.map(key => [t.foodElements[key], format(row[key]?.[0]), food.flags[row[key]?.[1] ?? ''] ?? '—']);
  amounts.push([t.apparentSupply, format(supply), t.calculated]);
  details.append(makeTable([t.foodElement, food.unit, t.sourceFlag], amounts, t.foodQuantitiesTable), el('p', t.foodNote));
  body.append(details);
}

async function renderPortfolio(snapshot: State, signal: AbortSignal) {
  const portfolio = get<HTMLDetailsElement>('portfolio');
  if (!portfolio.open) return;
  const measure = `${snapshot.flow}${snapshot.measure}`;
  const body = get('portfolio-data');
  text('portfolio-caption', t.portfolioCaption(label(snapshot.country), snapshot.year, flowName(), unit()));
  body.replaceChildren(el('p', t.loadingPortfolio));
  const items = await Promise.all(
    Object.entries(manifest.items).map(async ([code, item]) => {
      const totals = await getTotals(code, snapshot.year, signal);
      const row = totals.find(row => row[0] === snapshot.country && row[1] === measure);
      return {code, item: item.label, value: row?.[2] ?? null, flag: row?.[3] ?? ''};
    }),
  );
  if (signal.aborted || snapshot !== state) return;
  items.sort((a, b) => (b.value ?? -Infinity) - (a.value ?? -Infinity) || collator.compare(a.item, b.item));
  body.replaceChildren(
    makeTable(
      [t.commodity, unit(), t.faostatFlag],
      items.map(item => {
        const button = el('button', item.item, 'text-button');
        button.type = 'button';
        button.addEventListener('click', () => change({item: item.code, partner: ''}));
        return [button, format(item.value), sourceFlag('TCL', item.flag)];
      }),
      t.pilotPortfolio,
    ),
  );
}

async function getTotals(item: string, period: number, signal: AbortSignal) {
  if (!manifest.years.TCL[item]?.includes(period)) return [];
  return read(`data/totals/${item}/${period}.json`, totalsValid, signal);
}

async function renderTrend(snapshot: State, signal: AbortSignal) {
  const trend = get('trend');
  trend.replaceChildren(el('p', t.loadingAnnual));
  get('trend-table').replaceChildren();
  text('trend-summary', '');
  text('trend-caption', t.trendCaption(label(snapshot.country), manifest.items[snapshot.item].label, unit()));
  const years = availableYears(snapshot.item);
  const periods = Array.from({length: years[0] - years.at(-1)! + 1}, (_, index) => years.at(-1)! + index);
  const key = keyFor();
  const rows = manifest.nationalReporters[snapshot.item]?.includes(snapshot.country)
    ? await read(`data/history/${snapshot.item}/${snapshot.country}.json`, partnersValid, signal)
    : [];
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
  const values = observations.flatMap(row => (row.value === null ? [] : [row.value]));
  if (!values.length) {
    trend.replaceChildren(el('p', t.noSeries));
    return;
  }
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const x = (index: number) => 58 + (index * 492) / Math.max(1, periods.length - 1);
  const y = (value: number) => 115 - (91 * (value - low)) / (high - low || 1);
  const chart = svg('svg', {viewBox: '0 0 572 146', role: 'img', 'aria-label': t.trendChart});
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
      if (previous !== null)
        chart.append(svg('line', {x1: x(index - 1), y1: y(previous), x2: x(index), y2: y(value), class: 'trend-line'}));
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
  text(
    'trend-summary',
    growthSummary.rate === null || growthSummary.start === null || growthSummary.end === null
      ? t.cagrUnavailable
      : t.cagr(growthSummary.start, growthSummary.end, pct(growthSummary.rate), growthSummary.missing),
  );
  get('trend-table').replaceChildren(
    makeTable(
      [t.year, unit(), t.faostatFlag, t.yearOnYear, t.knownCoverage, t.hhi],
      observations.map(({period, value, flag, coverage, hhi}, index) => [
        String(period),
        format(value),
        sourceFlag('TCL', flag),
        pct(growth(value, observations[index - 1]?.value ?? null)),
        pct(coverage),
        hhi === null ? '—' : format(hhi, hhiFormat),
      ]),
      t.annualValues,
    ),
  );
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
    text('status', t.loadingObservations);
  }
  try {
    if (needsLoad || needsBaseline) {
      const [totals, partners, earlier] = await Promise.all([
        needsLoad ? getTotals(snapshot.item, snapshot.year, signal) : currentTotals,
        needsLoad
          ? manifest.reporters[snapshot.item]?.includes(snapshot.country)
            ? read(`data/partners/${snapshot.item}/${snapshot.country}.json`, partnersValid, signal)
            : []
          : currentPartners,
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
    text('status', manifest.fixture ? t.syntheticStatus : `${manifest.items[state.item].label} · ${state.year} · ${label(state.country)}`);
    get('explorer').classList.remove('loading');
    get('explorer').removeAttribute('aria-busy');
    void renderRegions(snapshot, signal).catch(() => {
      if (!signal.aborted) text('region-data', t.regionsFailed);
    });
    void renderMirror(snapshot, signal).catch(() => {
      if (!signal.aborted) text('mirror-data', t.counterpartFailed);
    });
    void renderFoodBalances(snapshot, signal).catch(() => {
      if (!signal.aborted) text('food-data', t.foodFailed);
    });
    void renderPortfolio(snapshot, signal).catch(() => {
      if (!signal.aborted) text('portfolio-data', t.portfolioFailed);
    });
    void renderTrend(snapshot, signal).catch(() => {
      if (!signal.aborted) get('trend').replaceChildren(el('p', t.annualFailed));
    });
    void renderTopFive(snapshot, signal).catch(() => {
      if (!signal.aborted) text('top-note', t.topFailed);
    });
  } catch (error) {
    if (signal.aborted) return;
    get('explorer').removeAttribute('aria-busy');
    text('status', errorText(error) ?? t.tradeFailed);
    get('retry').hidden = false;
  }
}

function exportData() {
  if (loaded !== state) return;
  const totals = state.view !== 'flows';
  const {national, bilateral} = tradeData();
  const rows: (string | number | null)[][] = [
    [
      'source',
      'release',
      'year',
      'item_code',
      'item',
      'direction',
      'reporter_code',
      'reporter',
      'partner_code',
      'partner',
      'area_type',
      'value',
      'unit',
      'flag',
      'note',
    ],
  ];
  if (state.view === 'change') rows[0].push('baseline_year', 'baseline_value', 'baseline_flag', 'change');
  for (const row of totals ? national : bilateral) {
    const domain = totals ? 'TCL' : 'TM';
    const reporter = totals ? row.code : state.country;
    const record = [
      `FAOSTAT ${domain}`,
      manifest.sources[domain].release,
      state.year,
      state.item,
      manifest.items[state.item].label,
      state.flow === 'i' ? 'imports' : 'exports',
      reporter,
      label(reporter),
      totals ? '' : row.code,
      totals ? '' : label(row.code),
      manifest.areas[row.code]?.kind ?? 'unmapped',
      row.value,
      state.measure === 'v' ? '1000 USD' : 't',
      row.flag,
      row.note ?? '',
    ];
    if (state.view === 'change') {
      const baseline = previousTotals.find(total => total[0] === row.code && total[1] === keyFor());
      record.push(state.year - 1, baseline?.[2] ?? null, baseline?.[3] ?? '', balance(row.value, baseline?.[2] ?? null));
    }
    rows.push(record);
  }
  download(
    `faostat-${state.item}-${state.year}-${state.view}.csv`,
    '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n',
    'text/csv;charset=utf-8',
  );
}

function stopAnimation() {
  recording?.abort('superseded');
  stopRace();
  window.clearInterval(yearTimer);
  yearTimer = undefined;
  const toggle = get<HTMLButtonElement>('animate-year');
  toggle.setAttribute('aria-pressed', 'false');
  toggle.setAttribute('aria-label', t.animateYears);
  toggle.textContent = '▶';
}

function toggleAnimation() {
  if (yearTimer !== undefined) {
    stopAnimation();
    return;
  }
  if (availableYears(state.item).length < 2) return;
  stopRace();
  const toggle = get<HTMLButtonElement>('animate-year');
  toggle.setAttribute('aria-pressed', 'true');
  toggle.setAttribute('aria-label', t.pauseAnimation);
  toggle.textContent = 'Ⅱ';
  const period = matchMedia('(prefers-reduced-motion: reduce)').matches ? 4000 : 2200;
  yearTimer = window.setInterval(() => {
    if (loaded !== state) return;
    const years = availableYears(state.item).reverse();
    const next = years[(years.indexOf(state.year) + 1) % years.length];
    const update = {...state, year: next, partner: ''};
    history.replaceState(null, '', query(update));
    state = update;
    void render();
  }, period);
}

function wireUp() {
  wireUpDone = true;
  get('animate-year').addEventListener('click', toggleAnimation);
  document.addEventListener('visibilitychange', () => {
    // A hidden tab slows its timers, which would distort a real-time recording.
    recording?.abort('hidden');
    if (document.hidden) stopAnimation();
  });
  get('regions').addEventListener('toggle', () => {
    if (!active || loaded !== state) return;
    const signal = active.signal;
    void renderRegions(state, signal).catch(() => {
      if (!signal.aborted) text('region-data', t.regionsFailed);
    });
  });
  search(country, countryOptions, code => change({country: code, partner: ''}));
  search(commodity, itemOptions, code => change({item: code, year: 0, partner: ''}));
  document.querySelector('form')?.addEventListener('submit', event => event.preventDefault());
  year.addEventListener('change', () => change({year: Number(year.value), partner: ''}));
  for (const key of ['flow', 'measure', 'view'] as const) {
    document
      .querySelectorAll<HTMLButtonElement>(`[data-${key}]`)
      .forEach(button => button.addEventListener('click', () => change({[key]: button.dataset[key]})));
  }
  for (const id of compareIds) {
    const select = get<HTMLSelectElement>(id);
    options(select, [['', t.chooseCountry], ...countryOptions.filter(([code]) => manifest.areas[code].kind === 'country')]);
    select.addEventListener('change', populateComparison);
  }
  get('comparison').addEventListener('toggle', populateComparison);
  get('portfolio').addEventListener('toggle', () => {
    if (active && loaded === state) {
      const signal = active.signal;
      void renderPortfolio(state, signal).catch(() => {
        if (!signal.aborted) text('portfolio-data', t.portfolioFailed);
      });
    }
  });
  limit.addEventListener('change', () => {
    if (loaded === state) populate();
  });
  get('reset').addEventListener('click', () => {
    setView(initialView());
    change(defaults);
  });
  get('share').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      text('status', t.linkCopied);
    } catch {
      const field = el('input');
      field.value = location.href;
      field.readOnly = true;
      field.setAttribute('aria-label', t.shareableLink);
      get('status').replaceChildren(field);
      field.select();
    }
  });
  get('zoom-in').addEventListener('click', () => setView(zoomAt(mapView, 1.3)));
  get('zoom-out').addEventListener('click', () => setView(zoomAt(mapView, 1 / 1.3)));
  get('map-reset').addEventListener('click', () => setView(initialView()));
  const pans: Record<string, [number, number]> = {up: [0, 55], left: [55, 0], down: [0, -55], right: [-55, 0]};
  document
    .querySelectorAll<HTMLButtonElement>('[data-pan]')
    .forEach(button => button.addEventListener('click', () => setView(panBy(mapView, ...pans[button.dataset.pan!]))));
  attachNavigation(map, {get: () => mapView, set: setView});
  // Labels keep a readable size when the map is resized, for example on rotating a phone.
  new ResizeObserver(() => applyView(map, mapView)).observe(map);
  get('map-labels').addEventListener('click', () => {
    showLabels = !showLabels;
    get('map-labels').setAttribute('aria-pressed', String(showLabels));
    updateMap();
  });
  get('csv').addEventListener('click', exportData);
  get('map-svg').addEventListener('click', exportMap);
  const video = get<HTMLButtonElement>('map-video');
  const chartVideo = get<HTMLButtonElement>('top-video');
  if (videoType) {
    video.addEventListener('click', () => void recordMap());
    chartVideo.addEventListener('click', () => void recordTop());
  } else {
    video.disabled = chartVideo.disabled = true;
    video.title = chartVideo.title = t.recordingUnsupported;
  }
  document.querySelectorAll<HTMLButtonElement>('[data-top]').forEach(button =>
    button.addEventListener('click', () => {
      stopRace();
      topMode = button.dataset.top === 'race' ? 'race' : 'columns';
      raceYear = state.year;
      drawTopFive(false);
    }),
  );
  get('race-play').addEventListener('click', toggleRace);
  get('race-year').addEventListener('input', () => {
    stopRace();
    raceYear = Number(get<HTMLInputElement>('race-year').value);
    drawRaceYear(true);
  });
  get('top-svg').addEventListener('click', exportTopSvg);
  get('top-csv').addEventListener('click', exportTopCsv);
  columnsTooltip(topChart(), get('top-tip'), year => {
    const data = topFive;
    if (!data) return [];
    const rows = data.entities.map(entity => {
      const row = el('span', undefined, 'tip-row');
      const key = el('i');
      key.style.backgroundColor = entity.colour;
      const value = data.series.get(entity.code)?.get(year)?.value;
      row.append(key, el('b', format(value)), el('span', entity.name));
      return row;
    });
    return [el('strong', String(year)), ...rows, el('small', unit())];
  });
  get('brief').addEventListener('click', () => {
    if (loaded !== state) return;
    const {identified, nationalTotal} = tradeData();
    const total = nationalTotal?.value ?? null;
    const stats = concentration(
      identified.map(row => row.value),
      total,
    );
    const name = manifest.items[state.item].label;
    const totals = (direction: 'i' | 'e') =>
      currentTotals.find(row => row[0] === state.country && row[1] === `${direction}${state.measure}`);
    const imports = totals('i');
    const exports = totals('e');
    const ranked = identified.filter(row => row.value !== null).slice(0, 10);
    const lines = [
      `${label(state.country)} — ${name} — ${state.year}`,
      '',
      t.briefImports(format(imports?.[2]), unit(), sourceFlag('TCL', imports?.[3] ?? '')),
      t.briefExports(format(exports?.[2]), unit(), sourceFlag('TCL', exports?.[3] ?? '')),
      t.briefBalance(format(balance(exports?.[2] ?? null, imports?.[2] ?? null)), unit()),
      t.briefCoverage(flowName(), pct(stats.coverage)),
      t.briefHhi(stats.hhi === null ? null : format(stats.hhi, hhiFormat)),
      '',
      t.briefPartners(flowName()),
      ...ranked.map(row =>
        t.briefPartner(label(row.code), format(row.value), unit(), pct(share(row.value, total)), sourceFlag('TM', row.flag)),
      ),
      ...(ranked.length ? [] : [t.briefNoPartners]),
      '',
      t.briefSources(manifest.sources.TM.release, manifest.sources.TCL.release),
      t.briefRetrieved(manifest.retrieved, manifest.licence),
      t.briefCaveat,
      location.href,
    ];
    download(`country-brief-${state.country}-${state.item}-${state.year}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
  });
  get('metadata').addEventListener('click', () =>
    download('faostat-metadata.json', JSON.stringify({...manifest, selection: state, unit: unit()}, null, 2), 'application/json'),
  );
  window.addEventListener('popstate', () => {
    stopAnimation();
    state = fromUrl();
    void render();
  });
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
    countryOptions = Object.entries(manifest.areas)
      .filter(([, area]) => ['country', 'historical'].includes(area.kind))
      .map(([code, area]): [string, string] => [code, area.label])
      .sort((a, b) => collator.compare(a[1], b[1]));
    itemOptions = Object.entries(manifest.items)
      .map(([code, item]): [string, string] => [code, item.label])
      .sort((a, b) => collator.compare(a[1], b[1]));
    options(
      get('countries'),
      countryOptions.map(([, name]) => [name, name]),
    );
    options(
      get('commodities'),
      itemOptions.map(([, name]) => [name, name]),
    );
    text(
      'vintage',
      t.vintage(
        manifest.sources.TM.release.slice(0, 10),
        manifest.sources.TCL.release.slice(0, 10),
        manifest.retrieved?.slice(0, 10) ?? null,
        manifest.licence,
      ),
    );
    if (!wireUpDone) wireUp();
    void initMap();
    await render();
  } catch (error) {
    const message = errorText(error);
    text('status', message === null ? t.initFailed : t.snapshotRequired(message));
    get('retry').hidden = false;
  }
}

get('retry').addEventListener('click', () => {
  void (manifest ? render() : init());
});
get('retry-map').addEventListener('click', () => {
  void initMap();
});
void init();
