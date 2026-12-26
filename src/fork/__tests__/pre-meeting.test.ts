import type { SettingsValues } from 'src/types';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getNextStartToday,
  getPreMeetingView,
  type PreMeetingState,
} from '../pre-meeting';

const { currentStateMock } = vi.hoisted(() => ({
  currentStateMock: {
    currentCongregation: 'cong-1',
    currentSettings: {} as Partial<SettingsValues>,
  },
}));

vi.mock('src/helpers/notifications', () => ({
  createTemporaryNotification: vi.fn(),
}));
vi.mock('stores/current-state', () => ({
  useCurrentStateStore: () => currentStateMock,
}));
vi.mock('stores/jw', () => ({ useJwStore: () => ({ lookupPeriod: {} }) }));

// Sunday 29 November 2026, 10:00.
const START = new Date(2026, 10, 29, 10);

const state: PreMeetingState = {
  lang: 'E',
  minutes: 5,
  showNotices: true,
  startsAt: START.getTime(),
};

const viewAt = (secondsBefore: number, changes?: Partial<PreMeetingState>) =>
  getPreMeetingView(
    { ...state, ...changes },
    new Date(START.getTime() - secondsBefore * 1000),
  );

describe('getPreMeetingView', () => {
  it('shows the clock from the chosen time until the meeting starts', () => {
    expect(viewAt(301)).toBeNull();
    expect(viewAt(300)).toMatchObject({ elapsed: 0, secondsLeft: 300 });
    expect(viewAt(150)).toMatchObject({ elapsed: 0.5, secondsLeft: 150 });
    expect(viewAt(0.5)).toMatchObject({ secondsLeft: 1 });
    expect(viewAt(0)).toBeNull();
    expect(viewAt(-10)).toBeNull();
  });

  it('shows one notice after the other in the last minute', () => {
    expect(viewAt(61)?.noticeKey).toBeUndefined();
    expect(viewAt(60)?.noticeKey).toBe('preMeetingAnnouncement1');
    expect(viewAt(41)?.noticeKey).toBe('preMeetingAnnouncement1');
    expect(viewAt(40)?.noticeKey).toBe('preMeetingAnnouncement2');
    expect(viewAt(20)?.noticeKey).toBe('preMeetingAnnouncement3');
    expect(viewAt(1)?.noticeKey).toBe('preMeetingAnnouncement3');
  });

  it('shows no notice when they are off, and nothing without a meeting', () => {
    expect(viewAt(30, { showNotices: false })).toMatchObject({
      noticeKey: undefined,
      secondsLeft: 30,
    });
    expect(viewAt(30, { startsAt: null })).toBeNull();
    expect(getPreMeetingView(undefined, START)).toBeNull();
  });
});

describe('getNextStartToday', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 29, 9));
    currentStateMock.currentSettings = {
      mwDay: '3',
      mwStartTime: '19:00',
      weDay: '6',
      weStartTime: '10:00',
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is the meeting of the day, until it has started', () => {
    expect(getNextStartToday(new Date(2026, 10, 29, 9))).toBe(START.getTime());
    expect(getNextStartToday(new Date(2026, 10, 29, 10))).toBeNull();
    // Monday: no meeting.
    expect(getNextStartToday(new Date(2026, 10, 30, 9))).toBeNull();
  });

  it('is the service talk once the meeting of that day has started', () => {
    Object.assign(currentStateMock.currentSettings, {
      bethelSpeakerDate: '2026/11/29',
      bethelSpeakerServiceTalkTime: '15:00',
    });

    expect(getNextStartToday(new Date(2026, 10, 29, 9))).toBe(START.getTime());
    expect(getNextStartToday(new Date(2026, 10, 29, 11))).toBe(
      new Date(2026, 10, 29, 15).getTime(),
    );
  });
});
