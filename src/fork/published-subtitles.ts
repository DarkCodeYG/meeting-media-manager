import type {
  JwMediaInfo,
  PublicationFetcher,
  PublicationFiles,
} from 'src/types';

import { fetchPubMediaLinks } from 'src/utils/api';
import { useCurrentStateStore } from 'stores/current-state';
import { useJwStore } from 'stores/jw';

/** An answer that takes longer is a failure, after some retries. */
const SLOW_ANSWER_MS = 10_000;
const NOTHING = { duration: 0, subtitles: '' };

/**
 * The subtitles JW publishes for a video, and its length. Asks the download
 * API too when the media API doesn't have the video: that was the case for
 * the videos of a media playlist publication (`S-341-26v`, from `S-418mp`).
 * @param publication What the video is fetched as.
 * @param getJwMediaInfo Asks the media API. Given, since upstream's fs.ts,
 * which calls this, can't import it either.
 */
export const getPublishedSubtitles = async (
  publication: PublicationFetcher,
  getJwMediaInfo: (publication: PublicationFetcher) => Promise<JwMediaInfo>,
): Promise<{ duration: number; subtitles: string }> => {
  const askedAt = performance.now();
  const { duration, subtitles } = await getJwMediaInfo(publication);
  if (duration || subtitles) return { duration, subtitles };
  // It answers the same when it can't be reached: the meeting's media waits
  // for this, and asking the other API then would only double the wait.
  if (performance.now() - askedAt > SLOW_ANSWER_MS) return NOTHING;

  const { fileformat, langwritten } = publication;
  if (!fileformat || !langwritten) return NOTHING;
  const links = await fetchPubMediaLinks(
    publication,
    useJwStore().urlVariables.pubMedia,
    useCurrentStateStore().online,
  );
  const files: { duration?: number; subtitles?: { url?: string } }[] =
    links?.files?.[langwritten]?.[fileformat as keyof PublicationFiles] ?? [];
  // The same subtitles, whatever the resolution.
  const file = files.find((f) => f.subtitles?.url) ?? files[0];
  return {
    duration: file?.duration ?? 0,
    subtitles: file?.subtitles?.url ?? '',
  };
};
