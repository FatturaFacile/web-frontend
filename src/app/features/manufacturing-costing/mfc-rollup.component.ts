import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  MfcRunPayload,
  MfcValuationStandard,
  MfcVersion,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MfcCostCompositionComponent } from './mfc-cost-composition.component';
import { MfcErrorComponent } from './mfc-error.component';
import { ManufacturingCostingStore } from './manufacturing-costing.store';
import {
  canArchive,
  canFreeze,
  expandableIds,
  flattenTree,
  MFC_FREEZE_MODULE,
  MFC_MODULE,
  MFC_STANDARDS,
  versionStatusColor,
  yearOptions,
} from './manufacturing-costing.util';

interface RollupForm {
  code: string;
  name: string;
  fiscal_year: number;
  effective_from: string;
  effective_to: string;
  valuation_standard: MfcValuationStandard;
  item_ids: string[];
  notes: string;
}

const CODE_PATTERN = /^[A-Za-z0-9._-]+$/;

function emptyForm(): RollupForm {
  const year = new Date().getFullYear();

  return {
    code: '',
    name: '',
    fiscal_year: year,
    effective_from: `${year}-01-01`,
    effective_to: '',
    valuation_standard: 'italian_oic13_tuir',
    item_ids: [],
    notes: '',
  };
}

/**
 * Standard cost rollup explorer: the versions (simulated, frozen active, archived), the form that runs or recalculates a rollup, the hierarchical
 * cost tree of the bill of materials with its operations, and the composition of the standard cost of the selected root item.
 */
@Component({
  selector: 'app-mfc-rollup',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    MfcCostCompositionComponent,
    MfcErrorComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      [title]="'manufacturing.costing.rollup.title' | translate"
      [subtitle]="'manufacturing.costing.rollup.subtitle' | translate"
    />
    <app-mfc-error />

    <div class="mfc-toolbar" data-testid="mfc-version-bar">
      <nz-select
        class="mfc-version"
        nzShowSearch
        [nzPlaceHolder]="'manufacturing.costing.rollup.version' | translate"
        [ngModel]="store.selectedVersionId()"
        (ngModelChange)="onSelect($event)"
        [attr.aria-label]="'manufacturing.costing.rollup.version' | translate"
        data-testid="mfc-version-select"
      >
        @for (v of store.versions(); track v.id) {
          <nz-option [nzValue]="v.id" [nzLabel]="v.code + ' · ' + v.name" />
        }
      </nz-select>
      @if (store.selectedVersion(); as version) {
        <nz-tag [nzColor]="statusColor(version)" data-testid="mfc-version-status">
          {{ 'manufacturing.costing.enum.version_status.' + version.status | translate }}
        </nz-tag>
        @if (canFreezeVersion && freezable(version)) {
          <button
            nz-button
            nzType="primary"
            (click)="confirmFreeze(version)"
            data-testid="mfc-freeze"
          >
            {{ 'manufacturing.costing.rollup.freeze' | translate }}
          </button>
        }
        @if (canFreezeVersion && archivable(version)) {
          <button nz-button (click)="confirmArchive(version)" data-testid="mfc-archive">
            {{ 'manufacturing.costing.rollup.archive' | translate }}
          </button>
        }
        @if (canWrite && freezable(version)) {
          <button nz-button nzDanger (click)="confirmDelete(version)" data-testid="mfc-delete">
            {{ 'manufacturing.costing.rollup.delete' | translate }}
          </button>
        }
      }
    </div>

    @if (store.selectedVersion(); as version) {
      <div class="mfc-summary" data-testid="mfc-version-summary">
        <span
          >{{ 'manufacturing.costing.rollup.summary.standard' | translate }}:
          <strong>{{
            'manufacturing.costing.enum.standard.' + version.valuation_standard | translate
          }}</strong></span
        >
        <span
          >{{ 'manufacturing.costing.rollup.summary.items' | translate }}:
          <strong>{{ version.items_count }}</strong></span
        >
        <span
          >{{ 'manufacturing.costing.rollup.summary.nodes' | translate }}:
          <strong>{{ version.nodes_count }}</strong></span
        >
        <span
          >{{ 'manufacturing.costing.rollup.summary.total' | translate }}:
          <strong
            >{{ version.total_standard_value | number: '1.2-2' }}
            {{ version.currency_code }}</strong
          ></span
        >
        @if (version.calculated_at) {
          <span
            >{{ 'manufacturing.costing.rollup.summary.calculated' | translate }}:
            <strong>{{ version.calculated_at | date: 'short' }}</strong></span
          >
        }
        @if (version.frozen_at) {
          <span
            >{{ 'manufacturing.costing.rollup.summary.frozen' | translate }}:
            <strong>{{ version.frozen_at | date: 'short' }}</strong></span
          >
        }
      </div>
    }

    @if (canWrite) {
      <nz-card
        class="mfc-card"
        [nzTitle]="'manufacturing.costing.rollup.form.title' | translate"
        data-testid="mfc-rollup-form"
      >
        <div class="mfc-form">
          <label>
            <span>{{ 'manufacturing.costing.rollup.field.code' | translate }}</span>
            <input
              nz-input
              [ngModel]="form().code"
              (ngModelChange)="patch({ code: $event })"
              data-testid="mfc-code"
            />
          </label>
          <label>
            <span>{{ 'manufacturing.costing.rollup.field.name' | translate }}</span>
            <input
              nz-input
              [ngModel]="form().name"
              (ngModelChange)="patch({ name: $event })"
              data-testid="mfc-name"
            />
          </label>
          <label>
            <span>{{ 'manufacturing.costing.rollup.field.fiscal_year' | translate }}</span>
            <nz-select
              [ngModel]="form().fiscal_year"
              (ngModelChange)="patch({ fiscal_year: $event })"
            >
              @for (year of years; track year) {
                <nz-option [nzValue]="year" [nzLabel]="'' + year" />
              }
            </nz-select>
          </label>
          <label>
            <span>{{ 'manufacturing.costing.rollup.field.effective_from' | translate }}</span>
            <input
              nz-input
              type="date"
              [ngModel]="form().effective_from"
              (ngModelChange)="patch({ effective_from: $event })"
              data-testid="mfc-from"
            />
          </label>
          <label>
            <span>{{ 'manufacturing.costing.rollup.field.effective_to' | translate }}</span>
            <input
              nz-input
              type="date"
              [ngModel]="form().effective_to"
              (ngModelChange)="patch({ effective_to: $event })"
            />
          </label>
          <label>
            <span>{{ 'manufacturing.costing.rollup.field.standard' | translate }}</span>
            <nz-select
              [ngModel]="form().valuation_standard"
              (ngModelChange)="patch({ valuation_standard: $event })"
              data-testid="mfc-standard"
            >
              @for (standard of standards; track standard) {
                <nz-option
                  [nzValue]="standard"
                  [nzLabel]="'manufacturing.costing.enum.standard.' + standard | translate"
                />
              }
            </nz-select>
          </label>
          <label class="wide">
            <span>{{ 'manufacturing.costing.rollup.field.items' | translate }}</span>
            <nz-select
              nzMode="multiple"
              nzShowSearch
              nzAllowClear
              [nzPlaceHolder]="'manufacturing.costing.rollup.field.items_hint' | translate"
              [ngModel]="form().item_ids"
              (ngModelChange)="patch({ item_ids: $event })"
              data-testid="mfc-items"
            >
              @for (item of store.items(); track item.id) {
                <nz-option [nzValue]="item.id" [nzLabel]="item.code + ' · ' + item.name" />
              }
            </nz-select>
          </label>
          <label class="wide">
            <span>{{ 'manufacturing.costing.rollup.field.notes' | translate }}</span>
            <input nz-input [ngModel]="form().notes" (ngModelChange)="patch({ notes: $event })" />
          </label>
        </div>
        <div class="mfc-actions">
          <button
            nz-button
            nzType="primary"
            [disabled]="!canRun()"
            [nzLoading]="store.loading()"
            (click)="run()"
            data-testid="mfc-run"
          >
            {{ 'manufacturing.costing.rollup.run' | translate }}
          </button>
          @if (store.selectedVersion(); as version) {
            @if (freezable(version)) {
              <button
                nz-button
                [disabled]="!canRecalculate()"
                [nzLoading]="store.loading()"
                (click)="recalculate(version)"
                data-testid="mfc-recalculate"
              >
                {{ 'manufacturing.costing.rollup.recalculate' | translate }}
              </button>
            }
          }
        </div>
      </nz-card>
    }

    @if (store.selectedVersion() === null) {
      <nz-empty
        [nzNotFoundContent]="'manufacturing.costing.rollup.noVersions' | translate"
        data-testid="mfc-no-version"
      />
    } @else {
      <nz-card class="mfc-card" [nzTitle]="'manufacturing.costing.rollup.tree.title' | translate">
        <div class="mfc-toolbar">
          <nz-select
            class="mfc-root"
            nzShowSearch
            nzAllowClear
            [nzPlaceHolder]="'manufacturing.costing.rollup.allRoots' | translate"
            [ngModel]="store.rootItemId()"
            (ngModelChange)="store.selectRoot($event ?? null)"
            [attr.aria-label]="'manufacturing.costing.rollup.root' | translate"
            data-testid="mfc-root-select"
          >
            @for (root of store.roots(); track root.itemId) {
              <nz-option [nzValue]="root.itemId" [nzLabel]="root.label" />
            }
          </nz-select>
          <button nz-button (click)="expandAll()" data-testid="mfc-expand-all">
            {{ 'manufacturing.costing.rollup.expandAll' | translate }}
          </button>
          <button nz-button (click)="collapseAll()" data-testid="mfc-collapse-all">
            {{ 'manufacturing.costing.rollup.collapseAll' | translate }}
          </button>
        </div>

        @if (focus(); as focused) {
          <h4>
            {{ 'manufacturing.costing.rollup.composition.title' | translate }}: {{ focused.label }}
          </h4>
          <app-mfc-cost-composition
            [parts]="focused"
            [label]="'manufacturing.costing.rollup.composition.title' | translate"
          />
        }

        <nz-table
          [nzData]="rows()"
          [nzShowPagination]="false"
          nzSize="small"
          [nzScroll]="{ x: '1180px' }"
          data-testid="mfc-tree"
        >
          <thead>
            <tr>
              <th>{{ 'manufacturing.costing.rollup.col.node' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.bucket.material' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.bucket.labor' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.rollup.col.machine' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.bucket.subcontracting' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.rollup.col.overhead' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.rollup.col.credit' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.rollup.col.total' | translate }}</th>
              <th class="num">{{ 'manufacturing.costing.rollup.col.extended' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.node.id) {
              <tr
                [attr.data-testid]="'mfc-node-' + row.node.id"
                [class.operation]="row.node.node_type === 'operation'"
              >
                <td>
                  <span class="indent" [style.padding-left.px]="row.depth * 20">
                    @if (row.hasChildren) {
                      <button
                        nz-button
                        nzType="text"
                        nzSize="small"
                        [attr.aria-expanded]="row.expanded"
                        [attr.aria-label]="row.node.label ?? ''"
                        (click)="toggle(row.node.id)"
                        data-testid="mfc-toggle"
                      >
                        {{ row.expanded ? '▾' : '▸' }}
                      </button>
                    } @else {
                      <span class="spacer"></span>
                    }
                    {{ row.node.label }}
                  </span>
                  <nz-tag class="level">
                    {{
                      'manufacturing.costing.rollup.level' | translate: { level: row.node.level }
                    }}
                  </nz-tag>
                  <nz-tag>{{
                    'manufacturing.costing.enum.node_type.' + row.node.node_type | translate
                  }}</nz-tag>
                </td>
                <td class="num">{{ row.node.component_material_cost | number: '1.2-4' }}</td>
                <td class="num">{{ row.node.direct_labor_cost | number: '1.2-4' }}</td>
                <td class="num">{{ row.node.machine_run_and_setup_cost | number: '1.2-4' }}</td>
                <td class="num">{{ row.node.subcontracting_cost | number: '1.2-4' }}</td>
                <td class="num">
                  {{ row.node.manufacturing_overhead_surcharge | number: '1.2-4' }}
                </td>
                <td class="num">{{ row.node.co_product_by_product_credit | number: '1.2-4' }}</td>
                <td class="num strong">
                  {{ row.node.total_standard_unit_cost | number: '1.2-4' }}
                </td>
                <td class="num">{{ row.node.extended_cost | number: '1.2-2' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    }
  `,
  styles: [
    `
      .mfc-toolbar {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        align-items: center;
        margin-bottom: 16px;
      }
      .mfc-version {
        min-width: 320px;
      }
      .mfc-root {
        min-width: 280px;
      }
      .mfc-summary {
        display: flex;
        flex-wrap: wrap;
        gap: 8px 24px;
        margin-bottom: 16px;
        font-size: 13px;
      }
      .mfc-card {
        margin-bottom: 16px;
        display: block;
      }
      .mfc-form {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
        gap: 12px;
      }
      .mfc-form label {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 12px;
      }
      .mfc-form .wide {
        grid-column: span 2;
      }
      .mfc-form nz-select {
        width: 100%;
      }
      .mfc-actions {
        display: flex;
        gap: 12px;
        margin-top: 16px;
      }
      .num {
        text-align: right;
        white-space: nowrap;
      }
      .strong {
        font-weight: 600;
      }
      .operation {
        background: rgba(250, 173, 20, 0.06);
      }
      .spacer {
        display: inline-block;
        width: 24px;
      }
      .level {
        margin-left: 8px;
      }
    `,
  ],
})
export class MfcRollupComponent implements OnInit {
  protected readonly store = inject(ManufacturingCostingStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly permissions = inject(PermissionsService);

  protected readonly canWrite = this.permissions.canWrite(MFC_MODULE);
  protected readonly canFreezeVersion = this.permissions.canWrite(MFC_FREEZE_MODULE);
  protected readonly standards = MFC_STANDARDS;
  protected readonly years = yearOptions();
  protected readonly form = signal<RollupForm>(emptyForm());
  protected readonly expanded = signal<ReadonlySet<string>>(new Set<string>());

  protected readonly rows = computed(() => flattenTree(this.store.treeNodes(), this.expanded()));
  /** The root node whose cost composition is shown: the selected root, else the first tree. */
  protected readonly focus = computed(() => {
    const root = this.store.treeNodes()[0]?.node;

    return root === undefined ? null : { ...root, label: root.label ?? '' };
  });

  protected readonly canRun = computed(() => this.isValid(true));
  protected readonly canRecalculate = computed(() => this.isValid(false));

  async ngOnInit(): Promise<void> {
    await this.store.loadLookups();
    await this.store.loadVersions();
    await this.store.loadTree();
    this.afterTreeChange();
  }

  protected statusColor(version: MfcVersion): string {
    return versionStatusColor(version.status);
  }

  protected freezable(version: MfcVersion): boolean {
    return canFreeze(version.status);
  }

  protected archivable(version: MfcVersion): boolean {
    return canArchive(version.status);
  }

  protected patch(change: Partial<RollupForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected toggle(id: string): void {
    this.expanded.update((current) => {
      const next = new Set(current);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  protected expandAll(): void {
    this.expanded.set(new Set(expandableIds(this.store.treeNodes())));
  }

  protected collapseAll(): void {
    this.expanded.set(new Set<string>());
  }

  protected async onSelect(id: string | null): Promise<void> {
    await this.store.selectVersion(id);
    this.afterTreeChange();
  }

  protected async run(): Promise<void> {
    const version = await this.store.runRollup(this.payload());

    if (version !== null) {
      this.afterTreeChange();
      this.message.success(this.i18n.translate('manufacturing.costing.message.rolled_up'));
    }
  }

  protected async recalculate(version: MfcVersion): Promise<void> {
    const full = this.payload();

    const recalculated = await this.store.recalculate(version.id, {
      name: full.name,
      fiscal_year: full.fiscal_year,
      effective_from: full.effective_from,
      effective_to: full.effective_to,
      valuation_standard: full.valuation_standard,
      item_ids: full.item_ids,
      notes: full.notes,
    });

    if (recalculated !== null) {
      this.afterTreeChange();
      this.message.success(this.i18n.translate('manufacturing.costing.message.rolled_up'));
    }
  }

  protected confirmFreeze(version: MfcVersion): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('manufacturing.costing.rollup.freezeConfirmTitle'),
      nzContent: this.i18n.translate('manufacturing.costing.rollup.freezeConfirmText'),
      nzOkText: this.i18n.translate('manufacturing.costing.rollup.freeze'),
      nzCancelText: this.i18n.translate('manufacturing.costing.action.cancel'),
      nzOnOk: async () => {
        if (await this.store.freeze(version.id)) {
          this.message.success(this.i18n.translate('manufacturing.costing.message.frozen'));
        }
      },
    });
  }

  protected confirmArchive(version: MfcVersion): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('manufacturing.costing.rollup.archiveConfirmTitle'),
      nzContent: this.i18n.translate('manufacturing.costing.rollup.archiveConfirmText'),
      nzOkText: this.i18n.translate('manufacturing.costing.rollup.archive'),
      nzCancelText: this.i18n.translate('manufacturing.costing.action.cancel'),
      nzOnOk: async () => {
        if (await this.store.archive(version.id)) {
          this.message.success(this.i18n.translate('manufacturing.costing.message.archived'));
        }
      },
    });
  }

  protected confirmDelete(version: MfcVersion): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('manufacturing.costing.rollup.deleteConfirmTitle'),
      nzContent: this.i18n.translate('manufacturing.costing.rollup.deleteConfirmText'),
      nzOkText: this.i18n.translate('manufacturing.costing.rollup.delete'),
      nzCancelText: this.i18n.translate('manufacturing.costing.action.cancel'),
      nzOkDanger: true,
      nzOnOk: async () => {
        if (await this.store.deleteVersion(version.id)) {
          this.afterTreeChange();
          this.message.success(this.i18n.translate('manufacturing.costing.message.deleted'));
        }
      },
    });
  }

  /** After the tree changed the form follows the selected version and the first levels are open. */
  private afterTreeChange(): void {
    const version = this.store.selectedVersion();

    if (version !== null) {
      this.form.set({
        code: version.code,
        name: version.name,
        fiscal_year: version.fiscal_year,
        effective_from: version.effective_from,
        effective_to: version.effective_to ?? '',
        valuation_standard: version.valuation_standard,
        item_ids: [...version.root_item_ids],
        notes: version.notes ?? '',
      });
    }

    this.expanded.set(new Set(this.store.treeNodes().map((tree) => tree.node.id)));
  }

  private isValid(withCode: boolean): boolean {
    const form = this.form();

    return (
      (!withCode || CODE_PATTERN.test(form.code)) &&
      form.name.trim() !== '' &&
      form.effective_from !== '' &&
      (form.effective_to === '' || form.effective_to >= form.effective_from)
    );
  }

  private payload(): MfcRunPayload {
    const form = this.form();

    return {
      code: form.code.trim(),
      name: form.name.trim(),
      fiscal_year: form.fiscal_year,
      effective_from: form.effective_from,
      effective_to: form.effective_to === '' ? null : form.effective_to,
      valuation_standard: form.valuation_standard,
      item_ids: form.item_ids,
      notes: form.notes.trim() === '' ? null : form.notes.trim(),
    };
  }
}
