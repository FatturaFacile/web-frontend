import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  SfpAmortization,
  SfpBenchmark,
  SfpCapexItem,
  SfpComparator,
  SfpCovenantThreshold,
  SfpDebtFacility,
  SfpHeadcountLine,
  SfpItemsKind,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { FinancialPlanningStore } from './financial-planning.store';

const TITLES: Record<SfpItemsKind, string> = {
  headcount: 'sfp.hr.title',
  capex: 'sfp.capex.title',
  debts: 'sfp.debt.title',
  covenants: 'sfp.covenant.title',
};

const BLANK_HEADCOUNT: SfpHeadcountLine = { role: '', headcount: 1, gross_annual_salary: 0, start_month: 1, end_month: null };
const BLANK_CAPEX: SfpCapexItem = { category: '', amount: 0, month: 1, useful_life_months: 60, depreciation_start_month: null };
const BLANK_DEBT: SfpDebtFacility = {
  name: '',
  principal: 0,
  start_month: 1,
  duration_months: 60,
  amortization: 'french',
  benchmark: 'fixed',
  fixed_rate_pct: 0,
  spread_bps: 0,
};

/** Row of the payloads without the ids the API assigns. */
function stripId<T extends { id?: string }>(row: T): Omit<T, 'id'> {
  const { id: _id, ...rest } = row;

  return rest;
}

/** Drops the empty rows and the ids before a save. */
export function headcountPayload(rows: readonly SfpHeadcountLine[]): Omit<SfpHeadcountLine, 'id'>[] {
  return rows.filter((row) => row.role.trim() !== '').map((row) => stripId(row));
}

export function capexPayload(rows: readonly SfpCapexItem[]): Omit<SfpCapexItem, 'id'>[] {
  return rows.filter((row) => row.category.trim() !== '').map((row) => stripId(row));
}

export function debtsPayload(rows: readonly SfpDebtFacility[]): Omit<SfpDebtFacility, 'id'>[] {
  return rows.filter((row) => row.name.trim() !== '').map((row) => stripId(row));
}

export function covenantsPayload(rows: readonly SfpCovenantThreshold[]): Omit<SfpCovenantThreshold, 'id'>[] {
  return rows.map((row) => stripId(row));
}

/** Drawer with the editable tables of the plan: headcount, capex and depreciation, debt and leasing, bank covenants. */
@Component({
  selector: 'app-sfp-items-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="kind() !== null"
      nzPlacement="right"
      [nzWidth]="drawerWidth"
      [nzTitle]="title() | translate"
      (nzOnClose)="kind.set(null)"
    >
      <ng-container *nzDrawerContent>
        @switch (kind()) {
          @case ('headcount') {
            <nz-table [nzData]="headcount()" [nzFrontPagination]="false" nzSize="small" [nzScroll]="{ x: '720px' }" data-testid="sfp-table-headcount">
              <thead>
                <tr>
                  <th>{{ 'sfp.hr.role' | translate }}</th>
                  <th>{{ 'sfp.hr.headcount' | translate }}</th>
                  <th>{{ 'sfp.hr.gross_salary' | translate }}</th>
                  <th>{{ 'sfp.hr.start_month' | translate }}</th>
                  <th>{{ 'sfp.hr.end_month' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of headcount(); track $index; let i = $index) {
                  <tr>
                    <td><input nz-input [attr.aria-label]="'sfp.hr.role' | translate" [ngModel]="row.role" (ngModelChange)="patchHeadcount(i, { role: $event })" [disabled]="readonly()" /></td>
                    <td><nz-input-number [nzStep]="1" [ngModel]="row.headcount" (ngModelChange)="patchHeadcount(i, { headcount: $event ?? 0 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td><nz-input-number [nzMin]="0" [nzStep]="1000" [ngModel]="row.gross_annual_salary" (ngModelChange)="patchHeadcount(i, { gross_annual_salary: $event ?? 0 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td><nz-input-number [nzMin]="1" [nzStep]="1" [ngModel]="row.start_month" (ngModelChange)="patchHeadcount(i, { start_month: $event ?? 1 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td><nz-input-number [nzMin]="1" [nzStep]="1" [ngModel]="row.end_month ?? null" (ngModelChange)="patchHeadcount(i, { end_month: $event })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td>@if (!readonly()) {<button nz-button nzSize="small" nzDanger type="button" (click)="removeRow(i)">{{ 'sfp.action.delete' | translate }}</button>}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
          @case ('capex') {
            <nz-table [nzData]="capex()" [nzFrontPagination]="false" nzSize="small" [nzScroll]="{ x: '720px' }" data-testid="sfp-table-capex">
              <thead>
                <tr>
                  <th>{{ 'sfp.capex.category' | translate }}</th>
                  <th>{{ 'sfp.capex.amount' | translate }}</th>
                  <th>{{ 'sfp.capex.month' | translate }}</th>
                  <th>{{ 'sfp.capex.life' | translate }}</th>
                  <th>{{ 'sfp.capex.dep_start' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of capex(); track $index; let i = $index) {
                  <tr>
                    <td><input nz-input [attr.aria-label]="'sfp.capex.category' | translate" [ngModel]="row.category" (ngModelChange)="patchCapex(i, { category: $event })" [disabled]="readonly()" /></td>
                    <td><nz-input-number [nzMin]="0" [nzStep]="1000" [ngModel]="row.amount" (ngModelChange)="patchCapex(i, { amount: $event ?? 0 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td><nz-input-number [nzMin]="1" [nzStep]="1" [ngModel]="row.month" (ngModelChange)="patchCapex(i, { month: $event ?? 1 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td><nz-input-number [nzMin]="1" [nzStep]="6" [ngModel]="row.useful_life_months" (ngModelChange)="patchCapex(i, { useful_life_months: $event ?? 1 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td><nz-input-number [nzMin]="1" [nzStep]="1" [ngModel]="row.depreciation_start_month ?? null" (ngModelChange)="patchCapex(i, { depreciation_start_month: $event })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td>@if (!readonly()) {<button nz-button nzSize="small" nzDanger type="button" (click)="removeRow(i)">{{ 'sfp.action.delete' | translate }}</button>}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
          @case ('debts') {
            <nz-table [nzData]="debts()" [nzFrontPagination]="false" nzSize="small" [nzScroll]="{ x: '1100px' }" data-testid="sfp-table-debts">
              <thead>
                <tr>
                  <th>{{ 'sfp.debt.name' | translate }}</th>
                  <th>{{ 'sfp.debt.principal' | translate }}</th>
                  <th>{{ 'sfp.debt.start_month' | translate }}</th>
                  <th>{{ 'sfp.debt.duration' | translate }}</th>
                  <th>{{ 'sfp.debt.amortization' | translate }}</th>
                  <th>{{ 'sfp.debt.benchmark' | translate }}</th>
                  <th>{{ 'sfp.debt.fixed_rate' | translate }}</th>
                  <th>{{ 'sfp.debt.spread' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of debts(); track $index; let i = $index) {
                  <tr>
                    <td><input nz-input [attr.aria-label]="'sfp.debt.name' | translate" [ngModel]="row.name" (ngModelChange)="patchDebt(i, { name: $event })" [disabled]="readonly()" /></td>
                    <td><nz-input-number [nzMin]="0" [nzStep]="10000" [ngModel]="row.principal" (ngModelChange)="patchDebt(i, { principal: $event ?? 0 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td><nz-input-number [nzMin]="1" [nzStep]="1" [ngModel]="row.start_month" (ngModelChange)="patchDebt(i, { start_month: $event ?? 1 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td><nz-input-number [nzMin]="1" [nzStep]="6" [ngModel]="row.duration_months" (ngModelChange)="patchDebt(i, { duration_months: $event ?? 1 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td>
                      <nz-select [ngModel]="row.amortization" (ngModelChange)="patchDebt(i, { amortization: $event })" [nzDisabled]="readonly()" [attr.aria-label]="'sfp.debt.amortization' | translate">
                        @for (type of amortizations(); track type) {
                          <nz-option [nzValue]="type" [nzLabel]="'sfp.amortization.' + type | translate"></nz-option>
                        }
                      </nz-select>
                    </td>
                    <td>
                      <nz-select [ngModel]="row.benchmark" (ngModelChange)="patchDebt(i, { benchmark: $event })" [nzDisabled]="readonly()" [attr.aria-label]="'sfp.debt.benchmark' | translate">
                        @for (type of benchmarks(); track type) {
                          <nz-option [nzValue]="type" [nzLabel]="'sfp.benchmark.' + type | translate"></nz-option>
                        }
                      </nz-select>
                    </td>
                    <td><nz-input-number [nzMin]="0" [nzStep]="0.25" [ngModel]="row.fixed_rate_pct ?? 0" (ngModelChange)="patchDebt(i, { fixed_rate_pct: $event ?? 0 })" [nzDisabled]="readonly() || row.benchmark !== 'fixed'"></nz-input-number></td>
                    <td><nz-input-number [nzStep]="10" [ngModel]="row.spread_bps ?? 0" (ngModelChange)="patchDebt(i, { spread_bps: $event ?? 0 })" [nzDisabled]="readonly() || row.benchmark === 'fixed'"></nz-input-number></td>
                    <td>@if (!readonly()) {<button nz-button nzSize="small" nzDanger type="button" (click)="removeRow(i)">{{ 'sfp.action.delete' | translate }}</button>}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
          @case ('covenants') {
            <nz-table [nzData]="covenants()" [nzFrontPagination]="false" nzSize="small" [nzScroll]="{ x: '720px' }" data-testid="sfp-table-covenants">
              <thead>
                <tr>
                  <th>{{ 'sfp.covenant.title' | translate }}</th>
                  <th>{{ 'sfp.covenant.comparator' | translate }}</th>
                  <th>{{ 'sfp.covenant.threshold' | translate }}</th>
                  <th>{{ 'sfp.covenant.margin' | translate }}</th>
                  <th>{{ 'sfp.covenant.active' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of covenants(); track row.code; let i = $index) {
                  <tr>
                    <td>{{ 'sfp.assess.' + row.code + '.title' | translate }}</td>
                    <td>
                      <nz-select [ngModel]="row.comparator" (ngModelChange)="patchCovenant(i, { comparator: $event })" [nzDisabled]="readonly()" [attr.aria-label]="'sfp.covenant.comparator' | translate">
                        <nz-option nzValue="min" [nzLabel]="'sfp.comparator.min' | translate"></nz-option>
                        <nz-option nzValue="max" [nzLabel]="'sfp.comparator.max' | translate"></nz-option>
                      </nz-select>
                    </td>
                    <td><nz-input-number [nzStep]="0.05" [ngModel]="row.threshold" (ngModelChange)="patchCovenant(i, { threshold: $event ?? 0 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td><nz-input-number [nzMin]="0" [nzStep]="0.05" [ngModel]="row.warning_margin" (ngModelChange)="patchCovenant(i, { warning_margin: $event ?? 0 })" [nzDisabled]="readonly()"></nz-input-number></td>
                    <td>
                      <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                      <label nz-checkbox [ngModel]="row.is_active" (ngModelChange)="patchCovenant(i, { is_active: $event })" [nzDisabled]="readonly()" [attr.aria-label]="'sfp.covenant.active' | translate"></label></td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        }
        @if (!readonly()) {
          <div class="actions">
            @if (kind() !== 'covenants') {
              <button nz-button type="button" data-testid="sfp-items-add" (click)="addRow()">{{ 'sfp.action.add_row' | translate }}</button>
            }
            <button nz-button type="button" (click)="kind.set(null)">{{ 'sfp.action.cancel' | translate }}</button>
            <button nz-button nzType="primary" type="button" data-testid="sfp-items-save" [nzLoading]="store.saving()" (click)="save()">
              {{ 'sfp.action.save' | translate }}
            </button>
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .actions {
      display: flex;
      gap: 8px;
      justify-content: flex-end;
      margin-top: 16px;
    }
  `,
})
export class PlanItemsDrawerComponent {
  protected readonly store = inject(FinancialPlanningStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  /** The table shown; null keeps the drawer closed. */
  readonly kind = model<SfpItemsKind | null>(null);
  readonly readonly = input(false);

  protected readonly drawerWidth = Math.min(1180, typeof window === 'undefined' ? 1180 : window.innerWidth);
  protected readonly headcount = signal<SfpHeadcountLine[]>([]);
  protected readonly capex = signal<SfpCapexItem[]>([]);
  protected readonly debts = signal<SfpDebtFacility[]>([]);
  protected readonly covenants = signal<SfpCovenantThreshold[]>([]);
  protected readonly title = computed(() => TITLES[this.kind() ?? 'headcount']);
  protected readonly amortizations = computed<SfpAmortization[]>(() => this.store.meta()?.amortization_types ?? ['french', 'italian', 'bullet']);
  protected readonly benchmarks = computed<SfpBenchmark[]>(() => this.store.meta()?.benchmarks ?? ['fixed', 'euribor', 'saron']);

  constructor() {
    // Loads the stored rows each time the drawer opens, so unsaved edits are dropped on cancel.
    effect(() => {
      const kind = this.kind();
      const plan = this.store.plan();
      if (kind === null || plan === null) {
        return;
      }
      this.headcount.set(plan.headcount.map((row) => ({ ...row })));
      this.capex.set(plan.capex.map((row) => ({ ...row })));
      this.debts.set(plan.debts.map((row) => ({ ...row })));
      this.covenants.set(this.coveredRows(plan.covenants));
    });
  }

  /** Stored thresholds, completed with the default covenants of the meta that the plan does not hold yet. */
  private coveredRows(stored: SfpCovenantThreshold[]): SfpCovenantThreshold[] {
    const defaults = this.store.meta()?.default_covenants ?? [];
    const known = new Set(stored.map((row) => row.code));

    return [...stored.map((row) => ({ ...row })), ...defaults.filter((row) => !known.has(row.code)).map((row) => ({ ...row }))];
  }

  protected patchHeadcount(index: number, change: Partial<SfpHeadcountLine>): void {
    this.headcount.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  }

  protected patchCapex(index: number, change: Partial<SfpCapexItem>): void {
    this.capex.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  }

  protected patchDebt(index: number, change: Partial<SfpDebtFacility>): void {
    this.debts.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  }

  protected patchCovenant(index: number, change: Partial<SfpCovenantThreshold>): void {
    this.covenants.update((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
  }

  protected addRow(): void {
    switch (this.kind()) {
      case 'headcount':
        this.headcount.update((rows) => [...rows, { ...BLANK_HEADCOUNT }]);
        break;
      case 'capex':
        this.capex.update((rows) => [...rows, { ...BLANK_CAPEX }]);
        break;
      case 'debts':
        this.debts.update((rows) => [...rows, { ...BLANK_DEBT }]);
        break;
      default:
        break;
    }
  }

  protected removeRow(index: number): void {
    switch (this.kind()) {
      case 'headcount':
        this.headcount.update((rows) => rows.filter((_, i) => i !== index));
        break;
      case 'capex':
        this.capex.update((rows) => rows.filter((_, i) => i !== index));
        break;
      case 'debts':
        this.debts.update((rows) => rows.filter((_, i) => i !== index));
        break;
      default:
        break;
    }
  }

  protected async save(): Promise<void> {
    const kind = this.kind();
    if (kind === null) {
      return;
    }
    const comparators: SfpComparator[] = ['min', 'max'];
    const rows: readonly unknown[] = {
      headcount: () => headcountPayload(this.headcount()),
      capex: () => capexPayload(this.capex()),
      debts: () => debtsPayload(this.debts()),
      covenants: () => covenantsPayload(this.covenants().filter((row) => comparators.includes(row.comparator))),
    }[kind]();
    if (await this.store.saveItems(kind, rows)) {
      this.message.success(this.translate.instant('sfp.msg.saved'));
      this.kind.set(null);
    }
  }
}
