import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { GoodsReceivingApiService } from '@data-access/goods-receiving/goods-receiving-api.service';
import {
  EffectiveTolerance,
  GR_ENFORCEMENT_MODES,
  GR_QC_SCOPES,
  GR_TOLERANCE_SCOPES,
  GrEnforcementMode,
  GrQcScope,
  GrToleranceScope,
  QcRule,
  ToleranceSetting,
} from '@domain/goods-receiving/goods-receiving.models';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { map, Observable } from 'rxjs';
import { modeKey, scopeKey } from './goods-receiving.labels';
import { GrProblem, problemOf } from './goods-receiving.problem';
import { GrProblemAlertComponent } from './gr-problem-alert.component';

interface TargetOption {
  value: string;
  label: string;
}

/** Scopes whose target is picked from a lookup; the tenant default has none, an item category is typed as its id. */
type LookupScope = 'supplier' | 'item' | 'purchase_order_line';

/** Tolerance settings (tenant default, supplier, item and order line overrides) and the incoming quality control rules. */
@Component({
  selector: 'app-gr-settings-page',
  imports: [
    GrProblemAlertComponent,
    NzButtonModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'GR.SETTINGS.TITLE' | translate" [subtitle]="'GR.SETTINGS.SUBTITLE' | translate" />
    <p><a nz-button routerLink="/procurement/goods-receiving">{{ 'GR.ACTION.BACK' | translate }}</a></p>

    <app-gr-problem-alert [problem]="problem()" />

    <nz-tabs>
      <nz-tab [nzTitle]="'GR.SETTINGS.TOLERANCE_TAB' | translate">
        @if (effectiveDefault(); as base) {
          <p data-testid="effective-default">
            {{ 'GR.SETTINGS.EFFECTIVE_DEFAULT' | translate }}:
            {{ 'GR.SETTINGS.OVER' | translate }} {{ base.over_delivery_tolerance_pct }}% /
            {{ 'GR.SETTINGS.UNDER' | translate }} {{ base.under_delivery_tolerance_pct }}% -
            {{ modeKey(base.enforcement_mode) | translate }}
          </p>
        }
        <nz-table #tolTable nzSize="small" [nzData]="toleranceSettings()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'GR.SETTINGS.SCOPE' | translate }}</th>
              <th>{{ 'GR.SETTINGS.TARGET' | translate }}</th>
              <th class="num">{{ 'GR.SETTINGS.OVER' | translate }}</th>
              <th class="num">{{ 'GR.SETTINGS.UNDER' | translate }}</th>
              <th>{{ 'GR.SETTINGS.MODE' | translate }}</th>
              <th><span class="sr-only">{{ 'GR.COL.ACTIONS' | translate }}</span></th>
            </tr>
          </thead>
          <tbody>
            @for (setting of tolTable.data; track setting.id) {
              <tr data-testid="tolerance-row">
                <td>{{ scopeKey(setting.scope_type) | translate }}</td>
                <td>{{ targetLabel(setting.scope_id, setting.scope_label) }}</td>
                <td class="num">{{ setting.over_delivery_tolerance_pct }}%</td>
                <td class="num">{{ setting.under_delivery_tolerance_pct }}%</td>
                <td>{{ modeKey(setting.enforcement_mode) | translate }}</td>
                <td class="actions">
                  <button nz-button nzSize="small" type="button" (click)="editTolerance(setting)">{{ 'GR.ACTION.EDIT' | translate }}</button>
                  @if (setting.scope_type !== 'tenant') {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'GR.CONFIRM.DELETE_SETTING' | translate"
                      (nzOnConfirm)="deleteTolerance(setting)"
                    >
                      {{ 'GR.ACTION.DELETE' | translate }}
                    </button>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="6" class="empty">{{ 'GR.SETTINGS.NO_SETTINGS' | translate }}</td></tr>
            }
          </tbody>
        </nz-table>

        <form class="inline-form" [formGroup]="toleranceForm" (ngSubmit)="saveTolerance()" data-testid="tolerance-form">
          <div>
            <label for="gr-s-scope">{{ 'GR.SETTINGS.SCOPE' | translate }}</label>
            <nz-select nzId="gr-s-scope" formControlName="scopeType">
              @for (scope of toleranceScopes; track scope) {
                <nz-option [nzValue]="scope" [nzLabel]="scopeKey(scope) | translate" />
              }
            </nz-select>
          </div>
          @if (toleranceValue().scopeType !== 'tenant') {
            <div>
              <label for="gr-s-target">{{ 'GR.SETTINGS.TARGET' | translate }}</label>
              <nz-select
                nzId="gr-s-target"
                formControlName="scopeId"
                nzShowSearch
                nzServerSearch
                [nzPlaceHolder]="'GR.SETTINGS.TARGET_PLACEHOLDER' | translate"
                (nzOnSearch)="searchTarget(toleranceValue().scopeType, $event)"
              >
                @for (option of targetOptions(); track option.value) {
                  <nz-option [nzValue]="option.value" [nzLabel]="option.label" />
                }
              </nz-select>
            </div>
          }
          <div>
            <label for="gr-s-over">{{ 'GR.SETTINGS.OVER' | translate }} (%)</label>
            <nz-input-number nzId="gr-s-over" formControlName="over" [nzMin]="0" [nzMax]="100" [nzStep]="0.5" />
          </div>
          <div>
            <label for="gr-s-under">{{ 'GR.SETTINGS.UNDER' | translate }} (%)</label>
            <nz-input-number nzId="gr-s-under" formControlName="under" [nzMin]="0" [nzMax]="100" [nzStep]="0.5" />
          </div>
          <div>
            <label for="gr-s-mode">{{ 'GR.SETTINGS.MODE' | translate }}</label>
            <nz-select nzId="gr-s-mode" formControlName="mode">
              @for (mode of modes; track mode) {
                <nz-option [nzValue]="mode" [nzLabel]="modeKey(mode) | translate" />
              }
            </nz-select>
          </div>
          <button nz-button nzType="primary" type="submit" [disabled]="!toleranceValid()" data-testid="save-tolerance">
            {{ 'GR.ACTION.SAVE' | translate }}
          </button>
        </form>
      </nz-tab>

      <nz-tab [nzTitle]="'GR.SETTINGS.QC_TAB' | translate">
        <nz-table #qcTable nzSize="small" [nzData]="qcRules()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'GR.SETTINGS.SCOPE' | translate }}</th>
              <th>{{ 'GR.SETTINGS.TARGET' | translate }}</th>
              <th>{{ 'GR.SETTINGS.QC_REQUIRED' | translate }}</th>
              <th>{{ 'GR.FIELD.NOTES' | translate }}</th>
              <th><span class="sr-only">{{ 'GR.COL.ACTIONS' | translate }}</span></th>
            </tr>
          </thead>
          <tbody>
            @for (rule of qcTable.data; track rule.id) {
              <tr data-testid="qc-row">
                <td>{{ scopeKey(rule.scope_type) | translate }}</td>
                <td>{{ targetLabel(rule.scope_id, rule.scope_label) }}</td>
                <td>
                  <nz-tag [nzColor]="rule.is_required ? 'purple' : 'default'">
                    {{ (rule.is_required ? 'GR.SETTINGS.QC_YES' : 'GR.SETTINGS.QC_NO') | translate }}
                  </nz-tag>
                </td>
                <td>{{ rule.notes }}</td>
                <td class="actions">
                  <button nz-button nzSize="small" type="button" (click)="editQcRule(rule)">{{ 'GR.ACTION.EDIT' | translate }}</button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'GR.CONFIRM.DELETE_SETTING' | translate"
                    (nzOnConfirm)="deleteQcRule(rule)"
                  >
                    {{ 'GR.ACTION.DELETE' | translate }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="5" class="empty">{{ 'GR.SETTINGS.NO_RULES' | translate }}</td></tr>
            }
          </tbody>
        </nz-table>

        <form class="inline-form" [formGroup]="qcForm" (ngSubmit)="saveQcRule()" data-testid="qc-form">
          <div>
            <label for="gr-q-scope">{{ 'GR.SETTINGS.SCOPE' | translate }}</label>
            <nz-select nzId="gr-q-scope" formControlName="scopeType">
              @for (scope of qcScopes; track scope) {
                <nz-option [nzValue]="scope" [nzLabel]="scopeKey(scope) | translate" />
              }
            </nz-select>
          </div>
          <div>
            <label for="gr-q-target">{{ 'GR.SETTINGS.TARGET' | translate }}</label>
            @if (qcValue().scopeType === 'item_category') {
              <input nz-input id="gr-q-target" formControlName="scopeId" [placeholder]="'GR.SETTINGS.CATEGORY_ID' | translate" />
            } @else {
              <nz-select
                nzId="gr-q-target"
                formControlName="scopeId"
                nzShowSearch
                nzServerSearch
                [nzPlaceHolder]="'GR.SETTINGS.TARGET_PLACEHOLDER' | translate"
                (nzOnSearch)="searchTarget(qcValue().scopeType, $event)"
              >
                @for (option of targetOptions(); track option.value) {
                  <nz-option [nzValue]="option.value" [nzLabel]="option.label" />
                }
              </nz-select>
            }
          </div>
          <div>
            <label for="gr-q-required">{{ 'GR.SETTINGS.QC_REQUIRED' | translate }}</label>
            <nz-switch nzId="gr-q-required" formControlName="isRequired" />
          </div>
          <div>
            <label for="gr-q-notes">{{ 'GR.FIELD.NOTES' | translate }}</label>
            <input nz-input id="gr-q-notes" formControlName="notes" />
          </div>
          <button nz-button nzType="primary" type="submit" [disabled]="!qcValid()" data-testid="save-qc">
            {{ 'GR.ACTION.SAVE' | translate }}
          </button>
        </form>
      </nz-tab>
    </nz-tabs>
  `,
  styles: `
    .inline-form {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-top: 16px;
    }
    .inline-form nz-select {
      min-width: 220px;
    }
    label {
      display: block;
      margin-bottom: 4px;
    }
    .num {
      text-align: end;
    }
    .actions {
      display: flex;
      gap: 4px;
    }
    .empty {
      text-align: center;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class GrSettingsPageComponent implements OnInit {
  private readonly api = inject(GoodsReceivingApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly toleranceScopes = GR_TOLERANCE_SCOPES;
  protected readonly qcScopes = GR_QC_SCOPES;
  protected readonly modes = GR_ENFORCEMENT_MODES;
  protected readonly scopeKey = scopeKey;
  protected readonly modeKey = modeKey;

  protected readonly toleranceSettings = signal<ToleranceSetting[]>([]);
  protected readonly effectiveDefault = signal<EffectiveTolerance | null>(null);
  protected readonly qcRules = signal<QcRule[]>([]);
  protected readonly targetOptions = signal<TargetOption[]>([]);
  protected readonly problem = signal<GrProblem | null>(null);
  /** Names of the targets seen so far (lookups and rows), so the tables show names instead of ids. */
  private readonly labels = signal<Record<string, string>>({});

  readonly toleranceForm = this.fb.group({
    scopeType: this.fb.control<GrToleranceScope>('tenant'),
    scopeId: this.fb.control<string | null>(null),
    over: this.fb.control<number>(0),
    under: this.fb.control<number>(0),
    mode: this.fb.control<GrEnforcementMode>('warn'),
  });

  readonly qcForm = this.fb.group({
    scopeType: this.fb.control<GrQcScope>('item'),
    scopeId: this.fb.control(''),
    isRequired: this.fb.control(true),
    notes: this.fb.control(''),
  });

  protected readonly toleranceValue = toSignal(this.toleranceForm.valueChanges.pipe(map(() => this.toleranceForm.getRawValue())), {
    initialValue: this.toleranceForm.getRawValue(),
  });
  protected readonly qcValue = toSignal(this.qcForm.valueChanges.pipe(map(() => this.qcForm.getRawValue())), {
    initialValue: this.qcForm.getRawValue(),
  });

  /** A tolerance needs its target (except the tenant default) and percentages between 0 and 100. */
  readonly toleranceValid = computed(() => {
    const value = this.toleranceValue();
    const inRange = (pct: number): boolean => pct >= 0 && pct <= 100;
    return (value.scopeType === 'tenant' || !!value.scopeId) && inRange(value.over) && inRange(value.under);
  });
  readonly qcValid = computed(() => this.qcValue().scopeId.trim() !== '');

  /** True while a row is loaded into a form, so the scope change does not clear its target. */
  private loadingRow = false;

  ngOnInit(): void {
    this.toleranceForm.controls.scopeType.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((scope) => {
      if (!this.loadingRow) {
        this.toleranceForm.controls.scopeId.setValue(null);
        this.targetOptions.set([]);
        this.searchTarget(scope, '');
      }
    });
    this.qcForm.controls.scopeType.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((scope) => {
      if (!this.loadingRow) {
        this.qcForm.controls.scopeId.setValue('');
        this.targetOptions.set([]);
        this.searchTarget(scope, '');
      }
    });
    this.loadAll();
    this.searchTarget('item', '');
  }

  private loadAll(): void {
    this.api
      .toleranceSettings()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.toleranceSettings.set(data.settings);
          this.effectiveDefault.set(data.effective_tenant_default);
          const tenant = data.settings.find((setting) => setting.scope_type === 'tenant');
          if (tenant) {
            this.editTolerance(tenant);
          }
        },
        error: (error: unknown) => this.problem.set(problemOf(error)),
      });
    this.api
      .qcRules()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rules) => this.qcRules.set(rules),
        error: (error: unknown) => this.problem.set(problemOf(error)),
      });
  }

  protected targetLabel(id: string | null, label?: string | null): string {
    if (!id) {
      return this.i18n.translate('GR.SETTINGS.WHOLE_TENANT');
    }
    return label ?? this.labels()[id] ?? id;
  }

  private remember(options: TargetOption[]): void {
    this.labels.update((labels) => ({ ...labels, ...Object.fromEntries(options.map((option) => [option.value, option.label])) }));
    this.targetOptions.set(options);
  }

  /** Fills the target list of the scope with the lookup of the typed text. */
  searchTarget(scope: GrToleranceScope | GrQcScope, text: string): void {
    const kind = scope as LookupScope | 'tenant' | 'item_category';
    if (kind === 'supplier') {
      this.api
        .suppliers(text)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((list) => this.remember(list.map((entry) => ({ value: entry.id, label: `${entry.code} ${entry.name}`.trim() }))));
    } else if (kind === 'item') {
      this.api
        .items(text)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((list) => this.remember(list.map((entry) => ({ value: entry.id, label: `${entry.sku} ${entry.name}`.trim() }))));
    } else if (kind === 'purchase_order_line') {
      this.api
        .poLookup({ q: text })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((orders) =>
          this.remember(
            orders.flatMap((order) =>
              order.lines.map((line) => ({
                value: line.purchase_order_line_id,
                label: `${order.po_number} / ${line.line_number ?? ''} ${line.sku ?? ''}`.trim(),
              })),
            ),
          ),
        );
    } else {
      this.targetOptions.set([]);
    }
  }

  editTolerance(setting: ToleranceSetting): void {
    this.loadingRow = true;
    this.toleranceForm.setValue({
      scopeType: setting.scope_type,
      scopeId: setting.scope_id,
      over: setting.over_delivery_tolerance_pct,
      under: setting.under_delivery_tolerance_pct,
      mode: setting.enforcement_mode,
    });
    this.loadingRow = false;
    if (setting.scope_id) {
      this.remember([{ value: setting.scope_id, label: this.targetLabel(setting.scope_id, setting.scope_label) }]);
    }
  }

  private run<T>(call: Observable<T>, successKey: string, onDone: () => void): void {
    this.problem.set(null);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.message.success(this.i18n.translate(successKey));
        onDone();
      },
      error: (error: unknown) => this.problem.set(problemOf(error)),
    });
  }

  saveTolerance(): void {
    if (!this.toleranceValid()) {
      return;
    }
    const value = this.toleranceForm.getRawValue();
    this.run(
      this.api.saveToleranceSetting({
        scope_type: value.scopeType,
        scope_id: value.scopeType === 'tenant' ? null : value.scopeId,
        over_delivery_tolerance_pct: value.over,
        under_delivery_tolerance_pct: value.under,
        enforcement_mode: value.mode,
      }),
      'GR.MSG.SETTING_SAVED',
      () => this.loadAll(),
    );
  }

  deleteTolerance(setting: ToleranceSetting): void {
    this.run(this.api.deleteToleranceSetting(setting.id), 'GR.MSG.SETTING_DELETED', () => this.loadAll());
  }

  editQcRule(rule: QcRule): void {
    this.loadingRow = true;
    this.qcForm.setValue({
      scopeType: rule.scope_type,
      scopeId: rule.scope_id,
      isRequired: rule.is_required,
      notes: rule.notes ?? '',
    });
    this.loadingRow = false;
    this.remember([{ value: rule.scope_id, label: this.targetLabel(rule.scope_id, rule.scope_label) }]);
  }

  saveQcRule(): void {
    const value = this.qcForm.getRawValue();
    if (value.scopeId.trim() === '') {
      return;
    }
    const notes = value.notes.trim();
    this.run(
      this.api.saveQcRule({
        scope_type: value.scopeType,
        scope_id: value.scopeId.trim(),
        is_required: value.isRequired,
        ...(notes !== '' ? { notes } : {}),
      }),
      'GR.MSG.RULE_SAVED',
      () => this.loadAll(),
    );
  }

  deleteQcRule(rule: QcRule): void {
    this.run(this.api.deleteQcRule(rule.id), 'GR.MSG.RULE_DELETED', () => this.loadAll());
  }
}
