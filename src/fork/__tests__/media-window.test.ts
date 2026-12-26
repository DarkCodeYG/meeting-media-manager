import type * as VueUse from '@vueuse/core';

import { mount, type VueWrapper } from '@vue/test-utils';
import { installQuasarPlugin } from 'app/test/vitest/helpers/install-quasar-plugin';
import { installPinia } from 'app/test/vitest/mocks/pinia';
import messages from 'src/i18n';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ref, type Ref } from 'vue';
import { createI18n } from 'vue-i18n';

import { forkMessages, withForkMessages } from '../i18n';
import { PRE_MEETING_CHANNEL, type PreMeetingState } from '../pre-meeting';
import { TALK_TITLE_CHANNEL, TITLE_FADE_MS } from '../talk-title';

// The media window gets everything from the main window over
// BroadcastChannels. Like those, these only give a message to who listens
// already: a component created later never sees it.
const channels = new Map<string, Ref<unknown>[]>();
const listen = (name: string) => {
  const data = ref<unknown>();
  channels.set(name, [...(channels.get(name) ?? []), data]);
  return data;
};
const send = (name: string, message: unknown) => {
  for (const data of channels.get(name) ?? []) data.value = message;
};

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof VueUse>()),
  useBroadcastChannel: ({ name }: { name: string }) => ({
    data: listen(name),
    post: vi.fn(),
  }),
}));
vi.mock('src/helpers/fonts', () => ({
  getJwIconFromKeyword: () => '',
  loadYeartextFont: vi.fn(() => Promise.resolve('')),
  setElementFont: vi.fn(() => Promise.resolve(true)),
}));

installQuasarPlugin();
installPinia();

const START = new Date(2026, 10, 29, 10);
const YEARTEXT = '<p>The yeartext</p>';

let wrapper: undefined | VueWrapper;

const setPreMeeting = (changes?: Partial<PreMeetingState>) => {
  send(PRE_MEETING_CHANNEL, {
    lang: 'KO',
    minutes: 5,
    showNotices: true,
    startsAt: START.getTime(),
    ...changes,
  } satisfies PreMeetingState);
};

const mountPage = async (preMeeting?: Partial<PreMeetingState>) => {
  const { default: MediaPlayerPage } =
    await import('pages/MediaPlayerPage.vue');
  wrapper = mount(MediaPlayerPage, {
    global: {
      plugins: [
        createI18n({
          fallbackLocale: 'en',
          legacy: false,
          locale: 'en',
          messages: withForkMessages(messages),
        }),
      ],
      // Outside a QLayout, QPageContainer renders nothing.
      stubs: {
        QPageContainer: { template: '<div><slot /></div>' },
        transition: true,
      },
    },
  });
  // At once, as the main window does: the fonts are still loading.
  expect(wrapper.find('#yeartext').exists()).toBe(false);
  send('yeartext', YEARTEXT);
  if (preMeeting) setPreMeeting(preMeeting);
  await vi.advanceTimersByTimeAsync(300);
  return wrapper;
};

const at = async (secondsBefore: number) => {
  vi.setSystemTime(START.getTime() - secondsBefore * 1000);
  await vi.advanceTimersByTimeAsync(250);
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START.getTime() - 3600 * 1000);
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = undefined;
  channels.clear();
  vi.useRealTimers();
});

describe('the media window before the meeting', () => {
  it('shows the clock and the countdown, then the notices, under and above the yeartext', async () => {
    const page = await mountPage({});
    expect(page.find('.clock').exists()).toBe(false);

    await at(150);
    expect(page.find('.clock').text()).toBe('09:57:30AM');
    expect(page.find('.time-left').text()).toBe('02:30');
    expect(page.find('.notice').exists()).toBe(false);

    await at(59);
    expect(page.find('.notice').text()).toBe(
      forkMessages.ko.preMeetingAnnouncement1,
    );
    expect(page.find('#yeartext').html()).toContain('The yeartext');

    await at(-1);
    expect(page.find('.clock').exists()).toBe(false);
    expect(page.find('.notice').exists()).toBe(false);
  });

  it('shows nothing without the setting', async () => {
    const page = await mountPage({ startsAt: null });

    await at(30);

    expect(page.find('.clock').exists()).toBe(false);
    expect(page.find('.notice').exists()).toBe(false);
  });
});

describe('a talk title on the media window', () => {
  it('takes the place of the yeartext, and gives it back', async () => {
    const page = await mountPage();
    expect(page.find('#yeartext').html()).toContain('The yeartext');

    send(TALK_TITLE_CHANNEL, '<p class="fork-talk-title">Title</p>');
    await vi.advanceTimersByTimeAsync(TITLE_FADE_MS + 50);

    expect(page.find('#yeartext').text()).toBe('Title');
    expect(page.find('#yeartext').html()).not.toContain('The yeartext');

    send(TALK_TITLE_CHANNEL, null);
    await vi.advanceTimersByTimeAsync(TITLE_FADE_MS + 50);
    expect(page.find('#yeartext').html()).toContain('The yeartext');
  });
});
