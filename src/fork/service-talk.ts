import type { DateInfo } from 'src/types';

import { dateFromString, datesAreSame } from 'src/utils/date';
import { useCurrentStateStore } from 'stores/current-state';

import { pickTalkTitleConfig, SERVICE_TALK_SECTION } from './section-config';

/** Whether a speaker from Bethel gives a service talk on this day. */
export const isBethelSpeakerDate = (lookupDate: Date | undefined) => {
  const { currentSettings } = useCurrentStateStore();
  if (!lookupDate || !currentSettings?.bethelSpeakerDate) return false;
  if (currentSettings.disableMediaFetching) return false;
  return datesAreSame(
    lookupDate,
    dateFromString(currentSettings.bethelSpeakerDate),
  );
};

/** When the service talk starts, if it's on the day of `now`. */
export const getServiceTalkStartOn = (now: Date): Date | null => {
  const time =
    useCurrentStateStore().currentSettings?.bethelSpeakerServiceTalkTime;
  if (!time || !isBethelSpeakerDate(now)) return null;
  const [hours, minutes] = time.split(':').map(Number);
  const start = new Date(now);
  start.setHours(hours ?? 0, minutes ?? 0, 0, 0);
  return start;
};

const needsServiceTalkChange = (day: DateInfo) => {
  const section = day.mediaSections?.find(
    ({ config }) => config?.uniqueId === SERVICE_TALK_SECTION,
  );
  if (isBethelSpeakerDate(day.date)) return !section;
  // The visit moved to another day. A section the user put something in stays.
  return (
    !!section &&
    !section.items?.length &&
    !Object.keys(pickTalkTitleConfig(section.config)).length
  );
};

export const hasServiceTalkChanges = (days: DateInfo[]) =>
  days.some((day) => needsServiceTalkChange(day));

/**
 * Gives the day of the visit its service talk section, and takes the section
 * away from the other days.
 */
export const syncServiceTalkSections = (days: DateInfo[]) => {
  for (const day of days.filter((d) => needsServiceTalkChange(d))) {
    if (isBethelSpeakerDate(day.date)) {
      day.mediaSections ??= [];
      day.mediaSections.push({
        config: {
          jwIconKeyword: 'co-service-talk',
          uniqueId: SERVICE_TALK_SECTION,
        },
        items: [],
      });
    } else {
      day.mediaSections = day.mediaSections.filter(
        ({ config }) => config?.uniqueId !== SERVICE_TALK_SECTION,
      );
    }
  }
};
