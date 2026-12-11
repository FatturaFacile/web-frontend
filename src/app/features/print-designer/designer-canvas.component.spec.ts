import { CdkDragDrop } from '@angular/cdk/drag-drop';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService } from '@core/i18n/i18n.service';
import { PrintDesignerApiService } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { PdCanvasBridge } from './designer-bridge';
import { DesignerCanvasComponent, PdDragPayload } from './designer-canvas.component';
import { mmToPx } from './designer-geometry';
import { PdDesignerStore } from './pd.stores';

/** A drop of a palette item or a field at the given page point (mm); the page sits at the origin of the viewport in jsdom. */
function dropAt(payload: PdDragPayload, xMm: number, yMm: number): CdkDragDrop<unknown> {
  return {
    item: { data: payload },
    dropPoint: { x: mmToPx(xMm, 100), y: mmToPx(yMm, 100) },
  } as unknown as CdkDragDrop<unknown>;
}

describe('DesignerCanvasComponent', () => {
  let fixture: ComponentFixture<DesignerCanvasComponent>;
  let component: DesignerCanvasComponent;
  let store: InstanceType<typeof PdDesignerStore>;
  let bridge: PdCanvasBridge;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [DesignerCanvasComponent],
      providers: [
        PdDesignerStore,
        PdCanvasBridge,
        { provide: PrintDesignerApiService, useValue: {} },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
      ],
    });
    fixture = TestBed.createComponent(DesignerCanvasComponent);
    component = fixture.componentInstance;
    store = TestBed.inject(PdDesignerStore);
    bridge = TestBed.inject(PdCanvasBridge);
    fixture.detectChanges();
  });

  it('draws the page at its millimetre size', () => {
    const page = fixture.nativeElement.querySelector('.pd-page') as HTMLElement;

    expect(parseFloat(page.style.width)).toBeCloseTo(mmToPx(210, 100), 2);
    expect(parseFloat(page.style.height)).toBeCloseTo(mmToPx(297, 100), 2);
  });

  it('inserts a dragged palette block at the dropped millimetre position, snapped to the grid', () => {
    const added = component.handleDrop(dropAt({ type: 'text' }, 20.3, 30.4));
    fixture.detectChanges();

    expect(added).toBe(true);
    const [element] = store.draft().elements;
    expect(element).toMatchObject({ type: 'text', x: 20, y: 30 });
    expect(fixture.nativeElement.querySelectorAll('.pd-el')).toHaveLength(1);
  });

  it('binds a dragged field of the tree to the new field element', () => {
    component.handleDrop(dropAt({ type: 'field', binding: 'Document.Customer.VatNumber' }, 10, 10));

    expect(store.draft().elements[0]).toMatchObject({
      type: 'field',
      binding: 'Document.Customer.VatNumber',
    });
  });

  it('ignores a drop outside the page or without a payload', () => {
    expect(component.handleDrop(dropAt({ type: 'text' }, 500, 10))).toBe(false);
    expect(
      component.handleDrop({
        item: {},
        dropPoint: { x: 10, y: 10 },
      } as unknown as CdkDragDrop<unknown>),
    ).toBe(false);
    expect(store.draft().elements).toHaveLength(0);
  });

  it('shows the hatched Swiss zone overlay with the QR bill and badge', () => {
    store.setZone('swiss_qr_bill_bottom_105mm', true);
    fixture.detectChanges();

    const zone = fixture.nativeElement.querySelector(
      '[data-zone="swiss_qr_bill_bottom_105mm"]',
    ) as HTMLElement;
    expect(zone).not.toBeNull();
    expect(parseFloat(zone.style.height)).toBeCloseTo(mmToPx(105, 100), 2);
    expect(parseFloat(zone.style.top)).toBeCloseTo(mmToPx(192, 100), 2);
    expect(zone.textContent).toContain('PRINTD.UI.zone.sixPending');
    expect(zone.querySelector('.pd-slip')).not.toBeNull();
  });

  it('refuses a drop inside the locked zone and reports it on the toolbar', () => {
    store.setZone('swiss_qr_bill_bottom_105mm', true);
    const before = store.draft().elements.length;

    const added = component.handleDrop(dropAt({ type: 'text' }, 20, 250));
    fixture.detectChanges();

    expect(added).toBe(false);
    expect(store.draft().elements).toHaveLength(before);
    expect(fixture.nativeElement.querySelector('.pd-refusal')?.textContent).toContain(
      'PRINTD.UI.canvas.refusal_locked_zone',
    );
  });

  it('flags the hover box red while a palette item is dragged over the locked zone', () => {
    store.setZone('swiss_qr_bill_bottom_105mm', true);

    bridge.track('text', mmToPx(20, 100), mmToPx(250, 100));
    expect(bridge.hover()?.ok).toBe(false);

    bridge.track('text', mmToPx(20, 100), mmToPx(50, 100));
    expect(bridge.hover()?.ok).toBe(true);

    bridge.clear();
    expect(bridge.hover()).toBeNull();
  });

  it('moves an element with the pointer and never lets it enter the locked zone', () => {
    store.setZone('swiss_qr_bill_bottom_105mm', true);
    component.handleDrop(dropAt({ type: 'text' }, 20, 20));
    const element = store.draft().elements.find((el) => el.type === 'text');
    if (element === undefined) {
      throw new Error('the text element was not added');
    }
    const down = {
      stopPropagation: () => undefined,
      clientX: 0,
      clientY: 0,
    } as unknown as PointerEvent;

    component.startMove(down, element);
    component.handlePointerMove({ clientX: mmToPx(10, 100), clientY: mmToPx(5, 100) });
    const moved = store.draft().elements.find((el) => el.id === element.id);
    expect(moved).toMatchObject({ x: 30, y: 25 });

    component.handlePointerMove({ clientX: 0, clientY: mmToPx(260, 100) });
    const stopped = store.draft().elements.find((el) => el.id === element.id);
    expect((stopped?.y ?? 0) + (stopped?.height ?? 0)).toBeLessThanOrEqual(192);
  });

  it('does not move the QR bill element of the protected zone', () => {
    store.setZone('swiss_qr_bill_bottom_105mm', true);
    const bill = store.draft().elements.find((el) => el.type === 'swiss_qr_bill');
    if (bill === undefined) {
      throw new Error('the QR bill element was not added');
    }

    component.startMove(
      { stopPropagation: () => undefined, clientX: 0, clientY: 0 } as unknown as PointerEvent,
      bill,
    );
    component.handlePointerMove({ clientX: 0, clientY: mmToPx(50, 100) });

    expect(store.draft().elements.find((el) => el.id === bill.id)?.y).toBe(192);
  });

  it('changes the zoom and keeps the page size in millimetres', () => {
    component.chooseZoom('50');
    fixture.detectChanges();

    const page = fixture.nativeElement.querySelector('.pd-page') as HTMLElement;
    expect(component.zoom()).toBe(50);
    expect(parseFloat(page.style.width)).toBeCloseTo(mmToPx(210, 50), 2);
  });
});
