import type { JwLanguage, SettingsValues } from 'src/types';

import { findMeetingMediaLanguage } from 'src/helpers/congregation-schedule';
import { fetchJson } from 'src/utils/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { currentStateMock, jwMock } = vi.hoisted(() => ({
  currentStateMock: {
    currentSettings: {} as Partial<SettingsValues>,
    online: true,
  },
  jwMock: {
    jwLanguages: { list: [] as Partial<JwLanguage>[] },
    urlVariables: { base: 'jw.org' },
  },
}));

vi.mock('boot/i18n', () => ({ i18n: { global: { t: (key: string) => key } } }));
vi.mock('src/helpers/date', () => ({ updateLookupPeriod: vi.fn() }));
vi.mock('src/helpers/jw-media', () => ({ fetchMedia: vi.fn() }));
vi.mock('src/helpers/notifications', () => ({
  createTemporaryNotification: vi.fn(),
}));
vi.mock('src/utils/api', () => ({ fetchJson: vi.fn() }));
vi.mock('stores/current-state', () => ({
  useCurrentStateStore: () => currentStateMock,
}));
vi.mock('stores/jw', () => ({ useJwStore: () => jwMock }));

// As the meetings site and the website have them
const MEETING_LANGUAGES = [
  { code: 'CHM', languageGuid: 'mandarin', name: 'Chinese (Mandarin)' },
  { code: 'CHE', languageGuid: 'cantonese', name: 'Chinese (Cantonese)' },
  { code: 'CH', languageGuid: 'traditional', name: 'Chinese Mandarin (Tr.)' },
  { code: 'KO', languageGuid: 'korean', name: 'Korean' },
];

beforeEach(() => {
  vi.mocked(fetchJson).mockResolvedValue(MEETING_LANGUAGES);
  jwMock.jwLanguages.list = ['CH', 'CHS', 'E', 'KO'].map((langcode) => ({
    langcode,
  })) as Partial<JwLanguage>[];
});

describe("a congregation's media language", () => {
  it.each([
    ['a new profile', 'E', 'CHS'],
    ['a profile in Simplified Chinese', 'CHS', 'CHS'],
    ['a profile in Traditional Chinese', 'CH', 'CH'],
  ] as const)('of a Mandarin one, for %s', async (_, lang, expected) => {
    currentStateMock.currentSettings = { lang };
    expect(await findMeetingMediaLanguage('mandarin')).toBe(expected);
  });

  it.each([
    ['korean', 'KO'],
    ['traditional', 'CH'],
    // Nothing says which one it is
    ['cantonese', null],
  ])('of any other one (%s) is what upstream finds', async (guid, expected) => {
    currentStateMock.currentSettings = { lang: 'E' };
    expect(await findMeetingMediaLanguage(guid)).toBe(expected);
  });

  it("isn't one that the website doesn't have", async () => {
    currentStateMock.currentSettings = { lang: 'E' };
    jwMock.jwLanguages.list = [{ langcode: 'E' }];
    expect(await findMeetingMediaLanguage('mandarin')).toBeNull();
  });
});
