import { Component, effect, inject, input, model, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { InventoryApiService, ManufacturingApiService } from '@core';
import { TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { MpsLotPolicy, MpsSchedule, MpsSchedulePayload } from './mps.models';
import { MpsStore } from './mps.store';
import { POLICIES, POLICY_KEYS } from './mps.utils';

interface Option {
  id: string;
  label: string;
}

/**
 * Adds an item to the horizon or edits the lot sizing and stock parameters of one: item and warehouse, lot sizing policy with
 * the quantity it needs (fixed quantity, EOQ or the number of buckets one order covers), minimum order quantity, multiple, lead
 * time, safety stock, opening stock (left empty it is read from the warehouse inventory) and the share of the sales quota.
 */
@Component({
  selector: 'app-mps-item-modal',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NzButtonModule,
    NzFormModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
  ],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="(schedule() === null ? 'MPS.I_TITLE_NEW' : 'MPS.I_TITLE_EDIT') | translate"
      [nzOkText]="'MPS.SAVE' | translate"
      [nzCancelText]="'MPS.CANCEL' | translate"
      [nzOkLoading]="store.saving()"
      [nzOkDisabled]="form.invalid"
      (nzOnOk)="submit()"
      (nzOnCancel)="open.set(false)"
    >
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="form" data-testid="item-form">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-i-item">{{
              'MPS.I_ITEM' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select
                nzId="mps-i-item"
                nzShowSearch
                nzServerSearch
                data-testid="i-item"
                formControlName="mfg_item_id"
                (nzOnSearch)="searchItems($event)"
              >
                @for (item of items(); track item.id) {
                  <nz-option [nzValue]="item.id" [nzLabel]="item.label"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="mps-i-warehouse">{{
              'MPS.I_WAREHOUSE' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select
                nzId="mps-i-warehouse"
                nzAllowClear
                formControlName="warehouse_id"
                [nzPlaceHolder]="'MPS.ALL_WAREHOUSES' | translate"
              >
                @for (warehouse of warehouses(); track warehouse.id) {
                  <nz-option [nzValue]="warehouse.id" [nzLabel]="warehouse.label"></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="mps-i-policy">{{
              'MPS.I_POLICY' | translate
            }}</nz-form-label>
            <nz-form-control>
              <nz-select
                nzId="mps-i-policy"
                data-testid="i-policy"
                formControlName="lot_sizing_policy"
              >
                @for (policy of policies; track policy) {
                  <nz-option
                    [nzValue]="policy"
                    [nzLabel]="policyKeys[policy] | translate"
                  ></nz-option>
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          @switch (form.controls.lot_sizing_policy.value) {
            @case ('FixedOrderQty') {
              <nz-form-item>
                <nz-form-label nzRequired nzFor="mps-i-fixed">{{
                  'MPS.I_FIXED_QTY' | translate
                }}</nz-form-label>
                <nz-form-control [nzErrorTip]="'MPS.ERR_QTY_POSITIVE' | translate">
                  <nz-input-number
                    nzId="mps-i-fixed"
                    data-testid="i-fixed"
                    formControlName="fixed_order_qty"
                    [nzMin]="0"
                    [nzStep]="1"
                  ></nz-input-number>
                </nz-form-control>
              </nz-form-item>
            }
            @case ('EconomicOrderQty_EOQ') {
              <nz-form-item>
                <nz-form-label nzRequired nzFor="mps-i-eoq">{{
                  'MPS.I_EOQ_QTY' | translate
                }}</nz-form-label>
                <nz-form-control [nzErrorTip]="'MPS.ERR_QTY_POSITIVE' | translate">
                  <nz-input-number
                    nzId="mps-i-eoq"
                    data-testid="i-eoq"
                    formControlName="eoq_qty"
                    [nzMin]="0"
                    [nzStep]="1"
                  ></nz-input-number>
                </nz-form-control>
              </nz-form-item>
            }
            @case ('PeriodOrderQty') {
              <nz-form-item>
                <nz-form-label nzRequired nzFor="mps-i-period">{{
                  'MPS.I_PERIOD_BUCKETS' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <nz-input-number
                    nzId="mps-i-period"
                    data-testid="i-period"
                    formControlName="period_order_buckets"
                    [nzMin]="1"
                    [nzMax]="52"
                    [nzStep]="1"
                  ></nz-input-number>
                </nz-form-control>
              </nz-form-item>
            }
          }
          <nz-form-item>
            <nz-form-label nzFor="mps-i-min">{{ 'MPS.I_MIN_QTY' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="mps-i-min"
                formControlName="minimum_order_qty"
                [nzMin]="0"
                [nzStep]="1"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="mps-i-multiple">{{ 'MPS.I_MULTIPLE' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="mps-i-multiple"
                formControlName="order_multiple_qty"
                [nzMin]="0"
                [nzStep]="1"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="mps-i-lead">{{ 'MPS.I_LEAD_TIME' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="mps-i-lead"
                formControlName="lead_time_days"
                [nzMin]="0"
                [nzMax]="3650"
                [nzStep]="1"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="mps-i-safety">{{ 'MPS.I_SAFETY' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-input-number
                nzId="mps-i-safety"
                formControlName="safety_stock_qty"
                [nzMin]="0"
                [nzStep]="1"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="mps-i-onhand">{{ 'MPS.I_ON_HAND' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'MPS.I_ON_HAND_HELP' | translate">
              <nz-input-number
                nzId="mps-i-onhand"
                formControlName="initial_on_hand_qty"
                [nzMin]="0"
                [nzStep]="1"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="mps-i-quota">{{ 'MPS.I_QUOTA_SHARE' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'MPS.I_QUOTA_SHARE_HELP' | translate">
              <nz-input-number
                nzId="mps-i-quota"
                formControlName="sales_quota_share_pct"
                [nzMin]="0"
                [nzMax]="100"
                [nzStep]="1"
              ></nz-input-number>
            </nz-form-control>
          </nz-form-item>
        </form>
        @if (schedule() !== null) {
          <button
            nz-button
            nzDanger
            type="button"
            data-testid="i-remove"
            [disabled]="schedule()?.status === 'ReleasedToMrp'"
            (click)="remove()"
          >
            {{ 'MPS.I_REMOVE' | translate }}
          </button>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class MpsItemModalComponent {
  protected readonly store = inject(MpsStore);
  private readonly manufacturing = inject(ManufacturingApiService);
  private readonly inventory = inject(InventoryApiService);
  private readonly fb = inject(FormBuilder).nonNullable;

  /** The item schedule to edit, null to add an item. */
  readonly schedule = input<MpsSchedule | null>(null);
  readonly open = model(false);

  protected readonly policies = POLICIES;
  protected readonly policyKeys = POLICY_KEYS;
  protected readonly items = signal<Option[]>([]);
  protected readonly warehouses = signal<Option[]>([]);

  protected readonly form = this.fb.group({
    mfg_item_id: ['', Validators.required],
    warehouse_id: [null as string | null],
    lot_sizing_policy: ['LotForLot' as MpsLotPolicy, Validators.required],
    fixed_order_qty: [0],
    eoq_qty: [0],
    period_order_buckets: [2],
    minimum_order_qty: [0],
    order_multiple_qty: [0],
    lead_time_days: [0],
    safety_stock_qty: [0],
    initial_on_hand_qty: [null as number | null],
    sales_quota_share_pct: [0],
  });

  constructor() {
    effect(() => {
      if (!this.open()) {
        return;
      }

      const schedule = this.schedule();

      untracked(() => {
        this.loadWarehouses();
        if (schedule === null) {
          this.form.reset({
            ...this.form.getRawValue(),
            mfg_item_id: '',
            lot_sizing_policy: 'LotForLot',
            initial_on_hand_qty: null,
          });
          this.form.controls.mfg_item_id.enable();
          this.searchItems('');
        } else {
          this.items.set([
            {
              id: schedule.mfg_item_id,
              label: `${schedule.item_code ?? ''} ${schedule.item_name ?? ''}`.trim(),
            },
          ]);
          this.form.reset({ ...schedule });
          this.form.controls.mfg_item_id.disable();
        }
      });
    });
  }

  protected searchItems(search: string): void {
    this.manufacturing
      .getMfgItems({ search, per_page: 30 })
      .subscribe((page) =>
        this.items.set(
          page.data.map((item) => ({ id: item.id, label: `${item.item_code} ${item.name}` })),
        ),
      );
  }

  private loadWarehouses(): void {
    this.inventory.getWarehouses().subscribe((res) =>
      this.warehouses.set(
        res.data.map((warehouse) => ({
          id: warehouse.id,
          label: `${warehouse.code} ${warehouse.name}`,
        })),
      ),
    );
  }

  protected submit(): void {
    if (this.form.invalid) {
      return;
    }

    const value = this.form.getRawValue();
    const schedule = this.schedule();
    const payload: MpsSchedulePayload = {
      ...value,
      mfg_item_id: schedule?.mfg_item_id ?? value.mfg_item_id,
    };

    this.store.saveSchedule(payload, schedule?.id ?? null).subscribe((saved) => {
      if (saved !== null) {
        this.open.set(false);
      }
    });
  }

  protected remove(): void {
    const schedule = this.schedule();

    if (schedule === null) {
      return;
    }

    this.store.removeSchedule(schedule.id).subscribe((done) => {
      if (done) {
        this.open.set(false);
      }
    });
  }
}
