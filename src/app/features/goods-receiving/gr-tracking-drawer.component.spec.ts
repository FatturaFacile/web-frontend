import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GoodsReceivingApiService } from '@data-access/goods-receiving/goods-receiving-api.service';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { messageSpy, screenProviders, settle } from '../../../testing/supplier-portal';
import { poResult } from './goods-receiving.testing';
import { linesFromLookup, newTrackingDraft, TrackingDraft, WorkbenchLine } from './goods-receiving-workbench.util';
import { GrTrackingDrawerComponent } from './gr-tracking-drawer.component';

const serialLine = (): WorkbenchLine => ({
  ...linesFromLookup(poResult())[0],
  requirements: { lot_required: false, serial_required: true, expiry_required: false },
  receivedQuantity: 3,
});

const lotLine = (): WorkbenchLine => ({
  ...linesFromLookup(poResult())[0],
  requirements: { lot_required: true, serial_required: false, expiry_required: true },
  receivedQuantity: 10,
});

/** The protected signals the drawer keeps its working state in. */
interface DrawerState {
  issues: () => { key: string }[];
  rows: () => TrackingDraft[];
  duplicates: () => string[];
  serialText: { set: (value: string) => void };
}

describe('GrTrackingDrawerComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [...screenProviders(messageSpy()), { provide: GoodsReceivingApiService, useValue: { locations: vi.fn() } }],
    });
  });

  function create(line: WorkbenchLine): {
    component: GrTrackingDrawerComponent;
    applied: TrackingDraft[][];
    state: DrawerState;
    fixture: ComponentFixture<GrTrackingDrawerComponent>;
  } {
    const fixture = TestBed.createComponent(GrTrackingDrawerComponent);
    fixture.componentRef.setInput('line', line);
    const component = fixture.componentInstance;
    const applied: TrackingDraft[][] = [];
    component.applied.subscribe((rows) => applied.push(rows));
    fixture.detectChanges();
    // The drawer keeps its working state in protected signals: the spec reads them through a cast.
    return { component, applied, state: component as unknown as DrawerState, fixture };
  }

  it('starts a lot item with one empty row for the accepted quantity', async () => {
    const { state, fixture } = create(lotLine());
    await settle(fixture);

    expect(state.rows()).toHaveLength(1);
    expect(state.rows()[0].quantity).toBe(10);
    expect(state.issues().map((issue) => issue.key)).toEqual(['GR.VALIDATION.lotRequired', 'GR.VALIDATION.expiryRequired']);
  });

  it('does not apply lots that are incomplete or do not add up', async () => {
    const { component, applied, state, fixture } = create(lotLine());
    await settle(fixture);

    component.apply();
    expect(applied).toHaveLength(0);

    component.patchRow(state.rows()[0].key, { lotNumber: 'L1', expirationDate: '2027-01-31', quantity: 6 });
    expect(state.issues().map((issue) => issue.key)).toEqual(['GR.VALIDATION.trackingQuantityMismatch']);

    component.addRow();
    const second = state.rows()[1];
    component.patchRow(second.key, { lotNumber: 'L2', expirationDate: '2027-02-28', quantity: 4 });
    expect(state.issues()).toEqual([]);

    component.apply();
    expect(applied).toHaveLength(1);
    expect(applied[0].map((row) => [row.lotNumber, row.quantity])).toEqual([
      ['L1', 6],
      ['L2', 4],
    ]);
  });

  it('adds the pasted serial numbers one per line', async () => {
    const { component, state, fixture } = create(serialLine());
    await settle(fixture);

    state.serialText.set('S1\nS2\nS3');
    component.applySerials();

    expect(state.rows().map((row) => [row.serialNumber, row.quantity])).toEqual([
      ['S1', 1],
      ['S2', 1],
      ['S3', 1],
    ]);
    expect(state.issues()).toEqual([]);
  });

  it('detects duplicate serial numbers and blocks the apply', async () => {
    const { component, applied, state, fixture } = create(serialLine());
    await settle(fixture);

    state.serialText.set('S1\nS2\nS1');
    component.applySerials();
    await settle(fixture);

    expect(state.duplicates()).toEqual(['S1']);
    expect(state.issues().map((issue) => issue.key)).toContain('GR.VALIDATION.serialDuplicate');
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="serial-duplicates"]')).not.toBeNull();

    component.apply();
    expect(applied).toHaveLength(0);
  });

  it('wants as many serial numbers as accepted units', async () => {
    const { component, state, fixture } = create(serialLine());
    await settle(fixture);

    state.serialText.set('S1\nS2');
    component.applySerials();

    expect(state.issues().map((issue) => issue.key)).toEqual(['GR.VALIDATION.serialCountMismatch']);

    component.removeRow(state.rows()[0].key);
    expect(state.rows()).toHaveLength(1);
  });

  it('starts from the rows already on the line', async () => {
    const line = { ...lotLine(), trackingRows: [newTrackingDraft({ lotNumber: 'L9', expirationDate: '2027-05-01', quantity: 10 })] };
    const { state, fixture } = create(line);
    await settle(fixture);

    expect(state.rows().map((row) => row.lotNumber)).toEqual(['L9']);
    expect(state.issues()).toEqual([]);
  });
});
