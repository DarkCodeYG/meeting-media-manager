import type { SettingsItem } from 'src/types';

import type { ForkSettingsValues } from './types';

// Spread into settingsDefinitions (src/constants/settings.ts), whose order is
// the order of the settings page.

/* eslint-disable perfectionist/sort-objects */
export const serviceTalkSettings = {
  bethelSpeakerDate: {
    group: 'congregationMeetings',
    options: ['futureDate'],
    subgroup: 'specialDates',
    type: 'date',
    unless: 'disableMediaFetching',
  },
  bethelSpeakerServiceTalkTime: {
    depends: 'bethelSpeakerDate',
    group: 'congregationMeetings',
    options: ['meetingTime'],
    subgroup: 'specialDates',
    type: 'time',
    unless: 'disableMediaFetching',
  },
} satisfies Partial<Record<keyof ForkSettingsValues, SettingsItem>>;

export const meetingDisplaySettings = {
  enablePublicTalkTitle: {
    depends: 'enableMediaDisplayButton',
    group: 'mediaRetrievalPlayback',
    subgroup: 'meetingDisplay',
    type: 'toggle',
  },
  enablePreMeetingClock: {
    depends: 'enableMediaDisplayButton',
    group: 'mediaRetrievalPlayback',
    subgroup: 'meetingDisplay',
    type: 'toggle',
  },
  preMeetingClockMinutes: {
    depends: ['enableMediaDisplayButton', 'enablePreMeetingClock'],
    group: 'mediaRetrievalPlayback',
    max: 10,
    min: 1,
    step: 1,
    subgroup: 'meetingDisplay',
    type: 'slider',
  },
  enablePreMeetingClockAnnouncement: {
    depends: ['enableMediaDisplayButton', 'enablePreMeetingClock'],
    group: 'mediaRetrievalPlayback',
    subgroup: 'meetingDisplay',
    type: 'toggle',
  },
} satisfies Partial<Record<keyof ForkSettingsValues, SettingsItem>>;
/* eslint-enable perfectionist/sort-objects */

export const forkDefaultSettings: ForkSettingsValues = {
  bethelSpeakerDate: null,
  bethelSpeakerServiceTalkTime: null,
  enablePreMeetingClock: false,
  enablePreMeetingClockAnnouncement: true,
  enablePublicTalkTitle: false,
  preMeetingClockMinutes: 5,
};
