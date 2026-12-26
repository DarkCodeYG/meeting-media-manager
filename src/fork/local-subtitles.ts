import type { DateInfo, MediaItem } from 'src/types';

import { errorCatcher } from 'src/helpers/error-catcher';
import { isFileUrl } from 'src/utils/fs';
import { useCurrentStateStore } from 'stores/current-state';
import { computed, type Ref, watch } from 'vue';

import { getFileKey, getVideoUrl } from './subtitle-files';
import { findSubtitles } from './subtitles';

const { fileUrlToPath, fs } = globalThis.electronApi;
const { pathExists } = fs;

interface Video {
  date: Date;
  /** Whether the user added it, or put it in the watched folder. */
  isLocal: boolean;
  item: MediaItem;
  url: string;
}

const isStillThere = async (url: string) => pathExists(fileUrlToPath(url));

const withoutExtension = (url: string) => url.replace(/\.[^./]+$/, '');

/**
 * Whether an item's file is the one it had, or that converted to play here:
 * `talk.avi` becomes `talk.mp4`, or `talk-1a2b3c4d.mp4` if there's a file of
 * that name already (see upstream's media-conversion.ts).
 */
const isSameVideo = (url: string, previousUrl: string) => {
  const name = withoutExtension(url);
  const previousName = withoutExtension(previousUrl);
  return (
    name.startsWith(previousName) &&
    /^(?:-[\da-f]{8})?$/.test(name.slice(previousName.length))
  );
};

/**
 * Finds the subtitles of the videos that have none (see subtitles.ts): of the
 * user's own once they're added, once subtitles are turned on, and when
 * they're played; of a meeting's only when they're played. M³ itself looks for
 * those as it fetches the meeting, but only then: they stay without if that
 * failed, or if the file is gone since. Never holds anything up: it can take a
 * download.
 * @param days The days of the media list.
 */
export const useLocalSubtitles = (days: Readonly<Ref<DateInfo[]>>) => {
  const currentState = useCurrentStateStore();
  const isEnabled = computed(
    () => !!currentState.currentSettings?.enableSubtitles,
  );

  // What was found for each file since the app started, '' for nothing (by
  // getSearchKey: another file can take its place).
  const found = new Map<string, string>();
  const searches = new Map<string, Promise<string>>();
  // The file that the subtitles of a watched-folder item are for.
  const watchedFiles = new Map<string, { key: string; subtitlesUrl: string }>();

  const getVideos = (): Video[] =>
    days.value.flatMap(({ date, mediaSections }) =>
      (mediaSections ?? [])
        .flatMap(({ items }) => items ?? [])
        .flatMap((item) => [item, ...(item.children ?? [])])
        .filter((item) => item.isVideo && isFileUrl(item.fileUrl))
        .map((item) => ({
          date,
          isLocal: item.source === 'additional' || item.source === 'watched',
          item,
          url: getVideoUrl(item),
        })),
    );
  const getLocalVideos = () => getVideos().filter(({ isLocal }) => isLocal);

  // By its file too: the item can have got another one since it started.
  const isPlaying = ({ fileUrl, streamUrl, uniqueId }: MediaItem) => {
    const { mediaPlaying } = currentState;
    return (
      !!mediaPlaying.url &&
      mediaPlaying.uniqueId === uniqueId &&
      [fileUrl, streamUrl].includes(mediaPlaying.url)
    );
  };

  const setSubtitles = (
    video: { isLocal: boolean; uniqueId: string; url: string },
    subtitlesUrl: string,
  ) => {
    // Not on the item it was looked up for: refreshing the media may have
    // replaced it meanwhile.
    for (const { isLocal, item, url } of getVideos()) {
      if (
        isLocal !== video.isLocal ||
        item.uniqueId !== video.uniqueId ||
        !isSameVideo(url, video.url)
      ) {
        continue;
      }
      item.subtitlesUrl = subtitlesUrl;
      if (isPlaying(item)) {
        currentState.mediaPlaying.subtitlesUrl = subtitlesUrl;
      }
    }
  };

  // The user can have added a meeting's video too, and more is tried for that.
  const getSearchKey = (fileKey: string, isLocal: boolean) =>
    isLocal ? fileKey : `meeting|${fileKey}`;

  const search = (
    key: string,
    path: string,
    { date, isLocal }: Video,
    duration?: number,
  ) => {
    const running = searches.get(key);
    if (running) return running;
    const started = findSubtitles(path, date, duration, {
      isMeetingVideo: !isLocal,
    })
      .then((subtitlesUrl) => {
        found.set(key, subtitlesUrl);
        return subtitlesUrl;
      })
      .finally(() => searches.delete(key));
    searches.set(key, started);
    return started;
  };

  /** Whether the item has subtitles that are there, and its own. */
  const hasSubtitles = async (item: MediaItem, key: string) => {
    const { source, subtitlesUrl, uniqueId } = item;
    if (!subtitlesUrl || !(await isStillThere(subtitlesUrl))) return false;
    if (source !== 'watched') return true;
    // Another file saved over a watched one keeps the item as it is.
    const known = watchedFiles.get(uniqueId);
    if (known?.subtitlesUrl === subtitlesUrl) return known.key === key;
    watchedFiles.set(uniqueId, { key, subtitlesUrl });
    return true;
  };

  const ensureSubtitles = async (
    video: Video,
    { isRetry = false, searchAgain = false } = {},
  ): Promise<void> => {
    const { isLocal, item, url } = video;
    // Kept, since the item can change while this waits.
    const { duration, uniqueId } = item;
    try {
      const path = fileUrlToPath(url);
      const isThere = await pathExists(path);
      const key = await getFileKey(path);
      if (await hasSubtitles(item, key)) return;
      // The player asks for the file again only when its URL changes, and the
      // new one may well be in the same place.
      if (item.subtitlesUrl) setSubtitles({ isLocal, uniqueId, url }, '');

      const searchKey = getSearchKey(key, isLocal);
      const known = found.get(searchKey);
      const isKnown =
        known !== undefined &&
        (known ? await isStillThere(known) : !searchAgain);
      const subtitlesUrl = isKnown
        ? known
        : await search(searchKey, path, video, duration);

      // Another file took its place meanwhile: these are the previous one's.
      if (
        isThere &&
        (await pathExists(path)) &&
        (await getFileKey(path)) !== key
      ) {
        if (!isRetry) await ensureSubtitles(video, { isRetry: true });
        return;
      }
      if (!subtitlesUrl || !isEnabled.value) return;
      watchedFiles.set(uniqueId, { key, subtitlesUrl });
      setSubtitles({ isLocal, uniqueId, url }, subtitlesUrl);
    } catch (error) {
      errorCatcher(error, {
        contexts: { fn: { name: 'ensureSubtitles', uniqueId, url } },
      });
    }
  };

  // Choosing another version of a video, or another file for a missing one,
  // leaves the item the subtitles of the file it had.
  watch(
    () =>
      getLocalVideos().map(({ item, url }) => ({
        item,
        subtitlesUrl: item.subtitlesUrl,
        uniqueId: item.uniqueId,
        url,
      })),
    (videos, previousVideos) => {
      const previous = new Map(
        previousVideos.map((video) => [video.uniqueId, video]),
      );
      for (const { item, subtitlesUrl, uniqueId, url } of videos) {
        const before = previous.get(uniqueId);
        if (
          before &&
          subtitlesUrl &&
          subtitlesUrl === before.subtitlesUrl &&
          !isSameVideo(url, before.url)
        ) {
          item.subtitlesUrl = '';
        }
      }
    },
  );

  // One at a time: that's plenty, even for a long media list.
  let queue = Promise.resolve();
  const ensureAll = () => {
    queue = queue.then(async () => {
      for (const video of getLocalVideos()) {
        if (!isEnabled.value) return;
        await ensureSubtitles(video); // NOSONAR: sequential - see above
      }
    });
  };

  watch(
    () =>
      isEnabled.value
        ? getLocalVideos()
            .map(({ item, url }) => `${item.uniqueId}|${url}`)
            .join('\n')
        : '',
    (videos) => {
      if (videos) ensureAll();
    },
    { immediate: true },
  );

  // When a video starts, those that had no subtitles get another chance: the
  // user may have put a file next to it, or be online now.
  watch(
    () =>
      [
        currentState.mediaPlaying.url,
        currentState.mediaPlaying.uniqueId,
        isEnabled.value,
      ] as const,
    async ([playingUrl, , enabled]) => {
      if (!playingUrl) return;
      if (!enabled) {
        // Found while they were on, and kept for when they are again.
        currentState.mediaPlaying.subtitlesUrl = '';
        return;
      }
      const video = getVideos().find(({ item }) => isPlaying(item));
      if (!video) return;
      await ensureSubtitles(video, { searchAgain: true });
      const { subtitlesUrl } = video.item;
      if (
        subtitlesUrl &&
        isEnabled.value &&
        isPlaying(video.item) &&
        !currentState.mediaPlaying.subtitlesUrl
      ) {
        currentState.mediaPlaying.subtitlesUrl = subtitlesUrl;
      }
    },
  );
};
