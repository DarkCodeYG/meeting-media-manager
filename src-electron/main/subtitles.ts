import { randomUUID } from 'node:crypto';
import {
  assertAbsolutePath,
  assertAppTempFolder,
} from 'src-electron/main/conversion-paths';
import {
  assertValidFfmpegPath,
  runFfmpegCommand,
  type RunnableFfmpegCommand,
} from 'src-electron/main/ffmpeg';
import { join } from 'upath';

/**
 * Takes the first subtitle track out of a video, as WebVTT: Chromium doesn't
 * show the tracks inside a video file. The request is checked first, as for
 * the conversions (see conversion-paths.ts).
 * @param videoPath The video.
 * @param ffmpegPath The FFmpeg to use.
 * @param outputDir Where to write it: the app's Temp folder.
 * @returns The file, or '' if the video has no subtitles in text form, as is
 * the case for most.
 */
export const extractSubtitles = async (
  videoPath: string,
  ffmpegPath: string,
  outputDir: string,
): Promise<string> => {
  assertAbsolutePath('videoPath', videoPath);
  assertAbsolutePath('outputDir', outputDir);
  await assertAppTempFolder(outputDir);
  await assertValidFfmpegPath(ffmpegPath);

  const { default: ffmpeg } = await import('fluent-ffmpeg');
  ffmpeg.setFfmpegPath(ffmpegPath);
  const subtitlesPath = join(outputDir, `subtitles-${randomUUID()}.vtt`);
  const command = ffmpeg(videoPath)
    .outputOptions('-map', '0:s:0')
    .outputOptions('-c:s', 'webvtt');
  try {
    await runFfmpegCommand(
      command as unknown as RunnableFfmpegCommand,
      subtitlesPath,
    );
    return subtitlesPath;
  } catch {
    // No subtitle track, or one of pictures (a DVD's): nothing to show.
    return '';
  }
};
