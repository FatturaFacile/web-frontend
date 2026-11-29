import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ErChecklistResults, TranslateService } from '@core';
import { translateSpy } from './electronics-repair.testing';
import { RepairChecklistComponent } from './repair-checklist.component';
import { RepairPatternLockComponent } from './repair-pattern-lock.component';
import { RepairSignaturePadComponent } from './repair-signature-pad.component';

@Component({
  selector: 'app-host',
  imports: [RepairPatternLockComponent, RepairSignaturePadComponent, RepairChecklistComponent],
  template: `
    <app-repair-pattern-lock [(value)]="pattern" [disabled]="locked()"></app-repair-pattern-lock>
    <app-repair-signature-pad [(value)]="signature"></app-repair-signature-pad>
    <app-repair-checklist [(results)]="results"></app-repair-checklist>
  `,
})
class HostComponent {
  readonly pattern = signal<number[]>([]);
  readonly signature = signal<string | null>(null);
  readonly results = signal<ErChecklistResults>({});
  readonly locked = signal(false);
}

/** Maps the SVG of the pattern pad 1:1 to client coordinates so that a pointer at (x, y) lands on the dot at the same viewBox position. */
function mapPad(svg: SVGElement): void {
  svg.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
}

function pointer(target: Element, type: string, x: number, y: number): void {
  target.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }));
}

describe('repair input components', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<HostComponent>>;
  let host: HostComponent;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: TranslateService, useValue: translateSpy() }],
    });
    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  const query = (selector: string) => root.querySelector(selector) as HTMLElement;
  const click = (selector: string) => {
    query(selector).click();
    fixture.detectChanges();
  };

  describe('3x3 pattern lock', () => {
    it('draws nine dots and shows a hint until something is drawn', () => {
      expect(root.querySelectorAll('[data-test^="dot-"]')).toHaveLength(9);
      expect(query('[data-test="pattern-hint"]')).not.toBeNull();
      expect(query('[data-test="pattern-clear"]').hasAttribute('disabled')).toBe(true);
    });

    it('records the dots under the pointer in order and shows the sequence and the validity', () => {
      const svg = query('[data-test="pattern-pad"]') as unknown as SVGElement;
      mapPad(svg);

      pointer(svg, 'pointerdown', 50, 50);
      pointer(svg, 'pointermove', 50, 150);
      pointer(svg, 'pointermove', 50, 250);
      fixture.detectChanges();

      expect(host.pattern()).toEqual([0, 3, 6]);
      expect(query('[data-test="pattern-invalid"]')).not.toBeNull();

      pointer(svg, 'pointermove', 150, 250);
      pointer(svg, 'pointerup', 150, 250);
      fixture.detectChanges();

      expect(host.pattern()).toEqual([0, 3, 6, 7]);
      expect(query('[data-test="pattern-sequence"]').textContent).toContain('1 → 4 → 7 → 8');
      expect(query('[data-test="pattern-valid"]')).not.toBeNull();
    });

    it('takes in the dot a straight line jumps over, like the phone does', () => {
      const svg = query('[data-test="pattern-pad"]') as unknown as SVGElement;
      mapPad(svg);

      pointer(svg, 'pointerdown', 50, 50);
      pointer(svg, 'pointermove', 250, 50);
      pointer(svg, 'pointerup', 250, 50);

      expect(host.pattern()).toEqual([0, 1, 2]);
    });

    it('ignores a dot that is already part of the pattern and clears on request', () => {
      const lock = fixture.debugElement.children[0].componentInstance as RepairPatternLockComponent;

      lock.take(4);
      lock.take(4);
      fixture.detectChanges();
      expect(host.pattern()).toEqual([4]);

      click('[data-test="pattern-clear"]');
      expect(host.pattern()).toEqual([]);
    });

    it('does not draw while it is locked', () => {
      host.locked.set(true);
      fixture.detectChanges();
      const svg = query('[data-test="pattern-pad"]') as unknown as SVGElement;
      mapPad(svg);

      pointer(svg, 'pointerdown', 50, 50);
      pointer(svg, 'pointermove', 150, 50);

      expect(host.pattern()).toEqual([]);
    });
  });

  describe('signature pad', () => {
    it('is empty at first and exports a PNG once a stroke is drawn', () => {
      const canvas = query('[data-test="signature-canvas"]') as HTMLCanvasElement;
      canvas.toDataURL = vi.fn(() => 'data:image/png;base64,AAAA');

      expect(host.signature()).toBeNull();
      pointer(canvas, 'pointerdown', 10, 10);
      pointer(canvas, 'pointermove', 60, 40);
      pointer(canvas, 'pointerup', 60, 40);
      fixture.detectChanges();

      expect(host.signature()).toBe('data:image/png;base64,AAAA');
      expect(query('[data-test="signature-hint"]').textContent).toContain('erepair.signature.captured');
    });

    it('clears the signature', () => {
      const canvas = query('[data-test="signature-canvas"]') as HTMLCanvasElement;
      canvas.toDataURL = vi.fn(() => 'data:image/png;base64,AAAA');
      pointer(canvas, 'pointerdown', 10, 10);
      pointer(canvas, 'pointermove', 60, 40);
      pointer(canvas, 'pointerup', 60, 40);
      fixture.detectChanges();

      click('[data-test="signature-clear"]');

      expect(host.signature()).toBeNull();
    });

    it('does not export a click without a stroke', () => {
      const canvas = query('[data-test="signature-canvas"]') as HTMLCanvasElement;

      pointer(canvas, 'pointerdown', 10, 10);
      pointer(canvas, 'pointerup', 10, 10);

      expect(host.signature()).toBeNull();
    });
  });

  describe('20 point checklist', () => {
    it('shows the 20 points with the three toggle buttons and the missing count', () => {
      expect(root.querySelectorAll('[data-test^="check-"][data-test$="-ok"]:not([data-test="check-all-ok"])')).toHaveLength(20);
      expect(query('[data-test="check-missing"]').textContent).toContain('erepair.checklist.missing');
    });

    it('records a result per point and marks a failure', () => {
      click('[data-test="check-wifi-fail"]');
      click('[data-test="check-touchscreen-ok"]');

      expect(host.results()).toEqual({ wifi: 'fail', touchscreen: 'ok' });
      expect(query('[data-test="check-wifi"]').classList.contains('failed')).toBe(true);
    });

    it('fills every point with the all OK shortcut and resets', () => {
      click('[data-test="check-all-ok"]');
      expect(Object.keys(host.results())).toHaveLength(20);
      expect(Object.values(host.results()).every((result) => result === 'ok')).toBe(true);

      click('[data-test="check-reset"]');
      expect(host.results()).toEqual({});
    });
  });
});
