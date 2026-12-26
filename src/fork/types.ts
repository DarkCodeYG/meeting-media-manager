/** What the fork stores in a media section's config (see MediaSection). */
export interface ForkMediaSectionConfig {
  /** The user hid the section's title card. */
  hideTalkTitleCard?: boolean;
  publicTalkSpeaker?: string;
  publicTalkTitle?: string;
  /** The user added a title card to a section that has none by itself. */
  showAnnouncementTitle?: boolean;
}

export type ForkSettingsSubgroup = 'meetingDisplay';

export interface ForkSettingsValues {
  /** The day a speaker from Bethel visits, with a service talk. */
  bethelSpeakerDate: `${number}/${number}/${number}` | null;
  bethelSpeakerServiceTalkTime: `${number}:${number}` | null;
  enablePreMeetingClock: boolean;
  enablePreMeetingClockAnnouncement: boolean;
  enablePublicTalkTitle: boolean;
  preMeetingClockMinutes: number;
}
