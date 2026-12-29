import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { finalize } from 'rxjs';
import { PayrollApiService } from '@core/api/payroll-api.service';
import { ToolPayrollApiService } from '@core/api/tool-payroll-api.service';
import { PermissionsService } from '@core/auth/permissions.service';
import { I18nService } from '@core/i18n/i18n.service';
import { EmployerCostInput } from '@core/models/tool-payroll.model';
import {
  AppMoneyPipe,
  downloadBlob,
  ExportButtonsComponent,
  ExportFormat,
  KpiCardComponent,
  PageHeaderComponent,
  TranslatePipe,
} from '@shared';
import { restoreState } from '../drafts/restore-state';
import { ToolDraftsPanelComponent } from '../drafts/tool-drafts-panel.component';
import {
  initialSalaryState,
  optionalNumber,
  parseSalary,
  PayrollSalaryState,
  rateText,
} from '../payroll/payroll-state';
import { lineRow, PayrollRow, PayrollTableComponent } from '../payroll/payroll-table.component';
import { SalaryFieldsComponent } from '../payroll/salary-fields.component';
import { toolCalculation } from '../tool-calculation';

export interface EmployerCostState extends PayrollSalaryState {
  bu: string;
  ktg: string;
  fak: string;
  otherFunds: string;
  administration: string;
}

type RateField = 'bu' | 'ktg' | 'fak' | 'otherFunds' | 'administration';

/** The largest value the API accepts for each company rate of the employer. */
const RATE_MAXIMUMS: Record<RateField, number> = {
  bu: 20,
  ktg: 20,
  fak: 20,
  otherFunds: 20,
  administration: 5,
};

const RATE_FIELDS: readonly { field: RateField; labelKey: string }[] = [
  { field: 'bu', labelKey: 'TOOLS.EMPLOYER_COST.BU_RATE' },
  { field: 'ktg', labelKey: 'TOOLS.EMPLOYER_COST.KTG_RATE' },
  { field: 'fak', labelKey: 'TOOLS.EMPLOYER_COST.FAK_RATE' },
  { field: 'otherFunds', labelKey: 'TOOLS.EMPLOYER_COST.OTHER_RATE' },
  { field: 'administration', labelKey: 'TOOLS.EMPLOYER_COST.ADMIN_RATE' },
];

/** Where each rate is kept in the Swiss payroll settings of the company. */
const SETTINGS_KEYS: readonly { field: RateField | 'nbu'; key: string }[] = [
  { field: 'nbu', key: 'nbu_employee_rate_percent' },
  { field: 'bu', key: 'bu_employer_rate_percent' },
  { field: 'ktg', key: 'ktg_employer_rate_percent' },
  { field: 'fak', key: 'fak_employer_rate_percent' },
  { field: 'administration', key: 'ahv_administration_cost_percent' },
];

function initialState(): EmployerCostState {
  return {
    ...initialSalaryState(),
    bu: '',
    ktg: '',
    fak: '',
    otherFunds: '',
    administration: '',
  };
}

@Component({
  selector: 'app-employer-cost',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzFormModule,
    NzGridModule,
    NzInputModule,
    AppMoneyPipe,
    ExportButtonsComponent,
    KpiCardComponent,
    PageHeaderComponent,
    PayrollTableComponent,
    SalaryFieldsComponent,
    ToolDraftsPanelComponent,
    TranslatePipe,
  ],
  templateUrl: './employer-cost.component.html',
  styleUrl: '../tool-page.scss',
})
export class EmployerCostComponent {
  private readonly api = inject(ToolPayrollApiService);
  private readonly payroll = inject(PayrollApiService);
  private readonly permissions = inject(PermissionsService);
  private readonly i18n = inject(I18nService);

  protected readonly rateFields = RATE_FIELDS;
  protected readonly exportFormats: readonly ExportFormat[] = ['pdf'];
  protected readonly state = signal<EmployerCostState>(initialState());
  protected readonly exporting = signal<ExportFormat | null>(null);
  protected readonly exportFailed = signal(false);
  protected readonly loadingRates = signal(false);
  protected readonly ratesMessage = signal<string | null>(null);

  /** The payroll settings show the contracts of the company, so only payroll readers may take them over. */
  protected readonly canUseCompanyRates = computed(() => this.permissions.canRead('payroll'));

  private readonly salary = computed(() => parseSalary(this.state(), this.i18n.locale()));
  protected readonly invalidSalary = computed(() => this.salary().invalid);

  private readonly rates = computed(() => {
    const state = this.state();
    const locale = this.i18n.locale();
    const rate = (field: RateField) =>
      optionalNumber(state[field], locale, { min: 0, max: RATE_MAXIMUMS[field] });
    return {
      bu: rate('bu'),
      ktg: rate('ktg'),
      fak: rate('fak'),
      otherFunds: rate('otherFunds'),
      administration: rate('administration'),
    };
  });

  protected readonly invalid = computed(() => {
    const rates = this.rates();
    return {
      bu: rates.bu.invalid,
      ktg: rates.ktg.invalid,
      fak: rates.fak.invalid,
      otherFunds: rates.otherFunds.invalid,
      administration: rates.administration.invalid,
    };
  });

  private readonly request = computed<EmployerCostInput | null>(() => {
    const salary = this.salary().input;
    const rates = this.rates();
    if (salary === null || Object.values(rates).some((rate) => rate.invalid)) {
      return null;
    }
    return {
      ...salary,
      bu_rate_percent: rates.bu.value,
      ktg_rate_percent: rates.ktg.value,
      fak_rate_percent: rates.fak.value,
      other_funds_rate_percent: rates.otherFunds.value,
      administration_rate_percent: rates.administration.value,
    };
  });

  protected readonly calculation = toolCalculation(this.request, (input) =>
    this.api.calculateEmployerCost(input),
  );

  protected readonly rows = computed<PayrollRow[]>(() => {
    const result = this.calculation.result();
    if (result === null) {
      return [];
    }
    return [
      { labelKey: 'TOOLS.PAYROLL.GROSS', rate: null, ...result.gross },
      ...result.lines.map((line) => lineRow(line)),
      {
        labelKey: 'TOOLS.EMPLOYER_COST.CONTRIBUTIONS',
        rate: result.surcharge_percent,
        ...result.contributions,
        total: true,
      },
      { labelKey: 'TOOLS.EMPLOYER_COST.TOTAL', rate: null, ...result.total, total: true },
    ];
  });

  protected patch(change: Partial<EmployerCostState>): void {
    this.exportFailed.set(false);
    this.state.update((state) => ({ ...state, ...change }));
  }

  protected patchRate(field: RateField, text: string): void {
    this.patch({ [field]: text });
  }

  protected restore(payload: Record<string, unknown>): void {
    this.patch(restoreState(initialState(), payload));
  }

  /** Takes over the rates entered in the payroll settings; empty ones leave the field as it is. */
  protected useCompanyRates(): void {
    this.loadingRates.set(true);
    this.ratesMessage.set(null);
    this.payroll
      .getSettings('swiss')
      .pipe(finalize(() => this.loadingRates.set(false)))
      .subscribe({
        next: (response) => {
          const locale = this.i18n.locale();
          const change: Partial<Record<RateField | 'nbu', string>> = {};
          for (const { field, key } of SETTINGS_KEYS) {
            const text = rateText(response.data?.[key], locale);
            if (text !== '') {
              change[field] = text;
            }
          }
          if (Object.keys(change).length === 0) {
            this.ratesMessage.set('TOOLS.PAYROLL.COMPANY_RATES_MISSING');
          }
          this.patch(change);
        },
        error: () => this.ratesMessage.set('TOOLS.PAYROLL.COMPANY_RATES_FAILED'),
      });
  }

  protected exportPdf(): void {
    const input = this.request();
    if (input === null) {
      return;
    }
    this.exporting.set('pdf');
    this.exportFailed.set(false);
    this.api
      .employerCostPdf(input)
      .pipe(finalize(() => this.exporting.set(null)))
      .subscribe({
        next: (blob) => downloadBlob(blob, `employer-cost-${input.year}.pdf`),
        error: () => this.exportFailed.set(true),
      });
  }
}
