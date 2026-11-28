import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PermissionsService, SoMapModule, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PlantPickerComponent } from './plant-picker.component';
import { SOLAR_OM_STYLES } from './solar-om.styles';
import { SolarOmStore } from './solar-om.store';
import { dateParam, MODULE_STATE_COLOR, MODULE_STATES, SOLAR_OM_MODULE } from './solar-om.util';

export interface MapTable {
  key: string;
  stringCode: string;
  tableCode: string;
  rows: SoMapModule[][];
}

/** Groups the modules of the thermographic map by string and table, each table as rows of modules ordered by column. */
export function mapTables(modules: SoMapModule[]): MapTable[] {
  const tables = new Map<string, MapTable>();

  for (const module of modules) {
    const key = `${module.string_code ?? '-'}|${module.table_code}`;
    let table = tables.get(key);

    if (table === undefined) {
      table = {
        key,
        stringCode: module.string_code ?? '-',
        tableCode: module.table_code,
        rows: [],
      };
      tables.set(key, table);
    }

    (table.rows[module.row_index] ??= []).push(module);
  }

  return [...tables.values()].map((table) => ({
    ...table,
    rows: table.rows
      .filter((row) => row !== undefined)
      .map((row) => [...row].sort((a, b) => a.col_index - b.col_index)),
  }));
}

/**
 * Interactive thermographic map of the field (CEI EN 62446-3): the modules of every table coloured by their thermal state
 * (healthy green, hot spot red, bypass diode orange, PID / delamination yellow, open string grey). A defective module opens the
 * inspection drawer with its exact place, serial number, flash test, the thermal and visual images, the field work order and
 * the manufacturer warranty (RMA) dossier. A report import wizard feeds the map.
 */
@Component({
  selector: 'app-solar-thermography',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    PlantPickerComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
  ],
  providers: [SolarOmStore],
  styles: [SOLAR_OM_STYLES],
  template: `
    <app-page-header [title]="'PAGE_TITLE.SOLAR_OM_THERMOGRAPHY' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <div class="toolbar">
      <app-solar-plant-picker
        [plants]="store.plants()"
        [value]="store.plantId()"
        (changed)="selectPlant($event)"
      ></app-solar-plant-picker>
      <label class="field">
        <span>{{ 'solarOm.field.inspection' | translate }}</span>
        <nz-select
          [ngModel]="store.inspectionId()"
          (ngModelChange)="selectInspection($event)"
          data-testid="inspection-select"
        >
          @for (inspection of store.inspections(); track inspection.id) {
            <nz-option
              [nzValue]="inspection.id"
              [nzLabel]="inspection.code + ' — ' + inspection.inspected_on"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'solarOm.field.inverter' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="inverterId()"
          (ngModelChange)="selectInverter($event ?? null)"
        >
          @for (inverter of inverters(); track inverter.id) {
            <nz-option [nzValue]="inverter.id" [nzLabel]="inverter.code"></nz-option>
          }
        </nz-select>
      </label>
      @if (canWrite) {
        <button nz-button nzType="primary" type="button" (click)="openImport()">
          {{ 'solarOm.action.importReport' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.map(); as map) {
        @if (map.inspection === null) {
          <nz-empty [nzNotFoundContent]="'solarOm.empty.inspections' | translate"></nz-empty>
        } @else {
          <p>
            {{
              'solarOm.thermography.summary'
                | translate
                  : {
                      code: map.inspection.code,
                      date: map.inspection.inspected_on,
                      defects: map.inspection.defects_count,
                      mapped: map.inspection.mapped_count,
                    }
            }}
            <nz-tag>{{ map.inspection.standard }}</nz-tag>
          </p>
          <div class="legend" data-testid="legend">
            @for (state of states; track state) {
              <span class="legend-item">
                <span class="swatch" [style.background]="colors[state]"></span>
                {{ 'solarOm.moduleState.' + state | translate }} ({{ map.counts[state] }})
              </span>
            }
          </div>
          @if (map.truncated) {
            <nz-alert
              class="feedback"
              nzType="info"
              nzShowIcon
              [nzMessage]="'solarOm.thermography.truncated' | translate"
            ></nz-alert>
          }
          @for (table of tables(); track table.key) {
            <div class="table-block">
              <div class="table-title">{{ table.stringCode }} · {{ table.tableCode }}</div>
              @for (row of table.rows; track $index) {
                <div class="module-row">
                  @for (module of row; track module.id) {
                    <button
                      type="button"
                      class="module"
                      data-testid="module"
                      [class.clickable]="module.defect_id !== null"
                      [style.background]="colors[module.state]"
                      [attr.title]="module.serial_number + ' #' + module.position"
                      [attr.aria-label]="
                        module.serial_number +
                        ' — ' +
                        ('solarOm.moduleState.' + module.state | translate)
                      "
                      [disabled]="module.defect_id === null"
                      (click)="open(module)"
                    ></button>
                  }
                </div>
              }
            </div>
          }
        }
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="store.defect() !== null"
      [nzWidth]="560"
      [nzTitle]="'solarOm.drawer.title' | translate"
      (nzOnClose)="store.closeDefect()"
    >
      <ng-container *nzDrawerContent>
        @if (store.defect(); as defect) {
          <p class="mono" data-testid="defect-location">{{ location() }}</p>
          <p>
            <nz-tag nzColor="red">{{
              'solarOm.defectType.' + defect.defect_type | translate
            }}</nz-tag>
            <nz-tag>{{ 'solarOm.iecClass.' + defect.severity | translate }}</nz-tag>
            @if (defect.delta_t_c !== null) {
              <nz-tag nzColor="volcano">ΔT {{ defect.delta_t_c }} °C</nz-tag>
            }
            @if (defect.max_temp_c !== null) {
              <nz-tag>{{ defect.max_temp_c }} °C max</nz-tag>
            }
          </p>

          <div class="images">
            <figure>
              <img
                [src]="defect.thermal_image_url ?? ''"
                [alt]="'solarOm.drawer.thermal' | translate"
              />
              <figcaption>{{ 'solarOm.drawer.thermal' | translate }}</figcaption>
            </figure>
            <figure>
              <img [src]="defect.rgb_image_url ?? ''" [alt]="'solarOm.drawer.rgb' | translate" />
              <figcaption>{{ 'solarOm.drawer.rgb' | translate }}</figcaption>
            </figure>
          </div>

          @if (defect.module; as module) {
            <nz-descriptions
              class="section"
              nzBordered
              nzSize="small"
              [nzColumn]="1"
              [nzTitle]="'solarOm.drawer.module' | translate"
            >
              <nz-descriptions-item [nzTitle]="'solarOm.field.serial' | translate"
                ><span class="mono">{{ module.serial_number }}</span></nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="'solarOm.field.manufacturer' | translate"
                >{{ module.manufacturer }} {{ module.model }}</nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="'solarOm.drawer.flashTest' | translate">
                Pmax {{ module.flash_test_pmax_wp }} Wp · Voc {{ module.flash_test_voc }} V · Isc
                {{ module.flash_test_isc }} A · Vmpp {{ module.flash_test_vmpp }} V · Impp
                {{ module.flash_test_impp }} A
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'solarOm.field.installation' | translate"
                >{{ module.installation_date }} ({{ module.warranty_years }}
                {{ 'solarOm.unit.years' | translate }})</nz-descriptions-item
              >
            </nz-descriptions>
          } @else {
            <nz-alert
              class="section"
              nzType="warning"
              nzShowIcon
              [nzMessage]="'solarOm.drawer.unmapped' | translate"
            ></nz-alert>
          }

          <nz-descriptions class="section" nzBordered nzSize="small" [nzColumn]="1">
            <nz-descriptions-item [nzTitle]="'solarOm.drawer.workOrder' | translate">
              @if (defect.work_order; as order) {
                <span data-testid="work-order"
                  >{{ order.code }} —
                  {{ 'solarOm.workOrderStatus.' + order.status | translate }}</span
                >
              } @else {
                —
              }
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'solarOm.drawer.rma' | translate">
              <span data-testid="rma-status">{{
                'solarOm.rmaStatus.' + defect.rma_status | translate
              }}</span>
              @if (defect.rma_dossier; as dossier) {
                <span class="mono"> {{ dossier['reference'] }}</span>
              }
            </nz-descriptions-item>
          </nz-descriptions>

          @if (canWrite) {
            <div class="actions">
              <button
                nz-button
                nzType="primary"
                type="button"
                data-testid="create-work-order"
                [disabled]="store.saving() || defect.work_order !== null"
                (click)="createWorkOrder(defect.id)"
              >
                {{ 'solarOm.action.createWorkOrder' | translate }}
              </button>
              <button
                nz-button
                type="button"
                data-testid="generate-rma"
                [disabled]="store.saving() || defect.module === null"
                (click)="generateRma(defect.id)"
              >
                {{ 'solarOm.action.generateRma' | translate }}
              </button>
            </div>
          }
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="importing()"
      [nzTitle]="'solarOm.import.title' | translate"
      [nzOkText]="'solarOm.action.import' | translate"
      [nzOkLoading]="store.saving()"
      [nzOkDisabled]="csv().trim() === ''"
      [nzWidth]="640"
      (nzOnOk)="runImport()"
      (nzOnCancel)="importing.set(false)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'solarOm.import.help' | translate }}</p>
        <div class="grid">
          <label class="field">
            <span>{{ 'solarOm.field.inspectedOn' | translate }}</span>
            <nz-date-picker
              [ngModel]="inspectedOn()"
              (ngModelChange)="inspectedOn.set($event)"
            ></nz-date-picker>
          </label>
          <label class="field">
            <span>{{ 'solarOm.field.operator' | translate }}</span>
            <input nz-input [ngModel]="operator()" (ngModelChange)="operator.set($event)" />
          </label>
          <label class="field">
            <span>{{ 'solarOm.field.drone' | translate }}</span>
            <input nz-input [ngModel]="drone()" (ngModelChange)="drone.set($event)" />
          </label>
        </div>
        <label class="field section">
          <span>{{ 'solarOm.import.file' | translate }}</span>
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            data-testid="import-file"
            (change)="readFile($event)"
          />
        </label>
        <label class="field">
          <span>{{ 'solarOm.import.csv' | translate }}</span>
          <textarea
            nz-input
            rows="8"
            class="mono"
            [ngModel]="csv()"
            (ngModelChange)="csv.set($event)"
          ></textarea>
        </label>
        @if (importError(); as key) {
          <nz-alert
            class="section"
            nzType="error"
            nzShowIcon
            [nzMessage]="key | translate: importContext()"
          ></nz-alert>
        }
        @if (importResult(); as result) {
          <nz-alert
            class="section"
            nzType="success"
            nzShowIcon
            data-testid="import-result"
            [nzMessage]="
              'solarOm.import.result'
                | translate
                  : {
                      defects: result.defects,
                      mapped: result.mapped,
                      workOrders: result.work_orders,
                      dossiers: result.rma_dossiers,
                    }
            "
          ></nz-alert>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class ThermographyComponent implements OnInit {
  protected readonly store = inject(SolarOmStore);
  private readonly permissions = inject(PermissionsService);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = this.permissions.canWrite(SOLAR_OM_MODULE);
  protected readonly states = MODULE_STATES;
  protected readonly colors = MODULE_STATE_COLOR;
  protected readonly inverterId = signal<string | null>(null);
  protected readonly importing = signal(false);
  protected readonly inspectedOn = signal<Date>(new Date());
  protected readonly operator = signal('');
  protected readonly drone = signal('');
  protected readonly csv = signal('');
  protected readonly importError = signal<string | null>(null);
  protected readonly importContext = signal<Record<string, string | number>>({});
  protected readonly importResult = signal<{
    defects: number;
    mapped: number;
    work_orders: number;
    rma_dossiers: number;
  } | null>(null);

  protected readonly tables = computed(() => mapTables(this.store.map()?.modules ?? []));
  protected readonly inverters = computed(() =>
    (this.store.twin()?.subfields ?? []).flatMap((subfield) => [
      ...subfield.inverters,
      ...subfield.cabins.flatMap((cabin) => cabin.inverters),
    ]),
  );
  protected readonly location = computed(() => {
    const location = this.store.defect()?.location;
    if (!location) {
      return '';
    }

    return [
      location.inverter,
      location.string,
      location.table,
      location.module_position === null ? null : `#${location.module_position}`,
    ]
      .filter((part) => part !== null && part !== '')
      .join(' — ');
  });

  async ngOnInit(): Promise<void> {
    await this.store.loadPlants();
    const requested = this.route.snapshot.queryParamMap.get('plant');
    if (requested) {
      this.store.selectPlant(requested);
    }
    await this.reload();
  }

  protected async selectPlant(plantId: string | null): Promise<void> {
    this.store.selectPlant(plantId);
    this.inverterId.set(null);
    await this.reload();
  }

  protected async selectInspection(inspectionId: string | null): Promise<void> {
    this.store.selectInspection(inspectionId);
    await this.store.loadMap(this.inverterId());
  }

  protected async selectInverter(inverterId: string | null): Promise<void> {
    this.inverterId.set(inverterId);
    await this.store.loadMap(inverterId);
  }

  protected open(module: SoMapModule): void {
    if (module.defect_id !== null) {
      void this.store.openDefect(module.defect_id);
    }
  }

  protected openImport(): void {
    this.importError.set(null);
    this.importResult.set(null);
    this.importing.set(true);
  }

  protected async readFile(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.item(0);
    if (file) {
      this.csv.set(await file.text());
    }
  }

  protected async runImport(): Promise<void> {
    this.importError.set(null);
    const result = await this.store.importReport({
      inspected_on: dateParam(this.inspectedOn()),
      operator: this.operator() || null,
      drone_model: this.drone() || null,
      csv: this.csv(),
    });
    if (result.ok && result.value) {
      this.importResult.set(result.value);
      this.message.success(this.i18n.translate('solarOm.message.imported'));
    } else {
      this.importError.set(result.errorKey);
      this.importContext.set(result.context);
    }
  }

  protected async createWorkOrder(defectId: string): Promise<void> {
    const result = await this.store.createWorkOrder(defectId);
    this.notify(result.ok, 'solarOm.message.workOrderCreated', result.errorKey, result.context);
  }

  protected async generateRma(defectId: string): Promise<void> {
    const result = await this.store.generateRma(defectId);
    this.notify(result.ok, 'solarOm.message.rmaGenerated', result.errorKey, result.context);
    if (result.ok) {
      await this.store.loadMap(this.inverterId());
    }
  }

  private async reload(): Promise<void> {
    await Promise.all([this.store.loadTwin(), this.store.loadInspections()]);
    await this.store.loadMap(this.inverterId());
  }

  private notify(
    ok: boolean,
    successKey: string,
    errorKey: string | null,
    context: Record<string, string | number>,
  ): void {
    if (ok) {
      this.message.success(this.i18n.translate(successKey));
    } else {
      this.message.error(this.i18n.translate(errorKey ?? 'solarOm.error.generic', context));
    }
  }
}
