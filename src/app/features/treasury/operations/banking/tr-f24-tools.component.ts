import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { TreasuryBankingApiService } from '@core/api/treasury-banking-api.service';
import {
  F24DelegationLine,
  F24Prefill,
  F24PrefillLine,
  F24Section,
} from '@core/models/treasury-banking.model';
import { TranslatePipe } from '@shared';
import { F24_SECTIONS, apiErrorMessages, toIsoDate } from './treasury-banking.util';

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/**
 * Helpers that propose F24 lines: the amounts the accounting modules owe for a month (VAT settlement, withholding taxes,
 * payroll) and the penalty and interest lines of the ravvedimento operoso of a late payment. The user decides which
 * proposed lines enter the form.
 */
@Component({
  selector: 'app-tr-f24-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    TranslatePipe,
  ],
  template: `
    <nz-tabset nzSize="small" class="tools">
      <nz-tab [nzTitle]="'tf24.prefill.title' | translate">
        <div class="row">
          <label class="field" for="f24-prefill-year"
            ><span>{{ 'tf24.prefill.year' | translate }}</span>
            <nz-input-number
              id="f24-prefill-year"
              [nzMin]="2000"
              [nzMax]="2100"
              [ngModel]="year()"
              (ngModelChange)="year.set($event)"
          /></label>
          <label class="field" for="f24-prefill-month"
            ><span>{{ 'tf24.prefill.month' | translate }}</span>
            <nz-select
              id="f24-prefill-month"
              [ngModel]="month()"
              (ngModelChange)="month.set($event)"
              class="month"
            >
              @for (value of months; track value) {
                <nz-option [nzValue]="value" [nzLabel]="'' + value" />
              }
            </nz-select>
          </label>
          <button
            nz-button
            type="button"
            [nzLoading]="loading()"
            [disabled]="disabled()"
            (click)="loadPrefill()"
            data-testid="prefill-load"
          >
            {{ 'tf24.prefill.load' | translate }}
          </button>
        </div>

        @if (prefill(); as data) {
          @if (data.lines.length === 0) {
            <nz-alert
              class="gap"
              nzType="info"
              nzShowIcon
              [nzMessage]="'tf24.prefill.empty' | translate"
            />
          } @else {
            <nz-table
              #lines
              [nzData]="data.lines"
              nzSize="small"
              [nzShowPagination]="false"
              class="gap"
            >
              <thead>
                <tr>
                  <th>{{ 'tbk.f24.section' | translate }}</th>
                  <th>{{ 'tbk.f24.taxCode' | translate }}</th>
                  <th>{{ 'tf24.prefill.source' | translate }}</th>
                  <th>{{ 'tbk.f24.debit' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (line of lines.data; track $index) {
                  <tr>
                    <td>{{ 'tbk.f24.sectionName.' + line.section | translate }}</td>
                    <td>{{ line.tax_code }}</td>
                    <td>
                      {{ 'tf24.prefill.sources.' + (line.description ?? 'manual') | translate }}
                    </td>
                    <td>{{ line.debit_amount }}</td>
                    <td>
                      <button nz-button nzType="link" type="button" (click)="addPrefill([line])">
                        {{ 'tf24.tools.add' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <button
              nz-button
              nzType="primary"
              type="button"
              class="gap"
              [disabled]="disabled()"
              (click)="addPrefill(data.lines)"
              data-testid="prefill-add-all"
            >
              {{ 'tf24.prefill.addAll' | translate }}
            </button>
          }
        }
      </nz-tab>

      <nz-tab [nzTitle]="'tf24.ravvedimento.title' | translate">
        <nz-alert
          nzType="info"
          nzShowIcon
          [nzMessage]="'tf24.ravvedimento.hint' | translate"
          class="gap"
        />
        <div class="row">
          <label class="field" for="f24-rav-section"
            ><span>{{ 'tbk.f24.section' | translate }}</span>
            <nz-select
              id="f24-rav-section"
              [ngModel]="ravSection()"
              (ngModelChange)="ravSection.set($event)"
              class="wide"
            >
              @for (section of sections; track section) {
                <nz-option
                  [nzValue]="section"
                  [nzLabel]="'tbk.f24.sectionName.' + section | translate"
                />
              }
            </nz-select>
          </label>
          <label class="field" for="f24-rav-code"
            ><span>{{ 'tbk.f24.taxCode' | translate }}</span>
            <input
              nz-input
              id="f24-rav-code"
              maxlength="12"
              [ngModel]="ravCode()"
              (ngModelChange)="ravCode.set($event)"
          /></label>
          <label class="field" for="f24-rav-amount"
            ><span>{{ 'tf24.ravvedimento.amount' | translate }}</span>
            <nz-input-number
              id="f24-rav-amount"
              [nzMin]="0"
              [nzStep]="0.01"
              [nzPrecision]="2"
              [ngModel]="ravAmount()"
              (ngModelChange)="ravAmount.set($event)"
          /></label>
          <label class="field" for="f24-rav-year"
            ><span>{{ 'tbk.f24.year' | translate }}</span>
            <input
              nz-input
              id="f24-rav-year"
              maxlength="4"
              [ngModel]="ravYear()"
              (ngModelChange)="ravYear.set($event)"
          /></label>
        </div>
        <div class="row">
          <label class="field" for="f24-rav-due"
            ><span>{{ 'tf24.ravvedimento.dueDate' | translate }}</span>
            <nz-date-picker
              id="f24-rav-due"
              [ngModel]="ravDue()"
              (ngModelChange)="ravDue.set($event)"
          /></label>
          <label class="field" for="f24-rav-paid"
            ><span>{{ 'tf24.ravvedimento.paymentDate' | translate }}</span>
            <nz-date-picker
              id="f24-rav-paid"
              [ngModel]="ravPaid()"
              (ngModelChange)="ravPaid.set($event)"
          /></label>
          <label class="field" for="f24-rav-rate"
            ><span>{{ 'tf24.ravvedimento.rate' | translate }}</span>
            <nz-input-number
              id="f24-rav-rate"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.01"
              [ngModel]="ravRate()"
              (ngModelChange)="ravRate.set($event)"
          /></label>
          <button
            nz-button
            type="button"
            [nzLoading]="loading()"
            [disabled]="!ravReady()"
            (click)="computeRavvedimento()"
            data-testid="rav-compute"
          >
            {{ 'tf24.ravvedimento.compute' | translate }}
          </button>
        </div>

        @if (ravLines(); as lines) {
          @if (lines.length === 0) {
            <nz-alert
              class="gap"
              nzType="success"
              nzShowIcon
              [nzMessage]="'tf24.ravvedimento.notLate' | translate"
            />
          } @else {
            <nz-table #rav [nzData]="lines" nzSize="small" [nzShowPagination]="false" class="gap">
              <thead>
                <tr>
                  <th>{{ 'tbk.f24.taxCode' | translate }}</th>
                  <th>{{ 'tf24.ravvedimento.kind' | translate }}</th>
                  <th>{{ 'tbk.f24.debit' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of rav.data; track $index) {
                  <tr>
                    <td>{{ line.tax_code }}</td>
                    <td>{{ 'tf24.lineKind.' + (line.line_kind ?? 'tax') | translate }}</td>
                    <td>{{ line.debit_amount }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <button
              nz-button
              nzType="primary"
              type="button"
              class="gap"
              [disabled]="disabled()"
              (click)="addRavvedimento(lines)"
              data-testid="rav-add"
            >
              {{ 'tf24.tools.addAll' | translate }}
            </button>
          }
        }
      </nz-tab>
    </nz-tabset>

    @if (errors().length > 0) {
      <nz-alert
        class="gap"
        nzType="error"
        nzShowIcon
        [nzMessage]="errors().join(' ')"
        data-testid="f24-tools-errors"
      />
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .tools {
      margin-top: 16px;
    }
    .row {
      display: flex;
      gap: 12px;
      flex-wrap: wrap;
      align-items: flex-end;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
    .gap {
      display: block;
      margin-top: 12px;
    }
    .month {
      width: 96px;
    }
    .wide {
      min-width: 180px;
    }
  `,
})
export class TrF24ToolsComponent {
  private readonly api = inject(TreasuryBankingApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly disabled = input(false);
  readonly linesAdded = output<F24DelegationLine[]>();

  protected readonly sections = F24_SECTIONS;
  protected readonly months = MONTHS;
  protected readonly year = signal(new Date().getFullYear());
  protected readonly month = signal(new Date().getMonth() + 1);
  protected readonly prefill = signal<F24Prefill | null>(null);
  protected readonly loading = signal(false);
  protected readonly errors = signal<string[]>([]);

  protected readonly ravSection = signal<F24Section>('erario');
  protected readonly ravCode = signal('');
  protected readonly ravAmount = signal<number | null>(null);
  protected readonly ravYear = signal(String(new Date().getFullYear()));
  protected readonly ravDue = signal<Date | null>(null);
  protected readonly ravPaid = signal<Date | null>(null);
  protected readonly ravRate = signal<number | null>(null);
  protected readonly ravLines = signal<F24DelegationLine[] | null>(null);

  protected ravReady(): boolean {
    return (
      this.ravCode().trim() !== '' &&
      (this.ravAmount() ?? 0) > 0 &&
      this.ravDue() !== null &&
      this.ravPaid() !== null
    );
  }

  protected loadPrefill(): void {
    this.loading.set(true);
    this.errors.set([]);
    this.api
      .getF24Prefill(this.year(), this.month())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          this.prefill.set(res.data);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.errors.set(apiErrorMessages(error));
        },
      });
  }

  protected addPrefill(lines: F24PrefillLine[]): void {
    this.linesAdded.emit(lines.map((line) => ({ ...line })));
  }

  protected computeRavvedimento(): void {
    const due = this.ravDue();
    const paid = this.ravPaid();
    const amount = this.ravAmount();

    if (!due || !paid || amount === null) {
      return;
    }

    this.loading.set(true);
    this.errors.set([]);
    this.api
      .previewF24Ravvedimento({
        section: this.ravSection(),
        tax_code: this.ravCode().trim().toUpperCase(),
        reference_year: this.ravYear() || null,
        amount: amount.toFixed(2),
        due_date: toIsoDate(due),
        payment_date: toIsoDate(paid),
        legal_interest_percent: this.ravRate() === null ? null : String(this.ravRate()),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.loading.set(false);
          this.ravLines.set(res.data.lines);
        },
        error: (error: unknown) => {
          this.loading.set(false);
          this.errors.set(apiErrorMessages(error));
        },
      });
  }

  protected addRavvedimento(lines: F24DelegationLine[]): void {
    this.linesAdded.emit(lines.map((line) => ({ ...line })));
  }
}
