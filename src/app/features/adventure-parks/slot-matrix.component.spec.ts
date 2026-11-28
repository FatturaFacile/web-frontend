import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ApSlot, I18nService } from '@core';
import { slot, stock, translateSpy } from './adventure-parks.testing';
import { SlotMatrixComponent } from './slot-matrix.component';
import { capacityLevel } from './adventure-parks.util';

describe('SlotMatrixComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: I18nService, useValue: translateSpy() }],
    });
  });

  function render(slots: ApSlot[]) {
    const fixture = TestBed.createComponent(SlotMatrixComponent);
    fixture.componentRef.setInput('slots', slots);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  const cell = (root: HTMLElement, slotId: string, size: string) =>
    root.querySelector(`[data-test="cell-${slotId}-${size}"]`) as HTMLElement;

  it('shows the harnesses left over the stock for every size of a slot', () => {
    const root = render([
      slot('s-1', { stock: stock({ BABY: [4, 6], ADULT: [20, 24] }), active_visitors: 7 }),
    ]);

    expect(cell(root, 's-1', 'BABY').textContent?.replace(/\s+/g, ' ').trim()).toBe('4 / 6');
    expect(cell(root, 's-1', 'ADULT').textContent?.replace(/\s+/g, ' ').trim()).toBe('20 / 24');
    expect(root.querySelector('[data-test="slot-s-1"]')?.textContent).toContain('09:30 - 11:30');
    expect(root.querySelector('[data-test="slot-s-1"]')?.textContent).toContain('7');
  });

  it('colours the cells by how much is left: fine, low, critical and sold out', () => {
    const root = render([
      slot('s-1', {
        stock: stock({ BABY: [10, 10], JUNIOR: [2, 10], ADULT: [1, 20], XL: [0, 10] }),
      }),
    ]);

    expect(cell(root, 's-1', 'BABY').dataset['level']).toBe('ok');
    expect(cell(root, 's-1', 'JUNIOR').dataset['level']).toBe('low');
    expect(cell(root, 's-1', 'ADULT').dataset['level']).toBe('critical');
    expect(cell(root, 's-1', 'XL').dataset['level']).toBe('soldout');
    expect(cell(root, 's-1', 'XL').textContent).toContain('adventureParks.matrix.soldOut');
  });

  it('shows the translated wristband colour and an empty state without slots', () => {
    const root = render([slot('s-1', { wristband_color: 'GREEN' })]);
    expect(root.textContent).toContain('adventureParks.wristband.GREEN');

    const empty = render([]);
    expect(empty.textContent).toContain('adventureParks.matrix.empty');
  });
});

describe('capacityLevel', () => {
  it('treats a size without stock as not available at all', () => {
    expect(capacityLevel({ total: 0, booked: 0, remaining: 0 })).toBe('none');
    expect(capacityLevel(undefined)).toBe('none');
  });
});
