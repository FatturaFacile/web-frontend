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
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzFormatEmitEvent, NzTreeModule } from 'ng-zorro-antd/tree';
import {
  PermissionsService,
  RC_CENTER_TYPES,
  RC_PRICING_RULES,
  RcCenter,
  RcCenterPayload,
  RcCenterType,
  RcPricingRule,
  RcPnlOverviewRow,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CentersStore } from './centers.store';
import {
  amountOf,
  blankToNull,
  centerTypeColor,
  descendantIds,
  flattenTree,
  RESPONSIBILITY_CENTERS_MODULE,
  resultColor,
  toNumber,
  toTreeNodes,
} from './responsibility-centers.util';

interface CenterForm {
  code: string;
  name: string;
  description: string;
  center_type: RcCenterType;
  parent_id: string | null;
  company_id: string | null;
  analytical_cost_center_id: string | null;
  manager_name: string;
  currency: string;
  invested_capital: number;
  internal_transfer_pricing_rule: RcPricingRule;
  internal_markup_pct: number;
  is_active: boolean;
  valid_from: string;
  valid_to: string;
}

const EMPTY_FORM: CenterForm = {
  code: '',
  name: '',
  description: '',
  center_type: 'COST',
  parent_id: null,
  company_id: null,
  analytical_cost_center_id: null,
  manager_name: '',
  currency: 'CHF',
  invested_capital: 0,
  internal_transfer_pricing_rule: 'STANDARD_COST',
  internal_markup_pct: 0,
  is_active: true,
  valid_from: '',
  valid_to: '',
};

/**
 * Responsibility center hierarchy (Mod 226): tree and table of the cost, revenue, profit and investment centers with the manager, currency and internal
 * transfer pricing rule, the P&L scorecard of the selected center (external revenue, internal transfers, direct and indirect costs, EBIT, ROCE, ROI) rolled up
 * over its children, and a drawer to create and change centers.
 */
@Component({
  selector: 'app-rc-centers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    NzTreeModule,
  ],
  providers: [CentersStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.RC_CENTERS' | translate"></app-page-header>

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
      <label class="inline">
        <span>{{ 'rc.period.from' | translate }}</span>
        <input
          nz-input
          type="date"
          [ngModel]="store.period().from"
          (ngModelChange)="changePeriod({ from: $event })"
        />
      </label>
      <label class="inline">
        <span>{{ 'rc.period.to' | translate }}</span>
        <input
          nz-input
          type="date"
          [ngModel]="store.period().to"
          (ngModelChange)="changePeriod({ to: $event })"
        />
      </label>
      @if (canWrite()) {
        <button nz-button nzType="primary" (click)="openNew(null)">
          {{ 'rc.action.newCenter' | translate }}
        </button>
      }
    </div>

    <div class="layout">
      <nz-card class="tree" [nzTitle]="'rc.hierarchy.title' | translate">
        <nz-spin [nzSpinning]="store.loading()">
          @if (store.tree().length === 0 && !store.loading()) {
            <nz-empty [nzNotFoundContent]="'rc.hierarchy.empty' | translate"></nz-empty>
          } @else {
            <nz-tree
              nzShowLine
              [nzData]="treeNodes()"
              [nzSelectedKeys]="selectedKeys()"
              (nzClick)="onTreeClick($event)"
            ></nz-tree>
          }
        </nz-spin>
      </nz-card>

      <div class="detail">
        @if (store.selectedId() === null) {
          <nz-empty [nzNotFoundContent]="'rc.hierarchy.select' | translate"></nz-empty>
        } @else {
          <nz-spin [nzSpinning]="store.loadingPnl()">
            @if (store.pnl(); as pnl) {
              <nz-card [nzTitle]="pnl.center.code + ' · ' + pnl.center.name" [nzExtra]="actions">
                <div class="stats">
                  <nz-statistic
                    [nzTitle]="'rc.scorecard.externalRevenue' | translate"
                    [nzValue]="pnl.scorecard.external_revenue"
                    [nzSuffix]="pnl.center.currency ?? ''"
                  ></nz-statistic>
                  <nz-statistic
                    [nzTitle]="'rc.scorecard.internalIn' | translate"
                    [nzValue]="pnl.scorecard.internal_transfers_in"
                  ></nz-statistic>
                  <nz-statistic
                    [nzTitle]="'rc.scorecard.direct' | translate"
                    [nzValue]="pnl.scorecard.direct_costs"
                  ></nz-statistic>
                  <nz-statistic
                    [nzTitle]="'rc.scorecard.indirect' | translate"
                    [nzValue]="pnl.scorecard.indirect_costs"
                  ></nz-statistic>
                  <nz-statistic
                    [nzTitle]="'rc.scorecard.internalOut' | translate"
                    [nzValue]="pnl.scorecard.internal_transfers_out"
                  ></nz-statistic>
                  <nz-statistic
                    [nzTitle]="'rc.scorecard.contribution' | translate"
                    [nzValue]="pnl.scorecard.contribution_margin"
                    [nzValueStyle]="{ color: color(pnl.scorecard.contribution_margin) }"
                  ></nz-statistic>
                  <nz-statistic
                    [nzTitle]="'rc.scorecard.ebit' | translate"
                    [nzValue]="pnl.scorecard.ebit"
                    [nzValueStyle]="{ color: color(pnl.scorecard.ebit) }"
                  ></nz-statistic>
                  <nz-statistic
                    [nzTitle]="'rc.scorecard.capital' | translate"
                    [nzValue]="pnl.scorecard.capital_employed"
                  ></nz-statistic>
                  <nz-statistic
                    [nzTitle]="'rc.scorecard.roce' | translate"
                    [nzValue]="pnl.scorecard.roce_pct ?? '—'"
                    [nzSuffix]="pnl.scorecard.roce_pct === null ? '' : '%'"
                  ></nz-statistic>
                  <nz-statistic
                    [nzTitle]="'rc.scorecard.roi' | translate"
                    [nzValue]="pnl.scorecard.roi_pct ?? '—'"
                    [nzSuffix]="pnl.scorecard.roi_pct === null ? '' : '%'"
                  ></nz-statistic>
                </div>
                <p class="hint">{{ 'rc.scorecard.hint' | translate }}</p>
                @if (pnl.children.length > 0) {
                  <h4>{{ 'rc.scorecard.children' | translate }}</h4>
                  <nz-table nzSize="small" [nzData]="pnl.children" [nzShowPagination]="false">
                    <thead>
                      <tr>
                        <th scope="col">{{ 'rc.field.code' | translate }}</th>
                        <th scope="col">{{ 'rc.field.name' | translate }}</th>
                        <th scope="col">{{ 'rc.scorecard.externalRevenue' | translate }}</th>
                        <th scope="col">{{ 'rc.scorecard.ebit' | translate }}</th>
                        <th scope="col">{{ 'rc.scorecard.roce' | translate }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (child of pnl.children; track child.center.id) {
                        <tr class="clickable" (click)="store.select(child.center.id)">
                          <td>{{ child.center.code }}</td>
                          <td>{{ child.center.name }}</td>
                          <td>{{ child.scorecard.external_revenue }}</td>
                          <td [style.color]="color(child.scorecard.ebit)">
                            {{ child.scorecard.ebit }}
                          </td>
                          <td>
                            {{
                              child.scorecard.roce_pct === null
                                ? '—'
                                : child.scorecard.roce_pct + ' %'
                            }}
                          </td>
                        </tr>
                      }
                    </tbody>
                  </nz-table>
                }
              </nz-card>
              <ng-template #actions>
                @if (canWrite() && selected(); as center) {
                  <button nz-button nzSize="small" (click)="openEdit(center)">
                    {{ 'rc.action.edit' | translate }}
                  </button>
                  <button nz-button nzSize="small" (click)="openNew(center.id)">
                    {{ 'rc.action.newChild' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    nz-popconfirm
                    [nzPopconfirmTitle]="'rc.confirm.delete' | translate"
                    (nzOnConfirm)="remove(center)"
                  >
                    {{ 'rc.action.delete' | translate }}
                  </button>
                }
              </ng-template>
            }
          </nz-spin>
        }
      </div>
    </div>

    <nz-card [nzTitle]="'rc.overview.title' | translate">
      <nz-table nzSize="small" [nzData]="store.overview()" [nzPageSize]="15">
        <thead>
          <tr>
            <th scope="col">{{ 'rc.field.code' | translate }}</th>
            <th scope="col">{{ 'rc.field.name' | translate }}</th>
            <th scope="col">{{ 'rc.field.type' | translate }}</th>
            <th scope="col">{{ 'rc.field.manager' | translate }}</th>
            <th scope="col">{{ 'rc.field.currency' | translate }}</th>
            <th scope="col">{{ 'rc.field.pricingRule' | translate }}</th>
            <th scope="col">{{ 'rc.scorecard.ebit' | translate }}</th>
            <th scope="col">{{ 'rc.scorecard.roce' | translate }}</th>
            <th scope="col">{{ 'rc.scorecard.roi' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of store.overview(); track row.center.id) {
            <tr class="clickable" (click)="store.select(row.center.id)">
              <td>{{ row.center.code }}</td>
              <td>{{ row.center.name }}</td>
              <td>
                <nz-tag [nzColor]="typeColor(row.center.center_type)">{{
                  'rc.enum.CenterType.' + row.center.center_type | translate
                }}</nz-tag>
              </td>
              <td>{{ managerOf(row) }}</td>
              <td>{{ row.center.currency }}</td>
              <td>{{ ruleOf(row) }}</td>
              <td [style.color]="color(row.scorecard.ebit)">{{ row.scorecard.ebit }}</td>
              <td>{{ row.scorecard.roce_pct === null ? '—' : row.scorecard.roce_pct + ' %' }}</td>
              <td>{{ row.scorecard.roi_pct === null ? '—' : row.scorecard.roi_pct + ' %' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="560"
      [nzTitle]="(editingId() === null ? 'rc.action.newCenter' : 'rc.action.edit') | translate"
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form class="form" (ngSubmit)="save()">
          <label class="field" for="c-code">
            <span>{{ 'rc.field.code' | translate }}</span>
            <input
              id="c-code"
              nz-input
              name="code"
              [ngModel]="form().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </label>
          <label class="field" for="c-name">
            <span>{{ 'rc.field.name' | translate }}</span>
            <input
              id="c-name"
              nz-input
              name="name"
              [ngModel]="form().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="c-description">
            <span>{{ 'rc.field.description' | translate }}</span>
            <textarea
              id="c-description"
              nz-input
              rows="2"
              name="description"
              [ngModel]="form().description"
              (ngModelChange)="patch({ description: $event })"
            ></textarea>
          </label>
          <label class="field" for="c-type">
            <span>{{ 'rc.field.type' | translate }}</span>
            <nz-select
              nzId="c-type"
              name="type"
              [ngModel]="form().center_type"
              (ngModelChange)="patch({ center_type: $event })"
            >
              @for (type of types; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'rc.enum.CenterType.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="c-parent">
            <span>{{ 'rc.field.parent' | translate }}</span>
            <nz-select
              nzId="c-parent"
              nzAllowClear
              name="parent"
              [nzPlaceHolder]="'rc.field.noParent' | translate"
              [ngModel]="form().parent_id"
              (ngModelChange)="patch({ parent_id: $event ?? null })"
            >
              @for (option of parentOptions(); track option.id) {
                <nz-option
                  [nzValue]="option.id"
                  [nzLabel]="option.code + ' · ' + option.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="c-company">
            <span>{{ 'rc.field.company' | translate }}</span>
            <nz-select
              nzId="c-company"
              nzAllowClear
              name="company"
              [ngModel]="form().company_id"
              (ngModelChange)="patch({ company_id: $event ?? null })"
            >
              @for (company of store.dictionary()?.companies ?? []; track company.id) {
                <nz-option [nzValue]="company.id" [nzLabel]="company.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="c-cost-center">
            <span>{{ 'rc.field.costCenter' | translate }}</span>
            <nz-select
              nzId="c-cost-center"
              nzAllowClear
              name="costCenter"
              [ngModel]="form().analytical_cost_center_id"
              (ngModelChange)="patch({ analytical_cost_center_id: $event ?? null })"
            >
              @for (costCenter of store.dictionary()?.cost_centers ?? []; track costCenter.id) {
                <nz-option
                  [nzValue]="costCenter.id"
                  [nzLabel]="costCenter.code + ' · ' + costCenter.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="c-manager">
            <span>{{ 'rc.field.manager' | translate }}</span>
            <input
              id="c-manager"
              nz-input
              name="manager"
              [ngModel]="form().manager_name"
              (ngModelChange)="patch({ manager_name: $event })"
            />
          </label>
          <label class="field" for="c-currency">
            <span>{{ 'rc.field.currency' | translate }}</span>
            <nz-select
              nzId="c-currency"
              name="currency"
              [ngModel]="form().currency"
              (ngModelChange)="patch({ currency: $event })"
            >
              @for (currency of store.dictionary()?.currencies ?? ['CHF', 'EUR']; track currency) {
                <nz-option [nzValue]="currency" [nzLabel]="currency"></nz-option>
              }
            </nz-select>
          </label>
          @if (form().center_type === 'INVESTMENT' || form().center_type === 'PROFIT') {
            <label class="field" for="c-capital">
              <span>{{ 'rc.field.investedCapital' | translate }}</span>
              <input
                id="c-capital"
                nz-input
                type="number"
                min="0"
                step="0.01"
                name="capital"
                [ngModel]="form().invested_capital"
                (ngModelChange)="patch({ invested_capital: toNum($event) })"
              />
            </label>
          }
          <label class="field" for="c-rule">
            <span>{{ 'rc.field.pricingRule' | translate }}</span>
            <nz-select
              nzId="c-rule"
              name="rule"
              [ngModel]="form().internal_transfer_pricing_rule"
              (ngModelChange)="patch({ internal_transfer_pricing_rule: $event })"
            >
              @for (rule of rules; track rule) {
                <nz-option
                  [nzValue]="rule"
                  [nzLabel]="'rc.enum.PricingRule.' + rule | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (form().internal_transfer_pricing_rule === 'COST_PLUS') {
            <label class="field" for="c-markup">
              <span>{{ 'rc.field.markupPct' | translate }}</span>
              <input
                id="c-markup"
                nz-input
                type="number"
                min="0"
                max="100"
                step="0.01"
                name="markup"
                [ngModel]="form().internal_markup_pct"
                (ngModelChange)="patch({ internal_markup_pct: toNum($event) })"
              />
            </label>
          }
          <label class="field" for="c-from">
            <span>{{ 'rc.field.validFrom' | translate }}</span>
            <input
              id="c-from"
              nz-input
              type="date"
              name="from"
              [ngModel]="form().valid_from"
              (ngModelChange)="patch({ valid_from: $event })"
            />
          </label>
          <label class="field" for="c-to">
            <span>{{ 'rc.field.validTo' | translate }}</span>
            <input
              id="c-to"
              nz-input
              type="date"
              name="to"
              [ngModel]="form().valid_to"
              (ngModelChange)="patch({ valid_to: $event })"
            />
          </label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            nz-checkbox
            name="active"
            [ngModel]="form().is_active"
            (ngModelChange)="patch({ is_active: $event })"
          >
            {{ 'rc.field.active' | translate }}
          </label>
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
              {{ 'rc.action.save' | translate }}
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
      align-items: flex-end;
      margin-bottom: 16px;
    }
    .inline {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .layout {
      display: grid;
      grid-template-columns: minmax(240px, 1fr) 3fr;
      gap: 16px;
      margin-bottom: 16px;
    }
    .stats {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
      gap: 16px;
    }
    .hint {
      margin-top: 12px;
      color: #8c8c8c;
      font-size: 12px;
    }
    .clickable {
      cursor: pointer;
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
export class CentersComponent implements OnInit {
  protected readonly store = inject(CentersStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly permissions = inject(PermissionsService);

  protected readonly types = RC_CENTER_TYPES;
  protected readonly rules = RC_PRICING_RULES;
  protected readonly typeColor = centerTypeColor;
  protected readonly color = resultColor;
  protected readonly toNum = toNumber;

  protected readonly drawerOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly form = signal<CenterForm>({ ...EMPTY_FORM });

  protected readonly canWrite = computed(() =>
    this.permissions.canWrite(RESPONSIBILITY_CENTERS_MODULE),
  );
  protected readonly treeNodes = computed(() => toTreeNodes(this.store.tree()));
  protected readonly flat = computed(() => flattenTree(this.store.tree()));
  protected readonly selectedKeys = computed(() => {
    const id = this.store.selectedId();
    return id === null ? [] : [id];
  });
  protected readonly selected = computed(
    () => this.flat().find((center) => center.id === this.store.selectedId()) ?? null,
  );
  protected readonly parentOptions = computed(() => {
    const editing = this.editingId();
    const excluded =
      editing === null ? new Set<string>() : descendantIds(this.store.tree(), editing);
    return this.flat().filter((center) => !excluded.has(center.id));
  });
  protected readonly formValid = computed(() => {
    const form = this.form();
    return form.code.trim() !== '' && form.name.trim() !== '';
  });

  ngOnInit(): void {
    void this.store.init();
  }

  protected changePeriod(change: Partial<{ from: string; to: string }>): void {
    const next = { ...this.store.period(), ...change };
    if (next.from !== '' && next.to !== '' && next.from <= next.to) {
      void this.store.setPeriod(next);
    }
  }

  protected onTreeClick(event: NzFormatEmitEvent): void {
    const key = event.node?.key;
    if (key) {
      void this.store.select(key);
    }
  }

  protected managerOf(row: RcPnlOverviewRow): string {
    return this.flat().find((center) => center.id === row.center.id)?.manager_name ?? '—';
  }

  protected ruleOf(row: RcPnlOverviewRow): string {
    const center = this.flat().find((candidate) => candidate.id === row.center.id);
    return center
      ? this.translate.instant(`rc.enum.PricingRule.${center.internal_transfer_pricing_rule}`)
      : '—';
  }

  protected patch(change: Partial<CenterForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected openNew(parentId: string | null): void {
    this.editingId.set(null);
    const parent = this.flat().find((center) => center.id === parentId);
    this.form.set({
      ...EMPTY_FORM,
      parent_id: parentId,
      currency: parent?.currency ?? EMPTY_FORM.currency,
      company_id: parent?.company_id ?? null,
    });
    this.drawerOpen.set(true);
  }

  protected openEdit(center: RcCenter): void {
    this.editingId.set(center.id);
    this.form.set({
      code: center.code,
      name: center.name,
      description: center.description ?? '',
      center_type: center.center_type,
      parent_id: center.parent_id,
      company_id: center.company_id,
      analytical_cost_center_id: center.analytical_cost_center_id,
      manager_name: center.manager_name ?? '',
      currency: center.currency,
      invested_capital: toNumber(center.invested_capital),
      internal_transfer_pricing_rule: center.internal_transfer_pricing_rule,
      internal_markup_pct: toNumber(center.internal_markup_pct),
      is_active: center.is_active,
      valid_from: center.valid_from ?? '',
      valid_to: center.valid_to ?? '',
    });
    this.drawerOpen.set(true);
  }

  protected async save(): Promise<void> {
    if (!this.formValid()) {
      return;
    }
    const form = this.form();
    const payload: RcCenterPayload = {
      parent_id: form.parent_id,
      company_id: form.company_id,
      analytical_cost_center_id: form.analytical_cost_center_id,
      code: form.code.trim(),
      name: form.name.trim(),
      description: blankToNull(form.description),
      center_type: form.center_type,
      manager_user_id: null,
      manager_name: blankToNull(form.manager_name),
      currency: form.currency,
      invested_capital: amountOf(form.invested_capital).toFixed(2),
      internal_transfer_pricing_rule: form.internal_transfer_pricing_rule,
      internal_markup_pct:
        form.internal_transfer_pricing_rule === 'COST_PLUS'
          ? amountOf(form.internal_markup_pct).toFixed(4)
          : '0',
      is_active: form.is_active,
      valid_from: blankToNull(form.valid_from),
      valid_to: blankToNull(form.valid_to),
    };
    const outcome = await this.store.save(this.editingId(), payload);
    if (outcome.ok) {
      this.message.success(this.translate.instant('rc.message.saved'));
      this.drawerOpen.set(false);
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'rc.error.generic'));
    }
  }

  protected async remove(center: RcCenter): Promise<void> {
    const outcome = await this.store.remove(center.id);
    if (outcome.ok) {
      this.message.success(this.translate.instant('rc.message.deleted'));
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'rc.error.generic'));
    }
  }
}
