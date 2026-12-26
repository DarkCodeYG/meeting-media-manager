<template>
  <q-item
    v-if="onlySection"
    v-close-popup
    clickable
    @click="addCard(onlySection)"
  >
    <q-item-section avatar>
      <q-icon color="primary" name="mmm-lectern" />
    </q-item-section>
    <q-item-section>
      <q-item-label>{{ t('announcement-title') }}</q-item-label>
      <q-item-label caption>{{ t('announcement-title-explain') }}</q-item-label>
    </q-item-section>
  </q-item>
  <q-item v-else-if="sections.length" clickable>
    <q-item-section avatar>
      <q-icon color="primary" name="mmm-lectern" />
    </q-item-section>
    <q-item-section>
      <q-item-label>{{ t('announcement-title') }}</q-item-label>
      <q-item-label caption>{{ t('announcement-title-explain') }}</q-item-label>
    </q-item-section>
    <q-item-section side>
      <q-icon name="mmm-right" size="xs" />
    </q-item-section>
    <q-menu anchor="top end" self="top start">
      <q-list role="menu">
        <q-item
          v-for="section in sections"
          :key="section.config.uniqueId"
          v-close-popup="-1"
          clickable
          @click="addCard(section)"
        >
          <q-item-section>
            <q-item-label>{{
              getMediaSectionLabel(section.config)
            }}</q-item-label>
          </q-item-section>
        </q-item>
      </q-list>
    </q-menu>
  </q-item>
</template>

<script setup lang="ts">
import type { MediaSectionWithConfig } from 'src/types';

import { storeToRefs } from 'pinia';
import {
  getDisplayedMediaSections,
  getMediaSectionLabel,
} from 'src/helpers/media-sections';
import { useCurrentStateStore } from 'stores/current-state';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { isTitleCardVisible, showTitleCard } from './section-config';

// Adds a title card (TalkTitleCard) to a section that shows none, from the
// "Add media" menu.
const { t } = useI18n();
const { currentSettings, selectedDateObject, selectedDayMeetingType } =
  storeToRefs(useCurrentStateStore());

const sections = computed(() =>
  currentSettings.value?.enableMediaDisplayButton
    ? getDisplayedMediaSections(
        selectedDateObject.value,
        selectedDayMeetingType.value,
      ).filter(
        ({ config }) => !isTitleCardVisible(config, currentSettings.value),
      )
    : [],
);
const onlySection = computed(() =>
  sections.value.length === 1 ? sections.value[0] : undefined,
);

const addCard = (section: MediaSectionWithConfig) =>
  showTitleCard(section.config, currentSettings.value);
</script>
