import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DAIRY_CHEESE_TYPES,
  DAIRY_JURISDICTIONS,
  DAIRY_PRICING_COMPONENTS,
  DairyCheeseType,
  DairyJurisdiction,
  DairyPricingGrid,
  DairyPricingTier,
} from '@core';
import { TranslatePipe } from '@shared';
import { CollectionStore } from './collection.store';
import {
  blankToNull,
  emptyTier,
  enumKey,
  tiersOverlap,
  toNumber,
  today,
} from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';
import { DairyLookupsStore } from './lookups.store';

interface GridForm {
  id: string | null;
  name: string;
  jurisdiction: DairyJurisdiction;
  cheeseType: DairyCheeseType | null;
  base: number | null;
  supplement: number | null;
  premium: number | null;
  validFrom: string;
  validTo: string;
  active: boolean;
  tiers: DairyPricingTier[];
}

function emptyGrid(): GridForm {
  return {
    id: null,
    name: '',
    jurisdiction: 'CH',
    cheeseType: null,
    base: null,
    supplement: 0,
    premium: 0,
    validFrom: today(),
    validTo: '',
    active: true,
    tiers: [emptyTier()],
  };
}

/**
 * Quality pricing grids (Mod 298): the base milk price, the cheese-milk processing supplement (Swiss Zulage für verkäste Milch)
 * and DOP premium per kilo, and the bonus / penalty tiers per quality component.
 */
@Component({
  selector: 'app-dairy-pricing-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-card [nzTitle]="'DAIRY.PRICING.TITLE' | translate" nzSize="small" [nzExtra]="extra">
      <nz-table #gridTable nzSize="small" [nzData]="store.grids()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'DAIRY.FIELD.NAME' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.JURISDICTION' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.CHEESE_TYPE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.BASE_PRICE' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.CHEESE_MILK_SUPPLEMENT' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.DOP_PREMIUM' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.VALID_FROM' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.TIERS' | translate }}</th>
            <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (grid of gridTable.data; track grid.id) {
            <tr>
              <td>{{ grid.name }}</td>
              <td>{{ jurisdictionKey(grid.jurisdiction) | translate }}</td>
              <td>{{ grid.cheese_type ? (cheeseKey(grid.cheese_type) | translate) : '' }}</td>
              <td>{{ grid.base_price_per_kg }}</td>
              <td>{{ grid.cheese_milk_supplement_per_kg }}</td>
              <td>{{ grid.dop_premium_per_kg }}</td>
              <td>{{ grid.valid_from }}{{ grid.valid_to ? ' → ' + grid.valid_to : '' }}</td>
              <td>{{ grid.tiers.length }}</td>
              <td>
                <nz-tag [nzColor]="grid.is_active ? 'green' : 'default'">{{
                  (grid.is_active ? 'DAIRY.ACTION.ACTIVE' : 'DAIRY.ACTION.INACTIVE') | translate
                }}</nz-tag>
              </td>
              <td>
                @if (canWrite()) {
                  <button nz-button nzType="link" (click)="edit(grid)">
                    {{ 'DAIRY.ACTION.EDIT' | translate }}
                  </button>
                  <button
                    nz-button
                    nzType="link"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'DAIRY.PRICING.CONFIRM_DELETE' | translate"
                    (nzOnConfirm)="remove(grid.id)"
                  >
                    {{ 'DAIRY.ACTION.DELETE' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
    <ng-template #extra>
      @if (canWrite()) {
        <button nz-button nzType="primary" nzSize="small" (click)="create()">
          {{ 'DAIRY.PRICING.NEW' | translate }}
        </button>
      }
    </ng-template>

    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'DAIRY.PRICING.EDITOR' | translate"
      [nzOkText]="'DAIRY.ACTION.SAVE' | translate"
      [nzCancelText]="'DAIRY.ACTION.CANCEL' | translate"
      [nzOkDisabled]="!valid()"
      [nzOkLoading]="store.saving()"
      nzWidth="860px"
      (nzOnCancel)="open.set(false)"
      (nzOnOk)="save()"
    >
      <ng-container *nzModalContent>
        <div class="form">
          <label class="field" for="dairy-grid-name">
            <span>{{ 'DAIRY.FIELD.NAME' | translate }}</span>
            <input
              nz-input
              id="dairy-grid-name"
              [ngModel]="form().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="dairy-grid-jur">
            <span>{{ 'DAIRY.FIELD.JURISDICTION' | translate }}</span>
            <nz-select
              nzId="dairy-grid-jur"
              [ngModel]="form().jurisdiction"
              (ngModelChange)="patch({ jurisdiction: $event })"
            >
              @for (jurisdiction of jurisdictions; track jurisdiction) {
                <nz-option
                  [nzValue]="jurisdiction"
                  [nzLabel]="jurisdictionKey(jurisdiction) | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-grid-cheese">
            <span>{{ 'DAIRY.FIELD.CHEESE_TYPE' | translate }}</span>
            <nz-select
              nzId="dairy-grid-cheese"
              nzAllowClear
              [nzPlaceHolder]="'DAIRY.ACTION.ALL' | translate"
              [ngModel]="form().cheeseType"
              (ngModelChange)="patch({ cheeseType: $event ?? null })"
            >
              @for (type of cheeseTypes; track type) {
                <nz-option [nzValue]="type" [nzLabel]="cheeseKey(type) | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-grid-base">
            <span>{{ 'DAIRY.FIELD.BASE_PRICE' | translate }}</span>
            <nz-input-number
              nzId="dairy-grid-base"
              [nzMin]="0"
              [nzStep]="0.01"
              [ngModel]="form().base"
              (ngModelChange)="patch({ base: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="dairy-grid-supp">
            <span>{{ 'DAIRY.FIELD.CHEESE_MILK_SUPPLEMENT' | translate }}</span>
            <nz-input-number
              nzId="dairy-grid-supp"
              [nzMin]="0"
              [nzStep]="0.01"
              [ngModel]="form().supplement"
              (ngModelChange)="patch({ supplement: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="dairy-grid-prem">
            <span>{{ 'DAIRY.FIELD.DOP_PREMIUM' | translate }}</span>
            <nz-input-number
              nzId="dairy-grid-prem"
              [nzMin]="0"
              [nzStep]="0.01"
              [ngModel]="form().premium"
              (ngModelChange)="patch({ premium: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="dairy-grid-from">
            <span>{{ 'DAIRY.FIELD.VALID_FROM' | translate }}</span>
            <input
              nz-input
              id="dairy-grid-from"
              type="date"
              [ngModel]="form().validFrom"
              (ngModelChange)="patch({ validFrom: $event })"
            />
          </label>
          <label class="field" for="dairy-grid-to">
            <span>{{ 'DAIRY.FIELD.VALID_TO' | translate }}</span>
            <input
              nz-input
              id="dairy-grid-to"
              type="date"
              [ngModel]="form().validTo"
              (ngModelChange)="patch({ validTo: $event })"
            />
          </label>
          <label
            for="dairy-cb-2"
            nzId="dairy-cb-2"
            nz-checkbox
            [ngModel]="form().active"
            (ngModelChange)="patch({ active: $event })"
            >{{ 'DAIRY.ACTION.ACTIVE' | translate }}</label
          >
        </div>

        <h4>{{ 'DAIRY.PRICING.TIERS' | translate }}</h4>
        <p class="hint">{{ 'DAIRY.PRICING.TIERS_HINT' | translate }}</p>
        <nz-table #tierTable nzSize="small" [nzData]="form().tiers" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'DAIRY.FIELD.COMPONENT' | translate }}</th>
              <th>{{ 'DAIRY.FIELD.FROM_VALUE' | translate }}</th>
              <th>{{ 'DAIRY.FIELD.TO_VALUE' | translate }}</th>
              <th>{{ 'DAIRY.FIELD.ADJUSTMENT_PER_KG' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (tier of tierTable.data; track $index; let index = $index) {
              <tr>
                <td>
                  <nz-select
                    [ngModel]="tier.component"
                    (ngModelChange)="setTier(index, { component: $event })"
                    class="component"
                  >
                    @for (component of components; track component) {
                      <nz-option
                        [nzValue]="component"
                        [nzLabel]="componentKey(component) | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </td>
                <td>
                  <nz-input-number
                    [ngModel]="tierNumber(tier.from_value)"
                    [nzStep]="0.1"
                    (ngModelChange)="setTier(index, { from_value: $event ?? 0 })"
                  ></nz-input-number>
                </td>
                <td>
                  <nz-input-number
                    [ngModel]="tierNumber(tier.to_value)"
                    [nzStep]="0.1"
                    (ngModelChange)="setTier(index, { to_value: $event })"
                  ></nz-input-number>
                </td>
                <td>
                  <nz-input-number
                    [ngModel]="tierNumber(tier.adjustment_per_kg)"
                    [nzStep]="0.001"
                    (ngModelChange)="setTier(index, { adjustment_per_kg: $event ?? 0 })"
                  ></nz-input-number>
                </td>
                <td>
                  <button nz-button nzType="link" nzDanger (click)="removeTier(index)">
                    {{ 'DAIRY.ACTION.REMOVE' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <button nz-button class="add" (click)="addTier()">
          {{ 'DAIRY.PRICING.ADD_TIER' | translate }}
        </button>
        @if (overlap()) {
          <nz-alert
            nzType="warning"
            nzShowIcon
            [nzMessage]="'DAIRY.PRICING.OVERLAP' | translate"
          ></nz-alert>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-bottom: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .component {
      min-width: 170px;
    }

    .hint {
      font-size: 12px;
      color: var(--ant-text-color-secondary, #595959);
    }

    .add {
      margin: 8px 0;
    }
  `,
})
export class PricingPanelComponent {
  readonly canWrite = input.required<boolean>();

  readonly store = inject(CollectionStore);
  readonly lookups = inject(DairyLookupsStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly jurisdictions = DAIRY_JURISDICTIONS;
  protected readonly cheeseTypes = DAIRY_CHEESE_TYPES;
  protected readonly components = DAIRY_PRICING_COMPONENTS;
  protected readonly open = signal(false);
  protected readonly form = signal<GridForm>(emptyGrid());

  protected readonly overlap = computed(() => tiersOverlap(this.form().tiers));
  protected readonly valid = computed(() => {
    const form = this.form();
    return (
      form.name.trim() !== '' && form.base !== null && form.validFrom !== '' && !this.overlap()
    );
  });

  protected jurisdictionKey(value: string): string {
    return enumKey('jurisdiction', value);
  }

  protected cheeseKey(value: string): string {
    return enumKey('cheese_type', value);
  }

  protected componentKey(value: string): string {
    return enumKey('pricing_component_type', value);
  }

  protected tierNumber(value: string | number | null): number | null {
    return toNumber(value);
  }

  protected create(): void {
    this.form.set(emptyGrid());
    this.open.set(true);
  }

  protected edit(grid: DairyPricingGrid): void {
    this.form.set({
      id: grid.id,
      name: grid.name,
      jurisdiction: grid.jurisdiction,
      cheeseType: grid.cheese_type,
      base: toNumber(grid.base_price_per_kg),
      supplement: toNumber(grid.cheese_milk_supplement_per_kg),
      premium: toNumber(grid.dop_premium_per_kg),
      validFrom: grid.valid_from,
      validTo: grid.valid_to ?? '',
      active: grid.is_active,
      tiers: grid.tiers.length > 0 ? grid.tiers.map((tier) => ({ ...tier })) : [emptyTier()],
    });
    this.open.set(true);
  }

  protected patch(change: Partial<GridForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected setTier(index: number, change: Partial<DairyPricingTier>): void {
    this.form.update((form) => ({
      ...form,
      tiers: form.tiers.map((tier, position) =>
        position === index ? { ...tier, ...change } : tier,
      ),
    }));
  }

  protected addTier(): void {
    this.form.update((form) => ({ ...form, tiers: [...form.tiers, emptyTier()] }));
  }

  protected removeTier(index: number): void {
    this.form.update((form) => ({
      ...form,
      tiers: form.tiers.filter((_, position) => position !== index),
    }));
  }

  protected async save(): Promise<void> {
    const form = this.form();
    const outcome = await this.store.saveGrid(form.id, {
      name: form.name.trim(),
      jurisdiction: form.jurisdiction,
      cheese_type: form.cheeseType,
      base_price_per_kg: String(form.base ?? 0),
      cheese_milk_supplement_per_kg: String(form.supplement ?? 0),
      dop_premium_per_kg: String(form.premium ?? 0),
      valid_from: form.validFrom,
      valid_to: blankToNull(form.validTo),
      is_active: form.active,
      tiers: form.tiers,
    });
    if (this.feedback.report(outcome, 'DAIRY.MSG.SAVED')) {
      this.open.set(false);
      await this.lookups.load(true);
    }
  }

  protected async remove(id: string): Promise<void> {
    this.feedback.report(await this.store.removeGrid(id), 'DAIRY.MSG.DELETED');
    await this.lookups.load(true);
  }
}
