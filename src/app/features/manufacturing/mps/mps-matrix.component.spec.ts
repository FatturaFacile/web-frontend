import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzNotificationService } from 'ng-zorro-antd/notification';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { MpsApiService } from './mps-api.service';
import { MpsMatrixComponent } from './mps-matrix.component';
import { bucket, matrix, row } from './mps.fixtures';
import { MpsMatrixRow } from './mps.models';
import { MpsStore } from './mps.store';

const SUMMARY = {
  schedules: 1,
  buckets: 4,
  negative_pab_buckets: 0,
  below_safety_buckets: 0,
  overloaded_buckets: 0,
};

const q = (root: ParentNode, selector: string): HTMLElement | null =>
  root.querySelector<HTMLElement>(selector);
const byId = (root: ParentNode, id: string): HTMLElement | null => q(root, `[data-testid="${id}"]`);
const host = (fixture: ComponentFixture<unknown>): HTMLElement =>
  fixture.nativeElement as HTMLElement;

async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

interface MatrixInternals {
  overrideTarget: () => { note: string } | null;
  updateOverride: (patch: { text?: string; note?: string }) => void;
  confirmOverride: () => void;
}

describe('MpsMatrixComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let store: MpsStore;
  let fixture: ComponentFixture<MpsMatrixComponent>;

  async function render(rows: MpsMatrixRow[] = [row()]): Promise<void> {
    store.selectedHorizonId.set('h1');
    store.matrix.set(matrix(rows));
    fixture = TestBed.createComponent(MpsMatrixComponent);
    await settle(fixture);
  }

  const cellButton = (line: string, index: number): HTMLButtonElement | null =>
    q(host(fixture), `[data-testid="${line}-${index}"] button.cell`) as HTMLButtonElement | null;

  beforeEach(() => {
    api = {
      matrix: vi.fn(() => of({ success: true, message: '', data: matrix() })),
      updateCell: vi.fn(() =>
        of({
          success: true,
          message: '',
          data: { bucket: bucket(3), warnings: [], summary: SUMMARY },
        }),
      ),
    };

    TestBed.configureTestingModule({
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        MpsStore,
        { provide: MpsApiService, useValue: api },
        {
          provide: NzNotificationService,
          useValue: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
        },
      ],
    });
    store = TestBed.inject(MpsStore);
  });

  it('shows an empty state without items', async () => {
    await render([]);

    expect(byId(host(fixture), 'mps-empty')).not.toBeNull();
    expect(byId(host(fixture), 'mps-grid')).toBeNull();
  });

  it('draws the eight metric lines of an item in order', async () => {
    await render();

    const lines = Array.from(host(fixture).querySelectorAll('tbody tr')).map((tr) =>
      tr.getAttribute('data-testid'),
    );

    expect(lines).toEqual([
      'row-onHand',
      'row-forecast',
      'row-firm',
      'row-net',
      'row-suggested',
      'row-confirmed',
      'row-pab',
      'row-atp',
    ]);
    expect(byId(host(fixture), 'item-cell')?.textContent).toContain('FG-1');
  });

  it('tints the bucket columns by time fence zone and shows the working days', async () => {
    await render();

    expect(byId(host(fixture), 'zone-0')?.classList.contains('zone-Frozen')).toBe(true);
    expect(byId(host(fixture), 'zone-1')?.classList.contains('zone-Slushy')).toBe(true);
    expect(byId(host(fixture), 'zone-3')?.classList.contains('zone-Liquid')).toBe(true);
    expect(byId(host(fixture), 'zone-0')?.querySelector('.fa-lock')).not.toBeNull();
    expect(byId(host(fixture), 'zone-3')?.querySelector('.fa-lock')).toBeNull();
    expect(host(fixture).querySelectorAll('[data-testid="working-days"]')).toHaveLength(4);
  });

  it('highlights a negative balance in red and a balance below the safety stock', async () => {
    await render([
      row([
        { projected_available_balance_pab: -5 },
        { projected_available_balance_pab: 4 },
        { projected_available_balance_pab: 10 },
      ]),
    ]);

    expect(byId(host(fixture), 'pab-0')?.classList.contains('pab-negative')).toBe(true);
    expect(byId(host(fixture), 'pab-1')?.classList.contains('pab-low')).toBe(true);
    expect(byId(host(fixture), 'pab-2')?.classList.contains('pab-ok')).toBe(true);
  });

  it('marks a frozen cell with a lock and a slushy cell with a warning', async () => {
    await render();

    expect(cellButton('confirmed', 0)?.querySelector('[data-testid="lock-icon"]')).not.toBeNull();
    expect(cellButton('confirmed', 1)?.querySelector('[data-testid="warn-icon"]')).not.toBeNull();
    expect(cellButton('confirmed', 3)?.querySelector('i')).toBeNull();
  });

  it('only the forecast and the confirmed MPS lines are editable', async () => {
    await render();

    expect(cellButton('forecast', 3)).not.toBeNull();
    expect(cellButton('confirmed', 3)).not.toBeNull();
    for (const line of ['onHand', 'firm', 'net', 'suggested', 'pab', 'atp']) {
      expect(cellButton(line, 3)).toBeNull();
    }
  });

  describe('inline editing', () => {
    async function type(value: string, key = 'Enter'): Promise<void> {
      const input = byId(host(fixture), 'cell-editor') as HTMLInputElement;

      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      await settle(fixture);
      input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await settle(fixture);
    }

    it('edits a liquid cell in place and saves it without the override', async () => {
      await render();

      cellButton('confirmed', 3)?.click();
      await settle(fixture);
      expect(byId(host(fixture), 'cell-editor')).not.toBeNull();
      expect(store.dirty()).toBe(true);

      await type('60');

      expect(api['updateCell']).toHaveBeenCalledWith(
        'b3',
        { field: 'confirmed_mps_receipt_qty', value: 60, locked: false, note: null },
        false,
      );
    });

    it('accepts a decimal comma and clears the cell when the input is empty', async () => {
      await render();

      cellButton('forecast', 3)?.click();
      await settle(fixture);
      await type('12,5');
      expect(api['updateCell'].mock.calls[0]?.[1]).toMatchObject({
        field: 'forecast_demand_qty',
        value: 12.5,
      });

      cellButton('forecast', 3)?.click();
      await settle(fixture);
      await type('');
      expect(api['updateCell'].mock.calls[1]?.[1]).toMatchObject({
        field: 'forecast_demand_qty',
        value: null,
      });
    });

    it('keeps the editor open and saves nothing for an invalid value', async () => {
      await render();

      cellButton('confirmed', 3)?.click();
      await settle(fixture);
      await type('abc');

      expect(api['updateCell']).not.toHaveBeenCalled();
      expect(byId(host(fixture), 'cell-editor')?.classList.contains('invalid')).toBe(true);
    });

    it('closes the editor with Escape and for an unchanged value', async () => {
      await render();

      cellButton('confirmed', 3)?.click();
      await settle(fixture);
      await type('99', 'Escape');
      expect(byId(host(fixture), 'cell-editor')).toBeNull();
      expect(store.dirty()).toBe(false);

      cellButton('confirmed', 3)?.click();
      await settle(fixture);
      await type('50');

      expect(api['updateCell']).not.toHaveBeenCalled();
    });

    it('moves between the editable cells with the arrow keys', async () => {
      await render();

      const first = cellButton('confirmed', 1);
      first?.focus();
      first?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
      );
      expect(document.activeElement).toBe(cellButton('confirmed', 2));

      cellButton('confirmed', 2)?.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
      );
      expect(document.activeElement).toBe(cellButton('forecast', 2));
    });
  });

  describe('management override', () => {
    it('opens the override dialog instead of an inline editor for a frozen cell', async () => {
      await render();

      cellButton('confirmed', 0)?.click();
      await settle(fixture);

      const internals = fixture.componentInstance as unknown as MatrixInternals;

      expect(internals.overrideTarget()).not.toBeNull();
      expect(byId(host(fixture), 'cell-editor')).toBeNull();
      expect(store.dirty()).toBe(false);
    });

    it('saves through the override only with an audit note', async () => {
      await render();
      const internals = fixture.componentInstance as unknown as MatrixInternals;

      cellButton('confirmed', 0)?.click();
      await settle(fixture);
      internals.updateOverride({ text: '40' });
      internals.confirmOverride();
      expect(api['updateCell']).not.toHaveBeenCalled();

      internals.updateOverride({ note: 'Customer escalation' });
      internals.confirmOverride();

      expect(api['updateCell']).toHaveBeenCalledWith(
        'b0',
        {
          field: 'confirmed_mps_receipt_qty',
          value: 40,
          locked: false,
          note: 'Customer escalation',
        },
        true,
      );
    });

    it('treats a locked or released liquid cell like a frozen one', async () => {
      await render([row([{}, {}, {}, { is_manually_locked: true }])]);

      cellButton('confirmed', 3)?.click();
      await settle(fixture);

      expect(
        (fixture.componentInstance as unknown as MatrixInternals).overrideTarget(),
      ).not.toBeNull();
    });
  });

  describe('lock toggle', () => {
    it('freezes a liquid bucket by hand', async () => {
      await render();

      byId(host(fixture), 'confirmed-3')
        ?.querySelector<HTMLButtonElement>('[data-testid="lock-toggle"]')
        ?.click();

      expect(api['updateCell']).toHaveBeenCalledWith(
        'b3',
        { field: 'is_manually_locked', value: null, locked: true, note: null },
        false,
      );
    });

    it('offers no toggle in the frozen zone or on a released bucket', async () => {
      await render([row([{}, {}, {}, { released_at: '2028-02-01T00:00:00+00:00' }])]);

      expect(
        byId(host(fixture), 'confirmed-0')?.querySelector('[data-testid="lock-toggle"]'),
      ).toBeNull();
      expect(
        byId(host(fixture), 'confirmed-3')?.querySelector('[data-testid="lock-toggle"]'),
      ).toBeNull();
      expect(
        byId(host(fixture), 'confirmed-2')?.querySelector('[data-testid="lock-toggle"]'),
      ).not.toBeNull();
    });
  });

  it('asks the page to edit an item', async () => {
    await render();
    const edited: unknown[] = [];

    fixture.componentInstance.editItem.subscribe((schedule) => edited.push(schedule));
    byId(host(fixture), 'edit-item')?.click();

    expect(edited).toHaveLength(1);
    expect(edited[0]).toMatchObject({ id: 's1' });
  });
});
