import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TreasuryBankingApiService } from '@core/api/treasury-banking-api.service';
import { F24TaxCredit } from '@core/models/treasury-banking.model';
import { TranslatePipe } from '@shared';
import { apiErrorMessages } from './treasury-banking.util';

/**
 * Register of the tax credits the company can compensate in an F24 (by tributo code and reference year). The F24 checks the
 * credits it uses against this register; a quietanza consumes them.
 */
@Component({
  selector: 'app-tr-f24-credits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzTableModule,
    TranslatePipe,
  ],
  template: `
    <nz-card [nzTitle]="'tf24.credits.title' | translate">
      <div class="row">
        <label class="field" for="f24-credit-code"
          ><span>{{ 'tbk.f24.taxCode' | translate }}</span>
          <input
            nz-input
            id="f24-credit-code"
            maxlength="12"
            [ngModel]="code()"
            (ngModelChange)="code.set(($event ?? '').toUpperCase())"
            data-testid="credit-code"
        /></label>
        <label class="field" for="f24-credit-year"
          ><span>{{ 'tbk.f24.year' | translate }}</span>
          <input
            nz-input
            id="f24-credit-year"
            maxlength="4"
            [ngModel]="year()"
            (ngModelChange)="year.set($event)"
            data-testid="credit-year"
        /></label>
        <label class="field" for="f24-credit-amount"
          ><span>{{ 'tf24.credits.available' | translate }}</span>
          <nz-input-number
            id="f24-credit-amount"
            [nzMin]="0"
            [nzStep]="0.01"
            [nzPrecision]="2"
            [ngModel]="amount()"
            (ngModelChange)="amount.set($event)"
            data-testid="credit-amount"
        /></label>
        <label class="field" for="f24-credit-origin"
          ><span>{{ 'tf24.credits.origin' | translate }}</span>
          <input
            nz-input
            id="f24-credit-origin"
            maxlength="120"
            [ngModel]="origin()"
            (ngModelChange)="origin.set($event)"
        /></label>
        <button
          nz-button
          nzType="primary"
          type="button"
          [nzLoading]="busy()"
          [disabled]="!ready()"
          (click)="save()"
          data-testid="credit-save"
        >
          {{ 'tbk.common.save' | translate }}
        </button>
      </div>

      @if (errors().length > 0) {
        <nz-alert
          class="gap"
          nzType="error"
          nzShowIcon
          [nzMessage]="errors().join(' ')"
          data-testid="credit-errors"
        />
      }

      <nz-table #list [nzData]="credits()" nzSize="small" class="gap">
        <thead>
          <tr>
            <th>{{ 'tbk.f24.taxCode' | translate }}</th>
            <th>{{ 'tbk.f24.year' | translate }}</th>
            <th>{{ 'tf24.credits.available' | translate }}</th>
            <th>{{ 'tf24.credits.used' | translate }}</th>
            <th>{{ 'tf24.credits.remaining' | translate }}</th>
            <th>{{ 'tf24.credits.origin' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of list.data; track row.id) {
            <tr>
              <td>{{ row.tax_code }}</td>
              <td>{{ row.reference_year }}</td>
              <td>{{ row.available_amount }}</td>
              <td>{{ row.used_amount }}</td>
              <td>{{ row.remaining_amount }}</td>
              <td>{{ row.origin }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
  `,
  styles: `
    :host {
      display: block;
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
      margin-top: 16px;
    }
  `,
})
export class TrF24CreditsComponent implements OnInit {
  private readonly api = inject(TreasuryBankingApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly credits = signal<F24TaxCredit[]>([]);
  protected readonly code = signal('');
  protected readonly year = signal(String(new Date().getFullYear()));
  protected readonly amount = signal<number | null>(null);
  protected readonly origin = signal('');
  protected readonly busy = signal(false);
  protected readonly errors = signal<string[]>([]);

  protected readonly ready = computed(
    () => this.code().trim() !== '' && /^(19|20)\d{2}$/.test(this.year()) && this.amount() !== null,
  );

  ngOnInit(): void {
    this.load();
  }

  protected save(): void {
    const amount = this.amount();

    if (amount === null) {
      return;
    }

    this.busy.set(true);
    this.errors.set([]);
    this.api
      .saveF24TaxCredit({
        tax_code: this.code().trim(),
        reference_year: this.year(),
        available_amount: amount.toFixed(2),
        origin: this.origin().trim() || null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.code.set('');
          this.amount.set(null);
          this.origin.set('');
          this.load();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errors.set(apiErrorMessages(error));
        },
      });
  }

  private load(): void {
    this.api
      .getF24TaxCredits()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.credits.set(res.data));
  }
}
