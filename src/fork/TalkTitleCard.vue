<template>
  <q-item v-if="visible" class="items-center">
    <q-item-section>
      <q-input
        v-model="title"
        autogrow
        clearable
        debounce="300"
        dense
        :label="t(titleLabel)"
        outlined
        type="textarea"
      />
      <q-input
        v-model="speaker"
        autogrow
        class="q-mt-sm"
        clearable
        debounce="300"
        dense
        :label="t('talk-speaker-placeholder')"
        outlined
        type="textarea"
      />
    </q-item-section>
    <q-item-section side>
      <div class="row items-center no-wrap q-gutter-xs">
        <q-btn
          :aria-label="t('more-options')"
          color="accent-400"
          flat
          icon="mmm-dots"
          round
          size="sm"
        >
          <q-menu>
            <q-list role="menu">
              <q-item
                v-if="config.showAnnouncementTitle"
                v-close-popup
                clickable
                @click="removeCard"
              >
                <q-item-section avatar>
                  <q-icon color="negative" name="mmm-delete" />
                </q-item-section>
                <q-item-section>{{ t('delete') }}</q-item-section>
              </q-item>
              <q-item v-else v-close-popup clickable @click="hideCard">
                <q-item-section avatar>
                  <q-icon name="mmm-file-hidden" />
                </q-item-section>
                <q-item-section>{{ t('hide-talk-title-card') }}</q-item-section>
              </q-item>
            </q-list>
          </q-menu>
        </q-btn>
        <q-btn
          v-if="isShown"
          :aria-label="t('hide-talk-title')"
          color="negative"
          icon="mmm-stop"
          rounded
          @click="hideTalkTitle(titleKey)"
        >
          <q-tooltip :delay="1000">{{ t('hide-talk-title') }}</q-tooltip>
        </q-btn>
        <q-btn
          v-else
          :aria-label="t('show-talk-title')"
          :color="canShow ? 'primary' : 'grey'"
          :disable="!canShow"
          icon="mmm-play"
          push
          rounded
          @click="showTitle"
        >
          <q-tooltip :delay="1000">{{ t('show-talk-title') }}</q-tooltip>
        </q-btn>
      </div>
    </q-item-section>
  </q-item>
</template>

<script setup lang="ts">
import type { MediaSection } from 'src/types';

import { storeToRefs } from 'pinia';
import { isAudio, isVideo } from 'src/utils/media';
import { useCurrentStateStore } from 'stores/current-state';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import type { ForkMediaSectionConfig } from './types';

import {
  isTitleCardVisible,
  SERVICE_TALK_SECTION,
  updateTitleCard,
} from './section-config';
import {
  getLocaleOfLanguage,
  getTalkTitleKey,
  hideTalkTitle,
  isTalkTitleShown,
  showTalkTitle,
} from './talk-title';

// The title and speaker of a section's talk, with a button that shows them on
// the media window instead of the yeartext. `config` is the section's own
// config in the store, where they're saved.
const props = defineProps<{ config: MediaSection }>();

const { t } = useI18n();
const { currentCongregation, currentSettings, mediaPlaying, selectedDate } =
  storeToRefs(useCurrentStateStore());

const visible = computed(() =>
  isTitleCardVisible(props.config, currentSettings.value),
);

const titleKey = computed(() =>
  getTalkTitleKey(
    currentCongregation.value,
    selectedDate.value,
    props.config.uniqueId,
  ),
);
const isShown = computed(() => isTalkTitleShown(titleKey.value));

// Never left on the media window with a text that isn't the card's anymore.
const updateConfig = (changes: ForkMediaSectionConfig) => {
  hideTalkTitle(titleKey.value);
  updateTitleCard(props.config, changes);
};

const title = computed({
  get: () => props.config.publicTalkTitle ?? '',
  set: (value: null | string) =>
    updateConfig({ publicTalkTitle: value ?? undefined }),
});
const speaker = computed({
  get: () => props.config.publicTalkSpeaker ?? '',
  set: (value: null | string) =>
    updateConfig({ publicTalkSpeaker: value ?? undefined }),
});

const TITLE_LABELS: Partial<Record<string, string>> = {
  pt: 'public-talk-title',
  [SERVICE_TALK_SECTION]: 'service-talk-title',
};
const titleLabel = computed(
  () => TITLE_LABELS[props.config.uniqueId] ?? 'talk-title',
);

// A title doesn't interrupt a video or a recording, only a picture.
const canShow = computed(
  () =>
    !!title.value?.trim() &&
    !isVideo(mediaPlaying.value.url) &&
    !isAudio(mediaPlaying.value.url),
);

const HEADINGS: Partial<Record<string, string>> = {
  pt: 'public-talk',
  [SERVICE_TALK_SECTION]: 'service-talk',
};

// In the language of the meeting, not the one M³ itself is shown in.
const getHeading = () => {
  if (props.config.showAnnouncementTitle) return undefined;
  const heading = HEADINGS[props.config.uniqueId];
  if (!heading) return undefined;
  const locale = getLocaleOfLanguage(currentSettings.value?.lang);
  return locale ? t(heading, {}, { locale }) : t(heading);
};

const showTitle = () => {
  showTalkTitle(titleKey.value, {
    heading: getHeading(),
    speaker: speaker.value ?? undefined,
    title: title.value ?? '',
  });
};

const hideCard = () => updateConfig({ hideTalkTitleCard: true });

const removeCard = () =>
  updateConfig({
    publicTalkSpeaker: undefined,
    publicTalkTitle: undefined,
    showAnnouncementTitle: undefined,
  });
</script>
