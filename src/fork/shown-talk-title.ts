import { shallowRef } from 'vue';

/**
 * The title the main window has put on the media window. Not in its card: a
 * section's list, card included, is created anew each time its number of media
 * items changes, and when another day is shown, while the title stays.
 *
 * In a file of its own, since upstream's mediaWindowAutoHide.ts needs it too.
 */
export const shownTalkTitle = shallowRef<null | { html: string; key: string }>(
  null,
);
