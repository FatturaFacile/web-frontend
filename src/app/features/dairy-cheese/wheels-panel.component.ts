import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DAIRY_CHEESE_TYPES,
  DAIRY_WHEEL_GRADES,
  DAIRY_WHEEL_STATUSES,
  DairyWheel,
  DairyWheelGrade,
} from '@core';
import { TranslatePipe } from '@shared';
import { CellarStore } from './cellar.store';
import {
  blankToNull,
  DairyOutcome,
  enumKey,
  round,
  saleVariance,
  statusColor,
  toNumber,
  weightLossPct,
} from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';
import { DairyLookupsStore } from './lookups.store';

type WheelAction = 'weigh' | 'grade' | 'move' | 'sell';

/** Age filters of the inventory in months: the usual 12, 24 and 36 month stock groups. */
const AGE_FILTERS = [
  { key: 'DAIRY.CELLAR.AGE_ALL', min: null, max: null },
  { key: 'DAIRY.CELLAR.AGE_UNDER_12', min: null, max: 11 },
  { key: 'DAIRY.CELLAR.AGE_12', min: 12, max: 23 },
  { key: 'DAIRY.CELLAR.AGE_24', min: 24, max: 35 },
  { key: 'DAIRY.CELLAR.AGE_36', min: 36, max: null },
] as const;

/**
 * Dual-unit wheel inventory (Mod 298): every wheel counts as one and weighs its own kilos, so the stock shows the wheels and the
 * weight (initial against current, with the loss against the theoretical curve). From here a wheel is weighed, moved, graded
 * and fire-branded by the consortium expert, and wheels are sold with their weighed kilos against the book weight.
 */
@Component({
  selector: 'app-dairy-wheels-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    @if (store.totals(); as totals) {
      <div class="totals">
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="'' + totals.wheels"
            [nzTitle]="'DAIRY.CELLAR.TOTAL_WHEELS' | translate"
          ></nz-statistic
        ></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="(totals.initial_kg | number: '1.0-1') ?? ''"
            nzSuffix="kg"
            [nzTitle]="'DAIRY.CELLAR.TOTAL_INITIAL' | translate"
          ></nz-statistic
        ></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="(totals.current_kg | number: '1.0-1') ?? ''"
            nzSuffix="kg"
            [nzTitle]="'DAIRY.CELLAR.TOTAL_CURRENT' | translate"
          ></nz-statistic
        ></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="(totals.theoretical_kg | number: '1.0-1') ?? ''"
            nzSuffix="kg"
            [nzTitle]="'DAIRY.CELLAR.TOTAL_THEORETICAL' | translate"
          ></nz-statistic
        ></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzValue]="(totals.loss_pct | number: '1.2-2') ?? ''"
            nzSuffix="%"
            [nzTitle]="'DAIRY.CELLAR.TOTAL_LOSS' | translate"
          ></nz-statistic
        ></nz-card>
      </div>
    }

    <div class="toolbar">
      <label class="field" for="dairy-wh-search">
        <span>{{ 'DAIRY.FIELD.SEARCH' | translate }}</span>
        <input
          nz-input
          id="dairy-wh-search"
          [ngModel]="store.search()"
          (ngModelChange)="store.setWheelFilters({ search: $event })"
        />
      </label>
      <label class="field" for="dairy-wh-age">
        <span>{{ 'DAIRY.FIELD.AGE' | translate }}</span>
        <nz-select
          nzId="dairy-wh-age"
          class="medium"
          [ngModel]="ageIndex()"
          (ngModelChange)="setAge($event)"
        >
          @for (filter of ageFilters; track filter.key; let index = $index) {
            <nz-option [nzValue]="index" [nzLabel]="filter.key | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="dairy-wh-type">
        <span>{{ 'DAIRY.FIELD.CHEESE_TYPE' | translate }}</span>
        <nz-select
          nzId="dairy-wh-type"
          class="wide"
          nzAllowClear
          [nzPlaceHolder]="'DAIRY.ACTION.ALL' | translate"
          [ngModel]="store.cheeseType()"
          (ngModelChange)="store.setWheelFilters({ cheeseType: $event ?? null })"
        >
          @for (type of cheeseTypes; track type) {
            <nz-option
              [nzValue]="type"
              [nzLabel]="enumKey('cheese_type', type) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="dairy-wh-grade">
        <span>{{ 'DAIRY.FIELD.GRADE' | translate }}</span>
        <nz-select
          nzId="dairy-wh-grade"
          class="medium"
          nzAllowClear
          [nzPlaceHolder]="'DAIRY.ACTION.ALL' | translate"
          [ngModel]="store.grade()"
          (ngModelChange)="store.setWheelFilters({ grade: $event ?? null })"
        >
          @for (grade of grades; track grade) {
            <nz-option
              [nzValue]="grade"
              [nzLabel]="enumKey('wheel_grade', grade) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="dairy-wh-status">
        <span>{{ 'DAIRY.FIELD.STATUS' | translate }}</span>
        <nz-select
          nzId="dairy-wh-status"
          class="medium"
          nzAllowClear
          [nzPlaceHolder]="'DAIRY.ACTION.ALL' | translate"
          [ngModel]="store.status()"
          (ngModelChange)="store.setWheelFilters({ status: $event ?? null })"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="enumKey('wheel_status', status) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      @if (canWrite()) {
        <button
          nz-button
          nzType="primary"
          [disabled]="selected().length === 0"
          (click)="openSale()"
        >
          {{ 'DAIRY.CELLAR.SELL_SELECTED' | translate: { count: selected().length } }}
        </button>
      }
    </div>

    @if (store.lastSale(); as sale) {
      <nz-alert
        class="gap"
        nzType="success"
        nzShowIcon
        nzCloseable
        [nzMessage]="'DAIRY.CELLAR.SALE_DONE' | translate: { count: sale.sold.length }"
        [nzDescription]="
          'DAIRY.CELLAR.SALE_SUMMARY'
            | translate
              : {
                  kg: (sale.total_kg | number: '1.0-2') ?? '',
                  variance: (sale.total_variance_kg | number: '1.0-2') ?? '',
                }
        "
        (nzOnClose)="store.clearSale()"
      ></nz-alert>
    }

    <nz-table
      #wheelTable
      nzSize="small"
      [nzLoading]="store.loading()"
      [nzData]="store.wheels()"
      [nzFrontPagination]="false"
      [nzTotal]="store.wheelMeta()?.total ?? 0"
      [nzPageIndex]="store.wheelPage()"
      [nzPageSize]="store.wheelMeta()?.per_page ?? 50"
      (nzPageIndexChange)="store.loadWheels($event)"
    >
      <thead>
        <tr>
          @if (canWrite()) {
            <th nzWidth="40px"></th>
          }
          <th>{{ 'DAIRY.FIELD.SERIAL' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.VAT_BATCH' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.CHEESE_TYPE' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.POSITION' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.AGE_MONTHS' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.INITIAL_KG' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.CURRENT_KG' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.THEORETICAL_KG' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.LOSS_PCT' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.GRADE' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (wheel of wheelTable.data; track wheel.id) {
          <tr>
            @if (canWrite()) {
              <td>
                <label
                  for="dairy-cb-5"
                  nzId="dairy-cb-5"
                  nz-checkbox
                  [ngModel]="isSelected(wheel.id)"
                  [nzDisabled]="!sellable(wheel)"
                  (ngModelChange)="toggle(wheel.id, $event)"
                ></label>
              </td>
            }
            <td>{{ wheel.serial }}</td>
            <td>{{ wheel.vat_batch_code }}</td>
            <td>{{ enumKey('cheese_type', wheel.cheese_type) | translate }}</td>
            <td>{{ position(wheel) }}</td>
            <td>{{ wheel.age_months }}</td>
            <td>{{ wheel.initial_weight_kg | number: '1.0-2' }}</td>
            <td>{{ wheel.current_weight_kg | number: '1.0-2' }}</td>
            <td>{{ wheel.theoretical_weight_kg | number: '1.0-2' }}</td>
            <td>
              {{ wheel.weight_loss_pct | number: '1.1-2' }} %
              <span class="sub">/ {{ wheel.theoretical_weight_loss_pct | number: '1.1-2' }} %</span>
            </td>
            <td>
              <nz-tag [nzColor]="color(wheel.grade)">{{
                enumKey('wheel_grade', wheel.grade) | translate
              }}</nz-tag>
              @if (wheel.branded) {
                <nz-tag nzColor="volcano">{{ 'DAIRY.CELLAR.BRANDED' | translate }}</nz-tag>
              }
            </td>
            <td>
              <nz-tag [nzColor]="color(wheel.status)">{{
                enumKey('wheel_status', wheel.status) | translate
              }}</nz-tag>
            </td>
            <td>
              @if (canWrite() && wheel.status !== 'sold' && wheel.status !== 'recalled') {
                <button nz-button nzType="link" (click)="open('weigh', wheel)">
                  {{ 'DAIRY.CELLAR.WEIGH' | translate }}
                </button>
                <button nz-button nzType="link" (click)="open('grade', wheel)">
                  {{ 'DAIRY.CELLAR.GRADE' | translate }}
                </button>
                <button nz-button nzType="link" (click)="open('move', wheel)">
                  {{ 'DAIRY.CELLAR.MOVE' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="action() !== null"
      [nzTitle]="actionTitle() | translate"
      [nzOkText]="'DAIRY.ACTION.SAVE' | translate"
      [nzCancelText]="'DAIRY.ACTION.CANCEL' | translate"
      [nzOkDisabled]="!actionValid()"
      [nzOkLoading]="store.saving()"
      nzWidth="640px"
      (nzOnCancel)="close()"
      (nzOnOk)="submit()"
    >
      <ng-container *nzModalContent>
        @switch (action()) {
          @case ('weigh') {
            <p>
              {{ target()?.serial }} · {{ 'DAIRY.FIELD.CURRENT_KG' | translate }}:
              {{ target()?.current_weight_kg }}
            </p>
            <label class="field" for="dairy-act-weight">
              <span>{{ 'DAIRY.FIELD.WEIGHT_KG' | translate }}</span>
              <nz-input-number
                nzId="dairy-act-weight"
                [nzMin]="0"
                [nzStep]="0.1"
                [ngModel]="weight()"
                (ngModelChange)="weight.set($event)"
              ></nz-input-number>
            </label>
            @if (weight() !== null) {
              <p class="sub">
                {{ 'DAIRY.FIELD.LOSS_PCT' | translate }}: {{ loss() | number: '1.1-2' }} %
              </p>
            }
          }
          @case ('grade') {
            <p>{{ target()?.serial }}</p>
            <div class="form">
              <label class="field" for="dairy-act-grade">
                <span>{{ 'DAIRY.FIELD.GRADE' | translate }}</span>
                <nz-select
                  nzId="dairy-act-grade"
                  [ngModel]="gradeValue()"
                  (ngModelChange)="gradeValue.set($event)"
                >
                  @for (grade of gradeChoices; track grade) {
                    <nz-option
                      [nzValue]="grade"
                      [nzLabel]="enumKey('wheel_grade', grade) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label
                for="dairy-cb-6"
                nzId="dairy-cb-6"
                nz-checkbox
                [ngModel]="branded()"
                (ngModelChange)="branded.set($event)"
                >{{ 'DAIRY.CELLAR.FIRE_BRANDING' | translate }}</label
              >
              <label class="field" for="dairy-act-notes">
                <span>{{ 'DAIRY.FIELD.NOTES' | translate }}</span>
                <input
                  nz-input
                  id="dairy-act-notes"
                  [ngModel]="notes()"
                  (ngModelChange)="notes.set($event)"
                />
              </label>
            </div>
          }
          @case ('move') {
            <p>{{ target()?.serial }}</p>
            <div class="form">
              <label class="field" for="dairy-act-rack">
                <span>{{ 'DAIRY.FIELD.RACK' | translate }}</span>
                <nz-select
                  nzId="dairy-act-rack"
                  nzShowSearch
                  [ngModel]="rackId()"
                  (ngModelChange)="rackId.set($event)"
                >
                  @for (rack of lookups.racks(); track rack.id) {
                    <nz-option
                      [nzValue]="rack.id"
                      [nzLabel]="rack.room + ' / ' + rack.rack + ' / ' + rack.shelf"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="dairy-act-pos">
                <span>{{ 'DAIRY.FIELD.POSITION' | translate }}</span>
                <input
                  nz-input
                  id="dairy-act-pos"
                  [ngModel]="positionText()"
                  (ngModelChange)="positionText.set($event)"
                />
              </label>
            </div>
          }
          @case ('sell') {
            <div class="form">
              <label class="field" for="dairy-sale-customer">
                <span>{{ 'DAIRY.FIELD.CUSTOMER' | translate }}</span>
                <input
                  nz-input
                  id="dairy-sale-customer"
                  [ngModel]="customer()"
                  (ngModelChange)="customer.set($event)"
                />
              </label>
              <label class="field" for="dairy-sale-ref">
                <span>{{ 'DAIRY.FIELD.INVOICE_REF' | translate }}</span>
                <input
                  nz-input
                  id="dairy-sale-ref"
                  [ngModel]="invoiceRef()"
                  (ngModelChange)="invoiceRef.set($event)"
                />
              </label>
            </div>
            <nz-table #saleTable nzSize="small" [nzData]="saleWheels()" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'DAIRY.FIELD.SERIAL' | translate }}</th>
                  <th>{{ 'DAIRY.FIELD.BOOK_KG' | translate }}</th>
                  <th>{{ 'DAIRY.FIELD.WEIGHED_KG' | translate }}</th>
                  <th>{{ 'DAIRY.FIELD.VARIANCE_KG' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (wheel of saleTable.data; track wheel.id) {
                  <tr>
                    <td>{{ wheel.serial }}</td>
                    <td>{{ wheel.current_weight_kg | number: '1.0-2' }}</td>
                    <td>
                      <nz-input-number
                        [nzMin]="0"
                        [nzStep]="0.1"
                        [ngModel]="weights()[wheel.id] ?? null"
                        (ngModelChange)="setWeight(wheel.id, $event)"
                      ></nz-input-number>
                    </td>
                    <td>{{ variance(wheel) | number: '1.2-2' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <p class="total">
              {{ 'DAIRY.CELLAR.SALE_TOTAL' | translate }}:
              <strong>{{ saleTotal() | number: '1.0-2' }} kg</strong> ·
              {{ 'DAIRY.FIELD.VARIANCE_KG' | translate }}:
              <strong>{{ saleVarianceTotal() | number: '1.2-2' }} kg</strong>
            </p>
          }
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .totals {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 12px;
      margin-bottom: 12px;
    }

    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .form {
      display: grid;
      gap: 12px;
    }

    .wide {
      min-width: 200px;
    }

    .medium {
      min-width: 140px;
    }

    .gap {
      margin-bottom: 12px;
    }

    .sub {
      font-size: 12px;
      color: var(--ant-text-color-secondary, #595959);
    }

    .total {
      margin: 12px 0 0;
    }
  `,
})
export class WheelsPanelComponent {
  readonly canWrite = input.required<boolean>();

  readonly store = inject(CellarStore);
  readonly lookups = inject(DairyLookupsStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly ageFilters = AGE_FILTERS;
  protected readonly cheeseTypes = DAIRY_CHEESE_TYPES;
  protected readonly grades = DAIRY_WHEEL_GRADES;
  protected readonly gradeChoices = DAIRY_WHEEL_GRADES;
  protected readonly statuses = DAIRY_WHEEL_STATUSES;
  protected readonly ageIndex = signal(0);

  protected readonly selected = signal<string[]>([]);
  protected readonly action = signal<WheelAction | null>(null);
  protected readonly target = signal<DairyWheel | null>(null);
  protected readonly weight = signal<number | null>(null);
  protected readonly gradeValue = signal<DairyWheelGrade>('first_category');
  protected readonly branded = signal(false);
  protected readonly notes = signal('');
  protected readonly rackId = signal<string | null>(null);
  protected readonly positionText = signal('');
  protected readonly customer = signal('');
  protected readonly invoiceRef = signal('');
  protected readonly weights = signal<Record<string, number | null>>({});

  protected readonly saleWheels = computed(() =>
    this.store.wheels().filter((wheel) => this.selected().includes(wheel.id)),
  );
  protected readonly saleTotal = computed(() =>
    round(
      this.saleWheels().reduce(
        (sum, wheel) => sum + (this.weights()[wheel.id] ?? toNumber(wheel.current_weight_kg) ?? 0),
        0,
      ),
      2,
    ),
  );
  protected readonly saleVarianceTotal = computed(() =>
    round(
      this.saleWheels().reduce((sum, wheel) => sum + this.variance(wheel), 0),
      2,
    ),
  );

  protected readonly loss = computed(() =>
    weightLossPct(toNumber(this.target()?.initial_weight_kg), this.weight()),
  );

  protected readonly actionTitle = computed(() => {
    switch (this.action()) {
      case 'weigh':
        return 'DAIRY.CELLAR.WEIGH';
      case 'grade':
        return 'DAIRY.CELLAR.GRADING_TITLE';
      case 'move':
        return 'DAIRY.CELLAR.MOVE';
      default:
        return 'DAIRY.CELLAR.SALE_TITLE';
    }
  });

  protected readonly actionValid = computed(() => {
    switch (this.action()) {
      case 'weigh':
        return (this.weight() ?? 0) > 0;
      case 'grade':
        return true;
      case 'move':
        return this.rackId() !== null;
      case 'sell':
        return this.customer().trim() !== '' && this.saleWheels().length > 0;
      default:
        return false;
    }
  });

  protected enumKey(group: string, value: string): string {
    return enumKey(group, value);
  }

  protected color(value: string): string {
    return statusColor(value);
  }

  protected position(wheel: DairyWheel): string {
    return [wheel.room, wheel.rack, wheel.shelf, wheel.position]
      .filter((part) => !!part)
      .join(' / ');
  }

  protected sellable(wheel: DairyWheel): boolean {
    return wheel.status === 'aging';
  }

  protected isSelected(id: string): boolean {
    return this.selected().includes(id);
  }

  protected toggle(id: string, checked: boolean): void {
    this.selected.update((list) =>
      checked ? [...new Set([...list, id])] : list.filter((entry) => entry !== id),
    );
  }

  protected setAge(index: number): void {
    this.ageIndex.set(index);
    const filter = AGE_FILTERS[index];
    void this.store.setWheelFilters({ ageMin: filter.min, ageMax: filter.max });
  }

  protected open(action: WheelAction, wheel: DairyWheel): void {
    this.target.set(wheel);
    this.weight.set(toNumber(wheel.current_weight_kg));
    this.gradeValue.set(wheel.grade === 'ungraded' ? 'first_category' : wheel.grade);
    this.branded.set(wheel.branded);
    this.notes.set('');
    this.rackId.set(wheel.rack_id);
    this.positionText.set(wheel.position ?? '');
    this.action.set(action);
  }

  protected openSale(): void {
    this.target.set(null);
    this.customer.set('');
    this.invoiceRef.set('');
    this.weights.set(
      Object.fromEntries(
        this.saleWheels().map((wheel) => [wheel.id, toNumber(wheel.current_weight_kg)]),
      ),
    );
    this.action.set('sell');
  }

  protected setWeight(id: string, value: number | null): void {
    this.weights.update((current) => ({ ...current, [id]: value }));
  }

  protected variance(wheel: DairyWheel): number {
    return saleVariance(this.weights()[wheel.id] ?? null, wheel.current_weight_kg);
  }

  protected close(): void {
    this.action.set(null);
  }

  protected async submit(): Promise<void> {
    const action = this.action();
    const wheel = this.target();
    let outcome: DairyOutcome;
    switch (action) {
      case 'weigh':
        if (wheel === null) {
          return;
        }
        outcome = await this.store.weighWheel(wheel.id, this.weight() ?? 0);
        break;
      case 'grade':
        if (wheel === null) {
          return;
        }
        outcome = await this.store.gradeWheel(wheel.id, {
          grade: this.gradeValue(),
          branded: this.branded(),
          notes: blankToNull(this.notes()),
        });
        break;
      case 'move':
        if (wheel === null || this.rackId() === null) {
          return;
        }
        outcome = await this.store.moveWheel(
          wheel.id,
          this.rackId() as string,
          blankToNull(this.positionText()),
        );
        break;
      case 'sell': {
        const weights: Record<string, number> = {};
        for (const sold of this.saleWheels()) {
          weights[sold.id] = this.weights()[sold.id] ?? toNumber(sold.current_weight_kg) ?? 0;
        }
        outcome = await this.store.sellWheels({
          wheel_ids: this.saleWheels().map((sold) => sold.id),
          customer_name: this.customer().trim(),
          invoice_ref: blankToNull(this.invoiceRef()),
          weights,
        });
        if (outcome.ok) {
          this.selected.set([]);
        }
        break;
      }
      default:
        return;
    }
    if (this.feedback.report(outcome, 'DAIRY.MSG.SAVED')) {
      this.close();
    }
  }
}
