<template>
  <Transition name="notice-fade">
    <div
      v-if="notice"
      class="notice"
      :style="[fontStyle, { height: `${noticeHeight}px` }]"
    >
      <span :style="{ fontSize: `${noticeFontSize}vw` }">{{ notice }}</span>
    </div>
  </Transition>
  <div
    v-if="view && clockUnit"
    class="clock-area"
    :style="{ fontSize: `${clockUnit}px`, top: `${yeartextBottom}px` }"
  >
    <div class="clock">
      {{ time.digits }}<span class="period">{{ time.period }}</span>
    </div>
    <div class="countdown">
      <svg viewBox="0 0 120 120">
        <circle class="track" cx="60" cy="60" r="54" />
        <circle
          class="progress"
          cx="60"
          cy="60"
          pathLength="1"
          r="54"
          :style="{ strokeDashoffset: view.elapsed }"
        />
      </svg>
      <span class="time-left">{{ timeLeft }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useElementBounding, useWindowSize } from '@vueuse/core';
import { useCorrectNow } from 'src/composables/useCorrectNow';
import { computed, type CSSProperties, onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';

import { getNoticeFontSize } from './notice-size';
import { getPreMeetingView, type PreMeetingState } from './pre-meeting';
import { getLocaleOfLanguage } from './talk-title';

// On the media window before the meeting: the time of day and a countdown
// under the yeartext, and notices above it in the last minute. The yeartext
// itself never moves: they take the room it leaves.
const props = defineProps<{
  fontStyle?: CSSProperties;
  state?: PreMeetingState;
}>();

const { t } = useI18n();

// More often than each second, so that none of them is skipped.
const now = useCorrectNow(250);

const view = computed(() => getPreMeetingView(props.state, now.value));

const pad = (value: number) => String(value).padStart(2, '0');

const time = computed(() => {
  const hours = now.value.getHours();
  const clock = [
    hours % 12 || 12,
    now.value.getMinutes(),
    now.value.getSeconds(),
  ]; // NOSONAR: 0 o'clock is 12
  return {
    digits: clock.map((part) => pad(part)).join(':'),
    period: hours < 12 ? 'AM' : 'PM',
  };
});

const timeLeft = computed(() => {
  const secondsLeft = view.value?.secondsLeft ?? 0;
  return `${pad(Math.floor(secondsLeft / 60))}:${pad(secondsLeft % 60)}`;
});

// In the language of the meeting, not the one M³ itself is shown in.
const notice = computed(() => {
  const key = view.value?.noticeKey;
  if (!key) return '';
  const locale = getLocaleOfLanguage(props.state?.lang);
  return locale ? t(key, {}, { locale }) : t(key);
});

const { height: windowHeight, width: windowWidth } = useWindowSize();
const yeartext = ref<HTMLElement | null>(null);
const { bottom: yeartextBottom, top: yeartextTop } =
  useElementBounding(yeartext);

onMounted(() => {
  yeartext.value = document.querySelector<HTMLElement>('#yeartext');
});

// The clock is laid out in em, one em being 1vw at its full size: this many
// high, with room around it.
const CLOCK_AREA_HEIGHT = 21;
// Smaller than this part of its full size, it can't be read from afar.
const MIN_CLOCK_SCALE = 0.4;

const clockUnit = computed(() => {
  const fullSize = windowWidth.value / 100;
  const room = windowHeight.value - yeartextBottom.value;
  const unit = Math.min(fullSize, room / CLOCK_AREA_HEIGHT);
  return unit < fullSize * MIN_CLOCK_SCALE ? 0 : unit;
});

const NOTICE_MAX_HEIGHT = 0.28;
const NOTICE_MIN_HEIGHT = 0.15;
const NOTICE_WIDTH_VW = 84;

const noticeHeight = computed(() =>
  Math.max(
    windowHeight.value * NOTICE_MIN_HEIGHT,
    Math.min(windowHeight.value * NOTICE_MAX_HEIGHT, yeartextTop.value),
  ),
);
const noticeFontSize = computed(() =>
  getNoticeFontSize(
    notice.value,
    NOTICE_WIDTH_VW,
    (noticeHeight.value / Math.max(1, windowWidth.value)) * 100 * 0.9,
  ),
);
</script>

<style lang="scss" scoped>
.clock-area {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: rgba(255, 255, 255, 0.9);
  font-family: 'Noto Sans Variable', sans-serif;
  font-variant-numeric: tabular-nums;
  animation: clock-fade-in 0.8s ease;
}

.clock {
  font-size: 6.5em;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
}

.period {
  margin-left: 0.3em;
  font-size: 0.5em;
  vertical-align: middle;
}

.countdown {
  position: relative;
  width: 10em;
  height: 10em;
  margin-top: 1em;

  svg {
    display: block;
    width: 100%;
    height: 100%;
    transform: rotate(-90deg);
  }

  circle {
    fill: none;
    stroke-width: 4;
  }
}

.track {
  stroke: rgba(255, 255, 255, 0.15);
}

.progress {
  stroke: rgba(255, 255, 255, 0.7);
  stroke-dasharray: 1;
  stroke-linecap: round;
  transition: stroke-dashoffset 1s linear;
}

.time-left {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;

  // Its em is its own font size, not the area's.
  font-size: 2.2em;
}

.notice {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(
    180deg,
    rgba(5, 15, 55, 0.97) 0%,
    rgba(18, 38, 100, 0.93) 100%
  );
  border-bottom: 1px solid rgba(120, 160, 255, 0.25);

  span {
    max-width: 84vw;
    color: rgba(255, 255, 255, 0.95);
    font-weight: 500;
    line-height: 1.5;
    overflow-wrap: break-word;
    text-align: center;
    text-shadow: 0 1px 12px rgba(80, 120, 255, 0.35);
    white-space: pre-wrap;
    word-break: keep-all;
  }
}

.notice-fade-enter-active,
.notice-fade-leave-active {
  transition: opacity 0.6s ease-in-out;
}

.notice-fade-enter-from,
.notice-fade-leave-to {
  opacity: 0;
}

@keyframes clock-fade-in {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}
</style>
