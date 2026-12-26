import type { RunnableFfmpegCommand } from 'src-electron/main/ffmpeg';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { extractSubtitles } from '../subtitles';

const { command, ffmpeg, runFfmpegCommand } = vi.hoisted(() => {
  const chain = { outputOptions: vi.fn() };
  chain.outputOptions.mockReturnValue(chain);
  return {
    command: chain,
    ffmpeg: Object.assign(
      vi.fn(() => chain),
      { setFfmpegPath: vi.fn() },
    ),
    runFfmpegCommand:
      vi.fn<
        (command: RunnableFfmpegCommand, output: string) => Promise<void>
      >(),
  };
});
vi.mock('fluent-ffmpeg', () => ({ default: ffmpeg }));
vi.mock('src-electron/main/ffmpeg', () => ({
  assertValidFfmpegPath: async (path: string) => {
    if (!path.includes('ffmpeg')) throw new Error('Not FFmpeg');
  },
  runFfmpegCommand,
}));
vi.mock('electron', () => ({
  app: { getPath: vi.fn(() => '/user-data') },
}));
vi.mock('src-electron/main/fs', () => ({
  getAppDataPath: vi.fn(async () => '/app-data'),
}));

const TEMP = '/app-data/Temp';

beforeEach(() => {
  vi.clearAllMocks();
  runFfmpegCommand.mockResolvedValue();
});

describe('extractSubtitles', () => {
  it('writes the first subtitle track to a file of its own in the Temp folder', async () => {
    const first = await extractSubtitles('/a/talk.mp4', '/bin/ffmpeg', TEMP);
    const second = await extractSubtitles('/a/talk.mp4', '/bin/ffmpeg', TEMP);

    expect(first).toMatch(/^\/app-data\/Temp\/subtitles-[\da-f-]{36}\.vtt$/);
    expect(second).not.toBe(first);
    expect(ffmpeg).toHaveBeenCalledWith('/a/talk.mp4');
    expect(command.outputOptions.mock.calls.slice(0, 2)).toEqual([
      ['-map', '0:s:0'],
      ['-c:s', 'webvtt'],
    ]);
    expect(runFfmpegCommand).toHaveBeenCalledWith(command, first);
  });

  it('answers with nothing for a video without subtitles', async () => {
    runFfmpegCommand.mockRejectedValue(
      new Error('ffmpeg exited with code 234: matches no streams'),
    );
    expect(await extractSubtitles('/a/talk.mp4', '/bin/ffmpeg', TEMP)).toBe('');
  });

  it.each([
    ['a relative video', 'talk.mp4', '/bin/ffmpeg', TEMP],
    ['another folder', '/a/talk.mp4', '/bin/ffmpeg', '/a'],
    ['a relative folder', '/a/talk.mp4', '/bin/ffmpeg', 'Temp'],
    ['another program', '/a/talk.mp4', '/bin/sh', TEMP],
  ])('refuses %s', async (_what, video, program, folder) => {
    await expect(extractSubtitles(video, program, folder)).rejects.toThrow();
    expect(ffmpeg).not.toHaveBeenCalled();
  });
});
