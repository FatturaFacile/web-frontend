import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  QI_CHECK_TYPES,
  QI_INSPECTION_LEVELS,
  QI_SAMPLING_METHODS,
  QI_TRIGGER_STAGES,
  QiCheckType,
  QiControlPlan,
  QiControlPlanPayload,
  QiInspectionLevel,
  QiSamplingMethod,
  QiTriggerStage,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ControlPlansStore } from './control-plans.store';
import { QiErrorComponent } from './qi-error.component';
import {
  draftsFromPlan,
  draftsToPayload,
  mergeOptions,
  moveItem,
  newParameterDraft,
  parameterErrors,
  ParameterDraft,
  planErrors,
  QI_OK,
  QiOutcome,
  QUALITY_INSPECTION_MODULE,
} from './quality-inspection.util';
import { ReferenceStore } from './reference.store';
import { ToleranceGaugeComponent } from './tolerance-gauge.component';

type ScopeKind = 'product' | 'category';

interface PlanForm {
  code: string;
  name: string;
  scope: ScopeKind;
  product_id: string | null;
  product_category_id: string | null;
  trigger_stage: QiTriggerStage;
  sampling_method: QiSamplingMethod;
  sampling_every_n: number | null;
  aql: number | null;
  inspection_level: QiInspectionLevel;
  is_active: boolean;
  is_mandatory: boolean;
  instructions: string;
}

const EMPTY_FORM: PlanForm = {
  code: '',
  name: '',
  scope: 'product',
  product_id: null,
  product_category_id: null,
  trigger_stage: 'inbound_goods_receipt',
  sampling_method: 'every_unit',
  sampling_every_n: null,
  aql: null,
  inspection_level: 'II',
  is_active: true,
  is_mandatory: true,
  instructions: '',
};

/**
 * The control plan designer: the plans per product or category and trigger stage, the sampling method (every unit,
 * every N, ISO 2859-1 AQL with its live plan) and the ordered parameters (pass / fail, quantitative with a tolerance band,
 * photo, document). A plan used by an inspection keeps its parameters: a new version is the way to change them.
 */
@Component({
  selector: 'app-qi-control-plans',
  imports: [
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    QiErrorComponent,
    ToleranceGaugeComponent,
    TranslatePipe,
  ],
  providers: [ControlPlansStore],
  styleUrl: './quality-inspection.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QI_CONTROL_PLANS' | translate"
      [subtitle]="'QI.HINT.control_plans' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field" for="qi-cp-stage">
        <span>{{ 'QI.F.trigger_stage' | translate }}</span>
        <nz-select
          nzId="qi-cp-stage"
          nzAllowClear
          [ngModel]="stageFilter()"
          (ngModelChange)="stageFilter.set($event); reload()"
        >
          @for (stage of stages; track stage) {
            <nz-option [nzValue]="stage" [nzLabel]="'QI.V.' + stage | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="qi-cp-active">
        <span>{{ 'QI.F.status' | translate }}</span>
        <nz-select
          nzId="qi-cp-active"
          nzAllowClear
          [ngModel]="activeFilter()"
          (ngModelChange)="activeFilter.set($event); reload()"
        >
          <nz-option [nzValue]="true" [nzLabel]="'QI.F.active' | translate"></nz-option>
          <nz-option [nzValue]="false" [nzLabel]="'QI.F.inactive' | translate"></nz-option>
        </nz-select>
      </label>
      <label class="field wide" for="qi-cp-search">
        <span>{{ 'QI.F.search' | translate }}</span>
        <input
          nz-input
          id="qi-cp-search"
          maxlength="80"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keyup.enter)="reload()"
        />
      </label>
      <button nz-button type="button" (click)="reload()">{{ 'QI.A.search' | translate }}</button>
      <span class="spacer"></span>
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="new-plan"
          (click)="openCreate()"
        >
          {{ 'QI.A.new_plan' | translate }}
        </button>
      }
    </div>

    <app-qi-error [errorKey]="store.error()"></app-qi-error>
    <app-qi-error [outcome]="feedback()" (dismiss)="feedback.set(null)"></app-qi-error>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzData]="store.plans()"
        [nzShowPagination]="false"
        [nzScroll]="{ x: '1100px' }"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'QI.F.code' | translate }}</th>
            <th scope="col">{{ 'QI.F.name' | translate }}</th>
            <th scope="col" class="num">{{ 'QI.F.version' | translate }}</th>
            <th scope="col">{{ 'QI.F.scope' | translate }}</th>
            <th scope="col">{{ 'QI.F.trigger_stage' | translate }}</th>
            <th scope="col">{{ 'QI.F.sampling_method' | translate }}</th>
            <th scope="col" class="num">{{ 'QI.F.parameters' | translate }}</th>
            <th scope="col">{{ 'QI.F.status' | translate }}</th>
            <th scope="col">{{ 'QI.F.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (plan of table.data; track plan.id) {
            <tr [attr.data-test]="'plan-' + plan.id">
              <th scope="row">{{ plan.code }}</th>
              <td>{{ plan.name }}</td>
              <td class="num">v{{ plan.version }}</td>
              <td>{{ scopeLabel(plan) }}</td>
              <td>{{ 'QI.V.' + plan.trigger_stage | translate }}</td>
              <td>
                {{ 'QI.V.' + plan.sampling_method | translate }}
                @if (plan.sampling_method === 'periodic_every_n') {
                  <span class="muted">· {{ plan.sampling_every_n }}</span>
                }
                @if (plan.sampling_method === 'iso2859_aql') {
                  <span class="muted">· AQL {{ plan.aql }} · {{ plan.inspection_level }}</span>
                }
              </td>
              <td class="num">{{ plan.parameters?.length ?? 0 }}</td>
              <td>
                <nz-tag [nzColor]="plan.is_active ? 'green' : 'default'">{{
                  (plan.is_active ? 'QI.F.active' : 'QI.F.inactive') | translate
                }}</nz-tag>
                @if (plan.is_mandatory) {
                  <nz-tag nzColor="blue">{{ 'QI.F.mandatory' | translate }}</nz-tag>
                }
              </td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="edit"
                  (click)="openEdit(plan)"
                >
                  {{ (canWrite ? 'QI.A.edit' : 'QI.A.open') | translate }}
                </button>
                @if (canWrite) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="new-version"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'QI.M.confirm_new_version' | translate"
                    (nzOnConfirm)="newVersion(plan)"
                  >
                    {{ 'QI.A.new_version' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="delete"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'QI.M.confirm_delete_plan' | translate"
                    (nzOnConfirm)="remove(plan)"
                  >
                    {{ 'QI.A.delete' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!store.loading() && store.plans().length === 0) {
        <nz-empty [nzNotFoundContent]="'QI.M.no_plans' | translate"></nz-empty>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzWidth]="860"
      [nzTitle]="(editingId() ? 'QI.S.edit_plan' : 'QI.S.new_plan') | translate"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        <app-qi-error
          [outcome]="drawerFeedback()"
          (dismiss)="drawerFeedback.set(null)"
        ></app-qi-error>

        <div class="form-grid">
          <label class="field" for="qi-plan-code">
            <span>{{ 'QI.F.code' | translate }}</span>
            <input
              nz-input
              id="qi-plan-code"
              maxlength="40"
              [disabled]="editingId() !== null || !canWrite"
              [ngModel]="form().code"
              (ngModelChange)="patch({ code: $event })"
            />
          </label>
          <label class="field" for="qi-plan-name">
            <span>{{ 'QI.F.name' | translate }}</span>
            <input
              nz-input
              id="qi-plan-name"
              maxlength="190"
              [disabled]="!canWrite"
              [ngModel]="form().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>

          <label class="field" for="qi-plan-scope">
            <span>{{ 'QI.F.scope' | translate }}</span>
            <nz-select
              nzId="qi-plan-scope"
              [nzDisabled]="!canWrite"
              [ngModel]="form().scope"
              (ngModelChange)="patch({ scope: $event })"
            >
              <nz-option nzValue="product" [nzLabel]="'QI.F.scope_product' | translate"></nz-option>
              <nz-option
                nzValue="category"
                [nzLabel]="'QI.F.scope_category' | translate"
              ></nz-option>
            </nz-select>
          </label>
          @if (form().scope === 'product') {
            <label class="field" for="qi-plan-product">
              <span>{{ 'QI.F.product' | translate }}</span>
              <nz-select
                nzId="qi-plan-product"
                nzShowSearch
                nzServerSearch
                nzAllowClear
                [nzDisabled]="!canWrite"
                [ngModel]="form().product_id"
                (ngModelChange)="patch({ product_id: $event })"
                (nzOnSearch)="searchProducts($event)"
              >
                @for (option of productChoices(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
          } @else {
            <label class="field" for="qi-plan-category">
              <span>{{ 'QI.F.category' | translate }}</span>
              <nz-select
                nzId="qi-plan-category"
                nzShowSearch
                nzAllowClear
                [nzDisabled]="!canWrite"
                [ngModel]="form().product_category_id"
                (ngModelChange)="patch({ product_category_id: $event })"
              >
                @for (option of reference.categories(); track option.id) {
                  <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
          }

          <label class="field" for="qi-plan-stage">
            <span>{{ 'QI.F.trigger_stage' | translate }}</span>
            <nz-select
              nzId="qi-plan-stage"
              [nzDisabled]="!canWrite"
              [ngModel]="form().trigger_stage"
              (ngModelChange)="patch({ trigger_stage: $event })"
            >
              @for (stage of stages; track stage) {
                <nz-option [nzValue]="stage" [nzLabel]="'QI.V.' + stage | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="qi-plan-sampling">
            <span>{{ 'QI.F.sampling_method' | translate }}</span>
            <nz-select
              nzId="qi-plan-sampling"
              [nzDisabled]="!canWrite"
              [ngModel]="form().sampling_method"
              (ngModelChange)="setSampling($event)"
            >
              @for (method of methods; track method) {
                <nz-option [nzValue]="method" [nzLabel]="'QI.V.' + method | translate"></nz-option>
              }
            </nz-select>
          </label>

          @if (form().sampling_method === 'periodic_every_n') {
            <label class="field" for="qi-plan-every-n">
              <span>{{ 'QI.F.every_n' | translate }}</span>
              <input
                nz-input
                id="qi-plan-every-n"
                type="number"
                min="1"
                step="1"
                [disabled]="!canWrite"
                [ngModel]="form().sampling_every_n"
                (ngModelChange)="patch({ sampling_every_n: $event })"
              />
            </label>
          }
          @if (form().sampling_method === 'iso2859_aql') {
            <label class="field" for="qi-plan-aql">
              <span>{{ 'QI.F.aql' | translate }}</span>
              <nz-select
                nzId="qi-plan-aql"
                [nzDisabled]="!canWrite"
                [ngModel]="form().aql"
                (ngModelChange)="patch({ aql: $event }); refreshPreview()"
              >
                @for (level of aqlLevels(); track level) {
                  <nz-option [nzValue]="level" [nzLabel]="'' + level"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="qi-plan-level">
              <span>{{ 'QI.F.inspection_level' | translate }}</span>
              <nz-select
                nzId="qi-plan-level"
                [nzDisabled]="!canWrite"
                [ngModel]="form().inspection_level"
                (ngModelChange)="patch({ inspection_level: $event }); refreshPreview()"
              >
                @for (level of levels; track level) {
                  <nz-option [nzValue]="level" [nzLabel]="level"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="qi-plan-lot">
              <span>{{ 'QI.F.preview_lot_size' | translate }}</span>
              <input
                nz-input
                id="qi-plan-lot"
                type="number"
                min="1"
                step="1"
                [ngModel]="previewLot()"
                (ngModelChange)="previewLot.set($event); refreshPreview()"
              />
            </label>
          }
        </div>

        @if (form().sampling_method === 'iso2859_aql') {
          <div class="aql-preview" data-test="aql-preview" aria-live="polite">
            @if (store.aqlPreview(); as plan) {
              <span
                >{{ 'QI.F.code_letter' | translate }} <strong>{{ plan.code_letter }}</strong></span
              >
              <span
                >{{ 'QI.F.sample_size' | translate }} <strong>{{ plan.sample_size }}</strong></span
              >
              <span
                >{{ 'QI.F.accept_number' | translate }} <strong>{{ plan.accept }}</strong></span
              >
              <span
                >{{ 'QI.F.reject_number' | translate }} <strong>{{ plan.reject }}</strong></span
              >
              @if (plan.full_inspection) {
                <span>{{ 'QI.M.full_inspection' | translate }}</span>
              }
            } @else {
              <span class="muted">{{ 'QI.HINT.aql_preview' | translate }}</span>
            }
          </div>
        }

        <div class="form-grid">
          <label class="field" for="qi-plan-active">
            <span>{{ 'QI.F.active' | translate }}</span>
            <nz-switch
              nzId="qi-plan-active"
              [nzDisabled]="!canWrite"
              [ngModel]="form().is_active"
              (ngModelChange)="patch({ is_active: $event })"
            ></nz-switch>
          </label>
          <label class="field" for="qi-plan-mandatory">
            <span>{{ 'QI.F.mandatory' | translate }}</span>
            <nz-switch
              nzId="qi-plan-mandatory"
              [nzDisabled]="!canWrite"
              [ngModel]="form().is_mandatory"
              (ngModelChange)="patch({ is_mandatory: $event })"
            ></nz-switch>
          </label>
          <label class="field full" for="qi-plan-instructions">
            <span>{{ 'QI.F.instructions' | translate }}</span>
            <textarea
              nz-input
              id="qi-plan-instructions"
              rows="3"
              maxlength="4000"
              [disabled]="!canWrite"
              [ngModel]="form().instructions"
              (ngModelChange)="patch({ instructions: $event })"
            ></textarea>
          </label>
        </div>

        <h4 class="section-title">{{ 'QI.S.parameters' | translate }}</h4>
        @for (
          draft of drafts();
          track draft.uid;
          let index = $index;
          let first = $first;
          let last = $last
        ) {
          <div class="parameter-row" [attr.data-test]="'parameter-' + index">
            <div class="parameter-head">
              <strong>{{ index + 1 }}</strong>
              <label class="field wide" [attr.for]="'qi-par-name-' + draft.uid">
                <span>{{ 'QI.F.parameter_name' | translate }}</span>
                <input
                  nz-input
                  [id]="'qi-par-name-' + draft.uid"
                  maxlength="190"
                  [disabled]="!canWrite"
                  [ngModel]="draft.name"
                  (ngModelChange)="patchDraft(draft.uid, { name: $event })"
                />
              </label>
              <label class="field" [attr.for]="'qi-par-type-' + draft.uid">
                <span>{{ 'QI.F.check_type' | translate }}</span>
                <nz-select
                  [nzId]="'qi-par-type-' + draft.uid"
                  [nzDisabled]="!canWrite"
                  [ngModel]="draft.check_type"
                  (ngModelChange)="patchDraft(draft.uid, { check_type: $event })"
                >
                  @for (type of checkTypes; track type) {
                    <nz-option [nzValue]="type" [nzLabel]="'QI.V.' + type | translate"></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" [attr.for]="'qi-par-critical-' + draft.uid">
                <span>{{ 'QI.F.critical' | translate }}</span>
                <nz-switch
                  [nzId]="'qi-par-critical-' + draft.uid"
                  [nzDisabled]="!canWrite"
                  [ngModel]="draft.critical"
                  (ngModelChange)="patchDraft(draft.uid, { critical: $event })"
                ></nz-switch>
              </label>
              @if (canWrite) {
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="move-up"
                  [disabled]="first"
                  [attr.aria-label]="'QI.A.move_up' | translate"
                  (click)="moveDraft(index, index - 1)"
                >
                  ↑
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="move-down"
                  [disabled]="last"
                  [attr.aria-label]="'QI.A.move_down' | translate"
                  (click)="moveDraft(index, index + 1)"
                >
                  ↓
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  data-test="remove-parameter"
                  (click)="removeDraft(draft.uid)"
                >
                  {{ 'QI.A.remove' | translate }}
                </button>
              }
            </div>

            @if (draft.check_type === 'quantitative_measurement') {
              <div class="form-grid">
                <label class="field" [attr.for]="'qi-par-nominal-' + draft.uid">
                  <span>{{ 'QI.F.nominal' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    step="any"
                    [id]="'qi-par-nominal-' + draft.uid"
                    [disabled]="!canWrite"
                    [ngModel]="draft.nominal"
                    (ngModelChange)="patchDraft(draft.uid, { nominal: $event })"
                  />
                </label>
                <label class="field" [attr.for]="'qi-par-lsl-' + draft.uid">
                  <span>{{ 'QI.F.lsl' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    step="any"
                    [id]="'qi-par-lsl-' + draft.uid"
                    [disabled]="!canWrite"
                    [ngModel]="draft.lower"
                    (ngModelChange)="patchDraft(draft.uid, { lower: $event })"
                  />
                </label>
                <label class="field" [attr.for]="'qi-par-usl-' + draft.uid">
                  <span>{{ 'QI.F.usl' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    step="any"
                    [id]="'qi-par-usl-' + draft.uid"
                    [disabled]="!canWrite"
                    [ngModel]="draft.upper"
                    (ngModelChange)="patchDraft(draft.uid, { upper: $event })"
                  />
                </label>
                <label class="field" [attr.for]="'qi-par-unit-' + draft.uid">
                  <span>{{ 'QI.F.unit' | translate }}</span>
                  <input
                    nz-input
                    maxlength="20"
                    [id]="'qi-par-unit-' + draft.uid"
                    [disabled]="!canWrite"
                    [ngModel]="draft.unit"
                    (ngModelChange)="patchDraft(draft.uid, { unit: $event })"
                  />
                </label>
                <label class="field" [attr.for]="'qi-par-instrument-' + draft.uid">
                  <span>{{ 'QI.F.instrument_type' | translate }}</span>
                  <input
                    nz-input
                    maxlength="80"
                    [id]="'qi-par-instrument-' + draft.uid"
                    [disabled]="!canWrite"
                    [ngModel]="draft.instrument_type"
                    (ngModelChange)="patchDraft(draft.uid, { instrument_type: $event })"
                  />
                </label>
              </div>
              <app-qi-gauge
                [lsl]="draft.lower"
                [nominal]="draft.nominal"
                [usl]="draft.upper"
                [value]="draft.nominal"
              ></app-qi-gauge>
            }
            @for (error of errorsOf(draft); track error) {
              <div class="parameter-errors" data-test="parameter-error">
                {{ error | translate }}
              </div>
            }
          </div>
        }
        @if (drafts().length === 0) {
          <p class="muted">{{ 'QI.M.no_parameters' | translate }}</p>
        }
        @if (canWrite) {
          <p>
            <button nz-button type="button" data-test="add-parameter" (click)="addDraft()">
              {{ 'QI.A.add_parameter' | translate }}
            </button>
          </p>
          <p>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="save-plan"
              [nzLoading]="store.saving()"
              [disabled]="store.saving()"
              (click)="save()"
            >
              {{ 'QI.A.save' | translate }}
            </button>
          </p>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class ControlPlansComponent implements OnInit {
  protected readonly store = inject(ControlPlansStore);
  protected readonly reference = inject(ReferenceStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(QUALITY_INSPECTION_MODULE);
  protected readonly stages = QI_TRIGGER_STAGES;
  protected readonly methods = QI_SAMPLING_METHODS;
  protected readonly checkTypes: readonly QiCheckType[] = QI_CHECK_TYPES;
  protected readonly levels = QI_INSPECTION_LEVELS;

  protected readonly stageFilter = signal<QiTriggerStage | null>(null);
  protected readonly activeFilter = signal<boolean | null>(null);
  protected readonly search = signal('');

  protected readonly feedback = signal<QiOutcome | null>(null);
  protected readonly drawerFeedback = signal<QiOutcome | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly form = signal<PlanForm>({ ...EMPTY_FORM });
  protected readonly drafts = signal<ParameterDraft[]>([]);
  protected readonly previewLot = signal<number | null>(1000);

  private originalParameters = '[]';
  private nextUid = 1;

  protected readonly aqlLevels = computed(() => this.reference.lookups()?.aql_levels ?? []);
  protected readonly productChoices = computed(() =>
    mergeOptions(this.reference.productOptions(), this.reference.products(), [
      this.form().product_id,
    ]),
  );

  ngOnInit(): void {
    void this.reference.loadLookups();
    void this.reference.loadCategories();
    void this.reference.searchProducts('');
    void this.store.load().then(() => {
      void this.reference.ensureProducts(this.store.plans().map((plan) => plan.product_id));
    });
  }

  protected reload(): void {
    const search = this.search().trim();
    void this.store
      .load({
        per_page: 50,
        ...(this.stageFilter() ? { stage: this.stageFilter() as QiTriggerStage } : {}),
        ...(this.activeFilter() !== null ? { active: this.activeFilter() as boolean } : {}),
        ...(search !== '' ? { q: search } : {}),
      })
      .then(() => this.reference.ensureProducts(this.store.plans().map((plan) => plan.product_id)));
  }

  protected scopeLabel(plan: QiControlPlan): string {
    if (plan.product_id) {
      return this.reference.productLabel(plan.product_id) || plan.product_id;
    }

    return (
      this.reference.categoryLabel(plan.product_category_id) || (plan.product_category_id ?? '')
    );
  }

  protected searchProducts(query: string): void {
    void this.reference.searchProducts(query);
  }

  protected patch(change: Partial<PlanForm>): void {
    this.form.update((current) => ({ ...current, ...change }));
  }

  protected setSampling(method: QiSamplingMethod): void {
    this.patch({ sampling_method: method });
    if (method === 'iso2859_aql') {
      if (this.form().aql === null) {
        this.patch({ aql: 1 });
      }
      this.refreshPreview();
    }
  }

  protected refreshPreview(): void {
    const { aql, inspection_level } = this.form();
    const lot = this.previewLot();
    if (aql === null || lot === null || lot < 1) {
      this.store.clearAqlPreview();

      return;
    }
    void this.store.previewAql({ lot_size: Math.floor(lot), aql, level: inspection_level });
  }

  // --- Drawer ---

  protected openCreate(): void {
    this.editingId.set(null);
    this.form.set({ ...EMPTY_FORM });
    this.setDrafts([]);
    this.drawerFeedback.set(null);
    this.store.clearAqlPreview();
    this.drawerOpen.set(true);
  }

  protected openEdit(plan: QiControlPlan): void {
    this.editingId.set(plan.id);
    this.form.set({
      code: plan.code,
      name: plan.name,
      scope: plan.product_id || !plan.product_category_id ? 'product' : 'category',
      product_id: plan.product_id,
      product_category_id: plan.product_category_id,
      trigger_stage: plan.trigger_stage,
      sampling_method: plan.sampling_method,
      sampling_every_n: plan.sampling_every_n,
      aql: plan.aql,
      inspection_level: plan.inspection_level ?? 'II',
      is_active: plan.is_active,
      is_mandatory: plan.is_mandatory,
      instructions: plan.instructions ?? '',
    });
    const drafts = draftsFromPlan(plan, this.nextUid);
    this.nextUid += drafts.length;
    this.setDrafts(drafts);
    this.drawerFeedback.set(null);
    this.drawerOpen.set(true);
    void this.reference.ensureProducts([plan.product_id]);
    if (plan.sampling_method === 'iso2859_aql') {
      this.refreshPreview();
    } else {
      this.store.clearAqlPreview();
    }
  }

  protected closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  private setDrafts(drafts: ParameterDraft[]): void {
    this.drafts.set(drafts);
    this.originalParameters = JSON.stringify(draftsToPayload(drafts));
  }

  // --- Parameter builder ---

  protected addDraft(): void {
    this.drafts.update((list) => [...list, newParameterDraft(this.nextUid++)]);
  }

  protected removeDraft(uid: number): void {
    this.drafts.update((list) => list.filter((draft) => draft.uid !== uid));
  }

  protected moveDraft(from: number, to: number): void {
    this.drafts.update((list) => moveItem(list, from, to));
  }

  protected patchDraft(uid: number, change: Partial<ParameterDraft>): void {
    this.drafts.update((list) =>
      list.map((draft) => (draft.uid === uid ? { ...draft, ...change } : draft)),
    );
  }

  protected errorsOf(draft: ParameterDraft): string[] {
    return parameterErrors(draft);
  }

  // --- Writes ---

  protected async save(): Promise<void> {
    const form = this.form();
    const product = form.scope === 'product' ? form.product_id : null;
    const category = form.scope === 'category' ? form.product_category_id : null;
    const errors = planErrors(
      this.drafts(),
      product,
      category,
      form.sampling_method,
      form.sampling_every_n,
      form.aql,
    );
    if (
      errors.length > 0 ||
      form.name.trim() === '' ||
      (this.editingId() === null && form.code.trim() === '')
    ) {
      this.drawerFeedback.set({
        ...QI_OK,
        ok: false,
        errorKey: errors[0] ?? 'QI.M.plan_incomplete',
      });

      return;
    }

    const payload: QiControlPlanPayload = {
      ...(this.editingId() === null ? { code: form.code.trim() } : {}),
      name: form.name.trim(),
      product_id: product,
      product_category_id: category,
      trigger_stage: form.trigger_stage,
      sampling_method: form.sampling_method,
      sampling_every_n: form.sampling_method === 'periodic_every_n' ? form.sampling_every_n : null,
      aql: form.sampling_method === 'iso2859_aql' ? form.aql : null,
      inspection_level: form.inspection_level,
      is_active: form.is_active,
      is_mandatory: form.is_mandatory,
      instructions: form.instructions.trim() === '' ? null : form.instructions.trim(),
    };
    const parameters = draftsToPayload(this.drafts());
    const id = this.editingId();
    // An existing plan keeps its parameters unless the builder changed them (a used plan refuses a change).
    if (id === null || JSON.stringify(parameters) !== this.originalParameters) {
      payload.parameters = parameters;
    }

    const outcome =
      id === null ? await this.store.create(payload) : await this.store.update(id, payload);
    if (outcome.ok) {
      this.drawerFeedback.set(null);
      this.drawerOpen.set(false);
      this.message.success(this.i18n.instant('QI.M.saved'));
      void this.reference.ensureProducts(this.store.plans().map((plan) => plan.product_id));
    } else {
      this.drawerFeedback.set(outcome);
    }
  }

  protected async newVersion(plan: QiControlPlan): Promise<void> {
    const outcome = await this.store.newVersion(plan.id);
    this.done(outcome, 'QI.M.version_created');
  }

  protected async remove(plan: QiControlPlan): Promise<void> {
    const outcome = await this.store.remove(plan.id);
    this.done(outcome, 'QI.M.deleted');
  }

  private done(outcome: QiOutcome, successKey: string): void {
    if (outcome.ok) {
      this.feedback.set(null);
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.feedback.set(outcome);
    }
  }
}
