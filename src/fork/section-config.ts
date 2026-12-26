import type {
  MediaSection,
  MediaSectionIdentifier,
  SettingsValues,
} from 'src/types';

import type { ForkMediaSectionConfig } from './types';

type TitleCardSettings =
  | null
  | Pick<SettingsValues, 'enableMediaDisplayButton' | 'enablePublicTalkTitle'>
  | undefined;

/** The section of the service talk on the day of a Bethel speaker's visit. */
export const SERVICE_TALK_SECTION = 'service-talk';

/** The sections that get a title card with the enablePublicTalkTitle setting. */
const TALK_SECTIONS: MediaSectionIdentifier[] = [
  'pt',
  'circuit-overseer',
  SERVICE_TALK_SECTION,
];

export const isTalkSection = (sectionId: MediaSectionIdentifier | undefined) =>
  !!sectionId && TALK_SECTIONS.includes(sectionId);

/**
 * What the user entered in a section's title card, to carry over when
 * upstream replaces the section's config (see createMeetingSections).
 */
export const pickTalkTitleConfig = (
  config: MediaSection,
): ForkMediaSectionConfig => {
  const kept: ForkMediaSectionConfig = {};
  if (config.hideTalkTitleCard) kept.hideTalkTitleCard = true;
  if (config.publicTalkSpeaker) {
    kept.publicTalkSpeaker = config.publicTalkSpeaker;
  }
  if (config.publicTalkTitle) kept.publicTalkTitle = config.publicTalkTitle;
  if (config.showAnnouncementTitle) kept.showAnnouncementTitle = true;
  return kept;
};

/**
 * Whether a section stays, and stays shown, without any media in it: upstream
 * drops empty sections when a day's media is refreshed, and hides them on a
 * meeting day.
 */
export const keepsSectionWithoutMedia = (config: MediaSection | undefined) =>
  !!config &&
  (config.uniqueId === SERVICE_TALK_SECTION ||
    !!config.showAnnouncementTitle ||
    // Elsewhere, the fork used to leave the texts of a removed card behind.
    (isTalkSection(config.uniqueId) &&
      Object.keys(pickTalkTitleConfig(config)).length > 0));

/**
 * Whether the section has a title card, shown or hidden by the user: there are
 * none without a media window to show the title on.
 */
const hasTitleCard = (config: MediaSection, settings: TitleCardSettings) =>
  !!settings?.enableMediaDisplayButton &&
  (!!config.showAnnouncementTitle ||
    (settings.enablePublicTalkTitle && isTalkSection(config.uniqueId)));

export const isTitleCardVisible = (
  config: MediaSection,
  settings: TitleCardSettings,
) => hasTitleCard(config, settings) && !config.hideTalkTitleCard;

export const isTitleCardHidden = (
  config: MediaSection,
  settings: TitleCardSettings,
) => hasTitleCard(config, settings) && !!config.hideTalkTitleCard;

/** Saves what the user entered or chose in the section's title card. */
export const updateTitleCard = (
  config: MediaSection,
  changes: ForkMediaSectionConfig,
) => {
  Object.assign(config, changes);
};

/** Shows the section's title card, adding one if it has none by itself. */
export const showTitleCard = (
  config: MediaSection,
  settings: TitleCardSettings,
) => {
  config.hideTalkTitleCard = undefined;
  if (!hasTitleCard(config, settings)) config.showAnnouncementTitle = true;
};
