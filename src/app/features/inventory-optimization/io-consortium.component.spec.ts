import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core';
import { IoConsortiumComponent } from './io-consortium.component';
import { ConsortiumStore } from './io-consortium.store';
import { IoPurchaseDraftsComponent } from './io-purchase-drafts.component';
import { InventoryOptimizationStore } from './io.store';

function fakeStore() {
  return {
    consortia: signal([{ id: 'c-1', code: 'BUY', name: 'Buying group' }]),
    selected: signal<unknown>({
      id: 'c-1',
      code: 'BUY',
      name: 'Buying group',
      allocation_method: 'fixed_share',
      members: [],
      price_breaks: [{ item_sku: 'SKU-1', min_quantity: 100, unit_price: 9.5 }],
    }),
    members: signal([
      {
        id: 'm-1',
        member_name: 'Alpha',
        status: 'ACCEPTED',
        share_pct: 60,
        is_coordinator: true,
      },
      { id: 'm-2', member_name: 'Beta', status: 'INVITED', share_pct: null, is_coordinator: false },
    ]),
    unassigned: signal(40),
    invitations: signal([
      { id: 'i-1', consortium_code: 'X', consortium_name: 'Other', status: 'INVITED' },
    ]),
    ownStatements: signal([]),
    runs: signal([]),
    run: signal<unknown>({
      id: 'r-1',
      status: 'APPROVED',
      purchase_requisition_number: null,
      lines: [
        {
          id: 'l-1',
          item_sku: 'SKU-1',
          item_name: 'Bolt',
          total_quantity: 120,
          base_unit_price: 10,
          unit_price: 9.5,
          total_amount: 1140,
        },
      ],
    }),
    statements: signal([
      {
        member_tenant_id: 't-1',
        member_name: 'Alpha',
        demand_quantity: 120,
        base_amount: 1200,
        amount: 1140,
        savings_amount: 60,
      },
    ]),
    canApprove: signal(false),
    canOrder: signal(true),
    buyCandidates: signal([{ id: 'a', sku: 'SKU-1', name: 'Bolt', warehouse_name: 'ROM', suggested_po_qty: 20 }]),
    selectedCalculationIds: signal<string[]>(['a']),
    buyQuantity: signal(20),
    drafts: signal([]),
    loading: signal(false),
    busy: signal(false),
    feedback: signal(null),
    loadConsortia: vi.fn(),
    loadBuyCandidates: vi.fn(),
    select: vi.fn(),
    respond: vi.fn(),
    removeMember: vi.fn(),
    setShare: vi.fn(),
    decideRun: vi.fn(),
    generateRun: vi.fn(),
    createDrafts: vi.fn(),
    toggleCalculation: vi.fn(),
    selectAllCalculations: vi.fn(),
    createConsortium: vi.fn(),
    invite: vi.fn(),
    savePriceBreaks: vi.fn(),
    openRun: vi.fn(),
  };
}

describe('consortium components', () => {
  let store: ReturnType<typeof fakeStore>;

  beforeEach(() => {
    store = fakeStore();
    TestBed.configureTestingModule({
      providers: [
        provideNoopAnimations(),
        { provide: ConsortiumStore, useValue: store },
        { provide: InventoryOptimizationStore, useValue: { warehouseId: signal('w-1') } },
        {
          provide: I18nService,
          useValue: {
            translate: vi.fn((key: string) => key),
            instant: vi.fn((key: string) => key),
            currentLanguage: signal('en'),
          },
        },
      ],
    });
  });

  it('loads the consortia and lets the invited company accept or decline', () => {
    const fixture = TestBed.createComponent(IoConsortiumComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(store.loadConsortia).toHaveBeenCalled();
    (root.querySelector('[data-test="accept"]') as HTMLButtonElement).click();
    expect(store.respond).toHaveBeenCalledWith('i-1', 'accept');
    (root.querySelector('[data-test="decline"]') as HTMLButtonElement).click();
    expect(store.respond).toHaveBeenCalledWith('i-1', 'decline');
  });

  it('shows the members, the unassigned fixed share and the price break rows', () => {
    const fixture = TestBed.createComponent(IoConsortiumComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('[data-test="member-row"]')).toHaveLength(2);
    expect(root.querySelectorAll('[data-test="remove-member"]')).toHaveLength(1);
    expect(root.querySelector('[data-test="unassigned"]')).not.toBeNull();
    expect(root.querySelectorAll('[data-test="break-row"]')).toHaveLength(1);
  });

  it('shows the consolidated lines and statements and orders only an approved run', () => {
    const fixture = TestBed.createComponent(IoConsortiumComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('[data-test="run-line"]')).toHaveLength(1);
    expect(root.querySelectorAll('[data-test="statement-row"]')).toHaveLength(1);
    expect((root.querySelector('[data-test="approve-run"]') as HTMLButtonElement).disabled).toBe(
      true,
    );
    const order = root.querySelector('[data-test="order-run"]') as HTMLButtonElement;
    expect(order.disabled).toBe(false);
    order.click();
    expect(store.decideRun).toHaveBeenCalledWith('order');
  });

  it('lists the suggested purchase quantities and creates the requisition draft', () => {
    const fixture = TestBed.createComponent(IoPurchaseDraftsComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(store.loadBuyCandidates).toHaveBeenCalledWith('w-1');
    expect(root.querySelectorAll('[data-test="buy-row"]')).toHaveLength(1);
    const create = root.querySelector('[data-test="create-drafts"]') as HTMLButtonElement;
    expect(create.disabled).toBe(false);
    create.click();
    expect(store.createDrafts).toHaveBeenCalledWith('w-1');
  });

  it('shows the empty state when nothing is left to buy', () => {
    store.buyCandidates.set([]);
    store.selectedCalculationIds.set([]);
    const fixture = TestBed.createComponent(IoPurchaseDraftsComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-test="buy-empty"]')).not.toBeNull();
    expect((root.querySelector('[data-test="create-drafts"]') as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
