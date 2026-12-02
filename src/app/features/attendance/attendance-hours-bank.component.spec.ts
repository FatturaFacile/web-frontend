import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AttendanceApiService,
  PermissionsService,
  TranslateService,
} from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { AttendanceDirectory } from './attendance-directory.service';
import { AttendanceHoursBankComponent } from './attendance-hours-bank.component';
import { employee, ledger, wrap } from './attendance.testing';

describe('AttendanceHoursBankComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(async () => {
    api = {
      getTimeBank: vi.fn(() =>
        of(
          wrap({
            employee,
            ledger: ledger(),
            transactions: [],
            meal_vouchers_month: 0,
            telework: {
              applicable: false,
              telework_days: 0,
              working_days: 0,
              percentage: 0,
              maximum_percentage: 25,
              warning_percentage: 20,
              year: 2026,
            },
          }),
        ),
      ),
      getTimeBankLedger: vi.fn(() =>
        of({
          success: true,
          message: 'ok',
          data: [
            {
              id: 'tx-1',
              daily_attendance_timesheet_id: null,
              monthly_closure_id: null,
              bucket: 'gleitzeit',
              type: 'accrual',
              minutes: 45,
              balance_after_minutes: 120,
              effective_date: '2026-03-02',
              reason_code: 'daily_overtime',
              notes: 'Approved',
            },
          ],
          meta: { current_page: 1, per_page: 25, total: 1, last_page: 1 },
        }),
      ),
      adjustTimeBank: vi.fn(() => of(wrap({ transaction: {}, ledger: ledger() }))),
    };

    await TestBed.configureTestingModule({
      imports: [AttendanceHoursBankComponent],
      providers: [
        provideRouter([]),
        { provide: AttendanceApiService, useValue: api },
        {
          provide: AttendanceDirectory,
          useValue: {
            loading: () => false,
            employees: () => [{ id: 'e-1', name: 'Mario Rossi', number: '001' }],
            load: vi.fn(() => Promise.resolve()),
          },
        },
        { provide: PermissionsService, useValue: { canRead: () => true } },
        {
          provide: TranslateService,
          useValue: { instant: (k: string) => k, translate: (k: string) => k, locale: () => 'en' },
        },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();
  });

  it('loads the hours bank summary and ledger transactions on init', async () => {
    const fixture = TestBed.createComponent(AttendanceHoursBankComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api['getTimeBank']).toHaveBeenCalledWith('me');
    expect(api['getTimeBankLedger']).toHaveBeenCalled();
    expect(fixture.componentInstance.store.transactions().length).toBe(1);
  });

  it('submits a manual adjustment when valid', async () => {
    const fixture = TestBed.createComponent(AttendanceHoursBankComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const comp = fixture.componentInstance;
    comp.openAdjustModal();
    comp.adjMinutes.set(30);
    comp.adjReason.set('Correction');
    await comp.submitAdjustment();

    expect(api['adjustTimeBank']).toHaveBeenCalled();
  });
});
