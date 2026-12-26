import type { JwMediaInfo } from 'src/types';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getPublishedSubtitles } from '../published-subtitles';

const { fetchPubMediaLinks } = vi.hoisted(() => ({
  fetchPubMediaLinks: vi.fn(),
}));
vi.mock('src/utils/api', () => ({ fetchPubMediaLinks }));
vi.mock('stores/current-state', () => ({
  useCurrentStateStore: () => ({ online: true }),
}));
vi.mock('stores/jw', () => ({
  useJwStore: () => ({ urlVariables: { pubMedia: 'https://pub.test' } }),
}));

const PUBLICATION = {
  fileformat: 'MP4',
  langwritten: 'CHS',
  pub: 'S-341-26v',
  track: 1,
} as const;
const SUBTITLES = 'https://cdn.test/S-341-26v_CHS_01.vtt';

const mediaInfo = (info?: Partial<JwMediaInfo>) => async () => ({
  duration: 0,
  subtitles: '',
  thumbnail: '',
  title: '',
  ...info,
});

beforeEach(() => {
  fetchPubMediaLinks.mockReset().mockResolvedValue({
    files: {
      CHS: {
        MP4: [
          { duration: 177.3, label: '240p' },
          { duration: 177.3, label: '720p', subtitles: { url: SUBTITLES } },
        ],
      },
    },
  });
});

describe('getPublishedSubtitles', () => {
  it("asks the download API for a video the media API doesn't have", async () => {
    expect(await getPublishedSubtitles(PUBLICATION, mediaInfo())).toEqual({
      duration: 177.3,
      subtitles: SUBTITLES,
    });
    expect(fetchPubMediaLinks).toHaveBeenCalledExactlyOnceWith(
      PUBLICATION,
      'https://pub.test',
      true,
    );
  });

  it.each([
    { duration: 12, subtitles: 'https://cdn.test/media.vtt' },
    { duration: 12, subtitles: '' },
  ])('takes the answer of the media API: %o', async (info) => {
    expect(await getPublishedSubtitles(PUBLICATION, mediaInfo(info))).toEqual(
      info,
    );
    expect(fetchPubMediaLinks).not.toHaveBeenCalled();
  });

  it("doesn't wait for another answer when the first took too long", async () => {
    vi.useFakeTimers();
    const search = getPublishedSubtitles(
      PUBLICATION,
      () =>
        new Promise((resolve) => {
          setTimeout(() => resolve(mediaInfo()()), 23_000);
        }),
    );
    await vi.advanceTimersByTimeAsync(23_000);
    vi.useRealTimers();
    expect(await search).toEqual({ duration: 0, subtitles: '' });
    expect(fetchPubMediaLinks).not.toHaveBeenCalled();
  });

  it.each([null, { files: {} }, { files: { CHS: { MP4: [] } } }])(
    'finds none when neither has the video: %o',
    async (response) => {
      fetchPubMediaLinks.mockResolvedValue(response);
      expect(await getPublishedSubtitles(PUBLICATION, mediaInfo())).toEqual({
        duration: 0,
        subtitles: '',
      });
    },
  );
});
