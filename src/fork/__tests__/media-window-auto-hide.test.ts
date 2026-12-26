import { config } from '@vue/test-utils';
import { installPinia } from 'app/test/vitest/mocks/pinia';
import { type Pinia, setActivePinia } from 'pinia';
import { triggerMediaWindowAutoHide } from 'src/helpers/mediaWindowAutoHide';
import { useCurrentStateStore } from 'stores/current-state';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { shownTalkTitle } from '../shown-talk-title';
import { hideTalkTitle, showTalkTitle } from '../talk-title';

vi.mock('src/helpers/notifications', () => ({
  createTemporaryNotification: vi.fn(),
}));

installPinia();

const KEY = 'title';

/** What upstream's MediaItem and the fork's publisher do for new media. */
const playMedia = () => {
  triggerMediaWindowAutoHide(true);
  shownTalkTitle.value = null;
};
const stopMedia = () => triggerMediaWindowAutoHide(false);

beforeEach(() => {
  setActivePinia(config.global.plugins[0] as Pinia);
  hideTalkTitle(KEY);
  useCurrentStateStore().mediaPlaying.url = '';
});

describe('a media window that was hidden', () => {
  beforeEach(() => {
    useCurrentStateStore().mediaWindowVisible = false;
    showTalkTitle(KEY, { title: 'Title' });
  });

  it('is shown for a title, and hidden after it', () => {
    expect(useCurrentStateStore().mediaWindowVisible).toBe(true);

    hideTalkTitle(KEY);

    expect(useCurrentStateStore().mediaWindowVisible).toBe(false);
  });

  it('is only hidden after the media that took over from the title', () => {
    playMedia();
    expect(useCurrentStateStore().mediaWindowVisible).toBe(true);

    stopMedia();
    expect(useCurrentStateStore().mediaWindowVisible).toBe(false);
  });
});

describe('a media window that was shown', () => {
  it('stays after a title, and after the media that took over from it', () => {
    useCurrentStateStore().mediaWindowVisible = true;
    showTalkTitle(KEY, { title: 'Title' });
    playMedia();
    stopMedia();

    expect(useCurrentStateStore().mediaWindowVisible).toBe(true);
  });
});
