import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canvasPoint, DockSignaturePadComponent } from './dock-signature-pad.component';

describe('canvasPoint', () => {
  it('scales the position of the pointer from the CSS size to the bitmap size', () => {
    const point = canvasPoint(
      { clientX: 150, clientY: 60 },
      { left: 50, top: 10, width: 200, height: 100 },
      { width: 640, height: 240 },
    );

    expect(point.x).toBeCloseTo(320);
    expect(point.y).toBeCloseTo(120);
  });

  it('does not divide by an element without size', () => {
    const point = canvasPoint(
      { clientX: 10, clientY: 10 },
      { left: 0, top: 0, width: 0, height: 0 },
      { width: 100, height: 50 },
    );

    expect(Number.isFinite(point.x)).toBe(true);
    expect(Number.isFinite(point.y)).toBe(true);
  });
});

describe('DockSignaturePadComponent', () => {
  let fixture: ComponentFixture<DockSignaturePadComponent>;
  let canvas: HTMLCanvasElement;
  let signed: (string | null)[];
  const context = {
    lineWidth: 0,
    lineCap: '',
    lineJoin: '',
    strokeStyle: '',
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    clearRect: vi.fn(),
  };

  function pointer(type: string, x: number, y: number): Event {
    const event = new Event(type, { bubbles: true });
    Object.assign(event, { clientX: x, clientY: y, pointerId: 1 });
    return event;
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    // jsdom has no canvas: the 2D context and the PNG export are replaced by stand-ins.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(
      'data:image/png;base64,SIGNED',
    );
    await TestBed.configureTestingModule({
      imports: [DockSignaturePadComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(DockSignaturePadComponent);
    fixture.componentRef.setInput('label', 'Signature area');
    fixture.componentRef.setInput('hint', 'Sign here');
    fixture.componentRef.setInput('clearLabel', 'Clear');
    signed = [];
    fixture.componentInstance.signed.subscribe((value) => signed.push(value));
    fixture.detectChanges();
    canvas = fixture.nativeElement.querySelector('canvas') as HTMLCanvasElement;
  });

  it('shows the labels it is given and has nothing to clear at the start', () => {
    const clear = fixture.nativeElement.querySelector(
      '[data-test="signature-clear"]',
    ) as HTMLButtonElement;

    expect(canvas.getAttribute('aria-label')).toBe('Signature area');
    expect(fixture.nativeElement.textContent).toContain('Sign here');
    expect(clear.textContent).toContain('Clear');
    expect(clear.disabled).toBe(true);
  });

  it('draws a stroke with pointer events and emits the PNG data URI when the pointer is lifted', () => {
    canvas.dispatchEvent(pointer('pointerdown', 10, 10));
    canvas.dispatchEvent(pointer('pointermove', 40, 30));
    canvas.dispatchEvent(pointer('pointerup', 40, 30));
    fixture.detectChanges();

    expect(context.moveTo).toHaveBeenCalled();
    expect(context.lineTo).toHaveBeenCalledTimes(2);
    expect(context.stroke).toHaveBeenCalled();
    expect(signed).toEqual(['data:image/png;base64,SIGNED']);
    expect(
      (fixture.nativeElement.querySelector('[data-test="signature-clear"]') as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it('does not draw while the pointer is up', () => {
    canvas.dispatchEvent(pointer('pointermove', 40, 30));

    expect(context.lineTo).not.toHaveBeenCalled();
    expect(signed).toEqual([]);
  });

  it('wipes the canvas and emits null when it is cleared', () => {
    canvas.dispatchEvent(pointer('pointerdown', 10, 10));
    canvas.dispatchEvent(pointer('pointerup', 10, 10));
    fixture.detectChanges();

    (
      fixture.nativeElement.querySelector('[data-test="signature-clear"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(context.clearRect).toHaveBeenCalledWith(0, 0, canvas.width, canvas.height);
    expect(signed.at(-1)).toBeNull();
    expect(
      (fixture.nativeElement.querySelector('[data-test="signature-clear"]') as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });
});
