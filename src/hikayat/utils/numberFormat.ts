import type { LanguageCode } from '../types';

const NUMBER_LOCALES: Record<LanguageCode, string> = {
  ar: 'ar-SA',
  ur: 'ur-PK-u-nu-arabext',
  en: 'en',
  id: 'id',
  tr: 'tr',
  fr: 'fr',
};

export function getNumberLocale(lang: LanguageCode): string {
  return NUMBER_LOCALES[lang] || 'en';
}

export function formatNumber(
  lang: LanguageCode,
  value: number,
  useGrouping = false
): string {
  return new Intl.NumberFormat(getNumberLocale(lang), { useGrouping }).format(value);
}

export function getPluralCategory(
  lang: LanguageCode,
  value: number
): Intl.LDMLPluralRule {
  return new Intl.PluralRules(getNumberLocale(lang)).select(value);
}

/**
 * Converts Arabic-Indic (٠-٩) and Extended Arabic-Indic / Urdu (۰-۹) digits to ASCII (0-9).
 */
export function parseLocalizedDigits(raw: string): string {
  return raw
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function formatLandmarksPhrase(lang: LanguageCode, count: number): string {
  const num = formatNumber(lang, count);
  const rule = getPluralCategory(lang, count);

  switch (lang) {
    case 'ar':
      if (count === 0) return `${num} معالم`;
      if (rule === 'one') return 'معلم واحد';
      if (rule === 'two') return 'معلمين';
      if (rule === 'few') return `${num} معالم`;
      return `${num} معلم`;
    case 'ur':
      return rule === 'one' ? `${num} مقام` : `${num} مقامات`;
    case 'id':
      return `${num} landmark`;
    case 'tr':
      return `${num} mekan`;
    case 'fr':
      return rule === 'one' ? `${num} monument` : `${num} monuments`;
    case 'en':
    default:
      return rule === 'one' ? `${num} landmark` : `${num} landmarks`;
  }
}

export function formatMinutesPhrase(lang: LanguageCode, minutes: number): string {
  const num = formatNumber(lang, minutes);
  const rule = getPluralCategory(lang, minutes);

  switch (lang) {
    case 'ar':
      if (minutes === 0) return `${num} دقائق`;
      if (rule === 'one') return 'دقيقة واحدة';
      if (rule === 'two') return 'دقيقتين';
      if (rule === 'few') return `${num} دقائق`;
      return `${num} دقيقة`;
    case 'ur':
      return `${num} منٹ`;
    case 'id':
      return `${num} menit`;
    case 'tr':
      return `${num} dk`;
    case 'fr':
      return `${num} min`;
    case 'en':
    default:
      return `${num} min`;
  }
}

export function getMinuteUnitLabel(lang: LanguageCode, minutes: number): string {
  const rule = getPluralCategory(lang, minutes);
  switch (lang) {
    case 'ar':
      if (rule === 'two') return 'دقيقتين';
      if (rule === 'few') return 'دقائق';
      return 'دقيقة';
    case 'ur':
      return 'منٹ';
    case 'id':
      return 'menit';
    case 'tr':
      return 'dk';
    case 'fr':
    case 'en':
    default:
      return 'min';
  }
}

export function formatMetersPhrase(lang: LanguageCode, meters: number): string {
  const num = formatNumber(lang, meters, true);
  const rule = getPluralCategory(lang, meters);

  switch (lang) {
    case 'ar':
      if (rule === 'one') return 'متر واحد';
      if (rule === 'two') return 'مترين';
      if (rule === 'few') return `${num} أمتار`;
      return `${num} متر`;
    case 'ur':
      return `${num} میٹر`;
    default:
      return `${num} m`;
  }
}
