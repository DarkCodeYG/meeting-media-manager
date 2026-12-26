import type { DateInfo, MediaItem } from 'src/types';

import { createTestingPinia } from '@pinia/testing';
import { setActivePinia } from 'pinia';
import { defaultSettings } from 'src/constants/settings';
import { errorCatcher } from 'src/helpers/error-catcher';
import { useCongregationSettingsStore } from 'stores/congregation-settings';
import { useCurrentStateStore } from 'stores/current-state';
import { useJwStore } from 'stores/jw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computed, effectScope, type EffectScope } from 'vue';

import { useLocalSubtitles } from '../local-subtitles';
import { findSubtitles } from '../subtitles';

// The files there are, with something that changes when one is replaced.
const { files, originals, pathExists } = vi.hoisted(() => {
  const existing = new Map<string, number>();
  // fork/local-subtitles takes this from electronApi when it loads.
  const spy = vi.spyOn(globalThis.electronApi.fs, 'pathExists');
  spy.mockImplementation((async (path: string) =>
    existing.has(path)) as typeof globalThis.electronApi.fs.pathExists);
  return {
    files: existing,
    originals: new Map<string, string>(),
    pathExists: spy,
  };
});
vi.mock('src/helpers/error-catcher', () => ({ errorCatcher: vi.fn() }));
vi.mock('../subtitles', () => ({ findSubtitles: vi.fn() }));
vi.mock('../subtitle-files', () => ({
  getFileKey: async (path: string) => `${path}|${files.get(path) ?? 0}`,
  getVideoUrl: ({ fileUrl, uniqueId }: MediaItem) =>
    originals.get(uniqueId) ?? fileUrl ?? '',
}));

const CONG_ID = 'cong-1';
const DATE = new Date(2026, 10, 29);

let scope: EffectScope;

const video = (name: string, changes?: Partial<MediaItem>): MediaItem => ({
  duration: 60,
  fileUrl: `file:///media/${name}.mp4`,
  isVideo: true,
  source: 'additional',
  title: name,
  type: 'media',
  uniqueId: name,
  ...changes,
});

const setItems = (...items: MediaItem[]) => {
  for (const { fileUrl } of items) {
    if (fileUrl) files.set(fileUrl.replace('file://', ''), 1);
  }
  useJwStore().lookupPeriod = {
    [CONG_ID]: [
      {
        date: DATE,
        mediaSections: [{ config: { uniqueId: 'pt' }, items }],
        status: null,
      },
    ] as unknown as DateInfo[],
  };
};
const getItem = (uniqueId: string) =>
  useJwStore()
    .lookupPeriod[CONG_ID]?.[0]?.mediaSections[0]?.items?.flatMap((item) => [
      item,
      ...(item.children ?? []),
    ])
    .find((item) => item.uniqueId === uniqueId);
const setEnabled = (enableSubtitles: boolean) => {
  useCongregationSettingsStore().congregations = {
    [CONG_ID]: { ...defaultSettings, enableSubtitles },
  };
};
const play = (item?: MediaItem) => {
  const currentState = useCurrentStateStore();
  currentState.mediaPlaying = {
    ...currentState.mediaPlaying,
    subtitlesUrl: item?.subtitlesUrl ?? '',
    uniqueId: item?.uniqueId ?? '',
    url: item?.fileUrl ?? '',
  };
};
const playing = () => useCurrentStateStore().mediaPlaying.subtitlesUrl;
const settle = () => vi.advanceTimersByTimeAsync(0);
const start = async () => {
  scope = effectScope();
  scope.run(() => {
    useLocalSubtitles(computed(() => useJwStore().lookupPeriod[CONG_ID] ?? []));
  });
  await settle();
};
const has = (url: string) => {
  files.set(url.replace('file://', ''), 1);
  return url;
};
/** Makes the next search wait until it's told what it finds. */
const searchSlowly = () => {
  let finish: (url: string) => void = () => undefined;
  vi.mocked(findSubtitles).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  return async (url: string) => {
    finish(url && has(url));
    await settle();
  };
};
/** What upstream does when an item gets another file. */
const changeFile = async (uniqueId: string, name: string) => {
  const fileUrl = has(`file:///media/${name}`);
  Object.assign(getItem(uniqueId) ?? {}, { fileUrl });
  await settle();
};

beforeEach(() => {
  vi.useFakeTimers();
  files.clear();
  originals.clear();
  vi.mocked(errorCatcher).mockClear();
  setActivePinia(createTestingPinia({ createSpy: vi.fn, stubActions: false }));
  setEnabled(true);
  useCurrentStateStore().currentCongregation = CONG_ID;
  vi.mocked(findSubtitles)
    .mockReset()
    .mockImplementation(async (path) =>
      has(`file://${path.replace(/\.\w+$/, '.vtt')}`),
    );
});

afterEach(() => {
  scope.stop();
  vi.useRealTimers();
});

describe('subtitles of the videos in the media list', () => {
  it('are found for those the user added or put in the watched folder', async () => {
    setItems(
      video('added'),
      video('watched', { source: 'watched' }),
      video('group', { children: [video('child')], isVideo: false }),
      video('meeting', { source: 'dynamic' }),
      video('picture', { isVideo: false }),
      video('missing', { fileUrl: 'lffv_KO_191' }),
    );
    await start();

    expect(getItem('added')?.subtitlesUrl).toBe('file:///media/added.vtt');
    expect(getItem('watched')?.subtitlesUrl).toBe('file:///media/watched.vtt');
    expect(getItem('child')?.subtitlesUrl).toBe('file:///media/child.vtt');
    // Those of a meeting's video are for M³ to find, until it's played.
    expect(getItem('meeting')?.subtitlesUrl).toBeUndefined();
    expect(findSubtitles).toHaveBeenCalledTimes(3);
    expect(findSubtitles).toHaveBeenCalledWith('/media/added.mp4', DATE, 60, {
      isMeetingVideo: false,
    });
  });

  it('are found once a video is added, without searching the others again', async () => {
    vi.mocked(findSubtitles).mockResolvedValue('');
    setItems(video('one'));
    await start();
    expect(findSubtitles).toHaveBeenCalledOnce();

    vi.mocked(findSubtitles).mockResolvedValue(has('file:///two.vtt'));
    setItems(video('one'), video('two'));
    await settle();

    expect(findSubtitles).toHaveBeenCalledTimes(2);
    expect(getItem('one')?.subtitlesUrl).toBeUndefined();
    expect(getItem('two')?.subtitlesUrl).toBe('file:///two.vtt');
  });

  it('are found once the setting is turned on', async () => {
    setEnabled(false);
    setItems(video('one'));
    await start();
    expect(findSubtitles).not.toHaveBeenCalled();

    setEnabled(true);
    await settle();
    expect(getItem('one')?.subtitlesUrl).toBe('file:///media/one.vtt');
  });

  it("aren't added when the setting was turned off meanwhile", async () => {
    const finish = searchSlowly();
    setItems(video('one'), video('two'));
    await start();
    setEnabled(false);
    await finish('file:///one.vtt');

    expect(getItem('one')?.subtitlesUrl).toBeUndefined();
    expect(findSubtitles).toHaveBeenCalledOnce();
  });

  it('go to the item that took the place of the one searched for', async () => {
    const finish = searchSlowly();
    setItems(video('one'));
    await start();
    setItems(video('one'));
    await settle();
    await finish('file:///one.vtt');

    expect(getItem('one')?.subtitlesUrl).toBe('file:///one.vtt');
    expect(findSubtitles).toHaveBeenCalledOnce();
  });

  it('stay as they are while their file is there', async () => {
    setItems(video('one', { subtitlesUrl: has('file:///own.vtt') }));
    await start();
    expect(getItem('one')?.subtitlesUrl).toBe('file:///own.vtt');
    expect(findSubtitles).not.toHaveBeenCalled();
  });

  it('are found again when their file is gone, and dropped when there are none', async () => {
    setItems(
      video('one', { subtitlesUrl: 'file:///Temp/gone.vtt' }),
      video('two', { subtitlesUrl: 'file:///Temp/gone-too.vtt' }),
    );
    vi.mocked(findSubtitles).mockImplementation(async (path) =>
      path.includes('one') ? has('file:///new.vtt') : '',
    );
    await start();
    expect(getItem('one')?.subtitlesUrl).toBe('file:///new.vtt');
    expect(getItem('two')?.subtitlesUrl).toBe('');
  });

  it("aren't those of the video that was there under the same name", async () => {
    vi.mocked(findSubtitles).mockResolvedValue(has('file:///first.vtt'));
    setItems(video('talk'));
    await start();

    setItems();
    await settle();
    vi.mocked(findSubtitles).mockResolvedValue('');
    setItems(video('talk'));
    files.set('/media/talk.mp4', 2);
    await settle();

    expect(getItem('talk')?.subtitlesUrl).toBeUndefined();
  });

  it("aren't those of the file it was, when that search ends later", async () => {
    const finish = searchSlowly();
    setItems(video('talk'));
    await start();
    setItems();
    await settle();
    vi.mocked(findSubtitles).mockResolvedValue('');
    setItems(video('talk'));
    files.set('/media/talk.mp4', 2);
    await settle();
    await finish('file:///first.vtt');

    expect(getItem('talk')?.subtitlesUrl).toBeUndefined();
    expect(findSubtitles).toHaveBeenCalledTimes(2);
  });

  it('are searched for again when the item gets another file', async () => {
    setItems(video('film', { fileUrl: 'file:///media/whkh_F_01.mp4' }));
    await start();
    expect(getItem('film')?.subtitlesUrl).toBe('file:///media/whkh_F_01.vtt');

    await changeFile('film', 'whkh_FCA_01.mp4');
    expect(getItem('film')?.subtitlesUrl).toBe('file:///media/whkh_FCA_01.vtt');

    vi.mocked(findSubtitles).mockResolvedValue('');
    await changeFile('film', 'whkh_FCA_01-2.mp4');
    expect(getItem('film')?.subtitlesUrl).toBe('');
  });

  it("aren't left on an item that gets another file while they're off", async () => {
    setEnabled(false);
    setItems(video('film', { subtitlesUrl: has('file:///media/film.vtt') }));
    await start();
    await changeFile('film', 'other.mp4');
    expect(getItem('film')?.subtitlesUrl).toBe('');
  });

  it('that come with the other file stay', async () => {
    setItems(video('film', { subtitlesUrl: has('file:///media/film.vtt') }));
    await start();
    const subtitlesUrl = has('file:///pubs/other.vtt');
    Object.assign(getItem('film') ?? {}, { subtitlesUrl });
    await changeFile('film', 'other.mp4');
    expect(getItem('film')?.subtitlesUrl).toBe(subtitlesUrl);
    expect(findSubtitles).not.toHaveBeenCalled();
  });

  it.each(['talk.mp4', 'talk-1a2b3c4d.mp4'])(
    'stay when the video is converted to %s, which has none inside',
    async (name) => {
      setItems(video('talk', { fileUrl: 'file:///media/talk.avi' }));
      await start();
      files.delete('/media/talk.avi');
      vi.mocked(findSubtitles).mockClear().mockResolvedValue('');
      await changeFile('talk', name);
      expect(getItem('talk')?.subtitlesUrl).toBe('file:///media/talk.vtt');
      expect(findSubtitles).not.toHaveBeenCalled();
    },
  );

  it('are kept when the conversion ends before the search does', async () => {
    const finish = searchSlowly();
    setItems(video('talk', { fileUrl: 'file:///media/talk.avi' }));
    await start();
    files.delete('/media/talk.avi');
    await changeFile('talk', 'talk.mp4');
    await finish('file:///made/talk.vtt');
    expect(getItem('talk')?.subtitlesUrl).toBe('file:///made/talk.vtt');
  });

  it('are those of the watched file when its converted copy plays', async () => {
    originals.set('talk', has('file:///watched/talk.avi'));
    setItems(
      video('talk', {
        fileUrl: 'file:///converted/talk-12.mp4',
        source: 'watched',
      }),
    );
    await start();
    expect(findSubtitles).toHaveBeenCalledExactlyOnceWith(
      '/watched/talk.avi',
      DATE,
      60,
      { isMeetingVideo: false },
    );
    play(getItem('talk'));
    await settle();
    expect(playing()).toBe('file:///watched/talk.vtt');
  });

  it('are still searched for after a failure', async () => {
    pathExists.mockRejectedValueOnce(new Error('IPC'));
    setItems(video('one'), video('two'));
    await start();
    expect(errorCatcher).toHaveBeenCalledOnce();
    expect(getItem('one')?.subtitlesUrl).toBeUndefined();
    expect(getItem('two')?.subtitlesUrl).toBe('file:///media/two.vtt');

    play(getItem('one'));
    await settle();
    expect(playing()).toBe('file:///media/one.vtt');
  });
});

describe('subtitles of the video that is playing', () => {
  it('appear as soon as they are found', async () => {
    const finish = searchSlowly();
    setItems(video('one'));
    await start();
    play(getItem('one'));
    await settle();
    expect(playing()).toBe('');

    await finish('file:///one.vtt');

    expect(playing()).toBe('file:///one.vtt');
    expect(getItem('one')?.subtitlesUrl).toBe('file:///one.vtt');
    // The search that was running already is the one waited for.
    expect(findSubtitles).toHaveBeenCalledOnce();
  });

  it("don't go to another video that's playing by then", async () => {
    const finish = searchSlowly();
    setItems(
      video('one'),
      video('two', { subtitlesUrl: has('file:///two.vtt') }),
    );
    await start();
    play(getItem('one'));
    await settle();
    play(getItem('two'));
    await settle();
    await finish('file:///one.vtt');

    expect(playing()).toBe('file:///two.vtt');
  });

  it("don't go to the other file it got meanwhile", async () => {
    const finish = searchSlowly();
    vi.mocked(findSubtitles).mockResolvedValue('');
    setItems(video('film', { fileUrl: 'file:///media/whkh_F_01.mp4' }));
    await start();
    await changeFile('film', 'whkh_FCA_01.mp4');
    play(getItem('film'));
    await settle();
    await finish('file:///media/whkh_F_01.vtt');

    expect(getItem('film')?.subtitlesUrl).toBeUndefined();
    expect(playing()).toBe('');
  });

  it("don't go to the file that's still playing when the item gets another", async () => {
    vi.mocked(findSubtitles).mockResolvedValueOnce('');
    setItems(video('film', { fileUrl: 'file:///media/whkh_F_01.mp4' }));
    await start();
    const finish = searchSlowly();
    play(getItem('film'));
    await settle();
    await finish('');
    await changeFile('film', 'whkh_FCA_01.mp4');

    expect(getItem('film')?.subtitlesUrl).toBe('file:///media/whkh_FCA_01.vtt');
    expect(playing()).toBe('');
  });

  it('show while it plays from the website, too', async () => {
    const streamUrl = 'https://cdn.test/one.mp4';
    setItems(video('one', { streamUrl }));
    await start();
    play({ ...video('one'), fileUrl: streamUrl });
    await settle();
    expect(playing()).toBe('file:///media/one.vtt');
  });

  it('are searched for again when a watched file was saved over', async () => {
    setItems(video('talk', { source: 'watched' }));
    await start();
    files.set('/media/talk.mp4', 2);
    vi.mocked(findSubtitles).mockResolvedValue(has('file:///second.vtt'));
    play(getItem('talk'));
    await settle();
    expect(playing()).toBe('file:///second.vtt');

    files.set('/media/talk.mp4', 3);
    vi.mocked(findSubtitles).mockResolvedValue('');
    play();
    await settle();
    play(getItem('talk'));
    await settle();
    expect(playing()).toBe('');
    expect(getItem('talk')?.subtitlesUrl).toBe('');
  });

  it('are searched for again each time the video starts', async () => {
    vi.mocked(findSubtitles).mockResolvedValue('');
    setItems(video('one'), video('meeting', { source: 'dynamic' }));
    await start();
    for (const uniqueId of ['one', 'meeting', 'one', 'meeting']) {
      play(getItem(uniqueId));
      await settle();
      play();
      await settle();
    }
    const searched = vi.mocked(findSubtitles).mock.calls.map(([path]) => path);
    expect(searched).toEqual([
      // As it's added.
      '/media/one.mp4',
      '/media/one.mp4',
      '/media/meeting.mp4',
      '/media/one.mp4',
      '/media/meeting.mp4',
    ]);
  });

  it.each([
    ['M³ found none as it fetched the meeting', ''],
    ['their file is gone', 'file:///Publications/gone.vtt'],
  ])("are found for a meeting's video when %s", async (_, subtitlesUrl) => {
    setItems(
      video('group', {
        children: [video('meeting', { source: 'dynamic', subtitlesUrl })],
        isVideo: false,
        source: 'dynamic',
      }),
    );
    files.set('/media/meeting.mp4', 1);
    await start();
    expect(findSubtitles).not.toHaveBeenCalled();

    play(getItem('meeting'));
    await settle();

    expect(playing()).toBe('file:///media/meeting.vtt');
    expect(getItem('meeting')?.subtitlesUrl).toBe('file:///media/meeting.vtt');
    expect(findSubtitles).toHaveBeenCalledExactlyOnceWith(
      '/media/meeting.mp4',
      DATE,
      60,
      { isMeetingVideo: true },
    );
  });

  it("are those M³ found for a meeting's video, as long as they're there", async () => {
    const subtitlesUrl = has('file:///Publications/meeting.vtt');
    setItems(video('meeting', { source: 'dynamic', subtitlesUrl }));
    await start();
    play(getItem('meeting'));
    await settle();
    expect(playing()).toBe(subtitlesUrl);
    expect(findSubtitles).not.toHaveBeenCalled();
  });

  it("don't take the place of those of the same video in a meeting's media", async () => {
    const fileUrl = 'file:///Publications/film.mp4';
    const subtitlesUrl = has('file:///Publications/chosen-language.vtt');
    const meetingVideo = video('film', {
      fileUrl,
      source: 'dynamic',
      subtitlesUrl,
    });
    // Upstream makes both ids from the date and the file.
    const addedVideo = video('film', { fileUrl });
    setItems(meetingVideo, addedVideo);
    await start();

    const items =
      useJwStore().lookupPeriod[CONG_ID]?.[0]?.mediaSections[0]?.items;
    expect(items?.map((item) => item.subtitlesUrl)).toEqual([
      subtitlesUrl,
      'file:///Publications/film.vtt',
    ]);
  });

  it("are searched for apart from those of the same video in a meeting's media", async () => {
    vi.mocked(findSubtitles).mockResolvedValue('');
    const fileUrl = 'file:///Publications/film.mp4';
    const meetingVideo = video('meeting', { fileUrl, source: 'dynamic' });
    setItems(meetingVideo);
    await start();
    play(getItem('meeting'));
    await settle();

    // More is tried for a video the user added.
    vi.mocked(findSubtitles).mockResolvedValue(has('file:///made/film.vtt'));
    setItems(meetingVideo, video('added', { fileUrl }));
    await settle();

    expect(getItem('added')?.subtitlesUrl).toBe('file:///made/film.vtt');
    expect(getItem('meeting')?.subtitlesUrl).toBeUndefined();
  });

  it('are loaded again when they had to be made again in the same place', async () => {
    const url = 'file:///media/one.vtt';
    setItems(video('one'));
    await start();
    files.delete('/media/one.vtt');
    const sent: string[] = [];
    scope.run(() => {
      useCurrentStateStore().$subscribe(
        () => {
          if (sent.at(-1) !== playing()) sent.push(playing());
        },
        { flush: 'sync' },
      );
    });

    play(getItem('one'));
    await settle();

    expect(sent).toEqual([url, '', url]);
  });

  it("don't show while the setting is off, and do once it's on", async () => {
    const subtitlesUrl = has('file:///one.vtt');
    setItems(video('one', { subtitlesUrl }));
    setEnabled(false);
    await start();
    play(getItem('one'));
    await settle();
    expect(playing()).toBe('');
    expect(getItem('one')?.subtitlesUrl).toBe(subtitlesUrl);

    setEnabled(true);
    await settle();
    expect(playing()).toBe(subtitlesUrl);
  });
});
