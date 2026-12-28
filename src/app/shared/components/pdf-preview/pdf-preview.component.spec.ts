import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PdfPreviewRenderer } from './pdf-preview-renderer.service';
import { PdfPreviewComponent } from './pdf-preview.component';

describe('PdfPreviewComponent', () => {
  let fixture: ComponentFixture<PdfPreviewComponent>;
  let element: HTMLElement;
  let renderer: Record<'open' | 'render' | 'close', ReturnType<typeof vi.fn>>;

  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  };

  const show = async (source: Blob | ArrayBuffer | null): Promise<void> => {
    fixture.componentRef.setInput('source', source);
    await settle();
  };

  const button = (name: string) =>
    element.querySelector(`[data-test="pdf-${name}"]`) as HTMLButtonElement;

  beforeEach(async () => {
    renderer = {
      open: vi.fn(() => Promise.resolve(3)),
      render: vi.fn(() => Promise.resolve()),
      close: vi.fn(),
    };
    await TestBed.configureTestingModule({
      imports: [PdfPreviewComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .overrideComponent(PdfPreviewComponent, {
        set: { providers: [{ provide: PdfPreviewRenderer, useValue: renderer }] },
      })
      .compileComponents();

    fixture = TestBed.createComponent(PdfPreviewComponent);
    element = fixture.nativeElement as HTMLElement;
    await settle();
  });

  it('shows the empty state without a source', () => {
    expect(element.textContent).toContain('TOOLS.COMMON.PDF_EMPTY');
    expect(renderer.open).not.toHaveBeenCalled();
  });

  it('draws the first page of a copy of the buffer', async () => {
    const buffer = new Uint8Array([1, 2, 3]).buffer;

    await show(buffer);

    const data = renderer.open.mock.calls[0][0] as Uint8Array;
    expect(data.buffer).not.toBe(buffer);
    expect(Array.from(data)).toEqual([1, 2, 3]);
    expect(renderer.render.mock.calls[0][0]).toBe(1);
    expect((element.querySelector('.scroller') as HTMLElement).hidden).toBe(false);
  });

  it('reads a blob', async () => {
    const blob = new Blob(['%PDF']);
    Object.defineProperty(blob, 'arrayBuffer', {
      value: () => Promise.resolve(new ArrayBuffer(4)),
    });

    await show(blob);

    expect((renderer.open.mock.calls[0][0] as Uint8Array).byteLength).toBe(4);
  });

  it('moves between the pages within their range', async () => {
    await show(new ArrayBuffer(1));
    expect(button('previous').disabled).toBe(true);

    button('next').click();
    await settle();
    button('next').click();
    await settle();

    expect(renderer.render.mock.calls.map((call) => call[0])).toEqual([1, 2, 3]);
    expect(button('next').disabled).toBe(true);

    button('previous').click();
    await settle();
    expect(renderer.render).toHaveBeenLastCalledWith(2, expect.anything());
  });

  it('shows the error state when the document cannot be read', async () => {
    renderer.open.mockRejectedValue(new Error('not a pdf'));

    await show(new ArrayBuffer(1));

    expect(element.textContent).toContain('TOOLS.COMMON.PDF_ERROR');
  });

  it('shows the error state when a page cannot be drawn', async () => {
    renderer.render.mockRejectedValue(new Error('broken page'));

    await show(new ArrayBuffer(1));

    expect(element.textContent).toContain('TOOLS.COMMON.PDF_ERROR');
  });

  it('shows the loading state until the document is open', async () => {
    renderer.open.mockReturnValue(new Promise(() => undefined));

    await show(new ArrayBuffer(1));

    expect(element.textContent).toContain('TOOLS.COMMON.PDF_LOADING');
  });

  it('goes back to the empty state and releases the document', async () => {
    await show(new ArrayBuffer(1));
    await show(null);

    expect(element.textContent).toContain('TOOLS.COMMON.PDF_EMPTY');
    fixture.destroy();
    expect(renderer.close).toHaveBeenCalled();
  });
});
