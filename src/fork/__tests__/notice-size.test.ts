import { describe, expect, it } from 'vitest';

import { forkMessages } from '../i18n';
import { getNoticeFontSize } from '../notice-size';

const WIDTH_VW = 84;
// 15% of the height of a 16:9 screen, less its margins: the lowest banner.
const LOWEST_VW = ((0.15 * 9) / 16) * 100 * 0.9;

describe('getNoticeFontSize', () => {
  it('shows a short notice as large as it gets', () => {
    expect(getNoticeFontSize('Welcome', WIDTH_VW, 14)).toBe(4.5);
  });

  it('gets smaller for a longer text and for a lower banner', () => {
    const text = 'word '.repeat(40);
    const large = getNoticeFontSize(text, WIDTH_VW, 14);

    expect(large).toBeLessThan(4.5);
    expect(getNoticeFontSize(text, WIDTH_VW, 8)).toBeLessThan(large);
  });

  it.each(Object.entries(forkMessages))(
    'keeps the notices readable in %s in the lowest banner',
    (_locale, texts) => {
      for (const key of [
        'preMeetingAnnouncement1',
        'preMeetingAnnouncement2',
        'preMeetingAnnouncement3',
      ] as const) {
        expect(
          getNoticeFontSize(texts[key], WIDTH_VW, LOWEST_VW),
        ).toBeGreaterThan(2);
      }
    },
  );
});
