import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  OM_BYPRODUCT_DESTINATIONS,
  OM_BYPRODUCT_TYPES,
  OM_SIAN_CAUSALS,
  OM_SIAN_STATUSES,
  OmByproductDestination,
  OmByproductType,
  OmExportFormat,
  OmSianCausal,
  OmSianMovement,
  OmSianStatus,
  PermissionsService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OliveLookupStore, OliveSianStore } from './olive-mill.stores';
import {
  categoryColor,
  deadlineColor,
  isTransmittable,
  OLIVE_MILL_MODULE,
  OmOutcome,
  sianStatusColor,
  spreadingPerHectare,
  toNumber,
} from './olive-mill.util';

/**
 * SIAN telematic oil register: every operation with the countdown to its six day deadline, the batch transmission and the XML / CSV file, the
 * protocol of the receipt; and the by-product register (pomace, olive pits, vegetation water spread on land, bran).
 */
@Component({
  selector: 'app-olive-mill-sian',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [OliveSianStore],
  styleUrl: './olive-mill.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OLIVE_MILL_SIAN' | translate"
      [subtitle]="'oliveMill.section.sianSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (notice(); as text) {
      <nz-alert
        class="feedback"
        nzType="success"
        nzShowIcon
        nzCloseable
        [nzMessage]="text | translate"
      ></nz-alert>
    }
    @if (failure(); as problem) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="problem.key | translate: problem.params"
      ></nz-alert>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'oliveMill.tab.register' | translate">
        @if (store.alerts(); as alerts) {
          @if (alerts.overdue > 0) {
            <nz-alert
              class="feedback"
              data-test="overdue-alert"
              nzType="error"
              nzShowIcon
              [nzMessage]="'oliveMill.alert.sianOverdue' | translate: { count: alerts.overdue }"
            ></nz-alert>
          }
          @if (alerts.due_soon > 0) {
            <nz-alert
              class="feedback"
              data-test="due-soon-alert"
              nzType="warning"
              nzShowIcon
              [nzMessage]="'oliveMill.alert.sianDueSoon' | translate: { count: alerts.due_soon }"
            ></nz-alert>
          }
        }
        @if (store.lastTransmission(); as result) {
          <nz-alert
            class="feedback"
            data-test="transmission-result"
            nzCloseable
            nzShowIcon
            [nzType]="result.accepted ? 'success' : 'error'"
            [nzMessage]="
              (result.accepted
                ? 'oliveMill.message.sianTransmitted'
                : 'oliveMill.message.sianNotTransmitted'
              ) | translate: { count: result.transmitted, protocol: result.protocol ?? '-' }
            "
            [nzDescription]="skippedList"
          ></nz-alert>
          <ng-template #skippedList>
            @for (skip of result.skipped; track skip.id) {
              <nz-tag nzColor="orange"
                >#{{ skip.progressive }}: {{ errorOf(skip.code) | translate }}</nz-tag
              >
            }
          </ng-template>
        }

        <div class="toolbar">
          <label class="field" for="om-r-status">
            <span>{{ 'oliveMill.filter.status' | translate }}</span>
            <nz-select
              nzId="om-r-status"
              nzAllowClear
              [(ngModel)]="status"
              (ngModelChange)="reload()"
            >
              @for (value of statuses; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'oliveMill.sianStatus.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="om-r-causal">
            <span>{{ 'oliveMill.filter.causal' | translate }}</span>
            <nz-select
              nzId="om-r-causal"
              nzAllowClear
              [(ngModel)]="causal"
              (ngModelChange)="reload()"
            >
              @for (value of causals; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="value + ' — ' + ('oliveMill.causal.' + value | translate)"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label
            class="field"
            for="om-r-pending"
            nzId="om-r-pending"
            nz-checkbox
            [(ngModel)]="pendingOnly"
            (ngModelChange)="reload()"
            >{{ 'oliveMill.filter.pendingOnly' | translate }}</label
          >
          <span class="spacer"></span>
          @if (canWrite) {
            <button nz-button type="button" data-test="export-xml" (click)="download('xml')">
              {{ 'oliveMill.action.exportXml' | translate }}
            </button>
            <button nz-button type="button" data-test="export-csv" (click)="download('csv')">
              {{ 'oliveMill.action.exportCsv' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="transmit"
              (click)="transmit()"
            >
              {{
                (selectedCount() > 0
                  ? 'oliveMill.action.transmitSelected'
                  : 'oliveMill.action.transmitAll'
                ) | translate: { count: selectedCount() }
              }}
            </button>
          }
        </div>

        <nz-spin [nzSpinning]="store.loading()">
          <nz-table #table nzSize="small" [nzData]="store.movements()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th scope="col"></th>
                <th scope="col">#</th>
                <th scope="col">{{ 'oliveMill.column.operationDate' | translate }}</th>
                <th scope="col">{{ 'oliveMill.column.causal' | translate }}</th>
                <th scope="col">{{ 'oliveMill.column.tanks' | translate }}</th>
                <th scope="col">{{ 'oliveMill.column.counterparty' | translate }}</th>
                <th scope="col" class="numeric">{{ 'oliveMill.column.quantityKg' | translate }}</th>
                <th scope="col">{{ 'oliveMill.column.category' | translate }}</th>
                <th scope="col">{{ 'oliveMill.column.deadline' | translate }}</th>
                <th scope="col">{{ 'oliveMill.column.status' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (row of table.data; track row.id) {
                <tr [attr.data-test]="'movement-' + row.id">
                  <td>
                    @if (transmittable(row)) {
                      <input
                        type="checkbox"
                        [attr.data-test]="'pick-' + row.id"
                        [checked]="selected().has(row.id)"
                        (change)="toggle(row.id)"
                      />
                    }
                  </td>
                  <td>{{ row.progressive }}</td>
                  <td>{{ row.operation_date | date: 'shortDate' }}</td>
                  <td>
                    <nz-tag>{{ row.causal }}</nz-tag>
                    <small class="hint">{{ 'oliveMill.causal.' + row.causal | translate }}</small>
                  </td>
                  <td>{{ row.from_tank_code ?? '-' }} → {{ row.to_tank_code ?? '-' }}</td>
                  <td>
                    {{ row.counterparty_name ?? '-' }}
                    <small class="hint">{{ row.counterparty_cuaa }}</small>
                  </td>
                  <td class="numeric">{{ num(row.quantity_kg) | number: '1.0-3' }}</td>
                  <td>
                    @if (row.category; as category) {
                      <nz-tag [nzColor]="color(category)">{{
                        'oliveMill.category.' + category | translate
                      }}</nz-tag>
                    }
                  </td>
                  <td>
                    @if (row.days_left !== null) {
                      <nz-tag
                        [nzColor]="deadline(row.alert_level)"
                        [attr.data-test]="'countdown-' + row.id"
                      >
                        {{
                          (row.days_left < 0
                            ? 'oliveMill.label.daysOverdue'
                            : 'oliveMill.label.daysLeft'
                          ) | translate: { count: absDays(row.days_left) }
                        }}
                      </nz-tag>
                    } @else {
                      {{ row.transmission_deadline | date: 'shortDate' }}
                    }
                  </td>
                  <td>
                    <nz-tag [nzColor]="statusColor(row.status)">{{
                      'oliveMill.sianStatus.' + row.status | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'receipt-' + row.id"
                      (click)="receipt.set(row)"
                    >
                      {{ 'oliveMill.action.receipt' | translate }}
                    </button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="11">{{ 'oliveMill.empty.movements' | translate }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'oliveMill.tab.byproducts' | translate" (nzClick)="loadByproducts()">
        <div class="toolbar">
          <label class="field" for="om-b-type">
            <span>{{ 'oliveMill.filter.byproductType' | translate }}</span>
            <nz-select
              nzId="om-b-type"
              nzAllowClear
              [(ngModel)]="byproductFilter"
              (ngModelChange)="loadByproducts()"
            >
              @for (value of byproductTypes; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'oliveMill.byproduct.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <span class="spacer"></span>
          @if (canWrite) {
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="new-byproduct"
              (click)="openByproduct()"
            >
              {{ 'oliveMill.action.newByproduct' | translate }}
            </button>
          }
        </div>
        <nz-table #bp nzSize="small" [nzData]="store.byproducts()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th scope="col">{{ 'oliveMill.column.operationDate' | translate }}</th>
              <th scope="col">{{ 'oliveMill.column.byproduct' | translate }}</th>
              <th scope="col" class="numeric">{{ 'oliveMill.column.quantity' | translate }}</th>
              <th scope="col">{{ 'oliveMill.column.destination' | translate }}</th>
              <th scope="col">{{ 'oliveMill.column.counterparty' | translate }}</th>
              <th scope="col">{{ 'oliveMill.column.transportDocument' | translate }}</th>
              <th scope="col">{{ 'oliveMill.column.parcel' | translate }}</th>
              <th scope="col" class="numeric">{{ 'oliveMill.column.perHectare' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of bp.data; track row.id) {
              <tr>
                <td>{{ row.movement_date | date: 'shortDate' }}</td>
                <td>{{ 'oliveMill.byproduct.' + row.byproduct_type | translate }}</td>
                <td class="numeric">{{ num(row.quantity) | number: '1.0-3' }} {{ row.unit }}</td>
                <td>
                  {{
                    row.destination_type
                      ? ('oliveMill.destination.' + row.destination_type | translate)
                      : '-'
                  }}
                </td>
                <td>{{ row.counterparty_name ?? '-' }}</td>
                <td>{{ row.transport_document ?? '-' }}</td>
                <td>{{ row.cadastral_parcel ?? '-' }}</td>
                <td class="numeric">
                  {{ row.m3_per_ha === null ? '-' : (num(row.m3_per_ha) | number: '1.0-3') }}
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="8">{{ 'oliveMill.empty.byproducts' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-modal
      [nzVisible]="receipt() !== null"
      [nzTitle]="'oliveMill.section.receipt' | translate"
      [nzFooter]="null"
      (nzOnCancel)="receipt.set(null)"
    >
      <ng-container *nzModalContent>
        @if (receipt(); as row) {
          <div class="summary-grid" data-test="receipt-body">
            <span
              >{{ 'oliveMill.column.causal' | translate }}: <strong>{{ row.causal }}</strong></span
            >
            <span
              >{{ 'oliveMill.label.protocol' | translate }}:
              <strong>{{ row.sian_protocol ?? '-' }}</strong></span
            >
            <span
              >{{ 'oliveMill.label.transmittedAt' | translate }}:
              <strong>{{
                row.transmitted_at ? (row.transmitted_at | date: 'short') : '-'
              }}</strong></span
            >
            <span
              >{{ 'oliveMill.column.status' | translate }}:
              <strong>{{ 'oliveMill.sianStatus.' + row.status | translate }}</strong></span
            >
            @if (row.package_lot) {
              <span
                >{{ 'oliveMill.field.packageLot' | translate }}:
                <strong>{{ row.package_lot }}</strong> ({{ row.bottle_format }} ×
                {{ row.bottle_count }})</span
              >
            }
            @if (row.best_before) {
              <span
                >{{ 'oliveMill.label.bestBefore' | translate }}:
                <strong>{{ row.best_before | date: 'shortDate' }}</strong></span
              >
            }
            @if (row.error_message) {
              <span class="error">{{ errorOf(row.error_message) | translate }}</span>
            }
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-drawer
      [nzVisible]="byproductOpen()"
      nzPlacement="right"
      [nzWidth]="560"
      [nzTitle]="'oliveMill.section.byproductMovement' | translate"
      (nzOnClose)="byproductOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form
          nz-form
          nzLayout="vertical"
          [formGroup]="byproductForm"
          (ngSubmit)="submitByproduct()"
        >
          <div class="form-grid">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="om-bf-type">{{
                'oliveMill.field.byproductType' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-select nzId="om-bf-type" formControlName="byproduct_type">
                  @for (value of byproductTypes; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'oliveMill.byproduct.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="om-bf-date">{{
                'oliveMill.field.operationDate' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="om-bf-date" type="date" formControlName="movement_date"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="om-bf-qty"
                >{{ 'oliveMill.field.quantity' | translate }} ({{ unit() }})</nz-form-label
              >
              <nz-form-control
                ><input
                  nz-input
                  id="om-bf-qty"
                  type="number"
                  min="0"
                  step="0.001"
                  formControlName="quantity"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="om-bf-dest">{{
                'oliveMill.field.destinationType' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-select nzId="om-bf-dest" nzAllowClear formControlName="destination_type">
                  @for (value of destinations; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'oliveMill.destination.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="om-bf-cp">{{
                'oliveMill.field.counterpartyName' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="om-bf-cp" formControlName="counterparty_name"
              /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="om-bf-doc">{{
                'oliveMill.field.transportDocument' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input nz-input id="om-bf-doc" formControlName="transport_document"
              /></nz-form-control>
            </nz-form-item>
            @if (spreading()) {
              <nz-form-item>
                <nz-form-label nzRequired nzFor="om-bf-parcel">{{
                  'oliveMill.field.cadastralParcel' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input nz-input id="om-bf-parcel" formControlName="cadastral_parcel"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzRequired nzFor="om-bf-area">{{
                  'oliveMill.field.parcelArea' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-bf-area"
                    type="number"
                    min="0"
                    step="0.0001"
                    formControlName="parcel_area_ha"
                /></nz-form-control>
              </nz-form-item>
            }
          </div>
          @if (spreading()) {
            <div class="summary-grid" data-test="spreading-summary">
              <span>
                {{ 'oliveMill.label.perHectare' | translate }}:
                <strong [class.error]="overLimit()"
                  >{{ perHectare() | number: '1.0-3' }} m³/ha</strong
                >
                ({{ 'oliveMill.label.limit' | translate }}
                {{ lookup.constants().spreadingMaxPerHa }})
              </span>
            </div>
            @if (overLimit()) {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="'oliveMill.alert.spreadingLimit' | translate"
              ></nz-alert>
            }
          }
          <nz-form-item>
            <nz-form-label nzFor="om-bf-notes">{{
              'oliveMill.field.notes' | translate
            }}</nz-form-label>
            <nz-form-control>
              <textarea nz-input id="om-bf-notes" rows="2" formControlName="notes"></textarea>
            </nz-form-control>
          </nz-form-item>
          <div class="drawer-actions">
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="save-byproduct"
              [disabled]="byproductForm.invalid"
            >
              {{ 'oliveMill.action.save' | translate }}
            </button>
            <button nz-button type="button" (click)="byproductOpen.set(false)">
              {{ 'oliveMill.action.close' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
})
export class OliveMillSianComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  protected readonly store = inject(OliveSianStore);
  protected readonly lookup = inject(OliveLookupStore);
  protected readonly canWrite = inject(PermissionsService).canWrite(OLIVE_MILL_MODULE);

  protected readonly statuses = OM_SIAN_STATUSES;
  protected readonly causals = OM_SIAN_CAUSALS;
  protected readonly byproductTypes = OM_BYPRODUCT_TYPES;
  protected readonly destinations = OM_BYPRODUCT_DESTINATIONS;

  protected status: OmSianStatus | null = null;
  protected causal: OmSianCausal | null = null;
  protected pendingOnly = false;
  protected byproductFilter: OmByproductType | null = null;

  protected readonly color = categoryColor;
  protected readonly deadline = deadlineColor;
  protected readonly statusColor = sianStatusColor;
  protected readonly transmittable = isTransmittable;
  protected readonly num = toNumber;
  protected readonly errorOf = (code: string): string =>
    code.startsWith('sian_refused_') ? 'oliveMill.error.sian_refused' : `oliveMill.error.${code}`;
  protected readonly absDays = (days: number): number => Math.abs(days);

  protected readonly notice = signal<string | null>(null);
  protected readonly failure = signal<{ key: string; params: Record<string, string> } | null>(null);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly selectedCount = computed(() => this.selected().size);
  protected readonly receipt = signal<OmSianMovement | null>(null);
  protected readonly byproductOpen = signal(false);

  protected readonly byproductForm = this.fb.nonNullable.group({
    byproduct_type: ['SANSA_VERGINE' as OmByproductType, Validators.required],
    movement_date: ['', Validators.required],
    quantity: [0, [Validators.required, Validators.min(0.001)]],
    destination_type: [null as OmByproductDestination | null],
    counterparty_name: [''],
    transport_document: [''],
    cadastral_parcel: [''],
    parcel_area_ha: [null as number | null],
    notes: [''],
  });

  private readonly byproductValues = toSignal(this.byproductForm.valueChanges, {
    initialValue: this.byproductForm.getRawValue(),
  });

  protected readonly spreading = computed(
    () => this.byproductValues().byproduct_type === 'ACQUE_VEGETAZIONE',
  );
  protected readonly unit = computed(() => (this.spreading() ? 'm³' : 'kg'));
  protected readonly perHectare = computed(() =>
    spreadingPerHectare(
      toNumber(this.byproductValues().quantity),
      toNumber(this.byproductValues().parcel_area_ha),
    ),
  );
  protected readonly overLimit = computed(
    () => this.perHectare() > this.lookup.constants().spreadingMaxPerHa,
  );

  ngOnInit(): void {
    void this.lookup.load();
    this.reload();
  }

  protected reload(): void {
    this.selected.set(new Set());
    void this.store.load({
      status: this.status,
      causal: this.causal,
      pending: this.pendingOnly ? true : null,
    });
  }

  protected loadByproducts(): void {
    void this.store.loadByproducts({ byproduct_type: this.byproductFilter });
  }

  protected toggle(id: string): void {
    this.selected.update((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  private ids(): string[] | null {
    return this.selected().size > 0 ? [...this.selected()] : null;
  }

  protected async transmit(): Promise<void> {
    const outcome = await this.store.transmit({ movement_ids: this.ids() });
    this.report(outcome, null);
    this.reload();
  }

  protected async download(format: OmExportFormat): Promise<void> {
    const outcome = await this.store.download(format, { movement_ids: this.ids() });
    this.report(outcome, 'oliveMill.message.sianExported');
    this.reload();
  }

  protected openByproduct(): void {
    this.failure.set(null);
    this.byproductForm.reset({
      byproduct_type: 'SANSA_VERGINE',
      movement_date: new Date().toISOString().slice(0, 10),
      quantity: 0,
      destination_type: null,
      counterparty_name: '',
      transport_document: '',
      cadastral_parcel: '',
      parcel_area_ha: null,
      notes: '',
    });
    this.byproductOpen.set(true);
  }

  protected async submitByproduct(): Promise<void> {
    const v = this.byproductForm.getRawValue();
    const spreading = v.byproduct_type === 'ACQUE_VEGETAZIONE';
    const outcome = await this.store.recordByproduct({
      byproduct_type: v.byproduct_type,
      movement_date: v.movement_date,
      quantity: toNumber(v.quantity),
      destination_type: v.destination_type,
      counterparty_name: v.counterparty_name === '' ? null : v.counterparty_name,
      transport_document: v.transport_document === '' ? null : v.transport_document,
      cadastral_parcel: spreading && v.cadastral_parcel !== '' ? v.cadastral_parcel : null,
      parcel_area_ha: spreading ? v.parcel_area_ha : null,
      notes: v.notes === '' ? null : v.notes,
    });
    this.report(outcome, 'oliveMill.message.byproductRecorded');
    if (outcome.ok) {
      this.byproductOpen.set(false);
      this.loadByproducts();
    }
  }

  private report(outcome: OmOutcome, success: string | null): void {
    this.failure.set(
      outcome.ok
        ? null
        : { key: outcome.errorKey ?? 'oliveMill.error.unknown', params: outcome.params },
    );
    this.notice.set(outcome.ok ? success : null);
  }
}
