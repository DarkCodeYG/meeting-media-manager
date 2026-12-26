import type { DateInfo, MediaItem, SettingsValues } from 'src/types';

import {
  getTodaysMeetingStartDateTime,
  updateLookupPeriod,
} from 'src/helpers/date';
import {
  createMeetingSections,
  getDisplayedMediaSections,
} from 'src/helpers/media-sections';
import { missingSettingsBackfillOverrides } from 'stores/congregation-settings';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// What the fork relies on in upstream's own files. When one of these fails
// after an upstream merge, the call into src/fork was lost or misplaced.

const { currentStateMock, jwStoreMock } = vi.hoisted(() => ({
  currentStateMock: {
    currentCongregation: 'cong-1',
    currentSettings: {} as Partial<SettingsValues>,
    getMeetingType: (): 'mw' | 'we' | null => null,
    isSelectedDayToday: true,
    selectedDayMeetingType: null as 'mw' | 'we' | null,
  },
  jwStoreMock: { lookupPeriod: {} as Partial<Record<string, DateInfo[]>> },
}));

vi.mock('src/helpers/notifications', () => ({
  createTemporaryNotification: vi.fn(),
}));
vi.mock('stores/current-state', () => ({
  useCurrentStateStore: () => currentStateMock,
}));
vi.mock('stores/jw', () => ({ useJwStore: () => jwStoreMock }));

// Sunday 29 November 2026.
const SUNDAY = new Date(2026, 10, 29);
const NOW = new Date(2026, 10, 24, 12);

const item = (source: MediaItem['source'], uniqueId: string): MediaItem => ({
  source,
  title: uniqueId,
  type: 'media',
  uniqueId,
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  currentStateMock.currentSettings = {
    mwDay: '3',
    mwStartTime: '19:00',
    weDay: '6',
    weStartTime: '10:00',
  };
  currentStateMock.getMeetingType = () => 'we';
  currentStateMock.isSelectedDayToday = true;
  currentStateMock.selectedDayMeetingType = null;
  jwStoreMock.lookupPeriod = {};
});

afterEach(() => {
  vi.useRealTimers();
});

describe('refreshing the media of a day', () => {
  const refresh = (day: DateInfo) => {
    jwStoreMock.lookupPeriod = { 'cong-1': [day] };
    updateLookupPeriod({ reset: true });
    createMeetingSections(day);
  };

  it('keeps the title and the speaker of the public talk', () => {
    const day: DateInfo = {
      date: SUNDAY,
      mediaSections: [
        {
          config: {
            publicTalkSpeaker: 'Speaker',
            publicTalkTitle: 'Title',
            uniqueId: 'pt',
          },
          items: [item('dynamic', 'song')],
        },
      ],
      status: 'complete',
    };

    refresh(day);

    const pt = day.mediaSections.find(({ config }) => config.uniqueId === 'pt');
    expect(pt?.config).toMatchObject({
      publicTalkSpeaker: 'Speaker',
      publicTalkTitle: 'Title',
    });
    expect(pt?.items).toEqual([]);
  });

  it('keeps the service talk and a title card, but no other empty section', () => {
    const day: DateInfo = {
      date: SUNDAY,
      mediaSections: [
        { config: { uniqueId: 'service-talk' }, items: [] },
        {
          config: { showAnnouncementTitle: true, uniqueId: 'custom-1' },
          items: [],
        },
        { config: { uniqueId: 'custom-2' }, items: [] },
        {
          config: { uniqueId: 'custom-3' },
          items: [item('additional', 'own')],
        },
      ],
      status: 'complete',
    };
    jwStoreMock.lookupPeriod = { 'cong-1': [day] };

    updateLookupPeriod({ reset: true });

    expect(day.mediaSections.map(({ config }) => config.uniqueId)).toEqual([
      'service-talk',
      'custom-1',
      'custom-3',
    ]);
  });
});

describe('the sections shown on a meeting day', () => {
  it('include the empty ones with a title card, and the service talk', () => {
    const day: DateInfo = {
      date: SUNDAY,
      mediaSections: [
        { config: { uniqueId: 'custom-empty' }, items: [] },
        {
          config: { showAnnouncementTitle: true, uniqueId: 'custom-title' },
          items: [],
        },
        { config: { uniqueId: 'service-talk' }, items: [] },
        { config: { uniqueId: 'pt' }, items: [] },
        { config: { uniqueId: 'wt' }, items: [] },
      ],
      status: 'complete',
    };

    expect(
      getDisplayedMediaSections(day, 'we').map(({ config }) => config.uniqueId),
    ).toEqual(['pt', 'wt', 'custom-title', 'service-talk']);
  });
});

describe('the start of the meeting', () => {
  beforeEach(() => {
    Object.assign(currentStateMock.currentSettings, {
      bethelSpeakerDate: '2026/11/24',
      bethelSpeakerServiceTalkTime: '19:30',
    });
  });

  it('is that of the service talk on a day without a meeting', () => {
    expect(getTodaysMeetingStartDateTime()).toEqual(
      new Date(2026, 10, 24, 19, 30),
    );
  });

  it('is that of the meeting on a meeting day', () => {
    currentStateMock.selectedDayMeetingType = 'mw';

    expect(getTodaysMeetingStartDateTime()).toEqual(
      new Date(2026, 10, 24, 19, 0),
    );
  });

  it('is unknown while another day is shown, or without a visit', () => {
    currentStateMock.isSelectedDayToday = false;
    expect(getTodaysMeetingStartDateTime()).toBeNull();

    currentStateMock.isSelectedDayToday = true;
    currentStateMock.currentSettings.bethelSpeakerDate = null;
    expect(getTodaysMeetingStartDateTime()).toBeNull();
  });
});

describe('profiles made before the setting existed', () => {
  it("don't have the past folders of their watched folder deleted", () => {
    expect(missingSettingsBackfillOverrides.deletePastWatchedFolders).toBe(
      false,
    );
  });
});
