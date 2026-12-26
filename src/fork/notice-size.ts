const LINE_HEIGHT = 1.5;
const MAX_FONT_VW = 4.5;
const MIN_FONT_VW = 2;
const STEP_VW = 0.1;

// Chinese, Japanese and Korean characters take a full em, others about half.
const getTextWidthEm = (line: string) =>
  [...line].reduce(
    (width, char) => width + ((char.codePointAt(0) ?? 0) >= 0x11_00 ? 1 : 0.55),
    0,
  );

/**
 * The largest font size (in vw) at which a notice fits its banner, whose size
 * is in vw too: the same notice is far longer in some languages.
 */
export const getNoticeFontSize = (
  text: string,
  widthVw: number,
  heightVw: number,
) => {
  const lineWidths = text.split('\n').map((line) => getTextWidthEm(line));
  for (let size = MAX_FONT_VW; size > MIN_FONT_VW; size -= STEP_VW) {
    const lines = lineWidths.reduce(
      (total, width) =>
        total + Math.max(1, Math.ceil((width * size) / widthVw)),
      0,
    );
    if (lines * LINE_HEIGHT * size <= heightVw) return size;
  }
  return MIN_FONT_VW;
};
