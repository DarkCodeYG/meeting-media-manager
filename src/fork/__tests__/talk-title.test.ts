import type * as VueUse from '@vueuse/core';
import type { DateInfo } from 'src/types';

import { config } from '@vue/test-utils';
import { installPinia } from 'app/test/vitest/mocks/pinia';
import { type Pinia, setActivePinia } from 'pinia';
import { defaultSettings } from 'src/constants/settings';
import { toggleMediaWindowVisibility } from 'src/helpers/mediaPlayback';
import { triggerMediaWindowAutoHide } from 'src/helpers/mediaWindowAutoHide';
import { stopZoomSharingAfterMedia } from 'src/helpers/zoom';
import { useCongregationSettingsStore } from 'stores/congregation-settings';
import { useCurrentStateStore } from 'stores/current-state';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, type EffectScope, nextTick, ref, type Ref } from 'vue';

import {
  buildTalkTitleHtml,
  getLocaleOfLanguage,
  getTalkTitleKey,
  hideTalkTitle,
  isTalkTitleShown,
  showTalkTitle,
  TITLE_FADE_MS,
  useTalkTitleLayer,
  useTalkTitlePublisher,
} from '../talk-title';

const { channel, post } = vi.hoisted(() => ({
  channel: { data: undefined as Ref<null | string | undefined> | undefined },
  post: vi.fn(),
}));

vi.mock('@vueuse/core', async (importOriginal) => ({
  ...(await importOriginal<typeof VueUse>()),
  useBroadcastChannel: () => ({ data: channel.data, post }),
}));
vi.mock('src/helpers/mediaPlayback', () => ({
  toggleMediaWindowVisibility: vi.fn(),
}));
vi.mock('src/helpers/mediaWindowAutoHide', () => ({
  triggerMediaWindowAutoHide: vi.fn(),
}));
vi.mock('src/helpers/zoom', () => ({ stopZoomSharingAfterMedia: vi.fn() }));

installPinia();

const KEY = getTalkTitleKey('cong-1', '2026/11/29', 'pt');
const PICTURE = 'file:///C:/media/picture.jpg';

let scope: EffectScope;

beforeEach(() => {
  vi.useFakeTimers();
  setActivePinia(config.global.plugins[0] as Pinia);
  channel.data = ref();
  scope = effectScope();
  const currentState = useCurrentStateStore();
  currentState.currentCongregation = 'cong-1';
  currentState.mediaPlaying.url = '';
});

afterEach(() => {
  hideTalkTitle(KEY);
  scope.stop();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe('buildTalkTitleHtml', () => {
  it('shows what the user typed as text, line by line', () => {
    expect(
      buildTalkTitleHtml({
        heading: 'Public Talk',
        speaker: ' A & B ',
        title: 'First <b>line</b>\nSecond line',
      }),
    ).toBe(
      '<p class="fork-talk-heading">Public Talk</p>' +
        '<p class="fork-talk-title">First &lt;b&gt;line&lt;/b&gt;<br>Second line</p>' +
        '<p class="fork-talk-speaker">A &amp; B</p>',
    );
  });

  it('leaves out what is empty', () => {
    expect(buildTalkTitleHtml({ speaker: ' ', title: 'Title' })).toBe(
      '<p class="fork-talk-title">Title</p>',
    );
  });
});

describe('getLocaleOfLanguage', () => {
  it('finds the translation of a media language', () => {
    expect(getLocaleOfLanguage('KO')).toBe('ko');
    expect(getLocaleOfLanguage('CHS')).toBe('cmnHans');
    expect(getLocaleOfLanguage('nothing')).toBeUndefined();
    expect(getLocaleOfLanguage(undefined)).toBeUndefined();
  });
});

describe('showing a title', () => {
  it('opens the media window, and lets it hide again afterwards', () => {
    showTalkTitle(KEY, { title: 'Title' });

    expect(isTalkTitleShown(KEY)).toBe(true);
    expect(triggerMediaWindowAutoHide).toHaveBeenLastCalledWith(true);
    expect(toggleMediaWindowVisibility).toHaveBeenCalledWith(true);

    hideTalkTitle(KEY);

    expect(isTalkTitleShown(KEY)).toBe(false);
    expect(triggerMediaWindowAutoHide).toHaveBeenLastCalledWith(false);
  });

  it('takes a picture off that would cover it', () => {
    const currentState = useCurrentStateStore();
    currentState.mediaPlaying.url = PICTURE;

    showTalkTitle(KEY, { title: 'Title' });

    expect(currentState.mediaPlaying.url).toBe('');
    expect(stopZoomSharingAfterMedia).toHaveBeenCalledOnce();
  });

  it('keeps the media window open where it closes along with a picture', async () => {
    useCurrentStateStore().mediaPlaying.url = PICTURE;
    showTalkTitle(KEY, { title: 'Title' });
    // What the media calendar does in a sign language.
    toggleMediaWindowVisibility(false);

    await nextTick();

    expect(toggleMediaWindowVisibility).toHaveBeenLastCalledWith(true);
  });

  it('needs a title', () => {
    showTalkTitle(KEY, { speaker: 'Speaker', title: '  ' });

    expect(isTalkTitleShown(KEY)).toBe(false);
  });

  it('is not undone by the card of another section', () => {
    showTalkTitle(KEY, { title: 'Title' });

    hideTalkTitle(getTalkTitleKey('cong-1', '2026/11/29', 'circuit-overseer'));

    expect(isTalkTitleShown(KEY)).toBe(true);
  });
});

describe('useTalkTitlePublisher', () => {
  const days = ref<DateInfo[]>([]);

  beforeEach(() => {
    useCongregationSettingsStore().congregations = {
      'cong-1': {
        ...defaultSettings,
        enableMediaDisplayButton: true,
        enablePublicTalkTitle: true,
      },
    };
    days.value = [
      {
        date: new Date(2026, 10, 29),
        mediaSections: [{ config: { uniqueId: 'pt' }, items: [] }],
        status: 'complete',
      },
    ];
    scope.run(() => useTalkTitlePublisher(days));
  });

  it('takes the title off when its section is deleted', async () => {
    showTalkTitle(KEY, { title: 'Title' });
    await nextTick();
    expect(isTalkTitleShown(KEY)).toBe(true);

    const [day] = days.value;
    if (day) day.mediaSections = [];
    await nextTick();

    expect(isTalkTitleShown(KEY)).toBe(false);
    expect(triggerMediaWindowAutoHide).toHaveBeenLastCalledWith(false);
  });

  it('takes the title off when title cards are turned off', async () => {
    showTalkTitle(KEY, { title: 'Title' });
    await nextTick();

    const settings = useCongregationSettingsStore().congregations['cong-1'];
    if (settings) settings.enablePublicTalkTitle = false;
    await nextTick();

    expect(isTalkTitleShown(KEY)).toBe(false);
    expect(triggerMediaWindowAutoHide).toHaveBeenLastCalledWith(false);
  });

  it('sends the title, then nothing once it is hidden', async () => {
    showTalkTitle(KEY, { title: 'Title' });
    await nextTick();
    expect(post).toHaveBeenLastCalledWith(
      '<p class="fork-talk-title">Title</p>',
    );

    hideTalkTitle(KEY);
    await nextTick();
    expect(post).toHaveBeenLastCalledWith(null);
  });

  it('gives way to media, but only puts the yeartext back once covered', async () => {
    showTalkTitle(KEY, { title: 'Title' });
    await nextTick();
    post.mockClear();

    useCurrentStateStore().mediaPlaying.url = PICTURE;
    await nextTick();
    await nextTick();

    expect(isTalkTitleShown(KEY)).toBe(false);
    expect(post).not.toHaveBeenCalled();
    vi.advanceTimersByTime(TITLE_FADE_MS);
    expect(post).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('stays while another day is shown, and goes with the profile', async () => {
    const currentState = useCurrentStateStore();
    showTalkTitle(KEY, { title: 'Title' });
    await nextTick();

    currentState.selectedDate = '2026/12/06';
    await nextTick();
    expect(isTalkTitleShown(KEY)).toBe(true);

    currentState.currentCongregation = 'cong-2';
    await nextTick();
    expect(isTalkTitleShown(KEY)).toBe(false);
  });
});

describe('useTalkTitleLayer', () => {
  it('fades from the yeartext to the title and back', async () => {
    const yeartext = ref('Yeartext');
    const layer = scope.run(() => useTalkTitleLayer(yeartext));
    if (!layer || !channel.data) throw new Error('No layer');
    expect(layer.getBaseText()).toBe('Yeartext');

    channel.data.value = 'Title';
    await nextTick();
    expect(layer.isFading.value).toBe(true);
    expect(layer.getBaseText()).toBe('Yeartext');

    vi.advanceTimersByTime(TITLE_FADE_MS);
    expect(layer.isFading.value).toBe(false);
    expect(layer.getBaseText()).toBe('Title');

    channel.data.value = null;
    await nextTick();
    vi.advanceTimersByTime(TITLE_FADE_MS);
    expect(layer.getBaseText()).toBe('Yeartext');
  });

  it('ends up right when the title is hidden halfway', async () => {
    const layer = scope.run(() => useTalkTitleLayer(ref('Yeartext')));
    if (!layer || !channel.data) throw new Error('No layer');

    channel.data.value = 'Title';
    await nextTick();
    vi.advanceTimersByTime(TITLE_FADE_MS / 2);
    channel.data.value = null;
    await nextTick();

    expect(layer.isFading.value).toBe(false);
    vi.advanceTimersByTime(TITLE_FADE_MS);
    expect(layer.getBaseText()).toBe('Yeartext');
  });
});
