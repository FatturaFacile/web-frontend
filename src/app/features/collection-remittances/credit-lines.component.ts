import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CR_FACILITY_TYPES, CrCreditLine, CrFacilityType, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CastellettoBarComponent } from './castelletto-bar.component';
import { blankToNull } from './collection-remittances.util';
import { CreditLinesStore } from './credit-lines.store';

interface LineForm {
  company_bank_account_id: string | null;
  facility_type: CrFacilityType;
  granted_limit_amount: number | null;
  interest_rate_percentage: number | null;
  commission_fee_amount: number | null;
  advance_percentage: number | null;
  currency: string;
  valid_from: string;
  valid_to: string;
}

const EMPTY: LineForm = {
  company_bank_account_id: null,
  facility_type: 'SBF_RIBA',
  granted_limit_amount: null,
  interest_rate_percentage: 0,
  commission_fee_amount: 0,
  advance_percentage: 80,
  currency: 'EUR',
  valid_from: '',
  valid_to: '',
};

/**
 * Bank credit lines (Mod 146): the castelletto of every bank with the traffic light utilisation of each facility (SBF Ri.Ba., invoice advance, factoring
 * pro soluto / pro solvendo), the active batches that hold the line, and the maintenance of the facilities.
 */
@Component({
  selector: 'app-cr-credit-lines',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    CastellettoBarComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
  ],
  providers: [CreditLinesStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.COLLECTION_REMITTANCES_CREDIT_LINES' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert nzType="error" nzShowIcon nzCloseable [nzMessage]="key | translate" (nzOnClose)="store.clearError()"></nz-alert>
    }

    <div class="toolbar">
      <button nz-button nzType="primary" (click)="openNew()">{{ 'collections.action.newCreditLine' | translate }}</button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @for (bank of store.dashboard(); track bank.bank_account_id) {
        <nz-card [nzTitle]="(bank.bank_name ?? '') + ' · ' + (bank.iban ?? '')" class="bank">
          <app-cr-castelletto-bar [bank]="bank"></app-cr-castelletto-bar>
          @if (bank.active_batches.length > 0) {
            <h4>{{ 'collections.credit.activeBatches' | translate }}</h4>
            @for (batch of bank.active_batches; track batch.id) {
              <nz-tag>#{{ batch.batch_number }} · {{ 'collections.batchType.' + batch.batch_type | translate }} · {{ batch.advance_amount }}</nz-tag>
            }
          }
          @for (line of linesOf(bank.bank_account_id); track line.id) {
            <button nz-button nzSize="small" nzType="link" (click)="openEdit(line)">
              {{ 'collections.facility.' + line.facility_type | translate }} · {{ 'collections.action.edit' | translate }}
            </button>
          }
        </nz-card>
      } @empty {
        @if (!store.loading()) {
          <nz-empty [nzNotFoundContent]="'collections.credit.empty' | translate"></nz-empty>
        }
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="open()"
      nzPlacement="right"
      [nzWidth]="480"
      [nzTitle]="(editingId() === null ? 'collections.credit.new' : 'collections.credit.edit') | translate"
      (nzOnClose)="open.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form class="form" (ngSubmit)="save()">
          @if (editingId() === null) {
            <label class="field" for="c-bank">
              <span>{{ 'collections.field.bank' | translate }}</span>
              <nz-select nzId="c-bank" name="bank" [ngModel]="form().company_bank_account_id" (ngModelChange)="patch({ company_bank_account_id: $event })">
                @for (bank of store.banks(); track bank.id) {
                  <nz-option [nzValue]="bank.id" [nzLabel]="bank.bank_name + ' · ' + bank.iban"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="c-facility">
              <span>{{ 'collections.field.facility' | translate }}</span>
              <nz-select nzId="c-facility" name="facility" [ngModel]="form().facility_type" (ngModelChange)="patch({ facility_type: $event })">
                @for (facility of facilities; track facility) {
                  <nz-option [nzValue]="facility" [nzLabel]="'collections.facility.' + facility | translate"></nz-option>
                }
              </nz-select>
            </label>
          }
          <label class="field" for="c-granted">
            <span>{{ 'collections.castelletto.granted' | translate }}</span>
            <nz-input-number nzId="c-granted" name="granted" [nzMin]="0" [ngModel]="form().granted_limit_amount" (ngModelChange)="patch({ granted_limit_amount: $event })"></nz-input-number>
          </label>
          <label class="field" for="c-currency">
            <span>{{ 'collections.field.currency' | translate }}</span>
            <nz-select nzId="c-currency" name="currency" [ngModel]="form().currency" (ngModelChange)="patch({ currency: $event })">
              <nz-option nzValue="EUR" nzLabel="EUR"></nz-option>
              <nz-option nzValue="CHF" nzLabel="CHF"></nz-option>
            </nz-select>
          </label>
          <label class="field" for="c-rate">
            <span>{{ 'collections.field.interestRate' | translate }}</span>
            <nz-input-number nzId="c-rate" name="rate" [nzMin]="0" [nzMax]="100" [nzStep]="0.25" [ngModel]="form().interest_rate_percentage" (ngModelChange)="patch({ interest_rate_percentage: $event })"></nz-input-number>
          </label>
          <label class="field" for="c-fee">
            <span>{{ 'collections.field.commissionFee' | translate }}</span>
            <nz-input-number nzId="c-fee" name="fee" [nzMin]="0" [ngModel]="form().commission_fee_amount" (ngModelChange)="patch({ commission_fee_amount: $event })"></nz-input-number>
          </label>
          <label class="field" for="c-advance">
            <span>{{ 'collections.field.advancePercentage' | translate }}</span>
            <nz-input-number nzId="c-advance" name="advance" [nzMin]="1" [nzMax]="100" [ngModel]="form().advance_percentage" (ngModelChange)="patch({ advance_percentage: $event })"></nz-input-number>
          </label>
          <label class="field" for="c-from">
            <span>{{ 'collections.field.validFrom' | translate }}</span>
            <input id="c-from" nz-input type="date" name="from" [ngModel]="form().valid_from" (ngModelChange)="patch({ valid_from: $event })" />
          </label>
          <label class="field" for="c-to">
            <span>{{ 'collections.field.validTo' | translate }}</span>
            <input id="c-to" nz-input type="date" name="to" [ngModel]="form().valid_to" (ngModelChange)="patch({ valid_to: $event })" />
          </label>
          <div class="actions">
            <button nz-button type="button" (click)="open.set(false)">{{ 'collections.action.cancel' | translate }}</button>
            <button nz-button nzType="primary" type="submit" [disabled]="!valid()" [nzLoading]="store.saving()">{{ 'collections.action.save' | translate }}</button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      margin-bottom: 16px;
    }
    .bank {
      margin-bottom: 16px;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
})
export class CreditLinesComponent implements OnInit {
  protected readonly store = inject(CreditLinesStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  protected readonly facilities = CR_FACILITY_TYPES;
  protected readonly open = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly form = signal<LineForm>({ ...EMPTY });
  protected readonly valid = computed(() => {
    const form = this.form();
    return form.granted_limit_amount !== null && form.granted_limit_amount >= 0 && (this.editingId() !== null || form.company_bank_account_id !== null);
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected linesOf(bankId: string): CrCreditLine[] {
    return this.store.lines().filter((line) => line.company_bank_account_id === bankId);
  }

  protected patch(change: Partial<LineForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected openNew(): void {
    this.editingId.set(null);
    this.form.set({ ...EMPTY });
    this.open.set(true);
  }

  protected openEdit(line: CrCreditLine): void {
    this.editingId.set(line.id);
    this.form.set({
      company_bank_account_id: line.company_bank_account_id,
      facility_type: line.facility_type,
      granted_limit_amount: Number(line.granted_limit_amount),
      interest_rate_percentage: Number(line.interest_rate_percentage),
      commission_fee_amount: Number(line.commission_fee_amount),
      advance_percentage: Number(line.advance_percentage),
      currency: line.currency,
      valid_from: line.valid_from ?? '',
      valid_to: line.valid_to ?? '',
    });
    this.open.set(true);
  }

  protected async save(): Promise<void> {
    const form = this.form();
    if (!this.valid() || form.granted_limit_amount === null) {
      return;
    }
    const editing = this.editingId() !== null;
    const outcome = await this.store.save(this.editingId(), {
      ...(editing ? {} : { company_bank_account_id: form.company_bank_account_id ?? undefined, facility_type: form.facility_type }),
      granted_limit_amount: form.granted_limit_amount,
      interest_rate_percentage: form.interest_rate_percentage,
      commission_fee_amount: form.commission_fee_amount,
      advance_percentage: form.advance_percentage,
      currency: form.currency,
      valid_from: blankToNull(form.valid_from),
      valid_to: blankToNull(form.valid_to),
    });
    if (outcome.ok) {
      this.message.success(this.translate.instant('collections.message.creditLineSaved'));
      this.open.set(false);
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'collections.error.generic'));
    }
  }
}
