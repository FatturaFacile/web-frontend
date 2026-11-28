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
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  OM_ORIGIN_DESIGNATIONS,
  OmCompleteCyclePayload,
  OmCycle,
  OmDelivery,
  OmOriginDesignation,
  PermissionsService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OliveLookupStore, OliveScheduleStore } from './olive-mill.stores';
import {
  addDays,
  categoryColor,
  deliveryStatusColor,
  destinationDifference,
  destinationsBalanced,
  groupByDay,
  isColdExtraction,
  isoDate,
  kgFromLiters,
  litersFromKg,
  OLIVE_MILL_MODULE,
  OmOutcome,
  qualityClass,
  toNumber,
  yieldPercent,
} from './olive-mill.util';

/**
 * Milling calendar by hopper line (the booked slots day by day), the cycles in progress and their completion: the live yield % badge, the cold
 * extraction badge, the lab values with the quality class they allow, the by-products and the routing of the oil that must add up to the output.
 */
@Component({
  selector: 'app-olive-mill-schedule',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzFormModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [OliveScheduleStore],
  styleUrl: './olive-mill.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.OLIVE_MILL_SCHEDULE' | translate"
      [subtitle]="'oliveMill.section.scheduleSubtitle' | translate"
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
    @if (store.lastCompleted(); as done) {
      @if ((done.quality_warnings ?? []).length > 0) {
        <nz-alert
          class="feedback"
          data-test="quality-warnings"
          nzType="warning"
          nzShowIcon
          nzCloseable
          [nzMessage]="'oliveMill.alert.qualityWarnings' | translate: { lot: done.lot_code ?? '' }"
          [nzDescription]="warningList"
        ></nz-alert>
        <ng-template #warningList>
          @for (code of done.quality_warnings; track code) {
            <nz-tag nzColor="orange">{{ 'oliveMill.warning.' + code | translate }}</nz-tag>
          }
        </ng-template>
      }
    }

    <div class="toolbar">
      <label class="field" for="om-s-from">
        <span>{{ 'oliveMill.filter.from' | translate }}</span>
        <input nz-input id="om-s-from" type="date" [(ngModel)]="from" (ngModelChange)="reload()" />
      </label>
      <label class="field" for="om-s-days">
        <span>{{ 'oliveMill.filter.days' | translate }}</span>
        <nz-select nzId="om-s-days" [(ngModel)]="days" (ngModelChange)="reload()">
          @for (value of dayOptions; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'' + value"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="om-s-line">
        <span>{{ 'oliveMill.filter.line' | translate }}</span>
        <input nz-input id="om-s-line" [(ngModel)]="line" (keyup.enter)="reload()" />
      </label>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <h3 class="section-title">{{ 'oliveMill.section.cyclesInProgress' | translate }}</h3>
      <div class="board">
        @for (cycle of store.cycles(); track cycle.id) {
          <nz-card [attr.data-test]="'cycle-' + cycle.id" [nzTitle]="cycle.lot_code ?? cycle.id">
            <div class="badge-row">
              <nz-tag nzColor="orange">{{
                'oliveMill.cycleStatus.' + cycle.status | translate
              }}</nz-tag>
              @if (cycle.line_code) {
                <nz-tag>{{ cycle.line_code }}</nz-tag>
              }
              <span>{{ cycle.input_net_kg | number: '1.0-3' }} kg</span>
            </div>
            <div>{{ cycle.farmer_name ?? '-' }} · {{ cycle.started_at | date: 'short' }}</div>
            @if (canWrite) {
              <button
                nz-button
                nzType="primary"
                nzSize="small"
                type="button"
                [attr.data-test]="'complete-' + cycle.id"
                (click)="openComplete(cycle)"
              >
                {{ 'oliveMill.action.completeCycle' | translate }}
              </button>
            }
          </nz-card>
        } @empty {
          <nz-empty [nzNotFoundContent]="'oliveMill.empty.hoppers' | translate"></nz-empty>
        }
      </div>

      <h3 class="section-title">{{ 'oliveMill.section.slotBoard' | translate }}</h3>
      @for (lane of store.schedule()?.lines ?? []; track lane.line) {
        <h4 class="zone-title">
          {{ lane.line === '' ? ('oliveMill.label.noLine' | translate) : lane.line }}
        </h4>
        <div class="board">
          @for (day of byDay(lane.bookings); track day.day) {
            <nz-card [nzTitle]="day.day">
              @for (slot of day.items; track slot.id) {
                <div class="board-slot" [attr.data-test]="'slot-' + slot.id">
                  <div class="badge-row">
                    <strong>{{ slot.scheduled_at | date: 'shortTime' }}</strong>
                    <nz-tag [nzColor]="statusColor(slot.status)">{{
                      'oliveMill.deliveryStatus.' + slot.status | translate
                    }}</nz-tag>
                    <nz-tag>{{ 'oliveMill.commodity.' + slot.commodity | translate }}</nz-tag>
                  </div>
                  <span>{{ slot.lot_code }} · {{ slot.farmer_name ?? '-' }}</span>
                  @if (slot.net_weight_kg) {
                    <small class="hint">{{ num(slot.net_weight_kg) | number: '1.0-3' }} kg</small>
                  }
                  @if (canWrite && slot.status === 'WEIGHED') {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'start-' + slot.id"
                      (click)="openStart(slot)"
                    >
                      {{ 'oliveMill.action.startCycle' | translate }}
                    </button>
                  }
                </div>
              }
            </nz-card>
          }
        </div>
      } @empty {
        <nz-empty [nzNotFoundContent]="'oliveMill.empty.bookings' | translate"></nz-empty>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="startTarget() !== null"
      nzPlacement="right"
      [nzWidth]="460"
      [nzTitle]="'oliveMill.section.startCycle' | translate"
      (nzOnClose)="startTarget.set(null)"
    >
      <ng-container *nzDrawerContent>
        <form nz-form nzLayout="vertical" [formGroup]="startForm" (ngSubmit)="submitStart()">
          <nz-form-item>
            <nz-form-label nzFor="om-st-line">{{
              'oliveMill.field.hopperLine' | translate
            }}</nz-form-label>
            <nz-form-control
              ><input nz-input id="om-st-line" formControlName="line_code"
            /></nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="om-st-temp">{{
              'oliveMill.field.malaxationTemperature' | translate
            }}</nz-form-label>
            <nz-form-control
              ><input
                nz-input
                id="om-st-temp"
                type="number"
                step="0.1"
                formControlName="malaxation_temperature_c"
            /></nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="om-st-water">{{
              'oliveMill.field.waterAdded' | translate
            }}</nz-form-label>
            <nz-form-control
              ><input
                nz-input
                id="om-st-water"
                type="number"
                step="0.1"
                formControlName="water_added_l"
            /></nz-form-control>
          </nz-form-item>
          <div class="drawer-actions">
            <button nz-button nzType="primary" type="submit" data-test="save-start">
              {{ 'oliveMill.action.startCycle' | translate }}
            </button>
            <button nz-button type="button" (click)="startTarget.set(null)">
              {{ 'oliveMill.action.close' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>

    <nz-drawer
      [nzVisible]="completeTarget() !== null"
      nzPlacement="right"
      [nzWidth]="720"
      [nzTitle]="'oliveMill.section.completeCycle' | translate"
      (nzOnClose)="completeTarget.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (completeTarget(); as cycle) {
          <div class="badge-row" data-test="live-badges">
            <nz-tag nzColor="blue" data-test="yield-badge">
              {{ 'oliveMill.label.yield' | translate }}: {{ yieldNow() | number: '1.0-2' }} %
            </nz-tag>
            @if (isOil()) {
              @if (cold()) {
                <nz-tag nzColor="cyan" data-test="cold-badge">{{
                  'oliveMill.label.coldExtraction' | translate
                }}</nz-tag>
              }
              <nz-tag>{{ litersNow() | number: '1.0-3' }} L</nz-tag>
              @if (predictedClass(); as predicted) {
                <nz-tag [nzColor]="color(predicted)">{{
                  'oliveMill.category.' + predicted | translate
                }}</nz-tag>
              }
            }
          </div>
        }
        <form nz-form nzLayout="vertical" [formGroup]="completeForm" (ngSubmit)="submitComplete()">
          <div class="form-grid">
            <nz-form-item>
              <nz-form-label nzFor="om-c-out">{{
                'oliveMill.field.outputKg' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="om-c-out"
                  type="number"
                  step="0.001"
                  min="0"
                  formControlName="output_kg"
              /></nz-form-control>
            </nz-form-item>
            @if (isOil()) {
              <nz-form-item>
                <nz-form-label nzFor="om-c-liters">{{
                  'oliveMill.field.outputLiters' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-c-liters"
                    type="number"
                    step="0.001"
                    min="0"
                    formControlName="output_liters"
                    (input)="fromLiters()"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-c-temp">{{
                  'oliveMill.field.malaxationTemperature' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-c-temp"
                    type="number"
                    step="0.1"
                    formControlName="malaxation_temperature_c"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-c-acid">{{
                  'oliveMill.field.acidity' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-c-acid"
                    type="number"
                    step="0.01"
                    min="0"
                    formControlName="acidity_pct"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-c-perox">{{
                  'oliveMill.field.peroxides' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-c-perox"
                    type="number"
                    step="0.1"
                    min="0"
                    formControlName="peroxides"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-c-poly">{{
                  'oliveMill.field.polyphenols' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-c-poly"
                    type="number"
                    step="0.1"
                    min="0"
                    formControlName="polyphenols_mg_kg"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-c-origin">{{
                  'oliveMill.field.originDesignation' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <nz-select nzId="om-c-origin" nzAllowClear formControlName="origin_designation">
                    @for (value of origins; track value) {
                      <nz-option
                        [nzValue]="value"
                        [nzLabel]="'oliveMill.origin.' + value | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            }
            <nz-form-item class="wide">
              <nz-form-label nzFor="om-c-notes">{{
                'oliveMill.field.panelNotes' | translate
              }}</nz-form-label>
              <nz-form-control>
                <textarea
                  nz-input
                  id="om-c-notes"
                  rows="2"
                  formControlName="panel_notes"
                ></textarea>
              </nz-form-control>
            </nz-form-item>
          </div>

          <h4 class="section-title">{{ 'oliveMill.section.byproducts' | translate }}</h4>
          <div class="form-grid">
            @if (isOil()) {
              <nz-form-item>
                <nz-form-label nzFor="om-c-sansa"
                  >{{ 'oliveMill.byproduct.SANSA_VERGINE' | translate }} (kg)</nz-form-label
                >
                <nz-form-control
                  ><input nz-input id="om-c-sansa" type="number" min="0" formControlName="sansa_kg"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-c-pit"
                  >{{ 'oliveMill.byproduct.NOCCIOLINO' | translate }} (kg)</nz-form-label
                >
                <nz-form-control
                  ><input
                    nz-input
                    id="om-c-pit"
                    type="number"
                    min="0"
                    formControlName="nocciolino_kg"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-c-water"
                  >{{ 'oliveMill.byproduct.ACQUE_VEGETAZIONE' | translate }} (L)</nz-form-label
                >
                <nz-form-control
                  ><input
                    nz-input
                    id="om-c-water"
                    type="number"
                    min="0"
                    formControlName="vegetation_water_l"
                /></nz-form-control>
              </nz-form-item>
            } @else {
              <nz-form-item>
                <nz-form-label nzFor="om-c-bran"
                  >{{ 'oliveMill.byproduct.CRUSCA' | translate }} (kg)</nz-form-label
                >
                <nz-form-control
                  ><input nz-input id="om-c-bran" type="number" min="0" formControlName="bran_kg"
                /></nz-form-control>
              </nz-form-item>
            }
          </div>

          <h4 class="section-title">{{ 'oliveMill.section.destinations' | translate }}</h4>
          <div class="form-grid">
            @if (!ownAccount()) {
              <nz-form-item>
                <nz-form-label nzFor="om-c-pickup">{{
                  'oliveMill.field.pickup' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-c-pickup"
                    type="number"
                    min="0"
                    step="0.001"
                    formControlName="pickup_kg"
                /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="om-c-molenda">{{
                  'oliveMill.field.molenda' | translate
                }}</nz-form-label>
                <nz-form-control
                  ><input
                    nz-input
                    id="om-c-molenda"
                    type="number"
                    min="0"
                    step="0.001"
                    formControlName="molenda_kg"
                /></nz-form-control>
              </nz-form-item>
            }
            <nz-form-item>
              <nz-form-label nzFor="om-c-stock">{{
                'oliveMill.field.millStock' | translate
              }}</nz-form-label>
              <nz-form-control
                ><input
                  nz-input
                  id="om-c-stock"
                  type="number"
                  min="0"
                  step="0.001"
                  formControlName="mill_stock_kg"
              /></nz-form-control>
            </nz-form-item>
            @if (isOil()) {
              <nz-form-item>
                <nz-form-label nzFor="om-c-tank">{{
                  'oliveMill.field.targetTank' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <nz-select nzId="om-c-tank" nzAllowClear formControlName="target_tank_id">
                    @for (tank of lookup.tanks(); track tank.id) {
                      <nz-option [nzValue]="tank.id" [nzLabel]="tank.code"></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            }
          </div>
          <div class="summary-grid" data-test="destination-summary">
            <span>
              {{ 'oliveMill.label.toRoute' | translate }}:
              <strong [class.error]="!balanced()" [class.ok]="balanced()"
                >{{ difference() | number: '1.0-3' }} kg</strong
              >
            </span>
          </div>
          @if (!balanced()) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              [nzMessage]="'oliveMill.alert.destinationMismatch' | translate"
            ></nz-alert>
          }

          <div class="drawer-actions">
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="save-complete"
              [disabled]="outputKg() <= 0 || !balanced()"
            >
              {{ 'oliveMill.action.completeCycle' | translate }}
            </button>
            <button nz-button type="button" (click)="completeTarget.set(null)">
              {{ 'oliveMill.action.close' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
})
export class OliveMillScheduleComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  protected readonly store = inject(OliveScheduleStore);
  protected readonly lookup = inject(OliveLookupStore);
  protected readonly canWrite = inject(PermissionsService).canWrite(OLIVE_MILL_MODULE);

  protected readonly origins = OM_ORIGIN_DESIGNATIONS;
  protected readonly dayOptions = [1, 3, 7, 14];
  protected from = isoDate(new Date());
  protected days = 7;
  protected line = '';

  protected readonly notice = signal<string | null>(null);
  protected readonly failure = signal<{ key: string; params: Record<string, string> } | null>(null);
  protected readonly startTarget = signal<OmDelivery | null>(null);
  protected readonly completeTarget = signal<OmCycle | null>(null);

  protected readonly num = toNumber;
  protected readonly color = categoryColor;
  protected readonly statusColor = deliveryStatusColor;
  protected readonly byDay = (items: OmDelivery[]) => groupByDay(items);

  protected readonly startForm = this.fb.nonNullable.group({
    line_code: [''],
    malaxation_temperature_c: [null as number | null],
    water_added_l: [null as number | null],
  });

  protected readonly completeForm = this.fb.nonNullable.group({
    output_kg: [0],
    output_liters: [0],
    malaxation_temperature_c: [null as number | null],
    acidity_pct: [null as number | null],
    peroxides: [null as number | null],
    polyphenols_mg_kg: [null as number | null],
    origin_designation: [null as OmOriginDesignation | null],
    panel_notes: [''],
    sansa_kg: [0],
    nocciolino_kg: [0],
    vegetation_water_l: [0],
    bran_kg: [0],
    pickup_kg: [0],
    molenda_kg: [0],
    mill_stock_kg: [0],
    target_tank_id: [null as string | null],
  });

  private readonly values = toSignal(this.completeForm.valueChanges, {
    initialValue: this.completeForm.getRawValue(),
  });

  protected readonly isOil = computed(() => this.completeTarget()?.commodity !== 'CEREALI');
  protected readonly ownAccount = computed(
    () => this.completeTarget()?.processing_mode === 'CONTO_PROPRIO',
  );
  protected readonly outputKg = computed(() => toNumber(this.values().output_kg));
  protected readonly yieldNow = computed(() =>
    yieldPercent(this.outputKg(), toNumber(this.completeTarget()?.input_net_kg)),
  );
  protected readonly litersNow = computed(() =>
    litersFromKg(this.outputKg(), this.lookup.constants().density),
  );
  protected readonly cold = computed(() => {
    const raw = this.values().malaxation_temperature_c;
    return isColdExtraction(
      raw === null || raw === undefined ? null : toNumber(raw),
      this.lookup.constants().coldMaxC,
    );
  });
  protected readonly predictedClass = computed(() => {
    const v = this.values();
    return qualityClass(
      v.acidity_pct === null || v.acidity_pct === undefined ? null : toNumber(v.acidity_pct),
      v.peroxides === null || v.peroxides === undefined ? null : toNumber(v.peroxides),
    );
  });
  protected readonly difference = computed(() => {
    const v = this.values();
    return destinationDifference(
      this.outputKg(),
      toNumber(v.pickup_kg),
      toNumber(v.molenda_kg),
      toNumber(v.mill_stock_kg),
    );
  });
  protected readonly balanced = computed(() => {
    const v = this.values();
    return destinationsBalanced(
      this.outputKg(),
      toNumber(v.pickup_kg),
      toNumber(v.molenda_kg),
      toNumber(v.mill_stock_kg),
    );
  });

  ngOnInit(): void {
    void this.lookup.load();
    this.reload();
  }

  protected reload(): void {
    const start = new Date(`${this.from}T00:00:00`);
    void this.store.load(
      this.from,
      isoDate(addDays(start, Math.max(0, this.days - 1))),
      this.line === '' ? null : this.line,
    );
  }

  protected openStart(delivery: OmDelivery): void {
    this.failure.set(null);
    this.startForm.reset({
      line_code: delivery.hopper_line ?? '',
      malaxation_temperature_c: null,
      water_added_l: null,
    });
    this.startTarget.set(delivery);
  }

  protected async submitStart(): Promise<void> {
    const target = this.startTarget();
    if (target === null) {
      return;
    }
    const v = this.startForm.getRawValue();
    const outcome = await this.store.start({
      delivery_id: target.id,
      line_code: v.line_code === '' ? null : v.line_code,
      malaxation_temperature_c: v.malaxation_temperature_c,
      water_added_l: v.water_added_l,
    });
    this.report(outcome, 'oliveMill.message.cycleStarted');
    if (outcome.ok) {
      this.startTarget.set(null);
      this.reload();
    }
  }

  protected openComplete(cycle: OmCycle): void {
    this.failure.set(null);
    const oil = cycle.commodity !== 'CEREALI';
    this.completeForm.reset({
      output_kg: 0,
      output_liters: 0,
      malaxation_temperature_c:
        cycle.malaxation_temperature_c === null ? null : toNumber(cycle.malaxation_temperature_c),
      acidity_pct: null,
      peroxides: null,
      polyphenols_mg_kg: null,
      origin_designation: null,
      panel_notes: '',
      sansa_kg: 0,
      nocciolino_kg: 0,
      vegetation_water_l: 0,
      bran_kg: 0,
      pickup_kg: 0,
      molenda_kg: 0,
      mill_stock_kg: 0,
      target_tank_id: oil ? null : null,
    });
    this.completeTarget.set(cycle);
  }

  /** The litres typed by the operator set the kilograms with the density of the mill. */
  protected fromLiters(): void {
    const liters = toNumber(this.completeForm.controls.output_liters.value);
    this.completeForm.controls.output_kg.setValue(
      kgFromLiters(liters, this.lookup.constants().density),
    );
  }

  protected async submitComplete(): Promise<void> {
    const target = this.completeTarget();
    if (target === null) {
      return;
    }
    const v = this.completeForm.getRawValue();
    const oil = this.isOil();
    const own = this.ownAccount();
    const stock = toNumber(v.mill_stock_kg);
    const payload: OmCompleteCyclePayload = {
      output_kg: toNumber(v.output_kg),
      malaxation_temperature_c: oil ? v.malaxation_temperature_c : null,
      acidity_pct: oil ? v.acidity_pct : null,
      peroxides: oil ? v.peroxides : null,
      polyphenols_mg_kg: oil ? v.polyphenols_mg_kg : null,
      origin_designation: oil ? v.origin_designation : null,
      panel_notes: v.panel_notes === '' ? null : v.panel_notes,
      sansa_kg: oil ? toNumber(v.sansa_kg) : null,
      nocciolino_kg: oil ? toNumber(v.nocciolino_kg) : null,
      vegetation_water_l: oil ? toNumber(v.vegetation_water_l) : null,
      bran_kg: oil ? null : toNumber(v.bran_kg),
      pickup_kg: own ? 0 : toNumber(v.pickup_kg),
      molenda_kg: own ? 0 : toNumber(v.molenda_kg),
      mill_stock_kg: stock,
      target_tank_id: oil && stock > 0 ? v.target_tank_id : null,
    };
    const outcome = await this.store.complete(target.id, payload);
    this.report(outcome, 'oliveMill.message.cycleCompleted');
    if (outcome.ok) {
      this.completeTarget.set(null);
      void this.lookup.load(true);
      this.reload();
    }
  }

  private report(outcome: OmOutcome, success: string): void {
    this.failure.set(
      outcome.ok
        ? null
        : { key: outcome.errorKey ?? 'oliveMill.error.unknown', params: outcome.params },
    );
    this.notice.set(outcome.ok ? success : null);
  }
}
