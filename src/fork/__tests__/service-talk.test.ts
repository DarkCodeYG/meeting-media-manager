import type { DateInfo, MediaSection, SettingsValues } from 'src/types';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getServiceTalkStartOn,
  hasServiceTalkChanges,
  isBethelSpeakerDate,
  syncServiceTalkSections,
} from '../service-talk';

const { currentStateMock } = vi.hoisted(() => ({
  currentStateMock: { currentSettings: {} as Partial<SettingsValues> },
}));

vi.mock('stores/current-state', () => ({
  useCurrentStateStore: () => currentStateMock,
}));

const VISIT = new Date(2026, 11, 8);
const OTHER_DAY = new Date(2026, 11, 9);

const day = (date: Date, ...sections: MediaSection[]): DateInfo => ({
  date,
  mediaSections: sections.map((config) => ({ config, items: [] })),
  status: null,
});

const sectionIds = ({ mediaSections }: DateInfo) =>
  mediaSections.map(({ config }) => config.uniqueId);

beforeEach(() => {
  currentStateMock.currentSettings = {
    bethelSpeakerDate: '2026/12/08',
    bethelSpeakerServiceTalkTime: '19:30',
  };
});

describe('isBethelSpeakerDate', () => {
  it('is only true for the day of the visit', () => {
    expect(isBethelSpeakerDate(VISIT)).toBe(true);
    expect(isBethelSpeakerDate(OTHER_DAY)).toBe(false);
    expect(isBethelSpeakerDate(undefined)).toBe(false);
  });

  it('is false without a visit, and for a profile without meetings', () => {
    currentStateMock.currentSettings.disableMediaFetching = true;
    expect(isBethelSpeakerDate(VISIT)).toBe(false);

    currentStateMock.currentSettings = { bethelSpeakerDate: null };
    expect(isBethelSpeakerDate(VISIT)).toBe(false);
  });
});

describe('getServiceTalkStartOn', () => {
  it('gives the start on the day of the visit only', () => {
    expect(getServiceTalkStartOn(new Date(2026, 11, 8, 8, 15))).toEqual(
      new Date(2026, 11, 8, 19, 30),
    );
    expect(getServiceTalkStartOn(OTHER_DAY)).toBeNull();
  });

  it('gives nothing while no time is set', () => {
    currentStateMock.currentSettings.bethelSpeakerServiceTalkTime = null;
    expect(getServiceTalkStartOn(VISIT)).toBeNull();
  });
});

describe('syncServiceTalkSections', () => {
  it('adds the section to the day of the visit, once', () => {
    const days = [day(VISIT, { uniqueId: 'pt' }), day(OTHER_DAY)];
    expect(hasServiceTalkChanges(days)).toBe(true);

    syncServiceTalkSections(days);

    expect(days.map((d) => sectionIds(d))).toEqual([
      ['pt', 'service-talk'],
      [],
    ]);
    expect(hasServiceTalkChanges(days)).toBe(false);
  });

  it('moves an empty section along with the visit', () => {
    const days = [day(VISIT), day(OTHER_DAY, { uniqueId: 'service-talk' })];

    syncServiceTalkSections(days);

    expect(days.map((d) => sectionIds(d))).toEqual([['service-talk'], []]);
  });

  it('leaves a section the user put something in', () => {
    const withTitle = day(OTHER_DAY, {
      publicTalkTitle: 'Title',
      uniqueId: 'service-talk',
    });
    const withMedia = day(OTHER_DAY, { uniqueId: 'service-talk' });
    withMedia.mediaSections[0]?.items?.push({
      source: 'additional',
      title: 'Picture',
      type: 'media',
      uniqueId: 'own',
    });

    expect(hasServiceTalkChanges([withTitle, withMedia])).toBe(false);
  });
});
