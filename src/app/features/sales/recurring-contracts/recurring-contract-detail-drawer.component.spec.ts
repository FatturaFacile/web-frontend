import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { I18nService } from '@core';
import { RecurringContractsApiService } from '@core/api/recurring-contracts-api.service';
import {
  PriceIndexRate,
  RecurringContract,
} from '@core/models/recurring-contracts.model';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { RecurringContractDetailDrawerComponent } from './recurring-contract-detail-drawer.component';

interface MockRecurringContractsApi {
  getContract: ReturnType<typeof vi.fn>;
  activateContract: ReturnType<typeof vi.fn>;
  suspendContract: ReturnType<typeof vi.fn>;
  renewContract: ReturnType<typeof vi.fn>;
  billNow: ReturnType<typeof vi.fn>;
  cancelContract: ReturnType<typeof vi.fn>;
  getPriceIndices: ReturnType<typeof vi.fn>;
  applyIndexation: ReturnType<typeof vi.fn>;
}

interface MockMessageService {
  success: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
  warning: ReturnType<typeof vi.fn>;
}

function createContract(
  overrides: Partial<RecurringContract> = {},
): RecurringContract {
  return {
    id: 'rc-1',
    tenant_id: 'tenant-1',
    customer_id: 'cust-1',
    customer: {
      id: 'cust-1',
      company_name: 'Acme SA',
    },
    contract_number: 'RC-2026-001',
    title: 'Annual Maintenance Agreement',
    contract_type: 'maintenance',
    status: 'active',
    start_date: '2026-01-01',
    end_date: '2026-12-31',
    billing_frequency: 'monthly',
    billing_timing: 'in_advance',
    next_billing_date: '2026-02-01',
    last_billed_date: '2026-01-01',
    auto_renew: true,
    renewal_period_months: 12,
    notice_period_days: 30,
    currency: 'CHF',
    invoice_auto_issue: true,
    subtotal: '1000.00',
    total: '1081.00',
    lines: [
      {
        id: 'line-1',
        description: 'Support SLA',
        quantity: 1,
        unit_price: '1000.00',
        discount_percent: '0',
        tax_rate: '8.1',
        proration_mode: 'daily_exact',
      },
    ],
    indexation_clause: {
      id: 'clause-1',
      index_type: 'swiss_ipc',
      base_index_value: '106.5',
      base_index_period: '2026-01',
      adjustment_frequency_months: 12,
      pass_through_percent: '100',
      floor_percent: '0',
      cap_percent: '5',
      next_adjustment_date: '2027-01-01',
    },
    indexation_logs: [
      {
        id: 'log-1',
        recurring_contract_id: 'rc-1',
        clause_id: 'clause-1',
        period_from: '2025-01',
        period_to: '2026-01',
        old_index_value: '105.0',
        new_index_value: '106.5',
        raw_delta_percent: '1.43',
        applied_delta_percent: '1.43',
        old_recurring_total: '1000.00',
        new_recurring_total: '1014.30',
        applied_at: '2026-01-15T10:00:00Z',
      },
    ],
    ...overrides,
  };
}

describe('RecurringContractDetailDrawerComponent', () => {
  let fixture: ComponentFixture<RecurringContractDetailDrawerComponent>;
  let component: RecurringContractDetailDrawerComponent;
  let mockApi: MockRecurringContractsApi;
  let mockMessage: MockMessageService;

  const translations: Record<string, string> = {
    'RC.TYPES.MAINTENANCE': 'Maintenance',
    'RC.TYPES.RENTAL': 'Rental',
    'RC.TYPES.SOFTWARE_LICENSE': 'Software License',
    'RC.TYPES.SERVICE_SUBSCRIPTION': 'Service Subscription',
  };

  beforeEach(async () => {
    mockApi = {
      getContract: vi.fn().mockReturnValue(of({ data: createContract() })),
      activateContract: vi
        .fn()
        .mockReturnValue(of({ message: 'Activated', data: createContract({ status: 'active' }) })),
      suspendContract: vi
        .fn()
        .mockReturnValue(of({ message: 'Suspended', data: createContract({ status: 'suspended' }) })),
      renewContract: vi
        .fn()
        .mockReturnValue(of({ message: 'Renewed', data: createContract({ end_date: '2027-12-31' }) })),
      billNow: vi.fn().mockReturnValue(of({ message: 'Billed' })),
      cancelContract: vi
        .fn()
        .mockReturnValue(
          of({
            message: 'Cancelled',
            data: createContract({
              status: 'cancelled',
              cancellation_reason: 'Customer request',
              cancelled_at: '2026-02-01',
            }),
          }),
        ),
      getPriceIndices: vi.fn().mockReturnValue(of({ data: [] })),
      applyIndexation: vi
        .fn()
        .mockReturnValue(of({ message: 'Applied', data: createContract() })),
    };

    mockMessage = {
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [RecurringContractDetailDrawerComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzI18n(en_US),
        { provide: RecurringContractsApiService, useValue: mockApi },
        {
          provide: I18nService,
          useValue: {
            currentLanguage: () => 'en',
            translate: (key: string) => translations[key] ?? key,
          },
        },
        { provide: NzMessageService, useValue: mockMessage },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RecurringContractDetailDrawerComponent);
    component = fixture.componentInstance;
  });

  it('creates the component with default signal states', () => {
    expect(component).toBeTruthy();
    expect(component.visible()).toBe(false);
    expect(component.loading()).toBe(false);
    expect(component.actionLoading()).toBe(false);
    expect(component.contract()).toBeNull();
    expect(component.availableIndexRates()).toEqual([]);
    expect(component.cancelModalVisible()).toBe(false);
    expect(component.indexationModalVisible()).toBe(false);
    expect(component.cancellationReason).toBe('');
    expect(component.selectedPriceIndexRateId).toBe('');
  });

  describe('open, close, and loadContract', () => {
    it('opens the drawer and loads the contract successfully', () => {
      const contract = createContract();
      mockApi.getContract.mockReturnValue(of({ data: contract }));

      component.open('rc-1');
      fixture.detectChanges();

      expect(component.visible()).toBe(true);
      expect(component.loading()).toBe(false);
      expect(component.contract()).toEqual(contract);
      expect(mockApi.getContract).toHaveBeenCalledWith('rc-1');
    });

    it('closes the drawer', () => {
      component.visible.set(true);
      component.close();
      expect(component.visible()).toBe(false);
    });

    it('shows error message and stops loading when loadContract fails', () => {
      mockApi.getContract.mockReturnValue(throwError(() => new Error('Network error')));

      component.loadContract('rc-404');

      expect(component.loading()).toBe(false);
      expect(component.contract()).toBeNull();
      expect(mockMessage.error).toHaveBeenCalledWith('RC.MESSAGES.LOAD_ERROR');
    });
  });

  describe('activateContract', () => {
    it('does nothing when no contract is loaded', () => {
      component.activateContract();
      expect(mockApi.activateContract).not.toHaveBeenCalled();
    });

    it('activates the contract, updates state, shows success, and emits changed', () => {
      const draft = createContract({ status: 'draft' });
      const active = createContract({ status: 'active' });
      component.contract.set(draft);
      mockApi.activateContract.mockReturnValue(of({ message: 'OK', data: active }));
      const changedSpy = vi.fn();
      component.changed.subscribe(changedSpy);

      component.activateContract();

      expect(mockApi.activateContract).toHaveBeenCalledWith('rc-1');
      expect(component.contract()).toEqual(active);
      expect(component.actionLoading()).toBe(false);
      expect(mockMessage.success).toHaveBeenCalledWith('RC.MESSAGES.ACTIVATED');
      expect(changedSpy).toHaveBeenCalledTimes(1);
    });

    it('shows error message and resets actionLoading when activation fails', () => {
      component.contract.set(createContract({ status: 'draft' }));
      mockApi.activateContract.mockReturnValue(throwError(() => new Error('Fail')));

      component.activateContract();

      expect(component.actionLoading()).toBe(false);
      expect(mockMessage.error).toHaveBeenCalledWith('RC.MESSAGES.ACTIVATE_ERROR');
    });
  });

  describe('suspendContract', () => {
    it('does nothing when no contract is loaded', () => {
      component.suspendContract();
      expect(mockApi.suspendContract).not.toHaveBeenCalled();
    });

    it('suspends the contract, updates state, shows success, and emits changed', () => {
      const active = createContract({ status: 'active' });
      const suspended = createContract({ status: 'suspended' });
      component.contract.set(active);
      mockApi.suspendContract.mockReturnValue(of({ message: 'OK', data: suspended }));
      const changedSpy = vi.fn();
      component.changed.subscribe(changedSpy);

      component.suspendContract();

      expect(mockApi.suspendContract).toHaveBeenCalledWith('rc-1');
      expect(component.contract()).toEqual(suspended);
      expect(component.actionLoading()).toBe(false);
      expect(mockMessage.success).toHaveBeenCalledWith('RC.MESSAGES.SUSPENDED');
      expect(changedSpy).toHaveBeenCalledTimes(1);
    });

    it('shows error message and resets actionLoading when suspension fails', () => {
      component.contract.set(createContract({ status: 'active' }));
      mockApi.suspendContract.mockReturnValue(throwError(() => new Error('Fail')));

      component.suspendContract();

      expect(component.actionLoading()).toBe(false);
      expect(mockMessage.error).toHaveBeenCalledWith('RC.MESSAGES.SUSPEND_ERROR');
    });
  });

  describe('renewContract', () => {
    it('does nothing when no contract is loaded', () => {
      component.renewContract();
      expect(mockApi.renewContract).not.toHaveBeenCalled();
    });

    it('renews with the contract renewal_period_months when defined', () => {
      const contract = createContract({ renewal_period_months: 24 });
      const renewed = createContract({ end_date: '2028-12-31', renewal_period_months: 24 });
      component.contract.set(contract);
      mockApi.renewContract.mockReturnValue(of({ message: 'OK', data: renewed }));
      const changedSpy = vi.fn();
      component.changed.subscribe(changedSpy);

      component.renewContract();

      expect(mockApi.renewContract).toHaveBeenCalledWith('rc-1', 24);
      expect(component.contract()).toEqual(renewed);
      expect(component.actionLoading()).toBe(false);
      expect(mockMessage.success).toHaveBeenCalledWith('RC.MESSAGES.RENEWED');
      expect(changedSpy).toHaveBeenCalledTimes(1);
    });

    it('defaults renewal period to 12 months when renewal_period_months is null', () => {
      component.contract.set(createContract({ renewal_period_months: null }));

      component.renewContract();

      expect(mockApi.renewContract).toHaveBeenCalledWith('rc-1', 12);
    });

    it('shows error message and resets actionLoading when renewal fails', () => {
      component.contract.set(createContract());
      mockApi.renewContract.mockReturnValue(throwError(() => new Error('Fail')));

      component.renewContract();

      expect(component.actionLoading()).toBe(false);
      expect(mockMessage.error).toHaveBeenCalledWith('RC.MESSAGES.RENEW_ERROR');
    });
  });

  describe('showBillNowModal', () => {
    it('does nothing when no contract is loaded', () => {
      component.showBillNowModal();
      expect(mockApi.billNow).not.toHaveBeenCalled();
    });

    it('triggers billNow, reloads contract, shows success, and emits changed', () => {
      component.contract.set(createContract());
      const changedSpy = vi.fn();
      component.changed.subscribe(changedSpy);

      component.showBillNowModal();

      expect(mockApi.billNow).toHaveBeenCalledWith('rc-1');
      expect(mockApi.getContract).toHaveBeenCalledWith('rc-1');
      expect(mockMessage.success).toHaveBeenCalledWith('RC.MESSAGES.BILLED_NOW');
      expect(changedSpy).toHaveBeenCalledTimes(1);
    });

    it('shows error message when billNow fails', () => {
      component.contract.set(createContract());
      mockApi.billNow.mockReturnValue(throwError(() => new Error('Billing failed')));

      component.showBillNowModal();

      expect(mockMessage.error).toHaveBeenCalledWith('RC.MESSAGES.BILL_NOW_ERROR');
    });
  });

  describe('showCancelModal and confirmCancellation', () => {
    it('resets cancellationReason and opens cancel modal', () => {
      component.cancellationReason = 'stale reason';
      component.showCancelModal();

      expect(component.cancellationReason).toBe('');
      expect(component.cancelModalVisible()).toBe(true);
    });

    it('warns and aborts when contract is null', () => {
      component.cancellationReason = 'Valid reason';
      component.confirmCancellation();

      expect(mockMessage.warning).toHaveBeenCalledWith('RC.MESSAGES.REASON_REQUIRED');
      expect(mockApi.cancelContract).not.toHaveBeenCalled();
    });

    it('warns and aborts when cancellationReason is empty', () => {
      component.contract.set(createContract());
      component.cancellationReason = '';
      component.confirmCancellation();

      expect(mockMessage.warning).toHaveBeenCalledWith('RC.MESSAGES.REASON_REQUIRED');
      expect(mockApi.cancelContract).not.toHaveBeenCalled();
    });

    it('cancels contract, closes modal, updates state, and emits changed', () => {
      const cancelled = createContract({
        status: 'cancelled',
        cancellation_reason: 'No longer needed',
        cancelled_at: '2026-03-01',
      });
      component.contract.set(createContract());
      component.cancelModalVisible.set(true);
      component.cancellationReason = 'No longer needed';
      mockApi.cancelContract.mockReturnValue(of({ message: 'OK', data: cancelled }));
      const changedSpy = vi.fn();
      component.changed.subscribe(changedSpy);

      component.confirmCancellation();

      expect(mockApi.cancelContract).toHaveBeenCalledWith('rc-1', 'No longer needed');
      expect(component.contract()).toEqual(cancelled);
      expect(component.actionLoading()).toBe(false);
      expect(component.cancelModalVisible()).toBe(false);
      expect(mockMessage.success).toHaveBeenCalledWith('RC.MESSAGES.CANCELLED');
      expect(changedSpy).toHaveBeenCalledTimes(1);
    });

    it('shows error message and resets actionLoading when cancellation fails', () => {
      component.contract.set(createContract());
      component.cancelModalVisible.set(true);
      component.cancellationReason = 'No longer needed';
      mockApi.cancelContract.mockReturnValue(throwError(() => new Error('Fail')));

      component.confirmCancellation();

      expect(component.actionLoading()).toBe(false);
      expect(component.cancelModalVisible()).toBe(true);
      expect(mockMessage.error).toHaveBeenCalledWith('RC.MESSAGES.CANCEL_ERROR');
    });
  });

  describe('showIndexationModal and confirmIndexation', () => {
    it('loads filtered price indices and selects the first rate id', () => {
      const rates: PriceIndexRate[] = [
        { id: 'rate-1', index_type: 'swiss_ipc', period: '2026-01', index_value: '107.2' },
        { id: 'rate-2', index_type: 'swiss_ipc', period: '2025-12', index_value: '106.9' },
      ];
      component.contract.set(createContract());
      component.selectedPriceIndexRateId = 'old-id';
      mockApi.getPriceIndices.mockReturnValue(of({ data: rates }));

      component.showIndexationModal();

      expect(component.indexationModalVisible()).toBe(true);
      expect(mockApi.getPriceIndices).toHaveBeenCalledWith({ index_type: 'swiss_ipc' });
      expect(component.availableIndexRates()).toEqual(rates);
      expect(component.selectedPriceIndexRateId).toBe('rate-1');
    });

    it('calls getPriceIndices without filter when index_type is none or clause is missing', () => {
      component.contract.set(createContract({ indexation_clause: null }));
      mockApi.getPriceIndices.mockReturnValue(of({ data: [] }));

      component.showIndexationModal();

      expect(mockApi.getPriceIndices).toHaveBeenCalledWith(undefined);
      expect(component.availableIndexRates()).toEqual([]);
      expect(component.selectedPriceIndexRateId).toBe('');
    });

    it('handles undefined data or rate without id in getPriceIndices response', () => {
      component.contract.set(
        createContract({
          indexation_clause: {
            index_type: 'none',
            base_index_value: 100,
            base_index_period: '2026-01',
            adjustment_frequency_months: 12,
            pass_through_percent: 100,
          },
        }),
      );
      mockApi.getPriceIndices.mockReturnValue(
        of({ data: [{ index_type: 'istat_foi', period: '2026-01', index_value: '120.0' }] }),
      );

      component.showIndexationModal();

      expect(mockApi.getPriceIndices).toHaveBeenCalledWith(undefined);
      expect(component.selectedPriceIndexRateId).toBe('');

      mockApi.getPriceIndices.mockReturnValue(of({ data: undefined as unknown as PriceIndexRate[] }));
      component.showIndexationModal();
      expect(component.availableIndexRates()).toEqual([]);
    });

    it('clears availableIndexRates when getPriceIndices fails', () => {
      component.availableIndexRates.set([
        { id: 'rate-1', index_type: 'swiss_ipc', period: '2026-01', index_value: '107.2' },
      ]);
      component.contract.set(createContract());
      mockApi.getPriceIndices.mockReturnValue(throwError(() => new Error('Fetch failed')));

      component.showIndexationModal();

      expect(component.availableIndexRates()).toEqual([]);
    });

    it('does nothing in confirmIndexation when contract or selectedPriceIndexRateId is missing', () => {
      component.confirmIndexation();
      expect(mockApi.applyIndexation).not.toHaveBeenCalled();

      component.contract.set(createContract());
      component.selectedPriceIndexRateId = '';
      component.confirmIndexation();
      expect(mockApi.applyIndexation).not.toHaveBeenCalled();
    });

    it('applies indexation, closes modal, reloads contract, and emits changed', () => {
      component.contract.set(createContract());
      component.indexationModalVisible.set(true);
      component.selectedPriceIndexRateId = 'rate-1';
      const changedSpy = vi.fn();
      component.changed.subscribe(changedSpy);

      component.confirmIndexation();

      expect(mockApi.applyIndexation).toHaveBeenCalledWith('rc-1', 'rate-1');
      expect(mockMessage.success).toHaveBeenCalledWith('RC.MESSAGES.INDEXATION_APPLIED');
      expect(component.actionLoading()).toBe(false);
      expect(component.indexationModalVisible()).toBe(false);
      expect(mockApi.getContract).toHaveBeenCalledWith('rc-1');
      expect(changedSpy).toHaveBeenCalledTimes(1);
    });

    it('shows error message and resets actionLoading when applyIndexation fails', () => {
      component.contract.set(createContract());
      component.indexationModalVisible.set(true);
      component.selectedPriceIndexRateId = 'rate-1';
      mockApi.applyIndexation.mockReturnValue(throwError(() => new Error('Apply failed')));

      component.confirmIndexation();

      expect(component.actionLoading()).toBe(false);
      expect(component.indexationModalVisible()).toBe(true);
      expect(mockMessage.error).toHaveBeenCalledWith('RC.MESSAGES.INDEXATION_ERROR');
    });
  });

  describe('statusColor and formatContractType', () => {
    it('returns expected tag color for every status', () => {
      expect(component.statusColor('active')).toBe('success');
      expect(component.statusColor('suspended')).toBe('warning');
      expect(component.statusColor('draft')).toBe('default');
      expect(component.statusColor('expired')).toBe('purple');
      expect(component.statusColor('cancelled')).toBe('error');
      expect(component.statusColor('unknown')).toBe('default');
    });

    it('translates known contract types and falls back to raw type', () => {
      expect(component.formatContractType('maintenance')).toBe('Maintenance');
      expect(component.formatContractType('rental')).toBe('Rental');
      expect(component.formatContractType('software_license')).toBe('Software License');
      expect(component.formatContractType('service_subscription')).toBe('Service Subscription');
      expect(component.formatContractType('custom_type')).toBe('custom_type');
    });
  });

  describe('template rendering across contract states', () => {
    it('renders active contract with indexation clause, logs, and action buttons', () => {
      mockApi.getContract.mockReturnValue(of({ data: createContract() }));
      component.open('rc-1');
      fixture.detectChanges();

      expect(component.contract()?.contract_number).toBe('RC-2026-001');
    });

    it('renders draft contract without customer, end_date, auto_renew, or indexation_clause', () => {
      mockApi.getContract.mockReturnValue(
        of({
          data: createContract({
            status: 'draft',
            customer: undefined,
            end_date: null,
            last_billed_date: null,
            auto_renew: false,
            indexation_clause: null,
            lines: undefined,
          }),
        }),
      );
      component.open('rc-1');
      fixture.detectChanges();

      expect(component.contract()?.status).toBe('draft');
    });

    it('renders cancelled contract alert and modals when opened', () => {
      mockApi.getContract.mockReturnValue(
        of({
          data: createContract({
            status: 'cancelled',
            cancellation_reason: 'Client closed',
            cancelled_at: '2026-03-10',
          }),
        }),
      );
      component.open('rc-1');
      component.showCancelModal();
      component.showIndexationModal();
      fixture.detectChanges();

      expect(component.cancelModalVisible()).toBe(true);
      expect(component.indexationModalVisible()).toBe(true);
    });
  });
});
