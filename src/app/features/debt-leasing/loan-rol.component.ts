import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTableModule } from 'ng-zorro-antd/table';
import { DlRolPayload } from '@core';
import { AppMoneyPipe, TranslatePipe } from '@shared';
import { blankToNull, DlOutcome } from './debt-leasing.util';
import { LoansStore } from './loans.store';
import { OutcomeAlertComponent } from './outcome-alert.component';

/** One fiscal year of the simulation: the ROL entered by the user and, optionally, the interest of the year (otherwise the schedules). */
interface RolRowValue {
  fiscal_year: string;
  rol: string;
  interest_expense: string;
}

/**
 * Art. 96 TUIR widget: the interest of the Italian loans and leases is deductible up to the interest income plus 30 % of the ROL;
 * the excess is carried forward. The user enters the ROL of each fiscal year, the API answers the deductible and carried-forward interest.
 */
@Component({
  selector: 'app-dl-loan-rol',
  imports: [
    AppMoneyPipe,
    NzButtonModule,
    NzInputModule,
    NzTableModule,
    OutcomeAlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './debt-leasing.scss',
  template: `
    <section
      class="main-card"
      data-test="rol-widget"
      [attr.aria-label]="'debtLeasing.rol.title' | translate"
    >
      <h4 class="section-title">{{ 'debtLeasing.rol.title' | translate }}</h4>
      <p class="muted">{{ 'debtLeasing.rol.hint' | translate }}</p>

      <app-dl-outcome-alert [outcome]="outcome()" (dismissed)="outcome.set(null)" />

      <form [formGroup]="form" autocomplete="off" (ngSubmit)="compute()">
        <div formArrayName="years">
          @for (row of years.controls; track row; let index = $index) {
            <div class="toolbar" [formGroupName]="index" [attr.data-test]="'rol-year-' + index">
              <label class="field" [for]="'dl-rol-year-' + index">
                <span>{{ 'debtLeasing.rol.fiscalYear' | translate }}</span>
                <input
                  nz-input
                  [id]="'dl-rol-year-' + index"
                  inputmode="numeric"
                  formControlName="fiscal_year"
                />
              </label>
              <label class="field" [for]="'dl-rol-rol-' + index">
                <span>{{ 'debtLeasing.rol.rol' | translate }}</span>
                <input
                  nz-input
                  [id]="'dl-rol-rol-' + index"
                  inputmode="decimal"
                  formControlName="rol"
                />
              </label>
              <label class="field" [for]="'dl-rol-interest-' + index">
                <span>{{ 'debtLeasing.rol.interestExpense' | translate }}</span>
                <input
                  nz-input
                  [id]="'dl-rol-interest-' + index"
                  inputmode="decimal"
                  formControlName="interest_expense"
                />
              </label>
              <button
                nz-button
                nzSize="small"
                type="button"
                data-test="remove-year"
                [disabled]="years.length <= 1"
                (click)="removeYear(index)"
              >
                {{ 'debtLeasing.action.remove' | translate }}
              </button>
            </div>
          }
        </div>
        <div class="toolbar">
          <label class="field" for="dl-rol-opening">
            <span>{{ 'debtLeasing.rol.openingExcess' | translate }}</span>
            <input
              nz-input
              id="dl-rol-opening"
              inputmode="decimal"
              formControlName="opening_excess_interest"
            />
          </label>
          <button nz-button type="button" data-test="add-year" (click)="addYear()">
            {{ 'debtLeasing.action.addYear' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="submit"
            data-test="compute-rol"
            [nzLoading]="store.saving()"
          >
            {{ 'debtLeasing.action.computeRol' | translate }}
          </button>
        </div>
      </form>

      @if (store.rol(); as result) {
        <nz-table
          #rolTable
          nzSize="small"
          data-test="rol-result"
          [nzData]="result.years"
          [nzShowPagination]="false"
          [nzScroll]="{ x: '760px' }"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'debtLeasing.rol.fiscalYear' | translate }}</th>
              <th scope="col" class="num">{{ 'debtLeasing.rol.capacity' | translate }}</th>
              <th scope="col" class="num">{{ 'debtLeasing.rol.interestExpense' | translate }}</th>
              <th scope="col" class="num">{{ 'debtLeasing.rol.deductible' | translate }}</th>
              <th scope="col" class="num">{{ 'debtLeasing.rol.carriedForward' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rolTable.data; track row.fiscal_year) {
              <tr [attr.data-test]="'rol-row-' + row.fiscal_year">
                <th scope="row">{{ row.fiscal_year }}</th>
                <td class="num">{{ row.rol_capacity | appMoney }}</td>
                <td class="num">{{ row.interest_expense | appMoney }}</td>
                <td class="num" data-test="deductible">{{ row.deductible_interest | appMoney }}</td>
                <td class="num" data-test="carried">
                  {{ row.closing_excess_interest | appMoney }}
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </section>
  `,
})
export class LoanRolComponent {
  protected readonly store = inject(LoansStore);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly outcome = signal<DlOutcome | null>(null);

  protected readonly form = this.fb.group({
    years: this.fb.array([this.rowGroup(new Date().getFullYear())]),
    opening_excess_interest: [''],
  });

  protected get years() {
    return this.form.controls.years;
  }

  private rowGroup(year: number) {
    return this.fb.group<RolRowValue>({
      fiscal_year: String(year),
      rol: '',
      interest_expense: '',
    });
  }

  protected addYear(): void {
    const last =
      this.years.length > 0
        ? Number(this.years.at(-1)?.getRawValue().fiscal_year)
        : new Date().getFullYear() - 1;
    this.years.push(this.rowGroup(Number.isFinite(last) ? last + 1 : new Date().getFullYear()));
  }

  protected removeYear(index: number): void {
    if (this.years.length > 1) {
      this.years.removeAt(index);
    }
  }

  /** The payload of the simulation: the years with a ROL, a blank interest meaning the interest of the schedules. */
  protected payload(): DlRolPayload {
    const raw = this.form.getRawValue();
    return {
      years: raw.years
        .filter((row) => row.rol.trim() !== '' && Number.isFinite(Number(row.fiscal_year)))
        .map((row) => ({
          fiscal_year: Number(row.fiscal_year),
          rol: row.rol.trim(),
          interest_expense: blankToNull(row.interest_expense),
        })),
      opening_excess_interest: blankToNull(raw.opening_excess_interest),
    };
  }

  protected async compute(): Promise<void> {
    const payload = this.payload();
    if (payload.years.length === 0) {
      return;
    }
    const outcome = await this.store.computeRol(payload);
    this.outcome.set(outcome.ok ? null : outcome);
  }
}
