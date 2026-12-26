import type { PublicationFetcher } from 'src/types';

import { errorCatcher } from 'src/helpers/error-catcher';
import { setupFFmpeg } from 'src/helpers/fs';
import { downloadFileIfNeeded, getJwMediaInfo } from 'src/helpers/jw-media';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { JW_CUE_SETTINGS } from '../subtitle-cues';
import {
  copySidecarSubtitles,
  getFileKey,
  getVideoUrl,
  getWatchedVideoSubtitles,
} from '../subtitle-files';
import { findSubtitles } from '../subtitles';

// With real files: what matters is where they're found and put.
const { extractSubtitles, ROOT, settings } = vi.hoisted(() => {
  const api = globalThis.electronApi;
  return {
    // fork/subtitles takes this from electronApi when it loads.
    extractSubtitles: vi.spyOn(api, 'extractSubtitles'),
    ROOT: api.resolve('test/vitest/fs/fork-subtitles'),
    settings: { enableSubtitles: true, langSubtitles: null as null | string },
  };
});
vi.mock('src/helpers/error-catcher', () => ({ errorCatcher: vi.fn() }));
vi.mock('src/helpers/fs', () => ({ setupFFmpeg: vi.fn() }));
vi.mock('src/helpers/jw-media', () => ({
  downloadFileIfNeeded: vi.fn(),
  getJwMediaInfo: vi.fn(),
}));
vi.mock('src/utils/api', () => ({ fetchPubMediaLinks: async () => null }));
vi.mock('src/utils/fs', () => ({
  getConvertedMediaPath: async () => `${ROOT}/Converted Media`,
  getPublicationDirectory: async (publication: PublicationFetcher) =>
    `${ROOT}/Publications/${publication.pub ?? publication.docid}_${publication.langwritten}`,
  getTempPath: async () => `${ROOT}/Temp`,
}));
vi.mock('stores/current-state', () => ({
  useCurrentStateStore: () => ({ currentSettings: settings, online: true }),
}));
vi.mock('stores/jw', () => ({
  useJwStore: () => ({ urlVariables: { pubMedia: '' } }),
}));

const { dirname, fileUrlToPath, fs, join, pathToFileURL } =
  globalThis.electronApi;
const { ensureDir, pathExists, readFile, remove, writeFile } = fs;

const DATE = '2026-11-29';
const MADE = `${ROOT}/Converted Media/${DATE}`;
const CUE = '00:01.000 --> 00:02.000';

const put = async (path: string, content = 'x') => {
  const fullPath = join(ROOT, path);
  await ensureDir(dirname(fullPath));
  await writeFile(fullPath, content);
  return fullPath;
};
const find = (path: string, duration?: number) =>
  findSubtitles(path, DATE, duration);
const publish = (duration = 100, name = 'published.vtt') => {
  vi.mocked(getJwMediaInfo).mockResolvedValue({
    duration,
    subtitles: `https://cdn.test/a/${name}`,
    thumbnail: '',
    title: '',
  });
};
const embed = (text = 'Embedded') => {
  extractSubtitles.mockImplementation(async (_video, _ffmpeg, outputDir) => {
    const path = join(outputDir, 'subtitles-1.vtt');
    await ensureDir(outputDir);
    await writeFile(path, `WEBVTT\n\n${CUE}\n${text}\n`);
    return path;
  });
};

beforeEach(async () => {
  await remove(ROOT);
  settings.enableSubtitles = true;
  settings.langSubtitles = null;
  vi.mocked(errorCatcher).mockClear();
  vi.mocked(setupFFmpeg).mockReset().mockResolvedValue('/ffmpeg');
  vi.mocked(getJwMediaInfo).mockReset().mockResolvedValue({
    duration: 0,
    subtitles: '',
    thumbnail: '',
    title: '',
  });
  vi.mocked(downloadFileIfNeeded)
    .mockReset()
    .mockImplementation(async ({ dir, filename = '' }) => {
      await ensureDir(dir);
      await writeFile(join(dir, filename), 'WEBVTT');
      return { path: join(dir, filename) };
    });
  extractSubtitles.mockReset().mockResolvedValue('');
});

afterAll(async () => {
  await remove(ROOT);
});

describe('findSubtitles', () => {
  it('prefers a file next to the video to any other', async () => {
    const video = await put('media/lffv_KO_191_r480P.mp4');
    const vtt = await put('media/lffv_KO_191_r480P.vtt');
    await put('media/lffv_KO_191_r480P.srt');
    publish();
    embed();

    expect(await find(video)).toBe(pathToFileURL(vtt));
    expect(getJwMediaInfo).not.toHaveBeenCalled();
    expect(extractSubtitles).not.toHaveBeenCalled();
  });

  it('converts a SubRip file, again once it changed, and keeps it', async () => {
    const video = await put('media/My talk. Part 2.mp4');
    await put(
      'media/My talk. Part 2.srt',
      '1\n00:00:01,000 --> 00:00:02,000\nFirst',
    );

    const first = await find(video);
    expect(fileUrlToPath(first)).toContain(`${MADE}/My talk. Part 2-`);
    expect(await readFile(fileUrlToPath(first), 'utf8')).toBe(
      `WEBVTT\n\n1\n00:00:01.000 --> 00:00:02.000 ${JW_CUE_SETTINGS}\nFirst\n`,
    );
    expect(await find(video)).toBe(first);

    await put(
      'media/My talk. Part 2.srt',
      '1\n00:00:01,000 --> 00:00:02,000\nChanged',
    );
    const second = await find(video);
    expect(second).not.toBe(first);
    expect(await readFile(fileUrlToPath(second), 'utf8')).toContain('Changed');
  });

  it.each<[string, PublicationFetcher]>([
    [
      '1112024059_CHS_cnt_1_r720P.mp4',
      { docid: 1112024059, langwritten: 'CHS', track: 1 },
    ],
    ['lffv_KO_191_r480P.mp4', { langwritten: 'KO', pub: 'lffv', track: 191 }],
    [
      'S-337-26v_KO_04_r720P.mp4',
      { langwritten: 'KO', pub: 'S-337-26v', track: 4 },
    ],
    ['thv_E_01.mp4', { langwritten: 'E', pub: 'thv', track: 1 }],
    [
      'mwbv_KO_202611_01_r720P.mp4',
      { issue: 20261100, langwritten: 'KO', pub: 'mwbv', track: 1 },
    ],
    [
      'wp_CHS_20260315_02.mp4',
      { issue: 20260315, langwritten: 'CHS', pub: 'wp', track: 2 },
    ],
  ])("finds what JW publishes for '%s'", async (name, publication) => {
    const video = await put(`media/${name}`);
    publish();
    embed();

    const path = fileUrlToPath(await find(video, 100));

    expect(getJwMediaInfo).toHaveBeenCalledExactlyOnceWith({
      fileformat: 'MP4',
      ...publication,
    });
    expect(path).toBe(
      `${ROOT}/Publications/${publication.pub ?? publication.docid}_${publication.langwritten}/published.vtt`,
    );
    expect(extractSubtitles).not.toHaveBeenCalled();
  });

  it.each([
    'holiday video.mp4',
    'clip_ZZZZ_12_r720P.mp4',
    'sjjm_s-Pi_CHS_001_r720P.mp4',
    'talk_12.mp4',
  ])("doesn't take '%s' for a file of JW's", async (name) => {
    await find(await put(`media/${name}`));
    expect(getJwMediaInfo).not.toHaveBeenCalled();
  });

  it('prefers the language chosen for subtitles to that of the video', async () => {
    const video = await put('media/lffv_KO_191_r480P.mp4');
    const askedFor = () =>
      vi
        .mocked(getJwMediaInfo)
        .mock.calls.map(([publication]) => publication.langwritten);
    settings.langSubtitles = 'CHS';

    publish();
    expect(await find(video)).toContain('/Publications/lffv_CHS/');
    expect(askedFor()).toEqual(['CHS']);

    vi.mocked(getJwMediaInfo)
      .mockClear()
      .mockImplementation(async ({ langwritten }) => ({
        duration: 100,
        subtitles: langwritten === 'KO' ? 'https://cdn.test/ko.vtt' : '',
        thumbnail: '',
        title: '',
      }));
    expect(await find(video)).toContain('/Publications/lffv_KO/');
    expect(askedFor()).toEqual(['CHS', 'KO']);
  });

  it("prefers what JW publishes to the file M³ put next to a meeting's video", async () => {
    const video = await put('Publications/lffv_KO/lffv_KO_191_r480P.mp4');
    const vtt = await put('Publications/lffv_KO/lffv_KO_191_r480P.vtt');
    const findForMeeting = () =>
      findSubtitles(video, DATE, 100, { isMeetingVideo: true });
    embed();
    settings.langSubtitles = 'CHS';

    expect(await findForMeeting()).toBe(pathToFileURL(vtt));

    publish();
    expect(await findForMeeting()).toContain('/Publications/lffv_CHS/');
  });

  it("doesn't take those of a meeting's video out of it", async () => {
    const video = await put('Publications/sjjm_KO/sjjm_KO_001_r720P.mp4');
    embed();
    expect(
      await findSubtitles(video, DATE, 100, { isMeetingVideo: true }),
    ).toBe('');
    expect(extractSubtitles).not.toHaveBeenCalled();
  });

  it("doesn't use the subtitles of a video of another length", async () => {
    const video = await put('media/thv_E_01.mp4');
    publish(300);

    expect(await find(video, 100)).toBe('');
    expect(await find(video, 295)).not.toBe('');
    expect(await find(video)).not.toBe('');
  });

  it("finds what JW publishes for a video that's still downloading", async () => {
    publish();
    expect(await find(`${ROOT}/media/thv_E_01.mp4`)).not.toBe('');
    expect(await find(`${ROOT}/media/other.mp4`)).toBe('');
    expect(extractSubtitles).not.toHaveBeenCalled();
  });

  it('takes them out of the video last, places them, and only does it once', async () => {
    const video = await put('media/talk.mp4');
    embed();

    const url = await find(video);

    expect(fileUrlToPath(url)).toContain(`${MADE}/talk-`);
    expect(await readFile(fileUrlToPath(url), 'utf8')).toBe(
      `WEBVTT\n\n${CUE} ${JW_CUE_SETTINGS}\nEmbedded\n`,
    );
    expect(extractSubtitles).toHaveBeenCalledExactlyOnceWith(
      video,
      '/ffmpeg',
      `${ROOT}/Temp`,
    );
    expect(await pathExists(`${ROOT}/Temp/subtitles-1.vtt`)).toBe(false);

    expect(await find(video)).toBe(url);
    expect(extractSubtitles).toHaveBeenCalledOnce();
  });

  it('takes them out again when another video took its place', async () => {
    const video = await put('media/talk.mp4');
    embed('One');
    const first = await find(video);
    await put('media/talk.mp4', 'another video');
    embed('Two');

    const second = await find(video);

    expect(second).not.toBe(first);
    expect(await readFile(fileUrlToPath(second), 'utf8')).toContain('Two');
  });

  it("finds none in a track without any text, without FFmpeg, and for what isn't a video", async () => {
    const video = await put('media/talk.mp4');
    extractSubtitles.mockImplementation(async (_video, _ffmpeg, dir) => {
      await ensureDir(dir);
      await writeFile(join(dir, 'empty.vtt'), 'WEBVTT\n\n');
      return join(dir, 'empty.vtt');
    });
    expect(await find(video)).toBe('');
    expect(await pathExists(MADE)).toBe(false);

    vi.mocked(setupFFmpeg).mockResolvedValue('');
    extractSubtitles.mockClear();
    expect(await find(video)).toBe('');
    expect(await find(await put('media/picture.jpg'))).toBe('');
    expect(extractSubtitles).not.toHaveBeenCalled();
    expect(errorCatcher).not.toHaveBeenCalled();
  });

  it('reports a failure instead of throwing it', async () => {
    extractSubtitles.mockRejectedValue(new Error('IPC'));
    expect(await find(await put('media/talk.mp4'))).toBe('');
    expect(errorCatcher).toHaveBeenCalledOnce();
  });
});

describe('getWatchedVideoSubtitles', () => {
  it('has the ones next to the video, or taken out of it before', async () => {
    const video = await put('watched/talk.mp4');
    expect(await getWatchedVideoSubtitles('talk', video, DATE)).toEqual({});

    embed();
    const subtitlesUrl = await find(video);
    extractSubtitles.mockClear();
    expect(await getWatchedVideoSubtitles('talk', video, DATE)).toEqual({
      subtitlesUrl,
    });

    const vtt = await put('watched/talk.vtt');
    expect(await getWatchedVideoSubtitles('talk', video, DATE)).toEqual({
      subtitlesUrl: pathToFileURL(vtt),
    });
    expect(extractSubtitles).not.toHaveBeenCalled();
  });

  it('knows the watched video an item is for, whatever copy it plays', async () => {
    const video = await put('watched/clip.avi');
    const item = { fileUrl: 'file:///converted/clip-1.mp4', uniqueId: 'clip' };
    expect(getVideoUrl(item)).toBe(item.fileUrl);
    // Also for when subtitles are turned on later.
    settings.enableSubtitles = false;
    await getWatchedVideoSubtitles('clip', video, DATE);
    expect(getVideoUrl(item)).toBe(pathToFileURL(video));
  });

  it("has none while subtitles are off, and for what isn't a video", async () => {
    const video = await put('watched/talk.mp4');
    await put('watched/talk.vtt');
    expect(
      await getWatchedVideoSubtitles(
        'picture',
        await put('watched/talk.jpg'),
        DATE,
      ),
    ).toEqual({});
    settings.enableSubtitles = false;
    expect(await getWatchedVideoSubtitles('talk', video, DATE)).toEqual({});
  });
});

describe('copySidecarSubtitles', () => {
  it('copies them, and clears those of the video that was there', async () => {
    const from = await put('downloads/talk.mp4');
    await put('downloads/talk.srt', 'new');
    const to = await put('media/talk.mp4');
    await put('media/talk.mp4.vtt', 'old');
    await put('media/talk.mp4.srt', 'old');

    await copySidecarSubtitles(from, to);

    expect(await readFile(`${ROOT}/media/talk.mp4.srt`, 'utf8')).toBe('new');
    expect(await pathExists(`${ROOT}/media/talk.mp4.vtt`)).toBe(false);
    expect(await pathExists(`${ROOT}/downloads/talk.srt`)).toBe(true);
    // And they're found there.
    expect(await find(to)).toContain('/talk.mp4-');
  });

  it('leaves those of a video that only has another extension', async () => {
    const mp4 = await put('media/talk.mp4');
    await copySidecarSubtitles(await put('one/talk.mp4'), mp4);
    await put('one/talk.vtt', 'mp4');
    await copySidecarSubtitles(`${ROOT}/one/talk.mp4`, mp4);
    const mkv = await put('media/talk.mkv');
    await copySidecarSubtitles(await put('two/talk.mkv'), mkv);

    expect(await find(mp4)).toBe(pathToFileURL(`${mp4}.vtt`));
    expect(await find(mkv)).toBe('');
  });

  it('leaves the subtitles alone when a picture is copied', async () => {
    const from = await put('downloads/talk.jpg');
    const vtt = await put('media/talk.jpg.vtt');
    await copySidecarSubtitles(from, `${ROOT}/media/talk.jpg`);
    expect(await pathExists(vtt)).toBe(true);
  });

  it('never removes the only copy when both are the same file', async () => {
    const video = await put('media/talk.mp4');
    const vtt = await put('media/talk.mp4.vtt', 'mine');
    await put('media/talk.mp4.srt', 'mine too');
    await copySidecarSubtitles(video, video);
    expect(await pathExists(`${video}.srt`)).toBe(true);
    expect(await readFile(vtt, 'utf8')).toBe('mine');
  });
});

it('tells a file from the one that took its place', async () => {
  const path = await put('media/talk.mp4');
  const key = await getFileKey(path);
  expect(await getFileKey(path)).toBe(key);
  await put('media/talk.mp4', 'another');
  expect(await getFileKey(path)).not.toBe(key);
  expect(await getFileKey(`${ROOT}/none.mp4`)).toContain('0:0');
});
