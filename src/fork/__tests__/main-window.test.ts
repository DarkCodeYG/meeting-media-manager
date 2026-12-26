import type * as VueUse from '@vueuse/core';
import type { DateInfo } from 'src/types';

import { mount, type VueWrapper } from '@vue/test-utils';
import { installPinia } from 'app/test/vitest/mocks/pinia';
import { defaultSettings } from 'src/constants/settings';
import { useCongregationSettingsStore } from 'stores/congregation-settings';
import { useCurrentStateStore } from 'stores/current-state';
import { useJwStore } from 'stores/jw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defineComponent, nextTick, ref, type Ref } from 'vue';

import { useForkMainWindow } from '../main-window';
import { PRE_MEETING_CHANNEL, type PreMeetingState } from '../pre-meeting';
import { TALK_TITLE_CHANNEL } from '../talk-title';

const channels = new Map<
  string,
  { data: Ref<unknown>; post: ReturnType<typeof vi.fn> }
>();
const channel = (name: string) => {
  const existing = channels.get(name);
  if (existing) return existing;
  const added = { data: ref<unknown>(), post: vi.fn() };
  channels.set(name, added);
  return added;
};

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof VueUse>()),
  useBroadcastChannel: ({ name }: { name: string }) => channel(name),
}));
vi.mock('../subtitles', () => ({
  findSubtitles: async () => 'file:///media/talk.vtt',
}));
vi.mock('src/helpers/notifications', () => ({
  createTemporaryNotification: vi.fn(),
}));

installPinia();

const CONG_ID = 'cong-1';
// Sunday 29 November 2026.
const NOW = new Date(2026, 10, 29, 9);

let wrapper: undefined | VueWrapper;

const settings = () => {
  const found = useCongregationSettingsStore().congregations[CONG_ID];
  if (!found) throw new Error('No settings');
  return found;
};

const lastState = () =>
  channel(PRE_MEETING_CHANNEL).post.mock.lastCall?.[0] as PreMeetingState;

const sectionIds = () =>
  useJwStore().lookupPeriod[CONG_ID]?.map((day) =>
    day.mediaSections.map(({ config }) => config.uniqueId),
  );

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  useCongregationSettingsStore().congregations = {
    [CONG_ID]: {
      ...defaultSettings,
      enableMediaDisplayButton: true,
      enablePreMeetingClock: true,
      lang: 'KO',
      weDay: '6',
      weStartTime: '10:00',
    },
  };
  useCurrentStateStore().currentCongregation = CONG_ID;
  useJwStore().lookupPeriod = {
    [CONG_ID]: [29, 30].map((day) => ({
      date: new Date(2026, 10, day),
      mediaSections: [],
      status: null,
    })) as DateInfo[],
  };
  wrapper = mount(
    defineComponent({
      setup() {
        useForkMainWindow();
        return () => null;
      },
    }),
  );
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  channels.clear();
  vi.useRealTimers();
});

describe('useForkMainWindow', () => {
  it('tells the media window when the meeting starts', async () => {
    expect(lastState()).toEqual({
      lang: 'KO',
      minutes: 5,
      showNotices: true,
      startsAt: new Date(2026, 10, 29, 10).getTime(),
    });

    settings().enablePreMeetingClock = false;
    await nextTick();
    expect(lastState().startsAt).toBeNull();
  });

  it('only sends something when it changed', async () => {
    const { post } = channel(PRE_MEETING_CHANNEL);
    post.mockClear();

    await vi.advanceTimersByTimeAsync(60_000);

    expect(post).not.toHaveBeenCalled();
  });

  it('sends everything again to a media window that was just loaded', async () => {
    channel(PRE_MEETING_CHANNEL).post.mockClear();
    channel(TALK_TITLE_CHANNEL).post.mockClear();

    channel('get-current-media-window-variables').data.value = 'now';
    await nextTick();

    expect(channel(PRE_MEETING_CHANNEL).post).toHaveBeenCalledOnce();
    expect(channel(TALK_TITLE_CHANNEL).post).toHaveBeenCalledOnce();
  });

  it("finds the subtitles of the user's own videos", async () => {
    settings().enableSubtitles = true;
    const day = useJwStore().lookupPeriod[CONG_ID]?.[0];
    day?.mediaSections.push({
      config: { uniqueId: 'pt' },
      items: [
        {
          fileUrl: 'file:///media/talk.mp4',
          isVideo: true,
          source: 'additional',
          title: 'Talk',
          type: 'media',
          uniqueId: 'talk',
        },
      ],
    });

    await vi.waitFor(() => {
      expect(day?.mediaSections[0]?.items?.[0]?.subtitlesUrl).toBe(
        'file:///media/talk.vtt',
      );
    });
  });

  it("follows the date of the Bethel speaker's visit", async () => {
    expect(sectionIds()).toEqual([[], []]);

    settings().bethelSpeakerDate = '2026/11/30';
    await nextTick();
    expect(sectionIds()).toEqual([[], ['service-talk']]);

    settings().bethelSpeakerDate = '2026/11/29';
    await nextTick();
    expect(sectionIds()).toEqual([['service-talk'], []]);

    settings().bethelSpeakerDate = null;
    await nextTick();
    expect(sectionIds()).toEqual([[], []]);
  });
});
