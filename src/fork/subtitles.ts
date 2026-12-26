import type { JwLangCode, PublicationFetcher } from 'src/types';

import mepslangs from 'src/constants/mepslangs';
import { errorCatcher } from 'src/helpers/error-catcher';
import { setupFFmpeg } from 'src/helpers/fs';
import { downloadFileIfNeeded, getJwMediaInfo } from 'src/helpers/jw-media';
import { getPublicationDirectory, getTempPath } from 'src/utils/fs';
import { isVideo } from 'src/utils/media';
import { useCurrentStateStore } from 'stores/current-state';

import { getPublishedSubtitles } from './published-subtitles';
import { placeCues } from './subtitle-cues';
import {
  getMadeSubtitlesPath,
  getSidecarSubtitlesUrl,
  saveSubtitles,
} from './subtitle-files';

/**
 * Subtitles for videos that upstream has none for. It only finds those of
 * publication media, whose symbol and track it knows; a video the user added
 * or put in the watched folder is just a file. Its subtitles are, in this
 * order:
 *
 * 1. a file the user put next to it (`talk.mp4` and `talk.vtt` or `talk.srt`);
 * 2. the ones JW publishes for it, if it still has JW's file name. They're
 *    placed clear of text in the picture, unlike the same video's own track;
 * 3. its own subtitle track, which the media window can't show from inside
 *    the video.
 *
 * A meeting's video can be without them too: upstream looks once, as it
 * fetches the meeting, and never for a video it only knows by its document.
 * The file next to such a video isn't the user's: M³ downloaded it with the
 * video, in the video's language. So the published ones come first there, in
 * the language chosen for subtitles. FFmpeg stays out of it: songs, which have
 * no subtitles at all, would keep it busy each time one is played.
 */

const { basename, extname, extractSubtitles, fs, join, pathToFileURL } =
  globalThis.electronApi;
const { pathExists, readFile, remove } = fs;

/** How far apart the lengths of the same video can be, in seconds. */
const MAX_DURATION_DIFFERENCE = 10;

/** `1112024059_KO_cnt_1_r720P`: published for a document. */
const DOCUMENT_FILE_NAME =
  /^(\d{6,})_([A-Z]{1,5})(?:_[a-z]+)?_(\d+)(?:_r\d+P)?$/;
/**
 * `lffv_KO_191_r480P`: published as a publication's track, or as that of one
 * of its issues (`mwbv_KO_202611_01_r720P`).
 */
const PUBLICATION_FILE_NAME =
  /^([A-Za-z][\dA-Za-z-]*)_([A-Z]{1,5})(?:_(\d{6}|\d{8}))?_(\d+)(?:_r\d+P)?$/;
/** Tells JW's file names from others that look like them. */
const LANGUAGE_CODES = new Set<string>(Object.values(mepslangs));

type JwVideo = PublicationFetcher & { langwritten: JwLangCode };

const isLanguageCode = (lang?: string): lang is JwLangCode =>
  !!lang && LANGUAGE_CODES.has(lang);

const parseJwFileName = (videoPath: string): JwVideo | null => {
  const name = basename(videoPath, extname(videoPath));

  const [, docid, documentLang, documentTrack] =
    DOCUMENT_FILE_NAME.exec(name) ?? [];
  if (docid && isLanguageCode(documentLang)) {
    return {
      docid: Number(docid),
      fileformat: 'MP4',
      langwritten: documentLang,
      track: Number(documentTrack),
    };
  }

  const [, pub, lang, issue, track] = PUBLICATION_FILE_NAME.exec(name) ?? [];
  if (!pub || !isLanguageCode(lang)) return null;
  return {
    fileformat: 'MP4',
    // As publications have it: 20261100 for 202611.
    ...(issue ? { issue: Number(issue.padEnd(8, '0')) } : {}),
    langwritten: lang,
    pub,
    track: Number(track),
  };
};

const downloadPublishedSubtitles = async (
  publication: PublicationFetcher,
  videoDuration?: number,
) => {
  const { duration, subtitles } = await getPublishedSubtitles(
    publication,
    getJwMediaInfo,
  );
  if (!subtitles) return '';
  // Only the name says which video it is: another length, another video.
  if (
    duration &&
    videoDuration &&
    Math.abs(duration - videoDuration) > MAX_DURATION_DIFFERENCE
  ) {
    return '';
  }

  // Where upstream keeps those of publication media.
  const dir = await getPublicationDirectory(publication);
  const filename = basename(subtitles);
  await downloadFileIfNeeded({
    dir,
    filename,
    lowPriority: true,
    url: subtitles,
  });
  const path = join(dir, filename);
  return (await pathExists(path)) ? pathToFileURL(path) : '';
};

const getPublishedSubtitlesUrl = async (
  videoPath: string,
  videoDuration?: number,
) => {
  const video = parseJwFileName(videoPath);
  if (!video) return '';
  // In the language chosen for subtitles, if one is, or else the video's own.
  const chosen = useCurrentStateStore().currentSettings?.langSubtitles;
  for (const langwritten of new Set([
    chosen ?? video.langwritten,
    video.langwritten,
  ])) {
    const url = await downloadPublishedSubtitles(
      { ...video, langwritten },
      videoDuration,
    ); // NOSONAR: sequential - stops at the first subtitles
    if (url) return url;
  }
  return '';
};

const getEmbeddedSubtitlesUrl = async (
  videoPath: string,
  date: Date | string,
) => {
  const path = await getMadeSubtitlesPath(videoPath, date);
  if (await pathExists(path)) return pathToFileURL(path);

  const ffmpegPath = await setupFFmpeg();
  if (!ffmpegPath) return '';
  const extractedPath = await extractSubtitles(
    videoPath,
    ffmpegPath,
    await getTempPath(),
  );
  if (!extractedPath) return '';
  const vtt = await readFile(extractedPath, 'utf8');
  await remove(extractedPath).catch(() => undefined);
  return vtt.includes('-->') ? saveSubtitles(path, placeCues(vtt)) : '';
};

/**
 * Finds the subtitles of a video file. Never throws.
 * @param videoPath The video.
 * @param date The date it's for.
 * @param duration How long it is, in seconds, if known.
 * @param options What else is known about it.
 * @param options.isMeetingVideo Whether M³ fetched it for a meeting.
 * @returns The URL of a WebVTT file, or '' without subtitles.
 */
export const findSubtitles = async (
  videoPath: string,
  date: Date | string,
  duration?: number,
  { isMeetingVideo = false } = {},
) => {
  try {
    if (!isVideo(videoPath)) return '';
    // Not there yet while it's still downloading: its name is enough to look
    // for published subtitles.
    const isThere = await pathExists(videoPath);
    const getSidecar = async () =>
      isThere ? getSidecarSubtitlesUrl(videoPath, date) : '';
    const getPublished = () => getPublishedSubtitlesUrl(videoPath, duration);

    if (isMeetingVideo) return (await getPublished()) || (await getSidecar());
    return (
      (await getSidecar()) ||
      (await getPublished()) ||
      (isThere ? await getEmbeddedSubtitlesUrl(videoPath, date) : '')
    );
  } catch (error) {
    errorCatcher(error, {
      contexts: { fn: { name: 'findSubtitles', videoPath } },
    });
    return '';
  }
};
