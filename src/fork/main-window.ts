import { useBroadcastChannel } from '@vueuse/core';
import { useCurrentStateStore } from 'stores/current-state';
import { useJwStore } from 'stores/jw';
import { computed, onMounted, watch } from 'vue';

import { useLocalSubtitles } from './local-subtitles';
import { usePreMeetingPublisher } from './pre-meeting';
import { hasServiceTalkChanges, syncServiceTalkSections } from './service-talk';
import { useTalkTitlePublisher } from './talk-title';

/** Everything the fork runs in the main window: called by MainLayout. */
export const useForkMainWindow = () => {
  const currentState = useCurrentStateStore();
  const jwStore = useJwStore();

  // The media window asks for everything it shows when it's (re)loaded.
  const { data: mediaWindowRequest } = useBroadcastChannel<string, string>({
    name: 'get-current-media-window-variables',
  });

  const days = computed(
    () => jwStore.lookupPeriod?.[currentState.currentCongregation] ?? [],
  );

  useLocalSubtitles(days);
  const talkTitle = useTalkTitlePublisher(days);
  const preMeeting = usePreMeetingPublisher();

  const publish = () => {
    talkTitle.publish();
    preMeeting.publish();
  };
  watch(mediaWindowRequest, publish);
  // For a media window that was there first: the channels are open now.
  onMounted(publish);

  watch(
    () => hasServiceTalkChanges(days.value),
    (hasChanges) => {
      if (hasChanges) syncServiceTalkSections(days.value);
    },
    { immediate: true },
  );
};
