import { afterEach, describe, expect, it, vi } from 'vitest';
import { readLogo } from './read-logo';

describe('readLogo', () => {
  const context = { fillStyle: '', fillRect: vi.fn(), drawImage: vi.fn() };

  const stub = (width: number, height: number, withContext = true) => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.resolve({ width, height, close })),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      (withContext ? context : null) as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (
      this: HTMLCanvasElement,
      type?: string,
    ) {
      return `data:${type};${this.width}x${this.height}`;
    });
    return close;
  };

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    context.fillRect.mockClear();
  });

  it('shrinks a large picture into the box and paints a JPEG on white', async () => {
    const close = stub(1200, 300);

    await expect(readLogo(new Blob(), 600, 300, 'image/jpeg')).resolves.toBe(
      'data:image/jpeg;600x150',
    );
    expect(context.fillRect).toHaveBeenCalledWith(0, 0, 600, 150);
    expect(close).toHaveBeenCalled();
  });

  it('keeps a small picture and its transparency', async () => {
    stub(100, 50);

    await expect(readLogo(new Blob(), 256, 256, 'image/png')).resolves.toBe(
      'data:image/png;100x50',
    );
    expect(context.fillRect).not.toHaveBeenCalled();
  });

  it('gives nothing without a canvas or for a file that is no picture', async () => {
    stub(10, 10, false);
    await expect(readLogo(new Blob(), 256, 256, 'image/png')).resolves.toBeNull();

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(() => Promise.reject(new Error('not a picture'))),
    );
    await expect(readLogo(new Blob(), 256, 256, 'image/png')).resolves.toBeNull();
  });
});
