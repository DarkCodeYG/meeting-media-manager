import { describe, expect, it } from 'vitest';

import { JW_CUE_SETTINGS, placeCues, srtToVtt } from '../subtitle-cues';

describe('placeCues', () => {
  it.each([
    ['00:01.480 --> 00:03.065', '00:01.480 --> 00:03.065'],
    ['01:00:01.480 --> 01:00:03.065', '01:00:01.480 --> 01:00:03.065'],
    ['00:01.480   -->   00:03.065', '00:01.480 --> 00:03.065'],
  ])("places '%s' like JW's own cues", (line, timing) => {
    expect(placeCues(line)).toBe(`${timing} ${JW_CUE_SETTINGS}`);
  });

  it.each([
    `00:00:01.105 --> 00:00:02.231 ${JW_CUE_SETTINGS}`,
    '00:00:01.105 --> 00:00:02.231 line:10% position:50% align:center',
    '00:00:01.105 --> 00:00:02.231 line:90%,end position:50%,center',
  ])("leaves '%s' where it is", (line) => {
    expect(placeCues(line)).toBe(line);
  });

  it('only changes the timing lines', () => {
    const vtt = [
      'WEBVTT',
      '',
      'cue-1',
      '00:01.000 --> 00:02.000',
      '첫째 줄',
      '第二行',
      '',
      '00:03.000 --> 00:04.000',
      'Last',
    ];
    expect(placeCues(vtt.join('\n')).split('\n')).toEqual(
      vtt.map((line) =>
        line.includes('-->') ? `${line} ${JW_CUE_SETTINGS}` : line,
      ),
    );
  });
});

describe('srtToVtt', () => {
  it('converts every cue, from a file made on Windows too', () => {
    const srt = [
      '\uFEFF1',
      '00:00:01,000 --> 00:00:02,500',
      '안녕하세요, 1,000명',
      '',
      '2',
      '00:00:03,000  -->  00:00:04,250',
      'Second',
      '',
    ].join('\r\n');

    expect(srtToVtt(srt)).toBe(
      [
        'WEBVTT',
        '',
        '1',
        `00:00:01.000 --> 00:00:02.500 ${JW_CUE_SETTINGS}`,
        '안녕하세요, 1,000명',
        '',
        '2',
        `00:00:03.000 --> 00:00:04.250 ${JW_CUE_SETTINGS}`,
        'Second',
        '',
      ].join('\n'),
    );
  });
});
