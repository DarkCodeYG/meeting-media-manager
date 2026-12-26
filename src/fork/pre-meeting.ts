import { useBroadcastChannel } from '@vueuse/core';
import { useCorrectNow } from 'src/composables/useCorrectNow';
import { getMeetingStartToday } from 'src/helpers/date';
import { useCurrentStateStore } from 'stores/current-state';
import { computed, watch } from 'vue';

import { getServiceTalkStartOn } from './service-talk';

/**
 * What the media window needs to know to show the clock, the countdown and
 * the notices by itself: only sent when it changes.
 */
export interface PreMeetingState {
  /** The language of the notices, as a JW language code. */
  lang: string | undefined;
  /** How long before the meeting the clock appears. */
  minutes: number;
  showNotices: boolean;
  /** When the meeting starts (ms), or null when there's nothing to show. */
  startsAt: null | number;
}

export const PRE_MEETING_CHANNEL = 'fork-pre-meeting';

/** The notices are shown one after the other in the last minute. */
const NOTICES: { fromSecondsLeft: number; key: string }[] = [
  { fromSecondsLeft: 60, key: 'preMeetingAnnouncement1' },
  { fromSecondsLeft: 40, key: 'preMeetingAnnouncement2' },
  { fromSecondsLeft: 20, key: 'preMeetingAnnouncement3' },
];

/** What's shown at `now` (the correct time). */
export const getPreMeetingView = (
  state: null | PreMeetingState | undefined,
  now: Date,
) => {
  if (!state?.startsAt) return null;
  const totalSeconds = state.minutes * 60;
  const secondsLeft = Math.ceil((state.startsAt - now.getTime()) / 1000);
  if (secondsLeft <= 0 || secondsLeft > totalSeconds) return null;

  const notice = state.showNotices
    ? NOTICES.findLast(({ fromSecondsLeft }) => secondsLeft <= fromSecondsLeft)
    : undefined;
  return {
    /** From 0, when the clock appears, to 1, when the meeting starts. */
    elapsed: 1 - secondsLeft / totalSeconds,
    noticeKey: notice?.key,
    secondsLeft,
  };
};

/** Today's next start: the meeting's, or the Bethel speaker's service talk. */
export const getNextStartToday = (now: Date): null | number => {
  const upcoming = [getMeetingStartToday(now), getServiceTalkStartOn(now)]
    .map((start) => start?.getTime())
    .filter((start) => start !== undefined)
    .filter((start) => start > now.getTime());
  return upcoming.length ? Math.min(...upcoming) : null;
};

/** For the media window: what the main window last sent. */
export const usePreMeetingState = () =>
  useBroadcastChannel<PreMeetingState | undefined, PreMeetingState>({
    name: PRE_MEETING_CHANNEL,
  }).data;

/** For the main layout: tells the media window about the next meeting. */
export const usePreMeetingPublisher = () => {
  const currentState = useCurrentStateStore();
  const { post } = useBroadcastChannel<PreMeetingState, PreMeetingState>({
    name: PRE_MEETING_CHANNEL,
  });
  // Only for the day, or the first meeting of the day, to be over.
  const now = useCorrectNow(10_000);

  const state = computed((): PreMeetingState => {
    const settings = currentState.currentSettings;
    const enabled =
      !!settings?.enableMediaDisplayButton && !!settings.enablePreMeetingClock;
    return {
      lang: settings?.lang,
      minutes: settings?.preMeetingClockMinutes ?? 5,
      showNotices: !!settings?.enablePreMeetingClockAnnouncement,
      startsAt: enabled ? getNextStartToday(now.value) : null,
    };
  });

  const publish = () => post({ ...state.value });

  watch(() => JSON.stringify(state.value), publish);

  return { publish };
};
