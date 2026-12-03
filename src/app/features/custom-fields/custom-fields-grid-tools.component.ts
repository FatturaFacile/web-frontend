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
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDropdownModule } from 'ng-zorro-antd/dropdown';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopoverModule } from 'ng-zorro-antd/popover';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  CfDefinition,
  CfEntity,
  CfGridFilter,
  customFieldFilterRecord,
  CustomFieldsApiService,
} from '@core';
import { downloadBlob, TableColumnDef, TranslatePipe } from '@shared';
import { CustomFieldsFormStore } from './custom-fields.stores';
import { displayValue } from './custom-fields.util';

const FILTER_OPERATORS: CfGridFilter['operator'][] = [
  'eq',
  'neq',
  'gt',
  'gte',
  'lt',
  'lte',
  'like',
  'in',
  'empty',
  'not_empty',
];

const storageKey = (entity: CfEntity): string => `cf-grid-columns:${entity}`;

/**
 * Toolbar of an entity grid for its custom fields: switch the custom field columns on and off (remembered per browser), filter the list by custom fields
 * and export the list (CSV or Excel) with the columns shown and the filters applied. The host grid appends `columns()` to its own columns
 * (see `customFieldColumns`) and sends `filters()` with its list request.
 * Usage: `<app-cf-grid-tools entity="customer" (columnsChange)="cfColumns.set($event)" (filtersChange)="facade.setFilter({ cf_filter: $event })" />`.
 */
@Component({
  selector: 'app-cf-grid-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDropdownModule,
    NzInputModule,
    NzPopoverModule,
    NzSelectModule,
    TranslatePipe,
  ],
  template: `
    @if (definitions().length > 0) {
      <div class="cf-tools">
        <button
          nz-button
          type="button"
          nz-popover
          [nzPopoverContent]="columnsTpl"
          nzPopoverTrigger="click"
          nzPopoverPlacement="bottomRight"
        >
          {{ 'CUSTOM_FIELDS.UI.grid_columns' | translate }} ({{ columns().length }})
        </button>
        <button
          nz-button
          type="button"
          nz-popover
          [nzPopoverContent]="filtersTpl"
          nzPopoverTrigger="click"
          nzPopoverPlacement="bottomRight"
        >
          {{ 'CUSTOM_FIELDS.UI.grid_filters' | translate }}
          @if (applied().length > 0) {
            ({{ applied().length }})
          }
        </button>
        <button
          nz-button
          type="button"
          nz-dropdown
          [nzDropdownMenu]="exportMenu"
          [disabled]="exporting()"
        >
          {{ 'CUSTOM_FIELDS.UI.grid_export' | translate }}
        </button>
      </div>
    }

    <ng-template #columnsTpl>
      <div class="cf-popover">
        @for (definition of definitions(); track definition.key) {
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            nz-checkbox
            [ngModel]="isShown(definition.key)"
            (ngModelChange)="toggle(definition.key, $event)"
            >{{ definition.label }}</label
          >
        }
      </div>
    </ng-template>

    <ng-template #filtersTpl>
      <div class="cf-popover cf-filters">
        @for (row of draft(); track $index; let index = $index) {
          <div class="cf-filter-row">
            <nz-select
              class="cf-filter-field"
              [ngModel]="row.key"
              (ngModelChange)="patch(index, { key: $event })"
              [nzPlaceHolder]="'CUSTOM_FIELDS.UI.rule_field' | translate"
            >
              @for (definition of definitions(); track definition.key) {
                <nz-option [nzValue]="definition.key" [nzLabel]="definition.label" />
              }
            </nz-select>
            <nz-select
              class="cf-filter-op"
              [ngModel]="row.operator"
              (ngModelChange)="patch(index, { operator: $event })"
            >
              @for (operator of operators; track operator) {
                <nz-option
                  [nzValue]="operator"
                  [nzLabel]="'CUSTOM_FIELDS.OP.' + operator | translate"
                />
              }
            </nz-select>
            @if (row.operator !== 'empty' && row.operator !== 'not_empty') {
              <input
                nz-input
                class="cf-filter-value"
                [ngModel]="row.value"
                (ngModelChange)="patch(index, { value: $event })"
                [placeholder]="'CUSTOM_FIELDS.UI.rule_value' | translate"
              />
            }
            <button
              nz-button
              nzType="text"
              nzDanger
              nzSize="small"
              type="button"
              (click)="removeRow(index)"
            >
              {{ 'CUSTOM_FIELDS.UI.rule_remove' | translate }}
            </button>
          </div>
        }
        <div class="cf-filter-actions">
          <button nz-button nzSize="small" type="button" (click)="addRow()">
            {{ 'CUSTOM_FIELDS.UI.rule_add_condition' | translate }}
          </button>
          <button nz-button nzSize="small" nzType="primary" type="button" (click)="apply()">
            {{ 'CUSTOM_FIELDS.UI.apply' | translate }}
          </button>
          <button nz-button nzSize="small" type="button" (click)="clear()">
            {{ 'CUSTOM_FIELDS.UI.clear' | translate }}
          </button>
        </div>
      </div>
    </ng-template>

    <nz-dropdown-menu #exportMenu="nzDropdownMenu">
      <ul nz-menu>
        <li nz-menu-item tabindex="0" (click)="export('csv')" (keydown.enter)="export('csv')">
          {{ 'CUSTOM_FIELDS.UI.export_csv' | translate }}
        </li>
        <li nz-menu-item tabindex="0" (click)="export('xlsx')" (keydown.enter)="export('xlsx')">
          {{ 'CUSTOM_FIELDS.UI.export_xlsx' | translate }}
        </li>
      </ul>
    </nz-dropdown-menu>
  `,
  styles: `
    .cf-tools {
      display: inline-flex;
      gap: 8px;
    }
    .cf-popover {
      display: flex;
      flex-direction: column;
      gap: 8px;
      min-width: 240px;
    }
    .cf-filter-row,
    .cf-filter-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .cf-filter-field {
      min-width: 150px;
    }
    .cf-filter-op {
      min-width: 150px;
    }
    .cf-filter-value {
      width: 140px;
    }
  `,
})
export class CustomFieldsGridToolsComponent {
  private readonly forms = inject(CustomFieldsFormStore);
  private readonly api = inject(CustomFieldsApiService);

  readonly entity = input.required<CfEntity>();
  /** Standard columns of the host grid to include in the export (the API knows them by name). */
  readonly hostColumns = input<string[]>([]);
  readonly sort = input<string | null>(null);
  readonly columnsChange = output<CfDefinition[]>();
  readonly filtersChange = output<Record<string, string>>();

  protected readonly operators = FILTER_OPERATORS;
  protected readonly definitions = computed<CfDefinition[]>(
    () => this.forms.forms()[this.entity()]?.fields ?? [],
  );
  private readonly chosen = signal<Record<string, boolean>>({});
  protected readonly draft = signal<CfGridFilter[]>([]);
  protected readonly applied = signal<CfGridFilter[]>([]);
  protected readonly exporting = signal(false);

  /** The custom fields shown as columns: the choice of the user, or the fields flagged `show_in_grid` by the administrator. */
  readonly columns = computed<CfDefinition[]>(() => {
    const chosen = this.chosen();
    return this.definitions().filter((definition) =>
      definition.key in chosen ? chosen[definition.key] : definition.show_in_grid,
    );
  });

  constructor() {
    effect(() => {
      void this.forms.load(this.entity());
    });
    effect(() => {
      this.chosen.set(this.read(this.entity()));
    });
    effect(() => {
      this.columnsChange.emit(this.columns());
    });
  }

  protected isShown(key: string): boolean {
    return this.columns().some((definition) => definition.key === key);
  }

  protected toggle(key: string, shown: boolean): void {
    this.chosen.update((current) => ({ ...current, [key]: shown }));
    this.write(this.entity(), this.chosen());
  }

  protected addRow(): void {
    this.draft.update((rows) => [
      ...rows,
      { key: this.definitions()[0]?.key ?? '', operator: 'eq', value: '' },
    ]);
  }

  protected removeRow(index: number): void {
    this.draft.update((rows) => rows.filter((_, position) => position !== index));
  }

  protected patch(index: number, change: Partial<CfGridFilter>): void {
    this.draft.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  protected apply(): void {
    const rows = this.draft().filter((row) => row.key !== '');
    this.applied.set(rows);
    this.filtersChange.emit(customFieldFilterRecord(rows));
  }

  protected clear(): void {
    this.draft.set([]);
    this.applied.set([]);
    this.filtersChange.emit({});
  }

  protected export(format: 'csv' | 'xlsx'): void {
    this.exporting.set(true);
    const columns = [
      ...this.hostColumns(),
      ...this.columns().map((definition) => `cf.${definition.key}`),
    ];
    this.api.exportRecords(this.entity(), format, columns, this.applied(), this.sort()).subscribe({
      next: (blob) => {
        downloadBlob(blob, `${this.entity()}.${format}`);
        this.exporting.set(false);
      },
      error: () => this.exporting.set(false),
    });
  }

  private read(entity: CfEntity): Record<string, boolean> {
    try {
      return JSON.parse(globalThis.localStorage?.getItem(storageKey(entity)) ?? '{}') as Record<
        string,
        boolean
      >;
    } catch {
      return {};
    }
  }

  private write(entity: CfEntity, value: Record<string, boolean>): void {
    try {
      globalThis.localStorage?.setItem(storageKey(entity), JSON.stringify(value));
    } catch {
      // Remembering the columns is a convenience only.
    }
  }
}

/**
 * The shown custom fields as columns of the shared grid (`app-base-table`): header = the label of the field, value = the displayed value of the record
 * (formulas computed, references and options resolved by the API). The columns are not sortable in the grid; sort by custom field with the `cf_sort` param.
 */
export function customFieldColumns<
  TItem extends {
    custom_fields?: Record<string, unknown> | null;
    custom_fields_display?: Record<string, unknown> | null;
  },
>(definitions: CfDefinition[]): TableColumnDef<TItem>[] {
  return definitions.map((definition) => ({
    key: `cf_${definition.key}`,
    header: definition.label,
    sortable: false,
    valueGetter: (item: TItem) =>
      displayValue(
        definition,
        item.custom_fields?.[definition.key],
        item.custom_fields_display ?? {},
      ),
  }));
}
