import type { DateInfo, MediaSectionIdentifier } from 'src/types';

import { useBroadcastChannel } from '@vueuse/core';
import { locales } from 'src/constants/locales';
import { toggleMediaWindowVisibility } from 'src/helpers/mediaPlayback';
import { triggerMediaWindowAutoHide } from 'src/helpers/mediaWindowAutoHide';
import { stopZoomSharingAfterMedia } from 'src/helpers/zoom';
import { formatDate } from 'src/utils/date';
import { useCurrentStateStore } from 'stores/current-state';
import { nextTick, onScopeDispose, ref, type Ref, watch } from 'vue';

import { isTitleCardVisible } from './section-config';
import { shownTalkTitle } from './shown-talk-title';

export interface TalkTitleText {
  /** What kind of talk it is, above the title. */
  heading?: string;
  speaker?: string;
  title: string;
}

/** Sends the media window the title it shows instead of the yeartext. */
export const TALK_TITLE_CHANNEL = 'fork-talk-title';

/** How long the yeartext and a title take to fade out, then in. */
export const TITLE_FADE_MS = 400;

/** The vue-i18n locale of a JW language code, if M³ is translated into it. */
export const getLocaleOfLanguage = (langCode: string | undefined) =>
  langCode
    ? locales.find(({ langcode }) => langcode === langCode)?.value
    : undefined;

const escapeHtml = (text: string) =>
  text
    .trim()
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('\n', '<br>');

export const buildTalkTitleHtml = ({
  heading,
  speaker,
  title,
}: TalkTitleText) => {
  const lines = [`<p class="fork-talk-title">${escapeHtml(title)}</p>`];
  if (heading?.trim()) {
    lines.unshift(`<p class="fork-talk-heading">${escapeHtml(heading)}</p>`);
  }
  if (speaker?.trim()) {
    lines.push(`<p class="fork-talk-speaker">${escapeHtml(speaker)}</p>`);
  }
  return lines.join('');
};

// --- Main window -------------------------------------------------------------

/** Tells the title card of one section of one day from all others. */
export const getTalkTitleKey = (
  congregation: string,
  date: string,
  sectionId: MediaSectionIdentifier,
) => [congregation, date, sectionId].join('|');

export const isTalkTitleShown = (key: string) =>
  shownTalkTitle.value?.key === key;

export const showTalkTitle = (key: string, text: TalkTitleText) => {
  if (!text.title.trim()) return;
  const currentState = useCurrentStateStore();

  if (!shownTalkTitle.value && !currentState.mediaPlaying.url) {
    triggerMediaWindowAutoHide(true);
  }
  // A picture covers the title: take it off.
  const coveredByPicture = !!currentState.mediaPlaying.url;
  if (coveredByPicture) {
    currentState.mediaPlaying = {
      action: '',
      currentPosition: 0,
      currentPositionUpdatedAt: 0,
      duration: 0,
      pan: { x: 0, y: 0 },
      playbackConfirmedToken: 0,
      playbackRate: 1,
      playToken: 0,
      seekTo: 0,
      shouldLoop: false,
      slideshowAudioUrl: '',
      subtitlesUrl: '',
      uniqueId: '',
      url: '',
      zoom: 1,
    };
    stopZoomSharingAfterMedia();
  }
  shownTalkTitle.value = { html: buildTalkTitleHtml(text), key };
  toggleMediaWindowVisibility(true);
  if (coveredByPicture) {
    // In a sign language, the media calendar hides the media window as soon
    // as the picture is gone (see its watcher of mediaPlaying.action).
    void nextTick(() => {
      if (isTalkTitleShown(key)) toggleMediaWindowVisibility(true);
    });
  }
};

/** Puts the yeartext back, if the title with this key is the one shown. */
export const hideTalkTitle = (key: string) => {
  if (!isTalkTitleShown(key)) return;
  shownTalkTitle.value = null;
  triggerMediaWindowAutoHide(false);
};

/** For the main layout: keeps the media window's title up to date. */
export const useTalkTitlePublisher = (days: Readonly<Ref<DateInfo[]>>) => {
  const currentState = useCurrentStateStore();
  const { post } = useBroadcastChannel<null | string, null | string>({
    name: TALK_TITLE_CHANNEL,
  });
  let clearTimer: ReturnType<typeof setTimeout> | undefined;

  const publish = () => {
    clearTimeout(clearTimer);
    post(shownTalkTitle.value?.html ?? null);
  };

  watch(shownTalkTitle, (shown) => {
    clearTimeout(clearTimer);
    if (shown || !currentState.mediaPlaying.url) {
      publish();
      return;
    }
    // Media took the title's place: put the yeartext back once the media
    // covers it, not in full view.
    clearTimer = setTimeout(publish, TITLE_FADE_MS);
  });

  watch(
    () => currentState.mediaPlaying.url,
    (url) => {
      if (url) shownTalkTitle.value = null;
    },
  );

  // Without its card there'd be nothing to take the title off with: its
  // section was deleted, title cards were turned off, or it's of another
  // profile.
  const isCardOfShownTitle = (
    day: DateInfo,
    { config }: DateInfo['mediaSections'][number],
  ) =>
    isTitleCardVisible(config, currentState.currentSettings) &&
    isTalkTitleShown(
      getTalkTitleKey(
        currentState.currentCongregation,
        formatDate(day.date, 'YYYY/MM/DD'),
        config.uniqueId,
      ),
    );
  watch(
    () =>
      !!shownTalkTitle.value &&
      !days.value.some((day) =>
        day.mediaSections?.some((section) => isCardOfShownTitle(day, section)),
      ),
    (lostItsCard) => {
      if (lostItsCard && shownTalkTitle.value) {
        hideTalkTitle(shownTalkTitle.value.key);
      }
    },
  );

  onScopeDispose(() => clearTimeout(clearTimer));

  return { publish };
};

// --- Media window ------------------------------------------------------------

/**
 * For the media window: the text of its base layer, which is the yeartext
 * unless a talk title is shown. Going to or from a title fades out, then in.
 */
export const useTalkTitleLayer = (
  yeartext: Readonly<Ref<null | string | undefined>>,
) => {
  const { data: talkTitle } = useBroadcastChannel<null | string, null | string>(
    { name: TALK_TITLE_CHANNEL },
  );

  const shownTitle = ref<null | string>(null);
  const isFading = ref(false);
  let swapTimer: ReturnType<typeof setTimeout> | undefined;

  watch(talkTitle, (newTitle) => {
    const next = newTitle ?? null;
    clearTimeout(swapTimer);
    if (next === shownTitle.value) {
      isFading.value = false;
      return;
    }
    isFading.value = true;
    swapTimer = setTimeout(() => {
      shownTitle.value = next;
      isFading.value = false;
    }, TITLE_FADE_MS);
  });

  onScopeDispose(() => clearTimeout(swapTimer));

  return {
    /** The HTML to show. */
    getBaseText: () => shownTitle.value ?? yeartext.value,
    isFading,
  };
};
