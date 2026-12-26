import type { Ref } from 'vue';

import { usePreMeetingState } from './pre-meeting';
import { useTalkTitleLayer } from './talk-title';

/**
 * Everything the fork receives in the media window: called by MediaPlayerPage
 * itself, since a channel only gets what's sent while it's open. The base
 * layer comes later (its fonts are loaded first) and goes at times, so what
 * the main window sends once would be missed there.
 */
export const useForkMediaWindow = (
  yeartext: Readonly<Ref<null | string | undefined>>,
) => ({
  ...useTalkTitleLayer(yeartext),
  preMeetingState: usePreMeetingState(),
});
