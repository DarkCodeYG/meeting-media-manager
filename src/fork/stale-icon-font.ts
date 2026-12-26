import { errorCatcher } from 'src/helpers/error-catcher';

const { fs, join } = globalThis.electronApi;
const { pathExists, remove } = fs;

const STALE_FILES = ['JW-Icons.woff2', 'JW-Icons.woff'];

/**
 * Deletes the icon font of earlier versions, which upstream takes for the
 * current one (`jw-icons-all`). It's another, smaller font, with its icons at
 * other places: a folder with just that file had the JW logo drawn too large,
 * with the W cut off, and never got the right font. Done each time instead of
 * once, since the folder can change (per user, for all users, custom).
 */
export const removeStaleIconFont = async (
  fontsDir: string,
  fontName: string,
) => {
  if (fontName !== 'jw-icons-all') return;
  for (const file of STALE_FILES) {
    const path = join(fontsDir, file);
    try {
      if (await pathExists(path)) await remove(path);
    } catch (error) {
      errorCatcher(error, {
        contexts: { fn: { name: 'removeStaleIconFont', path } },
      });
    }
  }
};
