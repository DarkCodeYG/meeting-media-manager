import type { MediaSection } from 'src/types';

import { describe, expect, it } from 'vitest';

import {
  isTitleCardHidden,
  isTitleCardVisible,
  keepsSectionWithoutMedia,
  pickTalkTitleConfig,
  showTitleCard,
} from '../section-config';

const ON = { enableMediaDisplayButton: true, enablePublicTalkTitle: true };
const OFF = { ...ON, enablePublicTalkTitle: false };

describe('the title card of a section', () => {
  it("isn't there without a media window to show the title on", () => {
    const settings = { ...ON, enableMediaDisplayButton: false };
    expect(isTitleCardVisible({ uniqueId: 'pt' }, settings)).toBe(false);
    expect(
      isTitleCardVisible(
        { showAnnouncementTitle: true, uniqueId: 'custom-1' },
        settings,
      ),
    ).toBe(false);
  });

  it('is there for talks when the setting is on', () => {
    for (const uniqueId of [
      'pt',
      'circuit-overseer',
      'service-talk',
    ] as const) {
      expect(isTitleCardVisible({ uniqueId }, ON)).toBe(true);
      expect(isTitleCardVisible({ uniqueId }, OFF)).toBe(false);
    }
    expect(isTitleCardVisible({ uniqueId: 'wt' }, ON)).toBe(false);
  });

  it('is there for any section the user added one to, whatever the setting', () => {
    const config: MediaSection = { uniqueId: 'custom-1' };

    showTitleCard(config, OFF);

    expect(config.showAnnouncementTitle).toBe(true);
    expect(isTitleCardVisible(config, OFF)).toBe(true);
  });

  it('can be hidden, then shown again without becoming an added one', () => {
    const config: MediaSection = { hideTalkTitleCard: true, uniqueId: 'pt' };
    expect(isTitleCardVisible(config, ON)).toBe(false);
    expect(isTitleCardHidden(config, ON)).toBe(true);
    // With the setting off, there's no card to bring back.
    expect(isTitleCardHidden(config, OFF)).toBe(false);

    showTitleCard(config, ON);

    expect(isTitleCardVisible(config, ON)).toBe(true);
    expect(config.showAnnouncementTitle).toBeUndefined();
  });
});

describe('what stays when the media is refreshed', () => {
  it("is only what the user entered, not upstream's own config", () => {
    expect(
      pickTalkTitleConfig({
        bgColor: '#123456',
        documentTitle: 'Upstream title',
        publicTalkSpeaker: '',
        publicTalkTitle: 'Title',
        uniqueId: 'pt',
      }),
    ).toEqual({ publicTalkTitle: 'Title' });
  });

  it('keeps an empty section only for the service talk or a title card', () => {
    expect(keepsSectionWithoutMedia({ uniqueId: 'service-talk' })).toBe(true);
    expect(
      keepsSectionWithoutMedia({
        showAnnouncementTitle: true,
        uniqueId: 'custom-1',
      }),
    ).toBe(true);
    expect(keepsSectionWithoutMedia({ uniqueId: 'custom-1' })).toBe(false);
    expect(keepsSectionWithoutMedia(undefined)).toBe(false);
    // The old version of the fork left the texts of a removed card behind.
    expect(
      keepsSectionWithoutMedia({
        publicTalkTitle: 'Title',
        showAnnouncementTitle: false,
        uniqueId: 'imported-media',
      }),
    ).toBe(false);
  });
});
