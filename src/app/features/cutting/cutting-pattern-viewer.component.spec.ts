import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CutPlacement, TranslateService } from '@core';
import { CuttingPatternViewerComponent } from './cutting-pattern-viewer.component';
import { barPattern, parameters, placement, sheetPattern, translateSpy } from './cutting.testing';

describe('CuttingPatternViewerComponent', () => {
  let fixture: ComponentFixture<CuttingPatternViewerComponent>;

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const all = (selector: string): Element[] => [...root().querySelectorAll(selector)];
  const one = (selector: string): HTMLElement => root().querySelector(selector) as HTMLElement;
  const click = (selector: string): void => {
    one(selector).click();
    fixture.detectChanges();
  };
  const viewBox = (): number[] =>
    (one('[data-test="viewer-svg"]').getAttribute('viewBox') ?? '').split(' ').map(Number);

  function render(
    options: { linear?: boolean; pattern?: ReturnType<typeof barPattern>; params?: boolean } = {},
  ): void {
    fixture = TestBed.createComponent(CuttingPatternViewerComponent);
    fixture.componentRef.setInput('pattern', options.pattern ?? barPattern());
    fixture.componentRef.setInput('linear', options.linear ?? true);
    fixture.componentRef.setInput(
      'parameters',
      options.params === false
        ? null
        : parameters({ enforce_grain_direction: !(options.linear ?? true) }),
    );
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CuttingPatternViewerComponent],
      providers: [{ provide: TranslateService, useValue: translateSpy() }],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('a bar', () => {
    beforeEach(() => render());

    it('draws the stock to scale with a margin around it', () => {
      expect(one('[data-test="stock"]').getAttribute('width')).toBe('6000');
      expect(viewBox()).toEqual([-60, -60, 6120, 160]);
    });

    it('draws every piece, numbered, and the trims at both ends', () => {
      expect(all('[data-test="piece"]')).toHaveLength(2);
      expect(all('.piece-number').map((node) => node.textContent?.trim())).toEqual(['1', '2']);
      expect(one('[data-test="head-trim"]')).not.toBeNull();
      expect(one('[data-test="tail-trim"]')).not.toBeNull();
    });

    it('draws the reusable remnant in green with its size and barcode, and the scrap in red', () => {
      expect(all('[data-test="remnant-zone"]')).toHaveLength(1);
      expect(all('[data-test="scrap-zone"]')).toHaveLength(1);
      expect(one('[data-test="remnant-barcode"]').textContent).toContain('RM-270118-ABC123');
      expect(one('.remnant-text').textContent).toContain('3984');
    });

    it('shows a kerf gap at every cut and a numbered badge above the bar', () => {
      expect(all('[data-test="kerf"]')).toHaveLength(2);
      expect(all('[data-test="cut-badge"]').map((node) => node.textContent?.trim())).toEqual([
        '1',
        '2',
      ]);
      expect(all('[data-test="cut-line"]')).toHaveLength(0);
    });

    it('colours the pieces of the same order alike', () => {
      const fills = all('.piece polygon').map((node) => node.getAttribute('fill'));

      expect(fills[0]).toBe(fills[1]);
    });

    it('lists the legend without the guillotine entry', () => {
      const text = one('[data-test="legend"]').textContent ?? '';

      expect(text).toContain('CUTTING.UI.viewer.legend_remnant');
      expect(text).toContain('CUTTING.UI.viewer.legend_scrap');
      expect(text).not.toContain('CUTTING.UI.viewer.legend_cut');
    });
  });

  describe('mitred pieces', () => {
    it('draws the trapezoid outline of the piece', () => {
      const mitred = placement('m-1', {
        outline: [
          [0, 0],
          [1000, 0],
          [950, 50],
          [50, 50],
        ],
        left_angle_deg: 45,
        right_angle_deg: 45,
      });
      render({ pattern: barPattern('p-m', { placements: [mitred] }) });

      expect(one('.piece polygon').getAttribute('points')).toBe('0,0 1000,0 950,50 50,50');
    });
  });

  describe('a guillotine sheet', () => {
    beforeEach(() => render({ linear: false, pattern: sheetPattern() }));

    it('draws numbered cut lines with their stage and the defect zone', () => {
      expect(all('[data-test="cut-line"]')).toHaveLength(3);
      expect(all('[data-test="cut-badge"]').map((node) => node.textContent?.trim())).toEqual([
        '1',
        '2',
        '3',
      ]);
      expect(one('[data-test="cut-line"]').getAttribute('class')).toContain('stage-1');
      expect(all('[data-test="defect-zone"]')).toHaveLength(1);
      expect(all('[data-test="kerf"]')).toHaveLength(0);
    });

    it('draws a true-shape part with its polygon contour', () => {
      const points = all('.piece polygon').map((node) => node.getAttribute('points'));

      expect(points[1]).toBe('810,5 1310,5 1310,505 1060,505 810,255');
    });

    it('shows the green remnant, the red scrap and the guillotine legend entry', () => {
      expect(all('[data-test="remnant-zone"]')).toHaveLength(1);
      expect(all('[data-test="scrap-zone"]')).toHaveLength(1);
      expect(one('[data-test="legend"]').textContent).toContain('CUTTING.UI.viewer.legend_cut');
    });
  });

  describe('zoom and pan', () => {
    beforeEach(() => render());

    it('zooms in and out with the buttons and fits again', () => {
      const initial = viewBox();

      click('[data-test="zoom-in"]');
      expect(viewBox()[2]).toBeLessThan(initial[2]);
      expect(one('[data-test="zoom-level"]').textContent).toContain('1.25');

      click('[data-test="zoom-out"]');
      click('[data-test="zoom-out"]');
      expect(viewBox()[2]).toBeGreaterThan(initial[2]);

      click('[data-test="zoom-reset"]');
      expect(viewBox()).toEqual(initial);
    });

    it('zooms with the wheel and keeps the page from scrolling', () => {
      const initial = viewBox();
      const event = new WheelEvent('wheel', { deltaY: -100, cancelable: true, bubbles: true });

      one('[data-test="viewer-svg"]').dispatchEvent(event);
      fixture.detectChanges();

      expect(event.defaultPrevented).toBe(true);
      expect(viewBox()[2]).toBeLessThan(initial[2]);
    });

    it('answers the keyboard: + zooms, arrows pan, 0 fits', () => {
      const frame = one('.viewer-frame');
      const initial = viewBox();

      frame.dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }));
      fixture.detectChanges();
      expect(viewBox()[2]).toBeLessThan(initial[2]);

      const before = viewBox()[0];
      frame.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      fixture.detectChanges();
      expect(viewBox()[0]).toBeGreaterThan(before);

      frame.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));
      fixture.detectChanges();
      expect(viewBox()).toEqual(initial);
    });
  });

  describe('step playback', () => {
    beforeEach(() => render());

    it('starts on the finished cutting and steps back to nothing cut', () => {
      expect(all('.piece.cut')).toHaveLength(2);

      click('[data-test="step-first"]');
      expect(all('.piece.cut')).toHaveLength(0);
      expect(all('.piece.pending')).toHaveLength(2);
      expect(all('[data-test="cut-badge"]')).toHaveLength(0);

      click('[data-test="step-next"]');
      expect(all('.piece.cut')).toHaveLength(1);
      expect(all('[data-test="cut-badge"]')).toHaveLength(1);

      click('[data-test="step-last"]');
      expect(all('.piece.cut')).toHaveLength(2);
    });

    it('plays through the cuts and stops at the end', () => {
      vi.useFakeTimers();
      click('[data-test="step-first"]');

      click('[data-test="step-play"]');
      vi.advanceTimersByTime(600);
      fixture.detectChanges();
      expect(all('.piece.cut')).toHaveLength(1);

      vi.advanceTimersByTime(1800);
      fixture.detectChanges();
      expect(all('.piece.cut')).toHaveLength(2);
      expect(one('[data-test="step-play"]').textContent).toContain('CUTTING.UI.viewer.play');
    });

    it('restarts from the beginning when played at the end', () => {
      vi.useFakeTimers();

      click('[data-test="step-play"]');
      expect(all('.piece.cut')).toHaveLength(0);

      click('[data-test="step-play"]');
      expect(one('[data-test="step-play"]').textContent).toContain('CUTTING.UI.viewer.play');
    });
  });

  describe('inspection', () => {
    beforeEach(() => render());

    it('shows the card of the hovered piece and hides it again', () => {
      const piece = one('[data-test="piece"]');

      piece.dispatchEvent(
        new MouseEvent('mouseenter', { clientX: 100, clientY: 80, bubbles: true }),
      );
      fixture.detectChanges();
      const tip = one('[data-test="tooltip"]').textContent ?? '';
      expect(tip).toContain('Frame sill');
      expect(tip).toContain('A1');
      expect(tip).toContain('Rossi');
      expect(tip).toContain('PO-1');

      piece.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
      fixture.detectChanges();
      expect(root().querySelector('[data-test="tooltip"]')).toBeNull();
    });

    it('announces a piece to the screen reader and selects it with a click or Enter', () => {
      const selected: CutPlacement[] = [];
      fixture.componentInstance.pieceSelected.subscribe((value) => selected.push(value));
      const piece = one('[data-test="piece"]');

      expect(piece.getAttribute('aria-label')).toContain('Frame sill');
      piece.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      piece.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

      expect(selected.map((value) => value.id)).toEqual(['pl-1', 'pl-1']);
    });
  });

  it('draws without parameters (no trims, no kerf)', () => {
    render({ params: false });

    expect(root().querySelector('[data-test="head-trim"]')).toBeNull();
    expect(root().querySelector('[data-test="tail-trim"]')).toBeNull();
    expect(all('[data-test="kerf"]')).toHaveLength(0);
  });

  it('starts over when another pattern arrives', () => {
    render();
    click('[data-test="step-first"]');
    expect(all('.piece.cut')).toHaveLength(0);

    fixture.componentRef.setInput('pattern', barPattern('p-other'));
    fixture.detectChanges();

    expect(all('.piece.cut')).toHaveLength(2);
    expect(one('[data-test="viewer-svg"]').innerHTML).toContain('cut-reusable-p-other');
  });
});
