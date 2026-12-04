import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  RC_PRICING_RULES,
  RcPricingRule,
  RcTransferPayload,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  blankToNull,
  dateParam,
  RESPONSIBILITY_CENTERS_MODULE,
  toNumber,
  transferAmount,
} from './responsibility-centers.util';
import { TransfersStore } from './transfers.store';

interface TransferForm {
  from_center_id: string | null;
  to_center_id: string | null;
  transfer_date: string;
  description: string;
  quantity: number;
  unit_cost: number;
  pricing_rule: RcPricingRule | null;
  markup_pct: number;
  transfer_price: number;
  reference: string;
}

function emptyForm(): TransferForm {
  return {
    from_center_id: null,
    to_center_id: null,
    transfer_date: dateParam(new Date()),
    description: '',
    quantity: 1,
    unit_cost: 0,
    pricing_rule: null,
    markup_pct: 0,
    transfer_price: 0,
    reference: '',
  };
}

/**
 * Internal transfers (Mod 226): goods and services one responsibility center hands to another, priced at standard cost, internal transfer price or cost plus,
 * so that the P&L and the ROCE / ROI of each center are exact. The drawer previews the amount the receiving center is charged.
 */
@Component({
  selector: 'app-rc-transfers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [TransfersStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.RC_TRANSFERS' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <div class="toolbar">
      <nz-select
        nzAllowClear
        [nzPlaceHolder]="'rc.field.allCenters' | translate"
        [ngModel]="store.filters().center_id ?? null"
        (ngModelChange)="store.setFilters({ center_id: $event ?? null })"
      >
        @for (center of store.centers(); track center.id) {
          <nz-option
            [nzValue]="center.id"
            [nzLabel]="center.code + ' · ' + center.name"
          ></nz-option>
        }
      </nz-select>
      <input
        nz-input
        type="date"
        [attr.aria-label]="'rc.period.from' | translate"
        [ngModel]="store.filters().from ?? ''"
        (ngModelChange)="store.setFilters({ from: $event })"
      />
      <input
        nz-input
        type="date"
        [attr.aria-label]="'rc.period.to' | translate"
        [ngModel]="store.filters().to ?? ''"
        (ngModelChange)="store.setFilters({ to: $event })"
      />
      @if (canWrite()) {
        <button nz-button nzType="primary" (click)="openNew()">
          {{ 'rc.action.newTransfer' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'rc.transfers.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 20"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'rc.field.date' | translate }}</th>
              <th scope="col">{{ 'rc.transfers.from' | translate }}</th>
              <th scope="col">{{ 'rc.transfers.to' | translate }}</th>
              <th scope="col">{{ 'rc.field.description' | translate }}</th>
              <th scope="col">{{ 'rc.field.quantity' | translate }}</th>
              <th scope="col">{{ 'rc.field.pricingRule' | translate }}</th>
              <th scope="col">{{ 'rc.transfers.standardCost' | translate }}</th>
              <th scope="col">{{ 'rc.transfers.amount' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>{{ row.transfer_date }}</td>
                <td>{{ row.from_center_code }} · {{ row.from_center_name }}</td>
                <td>{{ row.to_center_code }} · {{ row.to_center_name }}</td>
                <td>{{ row.description }}</td>
                <td>{{ row.quantity }}</td>
                <td>
                  <nz-tag>{{ 'rc.enum.PricingRule.' + row.pricing_rule | translate }}</nz-tag>
                </td>
                <td>{{ row.standard_cost_amount }} {{ row.currency }}</td>
                <td>{{ row.amount }} {{ row.currency }}</td>
                <td>
                  @if (canWrite()) {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      nz-popconfirm
                      [nzPopconfirmTitle]="'rc.confirm.deleteTransfer' | translate"
                      (nzOnConfirm)="remove(row.id)"
                    >
                      {{ 'rc.action.delete' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="520"
      [nzTitle]="'rc.action.newTransfer' | translate"
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form class="form" (ngSubmit)="save()">
          <label class="field" for="t-from">
            <span>{{ 'rc.transfers.from' | translate }}</span>
            <nz-select
              nzId="t-from"
              name="from"
              [ngModel]="form().from_center_id"
              (ngModelChange)="patch({ from_center_id: $event })"
            >
              @for (center of store.centers(); track center.id) {
                <nz-option
                  [nzValue]="center.id"
                  [nzLabel]="center.code + ' · ' + center.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="t-to">
            <span>{{ 'rc.transfers.to' | translate }}</span>
            <nz-select
              nzId="t-to"
              name="to"
              [ngModel]="form().to_center_id"
              (ngModelChange)="patch({ to_center_id: $event })"
            >
              @for (center of store.centers(); track center.id) {
                <nz-option
                  [nzValue]="center.id"
                  [nzLabel]="center.code + ' · ' + center.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (sameCenter()) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              [nzMessage]="'rc.error.same_center_transfer' | translate"
            ></nz-alert>
          }
          <label class="field" for="t-date">
            <span>{{ 'rc.field.date' | translate }}</span>
            <input
              id="t-date"
              nz-input
              type="date"
              name="date"
              [ngModel]="form().transfer_date"
              (ngModelChange)="patch({ transfer_date: $event })"
            />
          </label>
          <label class="field" for="t-description">
            <span>{{ 'rc.field.description' | translate }}</span>
            <input
              id="t-description"
              nz-input
              name="description"
              [ngModel]="form().description"
              (ngModelChange)="patch({ description: $event })"
            />
          </label>
          <label class="field" for="t-quantity">
            <span>{{ 'rc.field.quantity' | translate }}</span>
            <input
              id="t-quantity"
              nz-input
              type="number"
              min="0"
              step="0.0001"
              name="quantity"
              [ngModel]="form().quantity"
              (ngModelChange)="patch({ quantity: toNum($event) })"
            />
          </label>
          <label class="field" for="t-unit-cost">
            <span>{{ 'rc.field.unitCost' | translate }}</span>
            <input
              id="t-unit-cost"
              nz-input
              type="number"
              min="0"
              step="0.0001"
              name="unitCost"
              [ngModel]="form().unit_cost"
              (ngModelChange)="patch({ unit_cost: toNum($event) })"
            />
          </label>
          <label class="field" for="t-rule">
            <span>{{ 'rc.field.pricingRule' | translate }}</span>
            <nz-select
              nzId="t-rule"
              nzAllowClear
              name="rule"
              [nzPlaceHolder]="'rc.transfers.ruleOfCenter' | translate"
              [ngModel]="form().pricing_rule"
              (ngModelChange)="patch({ pricing_rule: $event ?? null })"
            >
              @for (rule of rules; track rule) {
                <nz-option
                  [nzValue]="rule"
                  [nzLabel]="'rc.enum.PricingRule.' + rule | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (effectiveRule() === 'COST_PLUS') {
            <label class="field" for="t-markup">
              <span>{{ 'rc.field.markupPct' | translate }}</span>
              <input
                id="t-markup"
                nz-input
                type="number"
                min="0"
                step="0.01"
                name="markup"
                [ngModel]="form().markup_pct"
                (ngModelChange)="patch({ markup_pct: toNum($event) })"
              />
            </label>
          }
          @if (effectiveRule() === 'TRANSFER_PRICE') {
            <label class="field" for="t-price">
              <span>{{ 'rc.field.transferPrice' | translate }}</span>
              <input
                id="t-price"
                nz-input
                type="number"
                min="0"
                step="0.0001"
                name="price"
                [ngModel]="form().transfer_price"
                (ngModelChange)="patch({ transfer_price: toNum($event) })"
              />
            </label>
          }
          <label class="field" for="t-reference">
            <span>{{ 'rc.field.reference' | translate }}</span>
            <input
              id="t-reference"
              nz-input
              name="reference"
              [ngModel]="form().reference"
              (ngModelChange)="patch({ reference: $event })"
            />
          </label>
          <nz-alert
            nzType="info"
            nzShowIcon
            [nzMessage]="'rc.transfers.preview' | translate"
            [nzDescription]="previewText()"
          ></nz-alert>
          <div class="actions">
            <button nz-button type="button" (click)="drawerOpen.set(false)">
              {{ 'rc.action.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              [disabled]="!formValid()"
              [nzLoading]="store.saving()"
            >
              {{ 'rc.action.record' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar nz-select,
    .toolbar input {
      min-width: 180px;
      width: auto;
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
      margin-top: 12px;
    }
  `,
})
export class TransfersComponent implements OnInit {
  protected readonly store = inject(TransfersStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly permissions = inject(PermissionsService);

  protected readonly rules = RC_PRICING_RULES;
  protected readonly toNum = toNumber;
  protected readonly drawerOpen = signal(false);
  protected readonly form = signal<TransferForm>(emptyForm());

  protected readonly canWrite = computed(() =>
    this.permissions.canWrite(RESPONSIBILITY_CENTERS_MODULE),
  );
  protected readonly sameCenter = computed(() => {
    const form = this.form();
    return form.from_center_id !== null && form.from_center_id === form.to_center_id;
  });
  /** The rule of the transfer: the one chosen, else the pricing rule of the supplying center. */
  protected readonly effectiveRule = computed<RcPricingRule>(() => {
    const form = this.form();
    const supplier = this.store.centers().find((center) => center.id === form.from_center_id);
    return form.pricing_rule ?? supplier?.internal_transfer_pricing_rule ?? 'STANDARD_COST';
  });
  protected readonly effectiveMarkup = computed(() => {
    const form = this.form();
    const supplier = this.store.centers().find((center) => center.id === form.from_center_id);
    return form.pricing_rule === null ? toNumber(supplier?.internal_markup_pct) : form.markup_pct;
  });
  protected readonly previewText = computed(() => {
    const form = this.form();
    const amount = transferAmount(
      this.effectiveRule(),
      form.quantity,
      form.unit_cost,
      this.effectiveMarkup(),
      form.transfer_price,
    );
    return `${amount.toFixed(2)}`;
  });
  protected readonly formValid = computed(() => {
    const form = this.form();
    return (
      form.from_center_id !== null &&
      form.to_center_id !== null &&
      !this.sameCenter() &&
      form.description.trim() !== '' &&
      form.quantity > 0 &&
      form.transfer_date !== '' &&
      (this.effectiveRule() !== 'TRANSFER_PRICE' || form.transfer_price > 0)
    );
  });

  ngOnInit(): void {
    void this.store.init();
  }

  protected patch(change: Partial<TransferForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected openNew(): void {
    this.form.set(emptyForm());
    this.drawerOpen.set(true);
  }

  protected async save(): Promise<void> {
    if (!this.formValid()) {
      return;
    }
    const form = this.form();
    const rule = this.effectiveRule();
    const payload: RcTransferPayload = {
      from_center_id: form.from_center_id as string,
      to_center_id: form.to_center_id as string,
      transfer_date: form.transfer_date,
      description: form.description.trim(),
      quantity: form.quantity,
      unit_cost: form.unit_cost,
      pricing_rule: form.pricing_rule,
      markup_pct: rule === 'COST_PLUS' && form.pricing_rule !== null ? form.markup_pct : null,
      transfer_price: rule === 'TRANSFER_PRICE' ? form.transfer_price : null,
      reference: blankToNull(form.reference),
    };
    const outcome = await this.store.record(payload);
    if (outcome.ok) {
      this.message.success(this.translate.instant('rc.message.transferRecorded'));
      this.drawerOpen.set(false);
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'rc.error.generic'));
    }
  }

  protected async remove(id: string): Promise<void> {
    const outcome = await this.store.remove(id);
    if (outcome.ok) {
      this.message.success(this.translate.instant('rc.message.transferDeleted'));
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'rc.error.generic'));
    }
  }
}
