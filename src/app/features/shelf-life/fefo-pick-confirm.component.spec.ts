import { WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ShelfLifeApiService, ShelfLifeOverrideReason, ShelfLifePickLine } from '@core';
import { inventoryTestProviders } from '../inventory/shared/inventory-valuation.testing';
import { FefoPickConfirmComponent } from './fefo-pick-confirm.component';

interface Internals {
  quantity: WritableSignal<number | null>;
  reasonCode: WritableSignal<ShelfLifeOverrideReason | null>;
  notes: WritableSignal<string>;
  authorizerMode: WritableSignal<'self' | 'other'>;
  authorizerId: WritableSignal<string>;
  authorizerPassword: WritableSignal<string>;
  titleKey(): string;
  canSubmit(): boolean;
  denied(): boolean;
  submit(): Promise<void>;
  store: { refusal(): { kind: string } | null };
}

const LINE: ShelfLifePickLine = {
  id: 'line-1',
  stock_pick_list_id: 'pl-1',
  stock_item_id: 'i-1',
  warehouse_bin_id: 'b-1',
  lot_id: 'lot-2',
  quantity_to_pick: '10.0000',
  quantity_picked: '4.0000',
  status: 'pending',
};

describe('FefoPickConfirmComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  function setup() {
    api = { confirmPick: vi.fn() };
    TestBed.configureTestingModule({
      imports: [FefoPickConfirmComponent],
      providers: [...inventoryTestProviders(), { provide: ShelfLifeApiService, useValue: api }],
    });
    const fixture = TestBed.createComponent(FefoPickConfirmComponent);
    fixture.componentRef.setInput('pickListId', 'pl-1');
    fixture.componentRef.setInput('line', LINE);
    fixture.detectChanges();
    const internals = fixture.componentInstance as unknown as Internals;
    const confirmed = vi.fn();
    fixture.componentInstance.confirmed.subscribe(confirmed);
    return { fixture, internals, confirmed };
  }

  beforeEach(() => {
    TestBed.resetTestingModule();
  });

  it('starts from the quantity still to pick', () => {
    const { internals } = setup();

    expect(internals.quantity()).toBe(6);
    expect(internals.titleKey()).toBe('shelfLife.pick.confirm');
    expect(internals.canSubmit()).toBe(true);
  });

  it('shows the hard-block variant on a 422 and resubmits the same call with the override', async () => {
    const { internals, confirmed } = setup();
    api['confirmPick'].mockReturnValueOnce(
      of({
        kind: 'hard_block',
        problem: { code: 'shelf_life.hard_block', severity: 'hard_block', requires_override: true, violations: [] },
      }),
    );

    await internals.submit();
    expect(internals.store.refusal()?.kind).toBe('hard_block');
    expect(internals.titleKey()).toBe('shelfLife.pick.hardBlockTitle');
    expect(api['confirmPick']).toHaveBeenLastCalledWith('pl-1', 'line-1', { quantity: 6 });

    // The override form needs a reason and a justification of at least 5 characters.
    expect(internals.canSubmit()).toBe(false);
    internals.reasonCode.set('customer_agreement');
    internals.notes.set('abc');
    expect(internals.canSubmit()).toBe(false);
    internals.notes.set('Agreed with the buyer');
    expect(internals.canSubmit()).toBe(true);

    api['confirmPick'].mockReturnValueOnce(
      of({ kind: 'confirmed', line: { ...LINE, status: 'picked' }, withOverride: true }),
    );
    await internals.submit();

    expect(api['confirmPick']).toHaveBeenLastCalledWith('pl-1', 'line-1', {
      quantity: 6,
      override: { reason_code: 'customer_agreement', justification_notes: 'Agreed with the buyer' },
    });
    expect(confirmed).toHaveBeenCalledWith(
      expect.objectContaining({ withOverride: true }),
    );
  });

  it('shows the manager-override variant on a 409', async () => {
    const { internals } = setup();
    api['confirmPick'].mockReturnValueOnce(
      of({ kind: 'confirmation_required', problem: { code: 'shelf_life.confirmation_required', requires_override: true } }),
    );

    await internals.submit();

    expect(internals.store.refusal()?.kind).toBe('confirmation_required');
    expect(internals.titleKey()).toBe('shelfLife.pick.warnTitle');
  });

  it('asks for the id and the password of another manager, and shows the refusal on a 403', async () => {
    const { internals } = setup();
    api['confirmPick'].mockReturnValueOnce(of({ kind: 'hard_block', problem: { requires_override: true } }));
    await internals.submit();

    internals.reasonCode.set('manager_exception');
    internals.notes.set('Exception granted');
    internals.authorizerMode.set('other');
    expect(internals.canSubmit()).toBe(false);
    internals.authorizerId.set('u-9');
    internals.authorizerPassword.set('secret-for-test');
    expect(internals.canSubmit()).toBe(true);

    api['confirmPick'].mockReturnValueOnce(of({ kind: 'not_authorized', problem: null }));
    await internals.submit();

    expect(api['confirmPick']).toHaveBeenLastCalledWith(
      'pl-1',
      'line-1',
      expect.objectContaining({
        override: expect.objectContaining({ authorizer_id: 'u-9', authorizer_password: 'secret-for-test' }),
      }),
    );
    expect(internals.denied()).toBe(true);
    expect(internals.authorizerPassword()).toBe('');
    expect(internals.store.refusal()?.kind).toBe('hard_block');
  });
});
