import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { BpEffect, BpSupplierOpenItem, TranslateService } from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { reportOutcome } from './bills-portfolio.notify';
import { blankToNull, exceeds, sumAmounts, todayParam } from './bills-portfolio.util';
import { contactName, PortfolioStore } from './portfolio.store';

/**
 * Endorsement wizard (Girata a fornitore): the supplier and, optionally, the open supplier items the effect settles. The chosen items must add up to the
 * amount of the effect; the Prima Nota closes the supplier debt and records the contingent liability of the endorser.
 */
@Component({
  selector: 'app-bp-endorse-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
  ],
  template: `
    <nz-modal
      [nzVisible]="visible()"
      [nzTitle]="'portfolio.endorse.title' | translate"
      [nzOkText]="'portfolio.action.endorse' | translate"
      [nzCancelText]="'portfolio.action.cancel' | translate"
      [nzOkDisabled]="!canSubmit()"
      [nzOkLoading]="store.saving()"
      [nzWidth]="720"
      (nzOnOk)="submit()"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <nz-alert
          nzType="info"
          nzShowIcon
          [nzMessage]="'portfolio.endorse.hint' | translate"
        ></nz-alert>
        <form [formGroup]="form" class="grid" (submit)="$event.preventDefault()">
          <p class="summary">
            <strong>{{ effect().protocol_number }}</strong> · {{ effect().effect_number }} ·
            {{ effect().amount | money: effect().currency }}
          </p>
          <label class="field" for="bp-end-supplier">
            <span>{{ 'portfolio.field.supplier' | translate }}</span>
            <nz-select nzId="bp-end-supplier" nzShowSearch formControlName="supplier_id">
              @for (supplier of store.suppliers(); track supplier.id) {
                <nz-option [nzValue]="supplier.id" [nzLabel]="name(supplier)"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bp-end-date">
            <span>{{ 'portfolio.field.endorsedAt' | translate }}</span>
            <input id="bp-end-date" nz-input type="date" formControlName="endorsed_at" />
          </label>
        </form>

        @if (store.supplierItems().length > 0) {
          <h4>{{ 'portfolio.endorse.items' | translate }}</h4>
          <nz-table
            #table
            [nzData]="store.supplierItems()"
            nzSize="small"
            [nzShowPagination]="false"
            [nzFrontPagination]="false"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'portfolio.field.document' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.dueDate' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.openAmount' | translate }}</th>
                <th scope="col">{{ 'portfolio.field.offset' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (item of table.data; track item.ap_open_item_id) {
                <tr>
                  <td>{{ item.document_number }}</td>
                  <td>{{ item.due_date }}</td>
                  <td>{{ item.open_amount | money: item.currency }}</td>
                  <td>
                    <nz-input-number
                      [nzMin]="0"
                      [nzMax]="toNumber(item.open_amount)"
                      [nzStep]="0.01"
                      [nzPrecision]="2"
                      [ngModel]="amounts()[item.ap_open_item_id] ?? 0"
                      (ngModelChange)="setAmount(item, $event)"
                      [attr.aria-label]="item.document_number"
                    ></nz-input-number>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          <p class="totals" [class.bad]="mismatch()">
            {{ 'portfolio.endorse.offsetTotal' | translate }}:
            {{ total() | money: effect().currency }} /
            {{ effect().amount | money: effect().currency }}
          </p>
        }

        <label class="field" for="bp-end-notes">
          <span>{{ 'portfolio.field.notes' | translate }}</span>
          <textarea
            id="bp-end-notes"
            nz-input
            rows="2"
            [formControl]="form.controls.notes"
          ></textarea>
        </label>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      margin: 12px 0;
    }
    .summary {
      grid-column: 1 / -1;
      margin: 0;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .totals {
      margin: 8px 0;
      font-weight: 600;
    }
    .totals.bad {
      color: #f5222d;
    }
  `,
})
export class EndorseModalComponent {
  protected readonly store = inject(PortfolioStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly effect = input.required<BpEffect>();
  readonly visible = input(false);
  readonly closed = output<void>();

  protected readonly name = contactName;
  protected readonly toNumber = Number;
  protected readonly amounts = signal<Record<string, number>>({});

  protected readonly form = this.fb.group({
    supplier_id: ['', Validators.required],
    endorsed_at: [todayParam(), Validators.required],
    notes: [''],
  });

  protected readonly total = computed(() => sumAmounts(Object.values(this.amounts())));
  protected readonly mismatch = computed(
    () => Number(this.total()) > 0 && this.total() !== Number(this.effect().amount).toFixed(2),
  );
  protected readonly canSubmit = computed(
    () => this.supplierChosen() && !this.mismatch() && !this.store.saving(),
  );
  private readonly supplierChosen = signal(false);

  constructor() {
    this.form.controls.supplier_id.valueChanges.subscribe((value) => {
      this.supplierChosen.set(value !== '');
      this.onSupplier(value);
    });
    effect(() => {
      if (this.visible()) {
        this.amounts.set({});
        this.form.reset({ supplier_id: '', endorsed_at: todayParam(), notes: '' });
        void this.store.loadSupplierItems(null);
      }
    });
  }

  protected onSupplier(supplierId: string): void {
    this.amounts.set({});
    void this.store.loadSupplierItems(supplierId);
  }

  /** The amount offset on an item; the rest of the effect is proposed first. */
  protected setAmount(item: BpSupplierOpenItem, value: number | null): void {
    const next = { ...this.amounts() };
    const amount = Math.max(0, value ?? 0);
    if (amount === 0) {
      delete next[item.ap_open_item_id];
    } else {
      next[item.ap_open_item_id] = amount;
    }
    this.amounts.set(next);
  }

  protected async submit(): Promise<void> {
    const value = this.form.getRawValue();
    const allocations = Object.entries(this.amounts()).map(([ap_open_item_id, amount]) => ({
      ap_open_item_id,
      amount,
    }));
    if (allocations.length > 0 && exceeds(this.total(), this.effect().amount)) {
      return;
    }
    const outcome = await this.store.endorse(this.effect().id, {
      supplier_id: value.supplier_id,
      endorsed_at: blankToNull(value.endorsed_at),
      allocations,
      notes: blankToNull(value.notes),
    });
    if (reportOutcome(this.message, this.translate, outcome, 'portfolio.message.endorsed')) {
      this.closed.emit();
    }
  }
}
