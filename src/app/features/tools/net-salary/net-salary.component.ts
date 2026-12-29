import { Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { catchError, finalize, map, of, switchMap } from 'rxjs';
import { PayrollComplianceApiService } from '@core/api/payroll-compliance-api.service';
import { ToolPayrollApiService } from '@core/api/tool-payroll-api.service';
import { PermissionsService } from '@core/auth/permissions.service';
import { I18nService } from '@core/i18n/i18n.service';
import { HOLIDAY_CANTONS } from '@core/models/tool-calculators.model';
import {
  BORDER_CANTONS,
  NetSalaryInput,
  NetSalarySituation,
  NetSalaryTariff,
} from '@core/models/tool-payroll.model';
import {
  AppMoneyPipe,
  downloadBlob,
  ExportButtonsComponent,
  ExportFormat,
  FileDropzoneComponent,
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
} from '../payroll/payroll-state';
import { lineRow, PayrollRow, PayrollTableComponent } from '../payroll/payroll-table.component';
import { SalaryFieldsComponent } from '../payroll/salary-fields.component';
import { toolCalculation } from '../tool-calculation';

export interface NetSalaryState extends PayrollSalaryState {
  situation: NetSalarySituation;
  manualRate: string;
  married: boolean;
  spouseWorks: boolean;
  children: number;
  church: boolean;
  workloadHere: string;
  workloadTotal: string;
  eurRate: string;
  surcharge: string;
}

const SITUATIONS: readonly NetSalarySituation[] = ['resident', 'source', 'cross_new', 'cross_old'];

/** The withholding tax files of the Federal Tax Administration are plain text. */
const TARIFF_FILES: readonly string[] = ['.txt'];
const TARIFF_MAXIMUM_BYTES = 30 * 1024 * 1024;

function initialState(): NetSalaryState {
  return {
    ...initialSalaryState(),
    situation: 'resident',
    manualRate: '',
    married: false,
    spouseWorks: false,
    children: 0,
    church: false,
    workloadHere: '',
    workloadTotal: '',
    eurRate: '',
    surcharge: '',
  };
}

function isCrossBorder(situation: NetSalarySituation): boolean {
  return situation === 'cross_new' || situation === 'cross_old';
}

@Component({
  selector: 'app-net-salary',
  imports: [
    FormsModule,
    NzAlertModule,
    NzCardModule,
    NzCheckboxModule,
    NzFormModule,
    NzGridModule,
    NzInputModule,
    NzSelectModule,
    AppMoneyPipe,
    ExportButtonsComponent,
    FileDropzoneComponent,
    KpiCardComponent,
    PageHeaderComponent,
    PayrollTableComponent,
    SalaryFieldsComponent,
    ToolDraftsPanelComponent,
    TranslatePipe,
  ],
  templateUrl: './net-salary.component.html',
  styleUrl: '../tool-page.scss',
})
export class NetSalaryComponent {
  private readonly api = inject(ToolPayrollApiService);
  private readonly payroll = inject(PayrollComplianceApiService);
  private readonly permissions = inject(PermissionsService);
  private readonly i18n = inject(I18nService);

  protected readonly situations = SITUATIONS;
  protected readonly children: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  protected readonly tariffFiles = TARIFF_FILES;
  protected readonly tariffMaximumBytes = TARIFF_MAXIMUM_BYTES;
  protected readonly exportFormats: readonly ExportFormat[] = ['pdf'];

  protected readonly state = signal<NetSalaryState>(initialState());
  protected readonly exporting = signal<ExportFormat | null>(null);
  protected readonly exportFailed = signal(false);
  protected readonly importing = signal(false);
  protected readonly importResult = signal<'done' | 'failed' | null>(null);
  /** Raised after an import, so that the list and the calculation are read again. */
  private readonly tariffVersion = signal(0);

  /** The import writes the tariffs the payroll also uses, so it needs the payroll permission. */
  protected readonly canImport = computed(() => this.permissions.canWrite('payroll'));
  protected readonly taxedAtSource = computed(() => this.state().situation !== 'resident');
  protected readonly crossBorder = computed(() => isCrossBorder(this.state().situation));
  protected readonly cantons = computed(() =>
    this.crossBorder() ? BORDER_CANTONS : HOLIDAY_CANTONS,
  );

  private readonly salary = computed(() => parseSalary(this.state(), this.i18n.locale()));
  protected readonly invalidSalary = computed(() => this.salary().invalid);

  /** The fields of the tax situation; hidden ones are neither checked nor sent. */
  private readonly extra = computed(() => {
    const state = this.state();
    const locale = this.i18n.locale();
    const taxed = state.situation !== 'resident';
    const crossBorder = isCrossBorder(state.situation);
    const read = (text: string, shown: boolean, min: number, max: number, above = false) =>
      optionalNumber(shown ? text : '', locale, { min, max, above });
    return {
      manualRate: read(state.manualRate, taxed, 0, 50),
      workloadHere: read(state.workloadHere, taxed, 0, 100, true),
      workloadTotal: read(state.workloadTotal, taxed, 0, 300, true),
      eurRate: read(state.eurRate, crossBorder, 0.5, 2),
      surcharge: read(state.surcharge, state.situation === 'cross_new', 0, 5),
    };
  });

  protected readonly invalid = computed(() => {
    const extra = this.extra();
    return {
      manualRate: extra.manualRate.invalid,
      workloadHere: extra.workloadHere.invalid,
      workloadTotal: extra.workloadTotal.invalid,
      eurRate: extra.eurRate.invalid,
      surcharge: extra.surcharge.invalid,
    };
  });

  private readonly request = computed<NetSalaryInput | null>(() => {
    this.tariffVersion();
    const state = this.state();
    const salary = this.salary().input;
    const extra = this.extra();
    if (salary === null || Object.values(extra).some((field) => field.invalid)) {
      return null;
    }
    const taxed = state.situation !== 'resident';
    return {
      ...salary,
      situation: state.situation,
      manual_source_rate_percent: extra.manualRate.value,
      married: taxed && state.married,
      spouse_works: taxed && state.married && state.spouseWorks,
      children: taxed ? state.children : 0,
      church: taxed && state.church,
      workload_here_percent: extra.workloadHere.value,
      workload_total_percent: extra.workloadTotal.value,
      eur_per_chf: extra.eurRate.value,
      italian_surcharge_percent: extra.surcharge.value,
    };
  });

  protected readonly calculation = toolCalculation(this.request, (input) =>
    this.api.calculateNetSalary(input),
  );

  /** Changes only with the year itself, so that the other fields do not read the list of tariffs again. */
  private readonly year = computed(() => this.state().year);

  /** The cantons with an imported tariff for the chosen year; null when the list cannot be read. */
  protected readonly tariffs = toSignal(
    toObservable(computed(() => ({ year: this.year(), version: this.tariffVersion() }))).pipe(
      switchMap(({ year }) =>
        this.api.netSalaryTariffs(year).pipe(
          map((response): NetSalaryTariff[] | null => response.data),
          catchError(() => of(null)),
        ),
      ),
    ),
    { initialValue: null },
  );

  protected readonly tariffCantons = computed(() =>
    (this.tariffs() ?? []).map((tariff) => tariff.canton).join(', '),
  );

  protected readonly rows = computed<PayrollRow[]>(() => {
    const result = this.calculation.result();
    if (result === null) {
      return [];
    }
    return [
      { labelKey: 'TOOLS.PAYROLL.GROSS', rate: null, ...result.gross },
      ...result.lines.map((line) => lineRow(line, -1)),
      { labelKey: 'TOOLS.NET_SALARY.NET', rate: null, ...result.net, total: true },
    ];
  });

  protected patch(change: Partial<NetSalaryState>): void {
    this.exportFailed.set(false);
    this.state.update((state) => {
      const next = { ...state, ...change };
      // Cross-border workers from Italy work in the border cantons only.
      if (isCrossBorder(next.situation) && !BORDER_CANTONS.includes(next.canton)) {
        next.canton = 'TI';
      }
      return next;
    });
  }

  protected restore(payload: Record<string, unknown>): void {
    const state = restoreState(initialState(), payload);
    this.patch({
      ...state,
      situation: SITUATIONS.includes(state.situation) ? state.situation : 'resident',
    });
  }

  protected importTariff(files: File[]): void {
    const file = files[0];
    if (!file) {
      return;
    }
    this.importing.set(true);
    this.importResult.set(null);
    this.payroll
      .importWithholdingTaxTariffs({ file })
      .pipe(finalize(() => this.importing.set(false)))
      .subscribe({
        next: () => {
          this.importResult.set('done');
          this.tariffVersion.update((version) => version + 1);
        },
        error: () => this.importResult.set('failed'),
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
      .netSalaryPdf(input)
      .pipe(finalize(() => this.exporting.set(null)))
      .subscribe({
        next: (blob) => downloadBlob(blob, `net-salary-${input.year}.pdf`),
        error: () => this.exportFailed.set(true),
      });
  }
}
