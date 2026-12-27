import { useCurrentStateStore } from 'stores/current-state';

/**
 * The code to look for among the media languages. The meetings site only says
 * that a congregation speaks Mandarin (CHM), which has a media language for
 * each script: Simplified, unless the profile is in Traditional already.
 */
export const toWrittenLanguage = (code: string | undefined) => {
  if (code !== 'CHM') return code;
  return useCurrentStateStore().currentSettings?.lang === 'CH' ? 'CH' : 'CHS';
};
