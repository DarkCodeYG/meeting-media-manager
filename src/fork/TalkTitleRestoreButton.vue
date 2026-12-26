<template>
  <q-btn
    v-if="hidden"
    :aria-label="t('show-talk-title-card')"
    class="btn-tonal"
    color="primary"
    flat
    icon="mmm-eye"
    round
    size="sm"
    @click.stop="showTitleCard(config, currentSettings)"
  >
    <q-tooltip :delay="500">{{ t('show-talk-title-card') }}</q-tooltip>
  </q-btn>
</template>

<script setup lang="ts">
import type { MediaSection } from 'src/types';

import { storeToRefs } from 'pinia';
import { useCurrentStateStore } from 'stores/current-state';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { isTitleCardHidden, showTitleCard } from './section-config';

// Brings back the title card the user hid from this section (TalkTitleCard).
const props = defineProps<{ config: MediaSection }>();

const { t } = useI18n();
const { currentSettings } = storeToRefs(useCurrentStateStore());

const hidden = computed(() =>
  isTitleCardHidden(props.config, currentSettings.value),
);
</script>
