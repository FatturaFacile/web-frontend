import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cropSignature, inkBounds, readImage, renderLine } from './editor-images';

const logo = vi.hoisted(() => ({ readLogo: vi.fn() }));
vi.mock('../read-logo', () => logo);

/** An image of which only the pixel at (10, 8) is inked. */
function pixels(width: number, height: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  data[(8 * width + 10) * 4 + 3] = 255;
  return data;
}

describe('editor images', () => {
  const context = {
    font: '',
    fillStyle: '',
    fillText: vi.fn(),
    measureText: vi.fn(() => ({ width: 200 })),
    drawImage: vi.fn(),
    getImageData: vi.fn(),
  };

  beforeEach(() => {
    vi.stubGlobal(
      'Image',
      class {
        src = '';
        naturalWidth = 40;
        naturalHeight = 30;
        decode = () => Promise.resolve();
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,AA');
    context.getImageData.mockReturnValue({ data: pixels(40, 30) });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('finds the box around the ink', () => {
    expect(inkBounds(pixels(40, 30), 40, 30)).toEqual({ x: 4, y: 2, width: 13, height: 13 });
    expect(inkBounds(new Uint8ClampedArray(16), 2, 2)).toBeNull();
  });

  it('cuts a signature to its ink', async () => {
    expect(await cropSignature('data:x')).toEqual({
      src: 'data:image/png;base64,AA',
      width: 13,
      height: 13,
    });
  });

  it('refuses an empty drawing or a browser without canvas', async () => {
    context.getImageData.mockReturnValue({ data: new Uint8ClampedArray(40 * 30 * 4) });
    expect(await cropSignature('data:x')).toBeNull();

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(await cropSignature('data:x')).toBeNull();
  });

  it('reads a picture with its size, keeping JPEG as JPEG', async () => {
    logo.readLogo.mockResolvedValue('data:image/jpeg;base64,AA');
    const file = new File(['x'], 'a.jpg', { type: 'image/jpeg' });

    expect(await readImage(file)).toEqual({
      src: 'data:image/jpeg;base64,AA',
      width: 40,
      height: 30,
    });
    expect(logo.readLogo).toHaveBeenCalledWith(file, 2400, 2400, 'image/jpeg');
  });

  it('turns other pictures into PNG and reports unreadable ones', async () => {
    logo.readLogo.mockResolvedValue(null);
    const file = new File(['x'], 'a.webp', { type: 'image/webp' });

    expect(await readImage(file)).toBeNull();
    expect(logo.readLogo).toHaveBeenCalledWith(file, 2400, 2400, 'image/png');
  });

  it('draws a line of text as a picture', () => {
    const picture = renderLine('Łukasz', {
      size: 10,
      color: '#112233',
      family: 'serif',
      bold: true,
      italic: true,
    });

    expect(picture).toEqual({
      png: 'data:image/png;base64,AA',
      width: 50,
      height: 12.5,
      baseline: 9.7,
    });
    expect(context.font).toBe("italic bold 40px 'Times New Roman', Times, serif");
    expect(context.fillText).toHaveBeenCalledWith('Łukasz', 0, 38.8);
  });
});
