export type Key = 'iv' | 'iq' | 'ev' | 'eq';
export type Partner = [year: number, key: Key, partner: string, value: number | null, flag: string];
export type Total = [reporter: string, key: Key, value: number | null, flag: string, note: string];
export type Area = {label: string; m49: string; iso: string | null; kind: string};
type Source = {name: string; release: string; url: string; sha256: string};
export type RegionPartition = {
  flows: [Key, string, string, number][];
  summaries: [Key, string, number | null, number][];
};
export type FoodRecord = Partial<Record<'P' | 'M' | 'X' | 'S' | 'V', [number | null, string]>>;
export type Manifest = {
  schema: 1;
  retrieved: string | null;
  revision: string;
  licence: string;
  terms: string;
  sources: Record<'TM' | 'TCL', Source> & {FBS?: Source};
  foodBalances?: {
    products: Record<string, {code: string; label: string}>;
    years: Record<string, number[]>;
    flags: Record<string, string>;
    unit: '1000 t';
  };
  areas: Record<string, Area>;
  items: Record<string, {label: string; cpc: string; stage: string}>;
  years: Record<'TM' | 'TCL', Record<string, number[]>>;
  flags: Record<'TM' | 'TCL', Record<string, string>>;
  reporters: Record<string, string[]>;
  regions?: {names: Record<string, string>; years: Record<string, number[]>};
  nationalReporters: Record<string, string[]>;
  fixture?: boolean;
};
const cache = new Map<string, unknown>();
const id = /^\d+$/;
const key = /^(iv|iq|ev|eq)$/;
const string = (value: unknown): value is string => typeof value === 'string';
const numeric = (value: unknown) => value === null || (typeof value === 'number' && Number.isFinite(value));

/** A failed or malformed data request; `status` is the HTTP status, or null for a format error. */
export class DataError extends Error {
  readonly path: string;
  readonly status: number | null;
  constructor(path: string, status: number | null) {
    super(status === null ? `Unexpected format in ${path}` : `Could not load ${path} (HTTP ${status})`);
    this.name = 'DataError';
    this.path = path;
    this.status = status;
  }
}

export async function read<T>(path: string, valid: (value: unknown) => value is T, signal?: AbortSignal): Promise<T> {
  if (cache.has(path)) return cache.get(path) as T;
  const response = await fetch(import.meta.env.BASE_URL + path, {signal});
  if (!response.ok) throw new DataError(path, response.status);
  const value: unknown = await response.json();
  if (!valid(value)) throw new DataError(path, null);
  if (cache.size >= 96) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(path, value);
  return value;
}

export function manifestValid(value: unknown): value is Manifest {
  if (!value || typeof value !== 'object') return false;
  const m = value as Manifest;
  if (
    m.schema !== 1 ||
    !m.areas ||
    !m.items ||
    !m.years?.TM ||
    !m.years?.TCL ||
    !m.flags?.TM ||
    !m.flags?.TCL ||
    !m.reporters ||
    !m.nationalReporters ||
    !m.sources ||
    !/^https:\/\/www\.fao\.org\//.test(m.terms)
  )
    return false;
  if (
    m.regions &&
    (!m.regions.names ||
      !m.regions.years ||
      !Object.values(m.regions.names).every(string) ||
      !Object.values(m.regions.years).every(years => Array.isArray(years) && years.every(Number.isInteger)))
  )
    return false;
  if (
    m.foodBalances &&
    (!m.sources.FBS ||
      !string(m.sources.FBS.release) ||
      m.foodBalances.unit !== '1000 t' ||
      !m.foodBalances.products ||
      !m.foodBalances.years ||
      !m.foodBalances.flags ||
      !Object.values(m.foodBalances.products).every(product => product && id.test(product.code) && string(product.label)) ||
      !Object.values(m.foodBalances.years).every(years => Array.isArray(years) && years.every(Number.isInteger)))
  )
    return false;
  return (
    Object.entries(m.areas).every(
      ([code, area]) =>
        id.test(code) && area && string(area.label) && string(area.kind) && string(area.m49) && (area.iso === null || string(area.iso)),
    ) &&
    Object.entries(m.items).every(([code, item]) => id.test(code) && item && string(item.label) && string(item.stage)) &&
    (['TM', 'TCL'] as const).every(
      domain =>
        string(m.sources?.[domain]?.release) &&
        /^https:\/\/bulks-faostat\.fao\.org\/production\//.test(m.sources[domain].url) &&
        Object.values(m.years[domain]).every(years => Array.isArray(years) && years.every(Number.isInteger)),
    ) &&
    [...Object.values(m.reporters), ...Object.values(m.nationalReporters)].every(
      areas => Array.isArray(areas) && areas.every(code => Object.hasOwn(m.areas, code)),
    )
  );
}

export const partnersValid = (value: unknown): value is Partner[] =>
  Array.isArray(value) &&
  value.every(
    row =>
      Array.isArray(row) &&
      row.length === 5 &&
      Number.isInteger(row[0]) &&
      key.test(row[1]) &&
      id.test(row[2]) &&
      numeric(row[3]) &&
      string(row[4]),
  );

export const totalsValid = (value: unknown): value is Total[] =>
  Array.isArray(value) &&
  value.every(
    row =>
      Array.isArray(row) && row.length === 5 && id.test(row[0]) && key.test(row[1]) && numeric(row[2]) && string(row[3]) && string(row[4]),
  );

export function regionsValid(value: unknown): value is RegionPartition {
  if (!value || typeof value !== 'object') return false;
  const {flows, summaries} = value as RegionPartition;
  return (
    Array.isArray(flows) &&
    flows.every(
      row =>
        Array.isArray(row) &&
        row.length === 4 &&
        key.test(row[0]) &&
        id.test(row[1]) &&
        id.test(row[2]) &&
        row[3] !== null &&
        numeric(row[3]),
    ) &&
    Array.isArray(summaries) &&
    summaries.every(
      row => Array.isArray(row) && row.length === 4 && key.test(row[0]) && id.test(row[1]) && numeric(row[2]) && Number.isInteger(row[3]),
    )
  );
}

export const foodValid = (value: unknown): value is Record<string, FoodRecord> =>
  !!value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.entries(value).every(
    ([code, records]) =>
      id.test(code) &&
      records &&
      typeof records === 'object' &&
      Object.entries(records).every(
        ([field, row]) => /^[PMXSV]$/.test(field) && Array.isArray(row) && row.length === 2 && numeric(row[0]) && string(row[1]),
      ),
  );

export function csvCell(value: string | number | null): string {
  if (value === null) return '';
  if (typeof value === 'number') return String(value);
  const protectedText = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + protectedText.replaceAll('"', '""') + '"';
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = Object.assign(document.createElement('a'), {href: url, download: filename});
  link.click();
  // Large files such as videos can take a moment to start downloading.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function download(filename: string, content: string, type: string) {
  downloadBlob(filename, new Blob([content], {type}));
}
