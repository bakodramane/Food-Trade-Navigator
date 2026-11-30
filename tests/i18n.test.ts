import assert from 'node:assert/strict';
import {test} from 'node:test';
import {defaultLocale, locales, localisedBranding, resolveLocale} from '../src/i18n/index.ts';

const shape = (value: unknown): unknown => {
  if (typeof value === 'function') return `function/${value.length}`;
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, entry]) => [key, shape(entry)]),
    );
  }
  return typeof value;
};

test('every locale defines the same messages, arities and methodology paragraphs as English', () => {
  for (const [name, messages] of Object.entries(locales)) {
    assert.deepEqual(shape(messages), shape(locales.en), `${name} differs from en`);
  }
});

test('no translated message is left empty or identical to a long English sentence', () => {
  const english = locales.en as Record<string, unknown>;
  for (const [key, value] of Object.entries(locales.fr)) {
    if (typeof value !== 'string' || key === 'dataLabelsNote') continue;
    assert.ok(value.trim(), `fr.${key} is empty`);
    const source = english[key];
    if (typeof source === 'string' && source.split(' ').length > 3) assert.notEqual(value, source, `fr.${key} is untranslated`);
  }
});

test('the language comes from ?lang= and falls back to English', () => {
  assert.equal(resolveLocale('?lang=fr&country=59'), 'fr');
  assert.equal(resolveLocale('?lang=en'), 'en');
  assert.equal(resolveLocale('?lang=de'), defaultLocale);
  assert.equal(resolveLocale('?lang=toString'), defaultLocale);
  assert.equal(resolveLocale(''), defaultLocale);
  assert.equal(locales.fr.switchToLang, 'en');
  assert.equal(locales.en.switchToLang, 'fr');
});

test('branding translations fall back field by field', () => {
  const branding = {siteName: 'Navigator', heading: 'Explore', description: 'Trade', translations: {fr: {heading: 'Explorer'}}};
  assert.deepEqual(localisedBranding(branding, 'fr'), {siteName: 'Navigator', heading: 'Explorer', description: 'Trade'});
  assert.deepEqual(localisedBranding(branding, 'en'), {siteName: 'Navigator', heading: 'Explore', description: 'Trade'});
});

test('French formatting follows French typography', () => {
  assert.equal(locales.fr.percent('12,5'), '12,5\u202f%');
  assert.equal(
    locales.fr.cagr(2021, 2024, '3,2\u202f%', 1),
    'Taux de croissance annuel composé 2021–2024 : 3,2\u202f% par an · 1 année intermédiaire manquante : le taux couvre une lacune',
  );
  assert.equal(
    locales.en.cagr(2021, 2024, '3.2%', 2),
    'Compound annual growth 2021–2024: 3.2% a year · 2 missing intermediate years, so the rate spans a gap',
  );
});
