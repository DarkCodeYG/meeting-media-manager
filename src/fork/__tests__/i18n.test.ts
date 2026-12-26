import messages from 'src/i18n';
import { describe, expect, it } from 'vitest';

import { forkMessages, withForkMessages } from '../i18n';
import { forkDefaultSettings } from '../settings';

describe('the translations of the fork', () => {
  it.each(Object.entries(forkMessages))(
    'are complete in %s',
    (_locale, translations) => {
      expect(Object.keys(translations).sort()).toEqual(
        Object.keys(forkMessages.en).sort(),
      );
      expect(Object.values(translations).every((text) => !!text)).toBe(true);
    },
  );

  it('name and explain every setting', () => {
    for (const setting of Object.keys(forkDefaultSettings)) {
      expect(forkMessages.en).toHaveProperty(setting);
      expect(forkMessages.en).toHaveProperty(`${setting}-explain`);
    }
  });

  // One of these failing means upstream now has a feature of its own by the
  // same name.
  it("replace none of upstream's", () => {
    expect(
      Object.keys(forkMessages.en).filter((key) => key in messages.en),
    ).toEqual([]);
  });

  it("are added to upstream's, which are left alone", () => {
    const upstream = { en: { cancel: 'Cancel' }, fr: { cancel: 'Annuler' } };

    const merged = withForkMessages(upstream);

    expect(merged.en).toMatchObject({
      cancel: 'Cancel',
      'service-talk': forkMessages.en['service-talk'],
    });
    expect(merged.fr).toEqual({ cancel: 'Annuler' });
    expect(upstream.en).toEqual({ cancel: 'Cancel' });
  });
});
