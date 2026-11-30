import {en} from './en.ts';
import type {Messages} from './en.ts';
import {fr} from './fr.ts';

export type {Messages};
export const locales = {en, fr} satisfies Record<string, Messages>;
export type Locale = keyof typeof locales;
export const defaultLocale: Locale = 'en';

/** Read the interface language from a `?lang=` query; unknown or missing values fall back to English. */
export function resolveLocale(search: string): Locale {
  const requested = new URLSearchParams(search).get('lang');
  return requested && Object.hasOwn(locales, requested) ? (requested as Locale) : defaultLocale;
}

type Branding = {
  siteName: string;
  heading: string;
  description: string;
  translations?: Partial<Record<string, Partial<Pick<Branding, 'siteName' | 'heading' | 'description'>>>>;
};

/** Branding text for a locale, falling back field by field to the default-language values. */
export function localisedBranding(branding: Branding, locale: Locale) {
  const override = locale === defaultLocale ? {} : (branding.translations?.[locale] ?? {});
  return {
    siteName: override.siteName ?? branding.siteName,
    heading: override.heading ?? branding.heading,
    description: override.description ?? branding.description,
  };
}
