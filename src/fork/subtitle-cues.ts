/**
 * Where JW places its own subtitles: nearly every cue of a published `.vtt`
 * has these settings, which keep it clear of the bottom edge.
 */
export const JW_CUE_SETTINGS = 'line:90% position:50% align:center';

/** A WebVTT cue's timing line, with any settings after it. */
const CUE_TIMING =
  /^((?:\d{2,}:)?\d{2}:\d{2}\.\d{3})\s*-->\s*((?:\d{2,}:)?\d{2}:\d{2}\.\d{3})(.*)$/;

/**
 * Places the cues that don't say where they go like JW's own. Without it,
 * subtitles taken out of a video or converted from SubRip sit lower on the
 * screen than the published ones shown for the rest of the meeting's media.
 * Cues with settings of their own keep them.
 * @param vtt The WebVTT text.
 */
export const placeCues = (vtt: string) =>
  vtt
    .split('\n')
    .map((line) => {
      const [, start, end, settings] = CUE_TIMING.exec(line.trimEnd()) ?? [];
      if (!start || !end || settings?.trim()) return line;
      return `${start} --> ${end} ${JW_CUE_SETTINGS}`;
    })
    .join('\n');

/**
 * Converts SubRip (`.srt`) text to WebVTT, the only format a `<track>` takes.
 * They differ in the header and in the timestamps' decimal separator.
 */
export const srtToVtt = (srt: string) => {
  const cues = srt
    .replace(/^\uFEFF/, '')
    .replaceAll('\r\n', '\n')
    .replaceAll(
      /(\d{2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{2}:\d{2}:\d{2}),(\d{3})/g,
      '$1.$2 --> $3.$4',
    );
  return `WEBVTT\n\n${placeCues(cues).trim()}\n`;
};
