import type { MediaItem } from 'src/types';

import { errorCatcher } from 'src/helpers/error-catcher';
import { formatDate } from 'src/utils/date';
import { getConvertedMediaPath } from 'src/utils/fs';
import { isVideo } from 'src/utils/media';
import { useCurrentStateStore } from 'stores/current-state';

import { srtToVtt } from './subtitle-cues';

/**
 * The subtitle files next to the user's own videos, and those made from them
 * (see subtitles.ts). Apart from the rest because upstream's jw-media.ts,
 * which subtitles.ts needs, calls this.
 */

const {
  basename,
  changeExt,
  dirname,
  extname,
  fs,
  join,
  normalize,
  pathToFileURL,
} = globalThis.electronApi;
const { copy, ensureDir, pathExists, readFile, remove, stat, writeFile } = fs;

/** In the order they're preferred. */
const SIDECAR_EXTENSIONS = ['.vtt', '.srt'] as const;
/** Enough of a video's name to tell whose subtitles a file has. */
const MAX_NAME_LENGTH = 60;

/** FNV-1a: short, and the same each time. Not for anything secret. */
const hashOf = (text: string) => {
  let hash = 0x811c9dc5;
  for (const character of text) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
};

/** Tells a file from one that took its place, and from none at all. */
export const getFileKey = async (path: string) => {
  const { mtimeMs, size } = await stat(path).catch(() => ({
    mtimeMs: 0,
    size: 0,
  }));
  return `${normalize(path)}|${size}:${mtimeMs}`;
};

/**
 * Where the subtitles made from a file go: with the converted copies of the
 * same date, which are this computer's own and go once the date is past. Not
 * in the Temp folder, which is emptied at each start. A changed file gets
 * another name, so its subtitles are made again.
 */
export const getMadeSubtitlesPath = async (
  sourcePath: string,
  date: Date | string,
) => {
  const name = basename(sourcePath, extname(sourcePath));
  const hash = hashOf(await getFileKey(sourcePath));
  return join(
    await getConvertedMediaPath(),
    formatDate(date, 'YYYY-MM-DD'),
    `${name.slice(0, MAX_NAME_LENGTH)}-${hash}.vtt`,
  );
};

export const saveSubtitles = async (path: string, vtt: string) => {
  await ensureDir(dirname(path));
  await writeFile(path, vtt);
  return pathToFileURL(path);
};

/**
 * The subtitle file next to a video: `talk.mp4.vtt` or `talk.vtt`, or either
 * as `.srt`. The first is how M³'s copies are named (see
 * copySidecarSubtitles).
 */
const findSidecar = async (videoPath: string) => {
  for (const path of [
    ...SIDECAR_EXTENSIONS.map((extension) => `${videoPath}${extension}`),
    ...SIDECAR_EXTENSIONS.map((extension) => changeExt(videoPath, extension)),
  ]) {
    if (await pathExists(path)) return path; // NOSONAR: sequential - stops at the first match
  }
  return null;
};

/** The subtitles next to a video, or ''. */
export const getSidecarSubtitlesUrl = async (
  videoPath: string,
  date: Date | string,
) => {
  const sidecarPath = await findSidecar(videoPath);
  if (!sidecarPath) return '';
  if (extname(sidecarPath) === '.vtt') return pathToFileURL(sidecarPath);

  const path = await getMadeSubtitlesPath(sidecarPath, date);
  if (await pathExists(path)) return pathToFileURL(path);
  return saveSubtitles(path, srtToVtt(await readFile(sidecarPath, 'utf8')));
};

// The files that watched-folder items are for, by the item's id: an item may
// play a converted copy, which has neither the subtitles next to its file nor
// those inside it.
const watchedVideoUrls = new Map<string, string>();

/** The file URL of an item's video as the user has it. */
export const getVideoUrl = ({
  fileUrl,
  uniqueId,
}: Pick<MediaItem, 'fileUrl' | 'uniqueId'>) =>
  watchedVideoUrls.get(uniqueId) ?? fileUrl ?? '';

/**
 * The subtitles of a watched-folder video that are at hand: those next to it,
 * and those taken out of it before. Never throws.
 * @param uniqueId The id of the video's item.
 * @param videoPath The video itself, not the converted copy that may play in
 * its place.
 * @param date The date it's for.
 * @returns The item's `subtitlesUrl`, if there are any.
 */
export const getWatchedVideoSubtitles = async (
  uniqueId: string,
  videoPath: string,
  date: string,
): Promise<Pick<MediaItem, 'subtitlesUrl'>> => {
  try {
    if (!isVideo(videoPath)) return {};
    watchedVideoUrls.set(uniqueId, pathToFileURL(videoPath));
    if (!useCurrentStateStore().currentSettings?.enableSubtitles) return {};
    const sidecarUrl = await getSidecarSubtitlesUrl(videoPath, date);
    if (sidecarUrl) return { subtitlesUrl: sidecarUrl };
    const path = await getMadeSubtitlesPath(videoPath, date);
    return (await pathExists(path))
      ? { subtitlesUrl: pathToFileURL(path) }
      : {};
  } catch (error) {
    errorCatcher(error, {
      contexts: { fn: { name: 'getWatchedVideoSubtitles', videoPath } },
    });
    return {};
  }
};

/**
 * Takes the subtitle file next to a video along when the video is copied into
 * M³'s own folder, or converted there, and clears those of a video that was there under the same
 * name. Named after the whole file name, since that folder can have a
 * `talk.mkv` besides `talk.mp4`. Never throws.
 */
export const copySidecarSubtitles = async (
  fromVideoPath: string,
  toVideoPath: string,
) => {
  if (!isVideo(fromVideoPath) || fromVideoPath === toVideoPath) return;
  try {
    const sidecarPath = await findSidecar(fromVideoPath);
    for (const extension of SIDECAR_EXTENSIONS) {
      const path = `${toVideoPath}${extension}`;
      if (path !== sidecarPath) await remove(path); // NOSONAR: sequential - one small file after another
    }
    if (!sidecarPath) return;
    const path = `${toVideoPath}${extname(sidecarPath)}`;
    if (path !== sidecarPath) await copy(sidecarPath, path);
  } catch (error) {
    errorCatcher(error, {
      contexts: { fn: { fromVideoPath, name: 'copySidecarSubtitles' } },
    });
  }
};
