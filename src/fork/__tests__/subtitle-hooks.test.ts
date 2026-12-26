import type { MultimediaItem, SettingsValues } from 'src/types';

import { createPersistedPinia } from 'app/test/vitest/mocks/pinia';
import { setActivePinia } from 'pinia';
import { defaultSettings } from 'src/constants/settings';
import { getSubtitlesUrl, registerMediaProviders } from 'src/helpers/fs';
import {
  copyToDatedAdditionalMedia,
  watchedItemMapper,
} from 'src/helpers/jw-media';
import { startMediaConversion } from 'src/helpers/media-conversion';
import { useCongregationSettingsStore } from 'stores/congregation-settings';
import { useCurrentStateStore } from 'stores/current-state';
import { useMediaConversionStore } from 'stores/media-conversion';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { getVideoUrl } from '../subtitle-files';

// What the fork's subtitles rely on in upstream's own files, with real files.
// When one of these fails after an upstream merge, the call into src/fork was
// lost or misplaced.

const { convertForPlayback, ROOT } = vi.hoisted(() => {
  const api = globalThis.electronApi;
  return {
    // media-conversion takes this from electronApi when it loads.
    convertForPlayback: vi.spyOn(api, 'convertForPlayback'),
    ROOT: api.resolve('test/vitest/fs/fork-subtitle-hooks'),
  };
});
vi.mock('src/helpers/error-catcher', () => ({ errorCatcher: vi.fn() }));
vi.mock('src/helpers/notifications', () => ({
  createTemporaryNotification: vi.fn(),
}));
vi.mock('src/utils/fs', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getAdditionalMediaPath: async () => `${ROOT}/Additional Media`,
  getConvertedMediaPath: async () => `${ROOT}/Converted Media`,
  getPublicationDirectory: async () => `${ROOT}/Publications`,
  getTempPath: async () => `${ROOT}/Temp`,
}));
vi.mock('src/helpers/fs', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getThumbnailUrl: async () => '',
  setupFFmpeg: async () => '/ffmpeg',
}));
vi.mock('src/utils/media', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getMetadataFromMediaPath: async () => ({
    common: { title: '' },
    format: { duration: 60 },
  }),
}));
vi.mock('src/helpers/media-conversion', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  findWatchedConversion: async () => `${ROOT}/Converted Media/talk-123.mp4`,
}));

const { dirname, fs, pathToFileURL } = globalThis.electronApi;
const { ensureDir, readFile, remove, writeFile } = fs;

const put = async (path: string, content = 'x') => {
  const fullPath = `${ROOT}/${path}`;
  await ensureDir(dirname(fullPath));
  await writeFile(fullPath, content);
  return fullPath;
};
const setSettings = (settings?: Partial<SettingsValues>) => {
  useCongregationSettingsStore().congregations = {
    test: {
      ...defaultSettings,
      enableSubtitles: true,
      lang: 'KO',
      ...settings,
    },
  };
};

beforeEach(async () => {
  await remove(ROOT);
  setActivePinia(createPersistedPinia());
  setSettings();
  const currentState = useCurrentStateStore();
  currentState.currentCongregation = 'test';
  currentState.selectedDate = '2026/11/29';
});

afterAll(async () => {
  await remove(ROOT);
});

describe('a video the user adds', () => {
  it('takes the subtitles next to it along', async () => {
    const video = await put('Downloads/talk.mp4');
    await put('Downloads/talk.srt', 'subtitles');

    const copy = await copyToDatedAdditionalMedia(video, undefined);

    expect(copy).toBe(`${ROOT}/Additional Media/test/20261129/talk.mp4`);
    expect(await readFile(`${copy}.srt`, 'utf8')).toBe('subtitles');
  });

  it('keeps them when it is converted to play here', async () => {
    const video = await put('Additional Media/talk.mkv');
    await put('Additional Media/talk.mkv.srt', 'subtitles');
    convertForPlayback.mockImplementation(async (_ffmpeg, { outputPath }) => {
      await writeFile(outputPath, 'converted');
      return { encoder: 'libx264' };
    });
    const store = useMediaConversionStore();
    store.checks[video] = {
      key: '',
      problem: { codec: 'AC3', missing: 'sound' },
    };

    startMediaConversion([
      {
        duration: 60,
        fileUrl: pathToFileURL(video),
        isVideo: true,
        source: 'additional',
        title: 'talk',
        type: 'media',
        uniqueId: 'talk',
      },
    ]);
    await vi.waitFor(() => {
      expect(store.jobs[0]?.status).toBe('done');
    });

    const copy = `${ROOT}/Additional Media/talk.mp4`;
    expect(await readFile(copy, 'utf8')).toBe('converted');
    expect(await readFile(`${copy}.srt`, 'utf8')).toBe('subtitles');
  });
});

describe('a video in the watched folder', () => {
  it('has the subtitles next to it, also when its converted copy plays', async () => {
    const video = await put('Watched/2026-11-29/talk.mp4');
    const vtt = await put('Watched/2026-11-29/talk.vtt');

    const [item] = (await watchedItemMapper('2026-11-29', video)) ?? [];

    expect(item?.fileUrl).toBe(
      pathToFileURL(`${ROOT}/Converted Media/talk-123.mp4`),
    );
    expect(item?.subtitlesUrl).toBe(pathToFileURL(vtt));
    expect(item && getVideoUrl(item)).toBe(pathToFileURL(video));
  });
});

describe("a publication's video", () => {
  const getJwMediaInfo = vi.fn(async () => ({
    duration: 60,
    subtitles: 'https://cdn.test/thv_KO_01.vtt',
    thumbnail: '',
    title: '',
  }));
  const VIDEO = {
    FilePath: '',
    IssueTagNumber: 0,
    KeySymbol: 'thv',
    MimeType: 'video/mp4',
    Track: 1,
  } as MultimediaItem;

  beforeEach(async () => {
    getJwMediaInfo.mockClear();
    await put('Publications/thv_KO_01.vtt');
    registerMediaProviders({
      downloadFileIfNeeded: async () => ({ path: '' }),
      getJwMediaInfo,
    });
  });

  it.each(['', 'C:/pubs/mwb/cover.jpg', 'C:/pubs/thv/thv_KO_01_r720P.mp4'])(
    "has its subtitles with '%s' as its file",
    async (FilePath) => {
      expect(await getSubtitlesUrl({ ...VIDEO, FilePath }, 60)).toBe(
        pathToFileURL(`${ROOT}/Publications/thv_KO_01.vtt`),
      );
    },
  );

  it("doesn't make a picture have any", async () => {
    expect(
      await getSubtitlesUrl(
        { ...VIDEO, FilePath: 'a.jpg', MimeType: 'image/jpeg' },
        60,
      ),
    ).toBe('');
    expect(getJwMediaInfo).not.toHaveBeenCalled();
  });
});
