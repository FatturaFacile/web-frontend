import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QrCodeComponent } from './qr-code.component';
import {
  buildQrSvg,
  buildQrSymbol,
  downloadQrPng,
  downloadQrSvg,
  qrLogoBox,
  renderQrPng,
} from './qr-code.util';

const TOO_LONG = 'x'.repeat(5000);

describe('QR helpers', () => {
  let click: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:qr');
    URL.revokeObjectURL = vi.fn();
    click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  });

  afterEach(() => vi.restoreAllMocks());

  it('encodes a text with a quiet zone of four modules', () => {
    const symbol = buildQrSymbol('hello');

    expect(symbol?.size).toBe(29);
    expect(symbol?.modules[0].every((dark) => !dark)).toBe(true);
    expect(symbol?.path.startsWith('M4 4h1v1h-1z')).toBe(true);
  });

  it('needs a larger symbol for a higher error correction', () => {
    const text = 'https://example.test/a-rather-long-address';

    expect(buildQrSymbol(text, 'H')?.size).toBeGreaterThan(buildQrSymbol(text, 'L')?.size ?? 0);
  });

  it('returns null for an empty text and throws for one that does not fit', () => {
    expect(buildQrSymbol('')).toBeNull();
    expect(buildQrSvg('')).toBeNull();
    expect(() => buildQrSymbol(TOO_LONG, 'H')).toThrow();
  });

  it('writes a standalone SVG with the size and escaped colors', () => {
    const svg = buildQrSvg('hello', { size: 300, foreground: '#112233', background: 'a"<&b' });

    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('width="300"');
    expect(svg).toContain('fill="#112233"');
    expect(svg).toContain('fill="a&quot;&lt;&amp;b"');
  });

  it('downloads an SVG file', () => {
    expect(downloadQrSvg('hello', {}, 'code.svg')).toBe(true);
    expect(click).toHaveBeenCalled();
    expect(downloadQrSvg('')).toBe(false);
  });

  it('downloads a PNG file drawn with whole pixels per module', async () => {
    const context = { fillRect: vi.fn(), fillStyle: '' };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
    let width = 0;
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      done: BlobCallback,
    ) {
      width = this.width;
      done(new Blob(['png']));
    });

    expect(await downloadQrPng('hello', { size: 100 })).toBe(true);
    expect(width).toBe(29 * 4);
    expect(context.fillRect).toHaveBeenCalledWith(16, 16, 4, 4);
    expect(click).toHaveBeenCalled();
  });

  it('downloads nothing without a text, a canvas or an image', async () => {
    expect(await downloadQrPng('')).toBe(false);

    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(await downloadQrPng('hello')).toBe(false);

    getContext.mockReturnValue({ fillRect: vi.fn() } as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(null));
    expect(await downloadQrPng('hello')).toBe(false);
    expect(click).not.toHaveBeenCalled();
  });
});

describe('QR logo', () => {
  const logo = 'data:image/png;base64,AA==';

  afterEach(() => vi.restoreAllMocks());

  it('covers about a fifth of the side, in the middle', () => {
    const { start, side } = qrLogoBox(29);

    expect(side).toBeCloseTo(21 * 0.22);
    expect(start + side / 2).toBeCloseTo(29 / 2);
  });

  it('puts the picture on a light square of the SVG', () => {
    const svg = buildQrSvg('hello', { logo, errorCorrection: 'H' });

    expect(svg).toContain(`href="${logo}"`);
    expect(buildQrSvg('hello')).not.toContain('<image');
  });

  it('draws the picture into the PNG, and nothing when it cannot be read', async () => {
    const context = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) =>
      done(new Blob(['png'])),
    );
    const decode = vi.fn(() => Promise.resolve());
    HTMLImageElement.prototype.decode = decode;

    await expect(renderQrPng('hello', { logo })).resolves.toBeInstanceOf(Blob);
    expect(context.drawImage).toHaveBeenCalled();

    decode.mockReturnValue(Promise.reject(new Error('broken')));
    await expect(renderQrPng('hello', { logo })).resolves.toBeNull();
  });
});

describe('QrCodeComponent', () => {
  const render = async (value: string) => {
    await TestBed.configureTestingModule({
      imports: [QrCodeComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    const fixture = TestBed.createComponent(QrCodeComponent);
    fixture.componentRef.setInput('value', value);
    fixture.detectChanges();
    return fixture;
  };

  it('draws the symbol with the requested size and colors', async () => {
    const fixture = await render('hello');
    fixture.componentRef.setInput('size', 180);
    fixture.componentRef.setInput('foreground', '#123456');
    fixture.detectChanges();
    const svg = (fixture.nativeElement as HTMLElement).querySelector('svg');

    expect(svg?.getAttribute('width')).toBe('180');
    expect(svg?.getAttribute('aria-label')).toBe('TOOLS.COMMON.QR_LABEL');
    expect(svg?.querySelector('path')?.getAttribute('fill')).toBe('#123456');
  });

  it('shows a logo over the symbol', async () => {
    const fixture = await render('hello');
    fixture.componentRef.setInput('logo', 'data:image/png;base64,AA==');
    fixture.detectChanges();

    const picture = (fixture.nativeElement as HTMLElement).querySelector('svg image');
    expect(picture?.getAttribute('href')).toBe('data:image/png;base64,AA==');
  });

  it('draws nothing for an empty text', async () => {
    const fixture = await render('');

    expect((fixture.nativeElement as HTMLElement).querySelector('svg')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')).toBeNull();
  });

  it('says when the text does not fit', async () => {
    const fixture = await render(TOO_LONG);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'TOOLS.COMMON.QR_TOO_LONG',
    );
  });
});
