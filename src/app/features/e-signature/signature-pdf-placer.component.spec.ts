import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { EsigSignatureBox } from '@core/models/electronic-signature.model';
import { DocumentPageRenderer } from '../ocr-inbox/document-page-renderer.service';
import { isValidBox, signerColor } from './e-signature.util';
import {
  PlacerBoxChange,
  PlacerSigner,
  SignaturePdfPlacerComponent,
} from './signature-pdf-placer.component';

/** The members of the component the spec drives (they are protected in the class). */
interface PlacerHandles {
  placeAt(x: number, y: number): void;
  goTo(page: number): void;
  zoomBy(delta: number): void;
  onStageClick(event: MouseEvent): void;
  onBoxKey(event: KeyboardEvent, item: { id: string; label: string; box: EsigSignatureBox }): void;
  zoom(): number;
  page(): number;
  pages(): number;
}

const PAGE = { width: 600, height: 800 };

describe('SignaturePdfPlacerComponent', () => {
  let renderer: {
    load: ReturnType<typeof vi.fn>;
    render: ReturnType<typeof vi.fn>;
    destroy: ReturnType<typeof vi.fn>;
  };
  let changes: PlacerBoxChange[];
  let fixture: ComponentFixture<SignaturePdfPlacerComponent>;

  const signers = (boxes: (EsigSignatureBox | null)[]): PlacerSigner[] =>
    boxes.map((box, index) => ({ id: `s${index + 1}`, label: `Signer ${index + 1}`, box }));

  const handles = (): PlacerHandles => fixture.componentInstance as unknown as PlacerHandles;

  async function render(list: PlacerSigner[], active: string | null): Promise<void> {
    fixture = TestBed.createComponent(SignaturePdfPlacerComponent);
    fixture.componentRef.setInput('source', new Blob(['%PDF'], { type: 'application/pdf' }));
    fixture.componentRef.setInput('signers', list);
    fixture.componentRef.setInput('activeId', active);
    fixture.componentInstance.boxChange.subscribe((change) => changes.push(change));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    changes = [];
    renderer = {
      load: vi.fn(() => Promise.resolve(3)),
      render: vi.fn(() => Promise.resolve(PAGE)),
      destroy: vi.fn(),
    };
    // jsdom has no object URLs; the renderer is a stub, so any string will do.
    Object.assign(URL, {
      createObjectURL: vi.fn(() => 'blob:placer'),
      revokeObjectURL: vi.fn(),
    });
    TestBed.configureTestingModule({
      providers: [{ provide: I18nService, useValue: { translate: (key: string) => key } }],
    });
    TestBed.overrideComponent(SignaturePdfPlacerComponent, {
      set: { providers: [{ provide: DocumentPageRenderer, useValue: renderer }] },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads the document and reports its pages', async () => {
    await render(signers([null]), 's1');

    expect(renderer.load).toHaveBeenCalledOnce();
    expect(handles().pages()).toBe(3);
    expect(handles().page()).toBe(1);
  });

  it('places the box of the selected signer where the page is clicked, as fractions', async () => {
    await render(signers([null, null]), 's1');
    const stage = fixture.nativeElement.querySelector('.stage') as HTMLElement;
    stage.getBoundingClientRect = () =>
      ({ left: 100, top: 50, width: PAGE.width, height: PAGE.height }) as DOMRect;

    handles().onStageClick(new MouseEvent('click', { clientX: 400, clientY: 450, bubbles: true }));

    expect(changes).toHaveLength(1);
    const placed = changes[0];
    expect(placed.id).toBe('s1');
    expect(placed.box?.page).toBe(1);
    expect(placed.box?.x).toBeCloseTo(0.5 - placed.box!.width / 2);
    expect(placed.box?.y).toBeCloseTo(0.5 - placed.box!.height / 2);
    expect(isValidBox(placed.box as EsigSignatureBox)).toBe(true);
  });

  it('moves on to the next signer that has no box after a placement', async () => {
    await render(signers([null, null, null]), 's1');

    handles().placeAt(0.3, 0.3);
    expect(fixture.componentInstance.activeId()).toBe('s2');

    handles().placeAt(0.6, 0.6);
    expect(fixture.componentInstance.activeId()).toBe('s3');
    expect(changes.map((change) => change.id)).toEqual(['s1', 's2']);
  });

  it('assigns each signer their own box on the page that is showing', async () => {
    await render(signers([null, null]), 's1');

    handles().placeAt(0.2, 0.2);
    handles().goTo(2);
    handles().placeAt(0.7, 0.7);

    expect(changes[0].id).toBe('s1');
    expect(changes[0].box?.page).toBe(1);
    expect(changes[1].id).toBe('s2');
    expect(changes[1].box?.page).toBe(2);
  });

  it('keeps a box that is moved to another page at its size', async () => {
    const existing: EsigSignatureBox = { page: 1, x: 0.1, y: 0.1, width: 0.4, height: 0.12 };
    await render(signers([existing]), 's1');

    handles().goTo(3);
    handles().placeAt(0.5, 0.5);

    expect(changes[0].box).toMatchObject({ page: 3, width: 0.4, height: 0.12 });
  });

  it('draws only the boxes of the current page, each in the colour of its signer', async () => {
    const onFirst: EsigSignatureBox = { page: 1, x: 0.1, y: 0.1, width: 0.3, height: 0.08 };
    const onSecond: EsigSignatureBox = { page: 2, x: 0.5, y: 0.5, width: 0.3, height: 0.08 };
    await render(signers([onFirst, onSecond]), 's1');

    const boxes = (): HTMLElement[] =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.box'));
    expect(boxes().map((box) => box.dataset['box'])).toEqual(['s1']);
    expect(boxes()[0].style.getPropertyValue('--box-color')).toBe(signerColor(0));

    handles().goTo(2);
    fixture.detectChanges();

    expect(boxes().map((box) => box.dataset['box'])).toEqual(['s2']);
    expect(boxes()[0].style.getPropertyValue('--box-color')).toBe(signerColor(1));
  });

  it('removes the box of a signer', async () => {
    const box: EsigSignatureBox = { page: 1, x: 0.1, y: 0.1, width: 0.3, height: 0.08 };
    await render(signers([box]), 's1');

    (fixture.componentInstance as unknown as { remove(id: string): void }).remove('s1');

    expect(changes).toContainEqual({ id: 's1', box: null });
  });

  it('zooms within the limits and redraws the page', async () => {
    await render(signers([null]), 's1');
    renderer.render.mockClear();

    handles().zoomBy(25);
    expect(handles().zoom()).toBe(125);
    expect(renderer.render).toHaveBeenCalledWith(1, 125, 0, expect.anything());

    handles().zoomBy(-1000);
    expect(handles().zoom()).toBe(50);
    handles().zoomBy(1000);
    expect(handles().zoom()).toBe(250);
  });

  it('nudges and resizes a box with the keyboard and deletes it', async () => {
    const box: EsigSignatureBox = { page: 1, x: 0.1, y: 0.1, width: 0.3, height: 0.08 };
    await render(signers([box]), 's1');
    const item = { id: 's1', label: 'Signer 1', box };

    handles().onBoxKey(new KeyboardEvent('keydown', { key: 'ArrowRight' }), item);
    expect(changes[0].box?.x).toBeCloseTo(0.11);

    handles().onBoxKey(new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true }), item);
    expect(changes[1].box?.width).toBeCloseTo(0.31);

    handles().onBoxKey(new KeyboardEvent('keydown', { key: 'Delete' }), item);
    expect(changes[2]).toEqual({ id: 's1', box: null });
  });
});
