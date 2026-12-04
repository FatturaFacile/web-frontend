import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { I18nService } from '@core/i18n';
import { RfqApiService } from '@data-access/procurement/rfq-api.service';
import { RfqSummary } from '@domain/procurement/rfq.models';
import { RfqStore } from '@features/procurement/rfq/rfq.store';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { icons } from '../../../icons-provider';
import { RfqListPageComponent } from './rfq-list-page.component';

function rfq(overrides: Partial<RfqSummary>): RfqSummary {
  return {
    id: 'rfq-1',
    rfq_number: 'RFQ-2026-000001',
    title: 'Precision bearings',
    description: null,
    status: 'bidding_open',
    purchase_requisition_id: null,
    issue_date: '2026-11-01',
    response_deadline: '2026-12-01',
    submission_deadline: '2026-12-01T12:00:00Z',
    expected_delivery_date: null,
    currency: 'EUR',
    currency_code: 'EUR',
    incoterms: null,
    evaluation_weights: { price_weight: 60, lead_time_weight: 25, supplier_rating_weight: 15 },
    sealed_bidding: false,
    is_sealed: false,
    buyer_user_id: null,
    award_mode: null,
    awarded_supplier_id: null,
    awarded_quote_id: null,
    purchase_order_id: null,
    awarded_at: null,
    notes: null,
    created_at: null,
    lines_count: 2,
    invited_count: 4,
    bids_received_count: 1,
    ...overrides,
  };
}

describe('RfqListPageComponent', () => {
  let fixture: ComponentFixture<RfqListPageComponent>;
  let component: RfqListPageComponent;
  let storeMock: {
    rfqs: ReturnType<typeof signal<RfqSummary[]>>;
    loadingList: ReturnType<typeof signal<boolean>>;
    busy: ReturnType<typeof signal<boolean>>;
    error: ReturnType<typeof signal<string | null>>;
    page: ReturnType<typeof signal<number>>;
    perPage: ReturnType<typeof signal<number>>;
    total: ReturnType<typeof signal<number>>;
    loadList: ReturnType<typeof vi.fn>;
    setFilters: ReturnType<typeof vi.fn>;
    setBusy: ReturnType<typeof vi.fn>;
  };
  let apiMock: {
    publishRfq: ReturnType<typeof vi.fn>;
    extendDeadline: ReturnType<typeof vi.fn>;
    cancelRfq: ReturnType<typeof vi.fn>;
  };
  let messageMock: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    storeMock = {
      rfqs: signal([rfq({}), rfq({ id: 'rfq-2', rfq_number: 'RFQ-2026-000002', status: 'draft', bids_received_count: 0 })]),
      loadingList: signal(false),
      busy: signal(false),
      error: signal<string | null>(null),
      page: signal(1),
      perPage: signal(20),
      total: signal(2),
      loadList: vi.fn().mockReturnValue(of([])),
      setFilters: vi.fn(),
      setBusy: vi.fn(),
    };
    apiMock = {
      publishRfq: vi.fn().mockReturnValue(of({ data: {} })),
      extendDeadline: vi.fn().mockReturnValue(of({ data: {} })),
      cancelRfq: vi.fn().mockReturnValue(of({ data: {} })),
    };
    messageMock = { success: vi.fn(), error: vi.fn() };

    TestBed.configureTestingModule({
      imports: [RfqListPageComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        provideNzDateFnsAdapter(),
        { provide: RfqStore, useValue: storeMock },
        { provide: RfqApiService, useValue: apiMock },
        { provide: NzMessageService, useValue: messageMock },
        {
          provide: I18nService,
          useValue: {
            currentLanguage: signal<'en'>('en'),
            translate: vi.fn((key: string) => key),
            instant: vi.fn((key: string) => key),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(RfqListPageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the list on init and renders one row per RFQ', () => {
    expect(storeMock.loadList).toHaveBeenCalledTimes(1);

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('RFQ-2026-000001');
    expect(text).toContain('RFQ-2026-000002');
  });

  it('resets to the first page when the status or the search term changes', () => {
    component.onStatusChange('awarded');
    expect(storeMock.setFilters).toHaveBeenLastCalledWith('awarded', '');
    expect(storeMock.loadList).toHaveBeenLastCalledWith({ page: 1 });

    component.onSearchChange('bearings');
    expect(storeMock.setFilters).toHaveBeenLastCalledWith('awarded', 'bearings');
    expect(storeMock.loadList).toHaveBeenLastCalledWith({ page: 1 });
  });

  it('forwards pagination changes to the store', () => {
    component.onPageChange(3);
    expect(storeMock.loadList).toHaveBeenLastCalledWith({ page: 3 });

    component.onPageSizeChange(50);
    expect(storeMock.loadList).toHaveBeenLastCalledWith({ page: 1, per_page: 50 });
  });

  it('navigates to the wizard when creating a new RFQ', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    component.createNewRfq();

    expect(navigate).toHaveBeenCalledWith(['/procurement/rfqs/new']);
  });

  it('publishes an RFQ, confirms with a message and reloads the list', () => {
    component.publishRfq(rfq({ id: 'rfq-2', status: 'draft' }));

    expect(apiMock.publishRfq).toHaveBeenCalledWith('rfq-2');
    expect(messageMock.success).toHaveBeenCalledWith('RFQ.PUBLISH_SUCCESS');
    expect(storeMock.setBusy).toHaveBeenLastCalledWith(false);
    expect(storeMock.loadList).toHaveBeenCalledTimes(2);
  });

  it('shows an error message and releases the busy flag when publishing fails', () => {
    apiMock.publishRfq.mockReturnValueOnce(throwError(() => new Error('boom')));

    component.publishRfq(rfq({ id: 'rfq-2', status: 'draft' }));

    expect(messageMock.error).toHaveBeenCalledWith('RFQ.LOAD_ERROR');
    expect(storeMock.setBusy).toHaveBeenLastCalledWith(false);
    expect(storeMock.loadList).toHaveBeenCalledTimes(1);
  });

  it('extends the deadline with an ISO timestamp and closes the modal', () => {
    component.openExtendModal(rfq({}));
    expect(component.extendModalVisible()).toBe(true);
    expect(component.extendDeadlineValue()).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);

    component.extendDeadlineValue.set('2026-12-20T10:00');
    component.confirmExtendDeadline();

    expect(apiMock.extendDeadline).toHaveBeenCalledWith('rfq-1', new Date('2026-12-20T10:00').toISOString());
    expect(component.extendModalVisible()).toBe(false);
    expect(messageMock.success).toHaveBeenCalledWith('RFQ.EXTEND_SUCCESS');
  });

  it('ignores an extension without a target or with an invalid date', () => {
    component.confirmExtendDeadline();

    component.openExtendModal(rfq({}));
    component.extendDeadlineValue.set('not-a-date');
    component.confirmExtendDeadline();

    expect(apiMock.extendDeadline).not.toHaveBeenCalled();
  });

  it('cancels an RFQ with a trimmed reason, or null when none is given', () => {
    component.openCancelModal(rfq({}));
    component.cancelReason.set('  duplicate tender  ');
    component.confirmCancelRfq();

    expect(apiMock.cancelRfq).toHaveBeenCalledWith('rfq-1', 'duplicate tender');
    expect(component.cancelModalVisible()).toBe(false);

    component.openCancelModal(rfq({ id: 'rfq-2' }));
    component.confirmCancelRfq();

    expect(apiMock.cancelRfq).toHaveBeenLastCalledWith('rfq-2', null);
  });

  it('only allows extending open RFQs and cancelling those not yet closed', () => {
    expect(component.isExtendable('bidding_open')).toBe(true);
    expect(component.isExtendable('draft')).toBe(false);
    expect(component.isExtendable('awarded')).toBe(false);
    expect(component.isCancellable('bidding_open')).toBe(true);
    expect(component.isCancellable('awarded')).toBe(false);
    expect(component.isCancellable('cancelled')).toBe(false);
  });

  it('computes the supplier response percentage without exceeding 100', () => {
    expect(component.responsePercent(rfq({ invited_count: 4, bids_received_count: 1 }))).toBe(25);
    expect(component.responsePercent(rfq({ invited_count: 0, bids_received_count: 3 }))).toBe(0);
    expect(component.responsePercent(rfq({ invited_count: 2, bids_received_count: 5 }))).toBe(100);
  });

  it('maps statuses to translation keys and tag colours', () => {
    expect(component.statusLabelKey('bidding_open')).toBe('RFQ.STATUS_BIDDING_OPEN');
    expect(component.statusTagColor('awarded')).toBe('success');
    expect(component.statusTagColor('cancelled')).toBe('error');
    expect(component.statusTagColor('draft')).toBe('default');
  });

  it('shows an expired countdown for a deadline in the past', () => {
    expect(component.deadlineCountdown('2020-01-01T00:00:00Z')).toBe('RFQ.COUNTDOWN_EXPIRED');
    expect(component.deadlineCountdown('invalid')).toBe('');
  });
});
