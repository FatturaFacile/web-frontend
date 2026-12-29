import { describe, expect, it } from 'vitest';
import { fontStyle, groupTextRuns, sampleColors, TextFragment } from './text-runs';

const fragment = (
  text: string,
  x: number,
  baseline: number,
  over: Partial<TextFragment> = {},
): TextFragment => ({
  text,
  transform: [10, 0, 0, -10, x, baseline],
  width: text.length * 5,
  fontName: 'Helvetica',
  cssFamily: 'sans-serif',
  ascent: 0.8,
  descent: -0.2,
  vertical: false,
  ...over,
});

describe('text runs', () => {
  it('joins the pieces of a line and adds the missing space', () => {
    const [run, ...rest] = groupTextRuns(0, [
      fragment('world', 128, 100),
      fragment('Hello', 100, 100.5),
    ]);

    expect(rest).toEqual([]);
    expect(run).toMatchObject({ id: '0:0', page: 0, text: 'Hello world', left: 100, size: 10 });
    expect(run.x).toBeCloseTo(99.4);
    expect(run.width).toBeCloseTo(153 - 100 + 1.2);
  });

  it('keeps distant columns, other fonts and other lines apart', () => {
    const runs = groupTextRuns(1, [
      fragment('Name', 10, 100),
      fragment('Total', 300, 100),
      fragment('Bold', 326, 100, { fontName: 'Helvetica-Bold' }),
      fragment('Next', 10, 130),
    ]);

    expect(runs.map((run) => run.text)).toEqual(['Name', 'Total', 'Bold', 'Next']);
    expect(runs[2].bold).toBe(true);
    expect(runs.map((run) => run.id)).toEqual(['1:0', '1:1', '1:2', '1:3']);
  });

  it('skips blank, rotated, tiny, empty and vertical text', () => {
    expect(
      groupTextRuns(0, [
        fragment(' ', 0, 10),
        fragment('turned', 0, 20, { transform: [0, 10, 10, 0, 0, 20] }),
        fragment('tiny', 0, 30, { transform: [1, 0, 0, -1, 0, 30] }),
        fragment('none', 0, 40, { width: 0 }),
        fragment('down', 0, 50, { vertical: true }),
      ]),
    ).toEqual([]);
  });

  it('falls back to usual font metrics', () => {
    const [run] = groupTextRuns(0, [fragment('a', 0, 100, { ascent: NaN, descent: NaN })]);

    expect(run.y).toBeCloseTo(100 - 8.9);
    expect(run.height).toBeCloseTo(11.5);
  });

  it.each([
    ['CourierNew', 'sans-serif', 'mono'],
    ['Arial', 'monospace', 'mono'],
    ['TimesNewRoman', 'sans-serif', 'serif'],
    ['Arial', 'serif', 'serif'],
    ['OpenSans', 'sans-serif', 'sans'],
  ])('reads the family of %s', (name, css, family) => {
    expect(fontStyle(name, css).family).toBe(family);
  });

  it('reads bold and italic from the name', () => {
    expect(fontStyle('Arial-BoldItalic', '')).toMatchObject({ bold: true, italic: true });
    expect(fontStyle('Arial', '')).toMatchObject({ bold: false, italic: false });
  });

  it('takes the background from the ring and the ink from the inside', () => {
    const width = 8;
    const data = new Uint8ClampedArray(width * width * 4).fill(255);
    data.set([200, 0, 0, 255], (3 * width + 3) * 4);
    data.set([180, 180, 180, 255], (4 * width + 4) * 4);

    expect(
      sampleColors({ data, width, height: width }, { x: 2, y: 2, width: 4, height: 4 }),
    ).toEqual({ background: '#ffffff', color: '#c80000' });
  });

  it('assumes black on white when there is nothing to look at', () => {
    expect(
      sampleColors(
        { data: new Uint8ClampedArray(0), width: 0, height: 0 },
        { x: 0, y: 0, width: 1, height: 1 },
      ),
    ).toEqual({ background: '#ffffff', color: '#000000' });
  });
});
