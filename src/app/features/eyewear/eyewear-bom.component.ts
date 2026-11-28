import { DecimalPipe } from '@angular/common';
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
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EW_BOM_TYPES,
  EW_FINISHES,
  EwBomMatrixComponent,
  EwBomRule,
  EwBomType,
  EwCaliber,
  EwColorway,
  EwFinish,
  EyewearApiService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EwBomStore, EwLookupStore } from './eyewear.stores';
import { EwFeedback, feedbackOf, toNumber } from './eyewear.util';
import { firstValueFrom } from 'rxjs';

interface RuleForm {
  colorway_id: string | null;
  caliber_id: string | null;
  component_type: EwBomType;
  component_code: string;
  description: string;
  thickness_mm: number | null;
  quantity_per_unit: number;
  yield_factor: number;
  unit: string;
  galvanic_finish: EwFinish | null;
  stock_on_hand: number | null;
}

function emptyRule(): RuleForm {
  return {
    colorway_id: null,
    caliber_id: null,
    component_type: 'ACETATE_SHEET',
    component_code: '',
    description: '',
    thickness_mm: null,
    quantity_per_unit: 1,
    yield_factor: 1,
    unit: 'PCS',
    galvanic_finish: null,
    stock_on_hand: null,
  };
}

/**
 * Parametric bill of materials of a model: the neutral structure and the colorway / caliber mapping (acetate sheet code and thickness,
 * nesting yield, galvanic finish, lenses, cases), with the matrix that shows what every combination is built from.
 */
@Component({
  selector: 'app-eyewear-bom',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EwBomStore],
  styleUrl: './eyewear.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EYEWEAR_BOM' | translate"
      [subtitle]="'eyewear.section.bomSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.key | translate: f.params"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="ew-bom-model">
        <span>{{ 'eyewear.column.model' | translate }}</span>
        <nz-select
          nzId="ew-bom-model"
          [ngModel]="store.modelId()"
          (ngModelChange)="selectModel($event)"
        >
          @for (model of lookup.models(); track model.id) {
            <nz-option [nzValue]="model.id" [nzLabel]="model.code + ' ' + model.name"></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button
        nz-button
        nzType="primary"
        data-test="new-rule"
        [disabled]="store.modelId() === null"
        (click)="openForm(null)"
      >
        {{ 'eyewear.action.newRule' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.matrix(); as matrix) {
        <h3 class="section-title">{{ 'eyewear.section.bomMatrix' | translate }}</h3>
        <nz-table
          [nzData]="matrix.colorways"
          [nzShowPagination]="false"
          nzSize="small"
          data-test="bom-matrix"
        >
          <thead>
            <tr>
              <th>{{ 'eyewear.column.colorway' | translate }}</th>
              @for (caliber of matrix.calibers; track caliber.id) {
                <th>{{ caliber.label }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (colorway of matrix.colorways; track colorway.id) {
              <tr data-test="matrix-row">
                <td>{{ colorway.code }} {{ colorway.name }}</td>
                @for (caliber of matrix.calibers; track caliber.id) {
                  <td>
                    <div class="matrix-cell">
                      @for (component of cell(colorway.id, caliber.id); track component.rule_id) {
                        <span>
                          <nz-tag [nzColor]="component.mapped ? 'purple' : 'default'">{{
                            'eyewear.bomType.' + component.component_type | translate
                          }}</nz-tag>
                          {{ component.component_code }}
                          @if (component.thickness_mm !== null) {
                            · {{ toNumber(component.thickness_mm) | number: '1.1-1' }} mm
                          }
                        </span>
                      }
                    </div>
                  </td>
                }
              </tr>
            }
          </tbody>
        </nz-table>
      }

      <h3 class="section-title">{{ 'eyewear.section.bomRules' | translate }}</h3>
      <nz-table #table [nzData]="store.rules()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'eyewear.column.componentType' | translate }}</th>
            <th>{{ 'eyewear.column.componentCode' | translate }}</th>
            <th>{{ 'eyewear.column.mapping' | translate }}</th>
            <th>{{ 'eyewear.column.thickness' | translate }}</th>
            <th>{{ 'eyewear.column.quantityPerUnit' | translate }}</th>
            <th>{{ 'eyewear.column.yield' | translate }}</th>
            <th>{{ 'eyewear.column.stock' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (rule of table.data; track rule.id) {
            <tr data-test="rule-row">
              <td>{{ 'eyewear.bomType.' + rule.component_type | translate }}</td>
              <td>{{ rule.component_code }}</td>
              <td>{{ mappingOf(rule) }}</td>
              <td>{{ rule.thickness_mm ?? '—' }}</td>
              <td>{{ toNumber(rule.quantity_per_unit) | number: '1.0-4' }}</td>
              <td>{{ toNumber(rule.yield_factor) | number: '1.0-4' }}</td>
              <td>{{ rule.stock_on_hand ?? '—' }}</td>
              <td>
                <button nz-button nzSize="small" (click)="openForm(rule)">
                  {{ 'eyewear.action.edit' | translate }}
                </button>
                <button nz-button nzSize="small" nzDanger (click)="remove(rule)">
                  {{ 'eyewear.action.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'eyewear.section.ruleForm' | translate"
      [nzOkText]="'eyewear.action.save' | translate"
      [nzCancelText]="'eyewear.action.cancel' | translate"
      [nzOkDisabled]="form.component_code.trim() === ''"
      nzWidth="720px"
      (nzOnOk)="save()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (formError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.key | translate: f.params"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="ew-rule-type">
            <span>{{ 'eyewear.field.componentType' | translate }}</span>
            <nz-select nzId="ew-rule-type" [(ngModel)]="form.component_type">
              @for (type of types; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'eyewear.bomType.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-rule-code">
            <span>{{ 'eyewear.field.componentCode' | translate }}</span>
            <input nz-input id="ew-rule-code" [(ngModel)]="form.component_code" />
          </label>
          <label class="field" for="ew-rule-colorway">
            <span>{{ 'eyewear.column.colorway' | translate }}</span>
            <nz-select nzId="ew-rule-colorway" nzAllowClear [(ngModel)]="form.colorway_id">
              @for (colorway of colorways(); track colorway.id) {
                <nz-option
                  [nzValue]="colorway.id"
                  [nzLabel]="colorway.code + ' ' + colorway.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-rule-caliber">
            <span>{{ 'eyewear.column.caliber' | translate }}</span>
            <nz-select nzId="ew-rule-caliber" nzAllowClear [(ngModel)]="form.caliber_id">
              @for (caliber of calibers(); track caliber.id) {
                <nz-option [nzValue]="caliber.id" [nzLabel]="caliber.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-rule-thickness">
            <span>{{ 'eyewear.field.thickness' | translate }}</span>
            <nz-input-number
              nzId="ew-rule-thickness"
              [nzMin]="0"
              [nzStep]="0.5"
              [(ngModel)]="form.thickness_mm"
            ></nz-input-number>
          </label>
          <label class="field" for="ew-rule-qty">
            <span>{{ 'eyewear.field.quantityPerUnit' | translate }}</span>
            <nz-input-number
              nzId="ew-rule-qty"
              [nzMin]="0"
              [nzStep]="0.01"
              [(ngModel)]="form.quantity_per_unit"
            ></nz-input-number>
          </label>
          <label class="field" for="ew-rule-yield">
            <span>{{ 'eyewear.field.yieldFactor' | translate }}</span>
            <nz-input-number
              nzId="ew-rule-yield"
              [nzMin]="0.01"
              [nzMax]="1"
              [nzStep]="0.01"
              [(ngModel)]="form.yield_factor"
            ></nz-input-number>
          </label>
          <label class="field" for="ew-rule-unit">
            <span>{{ 'eyewear.field.unit' | translate }}</span>
            <input nz-input id="ew-rule-unit" [(ngModel)]="form.unit" />
          </label>
          <label class="field" for="ew-rule-finish">
            <span>{{ 'eyewear.field.galvanicFinish' | translate }}</span>
            <nz-select nzId="ew-rule-finish" nzAllowClear [(ngModel)]="form.galvanic_finish">
              @for (finish of finishes; track finish) {
                <nz-option
                  [nzValue]="finish"
                  [nzLabel]="'eyewear.finish.' + finish | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ew-rule-stock">
            <span>{{ 'eyewear.field.stockOnHand' | translate }}</span>
            <nz-input-number
              nzId="ew-rule-stock"
              [nzMin]="0"
              [(ngModel)]="form.stock_on_hand"
            ></nz-input-number>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class EyewearBomComponent implements OnInit {
  protected readonly store = inject(EwBomStore);
  protected readonly lookup = inject(EwLookupStore);
  private readonly api = inject(EyewearApiService);

  protected readonly types = EW_BOM_TYPES;
  protected readonly finishes = EW_FINISHES;
  protected readonly toNumber = toNumber;

  protected readonly feedback = signal<EwFeedback | null>(null);
  protected readonly formError = signal<EwFeedback | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly colorways = signal<EwColorway[]>([]);
  protected readonly calibers = signal<EwCaliber[]>([]);
  protected readonly cells = computed(() => {
    const index = new Map<string, EwBomMatrixComponent[]>();
    for (const cell of this.store.matrix()?.cells ?? []) {
      index.set(`${cell.colorway_id}|${cell.caliber_id}`, cell.components);
    }
    return index;
  });

  protected form: RuleForm = emptyRule();
  private editing: string | undefined;

  async ngOnInit(): Promise<void> {
    await this.lookup.load();
  }

  protected cell(colorwayId: string, caliberId: string): EwBomMatrixComponent[] {
    return this.cells().get(`${colorwayId}|${caliberId}`) ?? [];
  }

  protected mappingOf(rule: EwBomRule): string {
    const colorway = this.colorways().find((row) => row.id === rule.colorway_id)?.code;
    const caliber = this.calibers().find((row) => row.id === rule.caliber_id)?.label;
    return [colorway, caliber].filter((part) => part !== undefined).join(' · ') || '*';
  }

  protected async selectModel(id: string | null): Promise<void> {
    this.colorways.set([]);
    this.calibers.set([]);
    await this.store.load(id);
    if (id !== null) {
      try {
        const model = (await firstValueFrom(this.api.getModel(id))).data;
        this.colorways.set(model.colorways);
        this.calibers.set(model.calibers);
      } catch {
        this.colorways.set([]);
      }
    }
  }

  protected openForm(rule: EwBomRule | null): void {
    this.editing = rule?.id;
    this.formError.set(null);
    this.form =
      rule === null
        ? emptyRule()
        : {
            colorway_id: rule.colorway_id,
            caliber_id: rule.caliber_id,
            component_type: rule.component_type,
            component_code: rule.component_code,
            description: rule.description ?? '',
            thickness_mm: rule.thickness_mm === null ? null : toNumber(rule.thickness_mm),
            quantity_per_unit: toNumber(rule.quantity_per_unit),
            yield_factor: toNumber(rule.yield_factor),
            unit: rule.unit,
            galvanic_finish: rule.galvanic_finish,
            stock_on_hand: rule.stock_on_hand,
          };
    this.formOpen.set(true);
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.save(
      {
        colorway_id: this.form.colorway_id,
        caliber_id: this.form.caliber_id,
        component_type: this.form.component_type,
        component_code: this.form.component_code.trim(),
        description: this.form.description.trim() === '' ? null : this.form.description.trim(),
        thickness_mm: this.form.thickness_mm,
        quantity_per_unit: this.form.quantity_per_unit,
        yield_factor: this.form.yield_factor,
        unit: this.form.unit,
        galvanic_finish: this.form.galvanic_finish,
        stock_on_hand: this.form.stock_on_hand,
      },
      this.editing,
    );
    if (outcome.ok) {
      this.formOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'eyewear.message.ruleSaved'));
    } else {
      this.formError.set(feedbackOf(outcome, ''));
    }
  }

  protected async remove(rule: EwBomRule): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.remove(rule.id), 'eyewear.message.ruleDeleted'));
  }
}
