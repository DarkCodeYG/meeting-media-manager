import cmnHans from './cmn-hans.json' with { type: 'json' };
import en from './en.json' with { type: 'json' };
import ko from './ko.json' with { type: 'json' };

/** The fork's own strings; other languages fall back to English. */
export const forkMessages = { cmnHans, en, ko };

/** Adds the fork's strings to upstream's. */
export const withForkMessages = <T extends Record<string, object>>(
  messages: T,
): T => {
  const merged: Record<string, object> = { ...messages };
  for (const [locale, added] of Object.entries(forkMessages)) {
    merged[locale] = { ...merged[locale], ...added };
  }
  return merged as T;
};
