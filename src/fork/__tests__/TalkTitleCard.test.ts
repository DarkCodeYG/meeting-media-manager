import type { DateInfo, MediaSection } from 'src/types';

import { mount, type VueWrapper } from '@vue/test-utils';
import { installQuasarPlugin } from 'app/test/vitest/helpers/install-quasar-plugin';
import { installPinia } from 'app/test/vitest/mocks/pinia';
import MediaList from 'components/media/MediaList.vue';
import { QInput } from 'quasar';
import { defaultSettings } from 'src/constants/settings';
import { useCongregationSettingsStore } from 'stores/congregation-settings';
import { useCurrentStateStore } from 'stores/current-state';
import { useJwStore } from 'stores/jw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

import AnnouncementTitleMenuItem from '../AnnouncementTitleMenuItem.vue';
import {
  getTalkTitleKey,
  hideTalkTitle,
  isTalkTitleShown,
} from '../talk-title';
import TalkTitleCard from '../TalkTitleCard.vue';
import TalkTitleRestoreButton from '../TalkTitleRestoreButton.vue';

vi.mock('src/helpers/notifications', () => ({
  createTemporaryNotification: vi.fn(),
}));

installQuasarPlugin();
installPinia();

const CONG_ID = 'cong-1';
const DATE = '2026/11/29';
const KEY = getTalkTitleKey(CONG_ID, DATE, 'pt');

let wrapper: undefined | VueWrapper;

const storedConfig = (uniqueId: string): MediaSection => {
  const found = useCurrentStateStore().selectedDateObject?.mediaSections.find(
    ({ config }) => config.uniqueId === uniqueId,
  );
  if (!found) throw new Error('No section');
  return found.config;
};

const setUp = (enablePublicTalkTitle: boolean, ...configs: MediaSection[]) => {
  useCongregationSettingsStore().congregations = {
    [CONG_ID]: {
      ...defaultSettings,
      enableMediaDisplayButton: true,
      enablePublicTalkTitle,
    },
  };
  const currentState = useCurrentStateStore();
  currentState.currentCongregation = CONG_ID;
  currentState.selectedDate = DATE;
  currentState.mediaPlaying.url = '';
  useJwStore().lookupPeriod = {
    [CONG_ID]: [
      {
        date: new Date(2026, 10, 29),
        mediaSections: configs.map((config) => ({ config, items: [] })),
        status: 'complete',
      } as DateInfo,
    ],
  };
};

const mountCard = (uniqueId = 'pt') => {
  wrapper = mount(TalkTitleCard, {
    props: { config: storedConfig(uniqueId) },
  });
  return wrapper;
};

const button = (label: string) =>
  wrapper?.find(`button[aria-label="${label}"]`);

const enter = async (index: number, value: null | string) => {
  wrapper
    ?.findAllComponents(QInput)
    [index]?.vm.$emit('update:modelValue', value);
  await nextTick();
};

beforeEach(() => {
  setUp(true, { uniqueId: 'pt' }, { uniqueId: 'wt' });
});

afterEach(() => {
  hideTalkTitle(KEY);
  wrapper?.unmount();
  wrapper = undefined;
});

describe('TalkTitleCard', () => {
  it('saves the title and the speaker in the section', async () => {
    mountCard();

    await enter(0, 'Title');
    await enter(1, 'Speaker');
    expect(storedConfig('pt')).toMatchObject({
      publicTalkSpeaker: 'Speaker',
      publicTalkTitle: 'Title',
    });

    // What the clear button of the field gives.
    await enter(0, null);
    expect(storedConfig('pt').publicTalkTitle).toBeUndefined();
  });

  it('shows the title on the media window, and hides it', async () => {
    mountCard();
    expect(button('show-talk-title')?.attributes('disabled')).toBeDefined();

    await enter(0, 'Title');
    await button('show-talk-title')?.trigger('click');
    expect(isTalkTitleShown(KEY)).toBe(true);

    await button('hide-talk-title')?.trigger('click');
    expect(isTalkTitleShown(KEY)).toBe(false);
  });

  it("doesn't leave a title on the media window that was changed since", async () => {
    mountCard();
    await enter(0, 'Title');
    await button('show-talk-title')?.trigger('click');

    await enter(0, 'Another title');

    expect(isTalkTitleShown(KEY)).toBe(false);
  });

  it("doesn't interrupt a video, but does replace a picture", async () => {
    const currentState = useCurrentStateStore();
    mountCard();
    await enter(0, 'Title');

    currentState.mediaPlaying.url = 'file:///C:/media/video.mp4';
    await nextTick();
    expect(button('show-talk-title')?.attributes('disabled')).toBeDefined();

    currentState.mediaPlaying.url = 'file:///C:/media/picture.jpg';
    await nextTick();
    expect(button('show-talk-title')?.attributes('disabled')).toBeUndefined();
  });

  it('is only there for talks, when the setting is on', () => {
    expect(mountCard('wt').find('.q-item').exists()).toBe(false);
    wrapper?.unmount();

    setUp(false, { uniqueId: 'pt' });
    expect(mountCard().find('.q-item').exists()).toBe(false);
  });

  it("is in the section's list", () => {
    wrapper = mount(MediaList, {
      global: {
        stubs: { EmptyState: true, MediaSectionHeader: true },
      },
      props: {
        mediaList: useCurrentStateStore().selectedDateObject
          ?.mediaSections[0] as never,
        openImportMenu: vi.fn(),
      },
    });

    expect(wrapper.findComponent(TalkTitleCard).find('.q-item').exists()).toBe(
      true,
    );
  });
});

describe('TalkTitleRestoreButton', () => {
  it('brings a hidden card back', async () => {
    setUp(true, { hideTalkTitleCard: true, uniqueId: 'pt' });
    wrapper = mount(TalkTitleRestoreButton, {
      props: { config: storedConfig('pt') },
    });

    await wrapper.find('button').trigger('click');

    expect(storedConfig('pt').hideTalkTitleCard).toBeUndefined();
    expect(wrapper.find('button').exists()).toBe(false);
  });
});

describe('AnnouncementTitleMenuItem', () => {
  it('adds a card to the only section without one', async () => {
    wrapper = mount(AnnouncementTitleMenuItem);

    await wrapper.find('.q-item').trigger('click');

    expect(storedConfig('wt').showAnnouncementTitle).toBe(true);
    expect(wrapper.find('.q-item').exists()).toBe(false);
  });

  it('asks which section when there are more', async () => {
    setUp(false, { uniqueId: 'custom-1' }, { uniqueId: 'custom-2' });
    wrapper = mount(AnnouncementTitleMenuItem, { attachTo: document.body });

    await wrapper.find('.q-item').trigger('click');
    await nextTick();
    const choices = document.querySelectorAll<HTMLElement>('.q-menu .q-item');
    expect(choices).toHaveLength(2);

    choices[1]?.click();
    await nextTick();
    expect(storedConfig('custom-1').showAnnouncementTitle).toBeUndefined();
    expect(storedConfig('custom-2').showAnnouncementTitle).toBe(true);
  });
});
