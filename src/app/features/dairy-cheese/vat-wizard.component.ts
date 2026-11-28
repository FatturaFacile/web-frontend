import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { DAIRY_CHEESE_TYPES, DairyCheeseType, DairyPhPoint } from '@core';
import { TranslatePipe } from '@shared';
import {
  blankToNull,
  enumKey,
  litersToKg,
  plaqueCount,
  plaqueSerial,
  TankDrawRow,
  toNumber,
  today,
  validDraws,
  yieldPct,
} from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';
import { DairyLookupsStore } from './lookups.store';
import { VatBatchesStore } from './vat-batches.store';

interface PhRow {
  at: string;
  ph: number | null;
  temperature: number | null;
}

/**
 * Vat batch production wizard (Mod 298), four steps: milk tanks and volumes (the batch is created and the milk is drawn from the
 * tanks, with the breeder composition), starter, rennet and the pH / temperature curve, the casein plaque serial range, and
 * the 24 hour yield that completes the batch and generates the aging wheels.
 */
@Component({
  selector: 'app-dairy-vat-wizard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzStepsModule,
    NzTableModule,
  ],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'DAIRY.VAT.WIZARD_TITLE' | translate"
      [nzFooter]="footer"
      nzWidth="900px"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <nz-steps [nzCurrent]="step()" nzSize="small">
          <nz-step [nzTitle]="'DAIRY.VAT.STEP_TANKS' | translate"></nz-step>
          <nz-step [nzTitle]="'DAIRY.VAT.STEP_PROCESS' | translate"></nz-step>
          <nz-step [nzTitle]="'DAIRY.VAT.STEP_PLAQUES' | translate"></nz-step>
          <nz-step [nzTitle]="'DAIRY.VAT.STEP_YIELD' | translate"></nz-step>
        </nz-steps>

        @if (store.error(); as error) {
          <nz-alert
            class="gap"
            nzType="error"
            nzShowIcon
            [nzMessage]="error | translate"
          ></nz-alert>
        }

        @switch (step()) {
          @case (0) {
            <div class="form">
              <label class="field" for="dairy-vat-cheese">
                <span>{{ 'DAIRY.FIELD.CHEESE_TYPE' | translate }}</span>
                <nz-select
                  nzId="dairy-vat-cheese"
                  [ngModel]="cheeseType()"
                  (ngModelChange)="cheeseType.set($event)"
                >
                  @for (type of cheeseTypes; track type) {
                    <nz-option [nzValue]="type" [nzLabel]="cheeseKey(type) | translate"></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="dairy-vat-date">
                <span>{{ 'DAIRY.FIELD.PRODUCTION_DATE' | translate }}</span>
                <input
                  nz-input
                  id="dairy-vat-date"
                  type="date"
                  [ngModel]="productionDate()"
                  (ngModelChange)="productionDate.set($event)"
                />
              </label>
              <label class="field" for="dairy-vat-number">
                <span>{{ 'DAIRY.FIELD.VAT_NUMBER' | translate }}</span>
                <input
                  nz-input
                  id="dairy-vat-number"
                  [ngModel]="vatNumber()"
                  (ngModelChange)="vatNumber.set($event)"
                />
              </label>
            </div>

            <nz-table #drawTable nzSize="small" [nzData]="draws()" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'DAIRY.FIELD.TANK' | translate }}</th>
                  <th>{{ 'DAIRY.VAT.AVAILABLE' | translate }}</th>
                  <th>{{ 'DAIRY.FIELD.LITERS' | translate }}</th>
                  <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of drawTable.data; track $index; let index = $index) {
                  <tr>
                    <td>
                      <nz-select
                        class="tank"
                        [ngModel]="row.tankId"
                        (ngModelChange)="setDraw(index, { tankId: $event })"
                      >
                        @for (tank of lookups.tanks(); track tank.id) {
                          <nz-option [nzValue]="tank.id" [nzLabel]="tank.code"></nz-option>
                        }
                      </nz-select>
                    </td>
                    <td>{{ available(row.tankId) | number: '1.0-0' }} L</td>
                    <td>
                      <nz-input-number
                        [nzMin]="0"
                        [nzStep]="50"
                        [ngModel]="row.liters"
                        (ngModelChange)="setDraw(index, { liters: $event })"
                      ></nz-input-number>
                      @if (exceeds(row)) {
                        <span class="error">{{ 'DAIRY.VAT.EXCEEDS_TANK' | translate }}</span>
                      }
                    </td>
                    <td>{{ kgOf(row.liters) | number: '1.0-0' }}</td>
                    <td>
                      <button nz-button nzType="link" nzDanger (click)="removeDraw(index)">
                        {{ 'DAIRY.ACTION.REMOVE' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <button nz-button class="gap" (click)="addDraw()">
              {{ 'DAIRY.VAT.ADD_TANK' | translate }}
            </button>
            <p class="total">
              {{ 'DAIRY.VAT.TOTAL_MILK' | translate }}:
              <strong
                >{{ totalLiters() | number: '1.0-0' }} L ·
                {{ totalKg() | number: '1.0-0' }} kg</strong
              >
            </p>
          }
          @case (1) {
            @if (store.current(); as batch) {
              <p class="total">{{ 'DAIRY.VAT.BATCH_CREATED' | translate: { code: batch.code } }}</p>
              <nz-table nzSize="small" [nzData]="batch.composition" [nzShowPagination]="false">
                <thead>
                  <tr>
                    <th>{{ 'DAIRY.FIELD.BREEDER' | translate }}</th>
                    <th>{{ 'DAIRY.FIELD.KG' | translate }}</th>
                    <th>%</th>
                  </tr>
                </thead>
                <tbody>
                  @for (entry of batch.composition; track entry.breeder_id) {
                    <tr>
                      <td>{{ entry.breeder_name }}</td>
                      <td>{{ entry.kg | number: '1.0-1' }}</td>
                      <td>{{ entry.pct | number: '1.1-1' }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
            <div class="form gap">
              <label class="field" for="dairy-vat-starter"
                ><span>{{ 'DAIRY.FIELD.STARTER_CULTURE' | translate }}</span
                ><input
                  nz-input
                  id="dairy-vat-starter"
                  [ngModel]="starterCulture()"
                  (ngModelChange)="starterCulture.set($event)"
              /></label>
              <label class="field" for="dairy-vat-starter-amt"
                ><span>{{ 'DAIRY.FIELD.STARTER_AMOUNT' | translate }}</span
                ><nz-input-number
                  nzId="dairy-vat-starter-amt"
                  [nzMin]="0"
                  [nzStep]="0.1"
                  [ngModel]="starterAmount()"
                  (ngModelChange)="starterAmount.set($event)"
                ></nz-input-number
              ></label>
              <label class="field" for="dairy-vat-rennet"
                ><span>{{ 'DAIRY.FIELD.RENNET_TYPE' | translate }}</span
                ><input
                  nz-input
                  id="dairy-vat-rennet"
                  [ngModel]="rennetType()"
                  (ngModelChange)="rennetType.set($event)"
              /></label>
              <label class="field" for="dairy-vat-rennet-ml"
                ><span>{{ 'DAIRY.FIELD.RENNET_ML' | translate }}</span
                ><nz-input-number
                  nzId="dairy-vat-rennet-ml"
                  [nzMin]="0"
                  [nzStep]="1"
                  [ngModel]="rennetMl()"
                  (ngModelChange)="rennetMl.set($event)"
                ></nz-input-number
              ></label>
              <label class="field" for="dairy-vat-curd"
                ><span>{{ 'DAIRY.FIELD.CURD_YIELD' | translate }}</span
                ><nz-input-number
                  nzId="dairy-vat-curd"
                  [nzMin]="0"
                  [nzStep]="1"
                  [ngModel]="curdYield()"
                  (ngModelChange)="curdYield.set($event)"
                ></nz-input-number
              ></label>
            </div>
            <h4>{{ 'DAIRY.VAT.PH_LOG' | translate }}</h4>
            <nz-table #phTable nzSize="small" [nzData]="phRows()" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'DAIRY.FIELD.TIME' | translate }}</th>
                  <th>pH</th>
                  <th>{{ 'DAIRY.FIELD.TEMPERATURE' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of phTable.data; track $index; let index = $index) {
                  <tr>
                    <td>
                      <input
                        nz-input
                        type="datetime-local"
                        [ngModel]="row.at"
                        (ngModelChange)="setPh(index, { at: $event })"
                      />
                    </td>
                    <td>
                      <nz-input-number
                        [nzMin]="3"
                        [nzMax]="8"
                        [nzStep]="0.01"
                        [ngModel]="row.ph"
                        (ngModelChange)="setPh(index, { ph: $event })"
                      ></nz-input-number>
                    </td>
                    <td>
                      <nz-input-number
                        [nzMin]="0"
                        [nzMax]="100"
                        [nzStep]="0.5"
                        [ngModel]="row.temperature"
                        (ngModelChange)="setPh(index, { temperature: $event })"
                      ></nz-input-number>
                    </td>
                    <td>
                      <button nz-button nzType="link" nzDanger (click)="removePh(index)">
                        {{ 'DAIRY.ACTION.REMOVE' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <button nz-button class="gap" (click)="addPh()">
              {{ 'DAIRY.VAT.ADD_PH' | translate }}
            </button>
          }
          @case (2) {
            <div class="form">
              <label class="field" for="dairy-vat-prefix"
                ><span>{{ 'DAIRY.FIELD.PLAQUE_PREFIX' | translate }}</span
                ><input
                  nz-input
                  id="dairy-vat-prefix"
                  [ngModel]="plaquePrefix()"
                  (ngModelChange)="plaquePrefix.set($event)"
              /></label>
              <label class="field" for="dairy-vat-from"
                ><span>{{ 'DAIRY.FIELD.PLAQUE_FROM' | translate }}</span
                ><nz-input-number
                  nzId="dairy-vat-from"
                  [nzMin]="0"
                  [nzStep]="1"
                  [ngModel]="plaqueFrom()"
                  (ngModelChange)="plaqueFrom.set($event)"
                ></nz-input-number
              ></label>
              <label class="field" for="dairy-vat-to"
                ><span>{{ 'DAIRY.FIELD.PLAQUE_TO' | translate }}</span
                ><nz-input-number
                  nzId="dairy-vat-to"
                  [nzMin]="0"
                  [nzStep]="1"
                  [ngModel]="plaqueTo()"
                  (ngModelChange)="plaqueTo.set($event)"
                ></nz-input-number
              ></label>
              <label class="field" for="dairy-vat-weight"
                ><span>{{ 'DAIRY.FIELD.INITIAL_WEIGHT_EACH' | translate }}</span
                ><nz-input-number
                  nzId="dairy-vat-weight"
                  [nzMin]="0"
                  [nzStep]="0.5"
                  [ngModel]="initialWeight()"
                  (ngModelChange)="initialWeight.set($event)"
                ></nz-input-number
              ></label>
              <label class="field" for="dairy-vat-rack">
                <span>{{ 'DAIRY.FIELD.RACK' | translate }}</span>
                <nz-select
                  nzId="dairy-vat-rack"
                  nzAllowClear
                  [nzPlaceHolder]="'DAIRY.VAT.NO_RACK' | translate"
                  [ngModel]="rackId()"
                  (ngModelChange)="rackId.set($event ?? null)"
                >
                  @for (rack of lookups.racks(); track rack.id) {
                    <nz-option [nzValue]="rack.id" [nzLabel]="rackLabel(rack)"></nz-option>
                  }
                </nz-select>
              </label>
            </div>
            @if (wheelCount() > 0) {
              <p class="total">
                {{
                  'DAIRY.VAT.WHEELS_PREVIEW'
                    | translate: { count: wheelCount(), first: firstSerial(), last: lastSerial() }
                }}
              </p>
            } @else {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="'DAIRY.VAT.PLAQUE_RANGE_INVALID' | translate"
              ></nz-alert>
            }
          }
          @case (3) {
            <div class="form">
              <label class="field" for="dairy-vat-yield"
                ><span>{{ 'DAIRY.FIELD.FRESH_YIELD_24H' | translate }}</span
                ><nz-input-number
                  nzId="dairy-vat-yield"
                  [nzMin]="0"
                  [nzStep]="1"
                  [ngModel]="freshYield()"
                  (ngModelChange)="freshYield.set($event)"
                ></nz-input-number
              ></label>
            </div>
            <p class="total">
              {{ 'DAIRY.VAT.YIELD_PCT' | translate }}:
              <strong>{{ yieldPercent() | number: '1.2-2' }} %</strong>
            </p>
            <p class="total">
              {{
                'DAIRY.VAT.WHEELS_PREVIEW'
                  | translate: { count: wheelCount(), first: firstSerial(), last: lastSerial() }
              }}
            </p>
            @if (store.current()?.status === 'completed' || store.current()?.status === 'aging') {
              <nz-alert
                nzType="success"
                nzShowIcon
                [nzMessage]="
                  'DAIRY.VAT.COMPLETED' | translate: { count: store.current()?.wheels_count ?? 0 }
                "
              ></nz-alert>
            }
          }
        }
      </ng-container>
    </nz-modal>

    <ng-template #footer>
      <button nz-button (click)="closed.emit()">{{ 'DAIRY.ACTION.CLOSE' | translate }}</button>
      @if (step() > 0 && step() < 3 && store.current()?.status !== 'completed') {
        <button nz-button (click)="step.set(step() - 1)">
          {{ 'DAIRY.ACTION.BACK' | translate }}
        </button>
      }
      @switch (step()) {
        @case (0) {
          <button
            nz-button
            nzType="primary"
            [disabled]="!canCreate() || store.saving()"
            [nzLoading]="store.saving()"
            (click)="create()"
          >
            {{ 'DAIRY.VAT.CREATE_BATCH' | translate }}
          </button>
        }
        @case (1) {
          <button
            nz-button
            nzType="primary"
            [disabled]="store.saving()"
            [nzLoading]="store.saving()"
            (click)="process()"
          >
            {{ 'DAIRY.VAT.SAVE_PROCESS' | translate }}
          </button>
        }
        @case (2) {
          <button
            nz-button
            nzType="primary"
            [disabled]="
              wheelCount() === 0 || plaquePrefix().trim() === '' || (initialWeight() ?? 0) <= 0
            "
            (click)="step.set(3)"
          >
            {{ 'DAIRY.ACTION.NEXT' | translate }}
          </button>
        }
        @case (3) {
          @if (store.current()?.status !== 'completed' && store.current()?.status !== 'aging') {
            <button
              nz-button
              nzType="primary"
              [disabled]="!canComplete() || store.saving()"
              [nzLoading]="store.saving()"
              (click)="complete()"
            >
              {{ 'DAIRY.VAT.COMPLETE' | translate }}
            </button>
          }
        }
      }
    </ng-template>
  `,
  styles: `
    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin: 12px 0;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .gap {
      margin-top: 12px;
    }

    .tank {
      min-width: 140px;
    }

    .total {
      margin: 12px 0 0;
    }

    .error {
      color: var(--ant-error-color, #ff4d4f);
      font-size: 12px;
      margin-left: 8px;
    }
  `,
})
export class VatWizardComponent {
  readonly open = input.required<boolean>();
  readonly closed = output<void>();

  readonly store = inject(VatBatchesStore);
  readonly lookups = inject(DairyLookupsStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly cheeseTypes = DAIRY_CHEESE_TYPES;
  protected readonly step = signal(0);

  protected readonly cheeseType = signal<DairyCheeseType>('gruyere_aop');
  protected readonly productionDate = signal(today());
  protected readonly vatNumber = signal('');
  protected readonly draws = signal<TankDrawRow[]>([{ tankId: '', liters: null }]);

  protected readonly starterCulture = signal('');
  protected readonly starterAmount = signal<number | null>(null);
  protected readonly rennetType = signal('');
  protected readonly rennetMl = signal<number | null>(null);
  protected readonly curdYield = signal<number | null>(null);
  protected readonly phRows = signal<PhRow[]>([]);

  protected readonly plaquePrefix = signal('');
  protected readonly plaqueFrom = signal<number | null>(null);
  protected readonly plaqueTo = signal<number | null>(null);
  protected readonly initialWeight = signal<number | null>(null);
  protected readonly rackId = signal<string | null>(null);
  protected readonly freshYield = signal<number | null>(null);

  private readonly volumes = computed(() =>
    Object.fromEntries(
      this.lookups.tanks().map((tank) => [tank.id, toNumber(tank.current_volume_liters) ?? 0]),
    ),
  );

  protected readonly validRows = computed(() => validDraws(this.draws(), this.volumes()));
  protected readonly totalLiters = computed(() =>
    this.validRows().reduce((sum, row) => sum + row.liters, 0),
  );
  protected readonly totalKg = computed(() => litersToKg(this.totalLiters(), null));
  protected readonly canCreate = computed(
    () => this.vatNumber().trim() !== '' && this.validRows().length > 0,
  );

  protected readonly wheelCount = computed(() => plaqueCount(this.plaqueFrom(), this.plaqueTo()));
  protected readonly firstSerial = computed(() =>
    plaqueSerial(this.plaquePrefix(), this.plaqueFrom() ?? 0),
  );
  protected readonly lastSerial = computed(() =>
    plaqueSerial(this.plaquePrefix(), this.plaqueTo() ?? 0),
  );
  protected readonly yieldPercent = computed(() =>
    yieldPct(this.freshYield(), toNumber(this.store.current()?.milk_kg)),
  );
  protected readonly canComplete = computed(
    () =>
      (this.freshYield() ?? 0) > 0 &&
      this.wheelCount() > 0 &&
      this.plaquePrefix().trim() !== '' &&
      (this.initialWeight() ?? 0) > 0,
  );

  constructor() {
    // Opening the wizard starts from the batch it was given (a new one, or an open batch to continue).
    effect(() => {
      if (!this.open()) {
        return;
      }
      untracked(() => this.restart());
    });
  }

  private restart(): void {
    const batch = this.store.current();
    if (batch === null) {
      this.step.set(0);
      this.draws.set([{ tankId: '', liters: null }]);
      this.vatNumber.set('');
      this.productionDate.set(today());
      this.phRows.set([]);
      this.starterCulture.set('');
      this.starterAmount.set(null);
      this.rennetType.set('');
      this.rennetMl.set(null);
      this.curdYield.set(null);
      this.plaquePrefix.set('');
      this.plaqueFrom.set(null);
      this.plaqueTo.set(null);
      this.initialWeight.set(null);
      this.rackId.set(null);
      this.freshYield.set(null);
      return;
    }
    this.starterCulture.set(batch.starter_culture ?? '');
    this.starterAmount.set(toNumber(batch.starter_amount));
    this.rennetType.set(batch.rennet_type ?? '');
    this.rennetMl.set(toNumber(batch.rennet_ml));
    this.curdYield.set(toNumber(batch.curd_yield_kg));
    this.phRows.set(
      batch.ph_log.map((point) => ({
        at: point.at.slice(0, 16),
        ph: point.ph,
        temperature: point.temperature_c,
      })),
    );
    this.step.set(batch.status === 'open' ? 1 : 2);
  }

  protected cheeseKey(type: string): string {
    return enumKey('cheese_type', type);
  }

  protected rackLabel(rack: { room: string; rack: string; shelf: string }): string {
    return `${rack.room} / ${rack.rack} / ${rack.shelf}`;
  }

  protected available(tankId: string): number {
    return this.volumes()[tankId] ?? 0;
  }

  protected kgOf(liters: number | null): number {
    return litersToKg(liters, null);
  }

  protected exceeds(row: TankDrawRow): boolean {
    return row.tankId !== '' && (row.liters ?? 0) > this.available(row.tankId);
  }

  protected setDraw(index: number, change: Partial<TankDrawRow>): void {
    this.draws.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  protected addDraw(): void {
    this.draws.update((rows) => [...rows, { tankId: '', liters: null }]);
  }

  protected removeDraw(index: number): void {
    this.draws.update((rows) => {
      const next = rows.filter((_, position) => position !== index);
      return next.length > 0 ? next : [{ tankId: '', liters: null }];
    });
  }

  protected setPh(index: number, change: Partial<PhRow>): void {
    this.phRows.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  protected addPh(): void {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    this.phRows.update((rows) => [...rows, { at: local, ph: null, temperature: null }]);
  }

  protected removePh(index: number): void {
    this.phRows.update((rows) => rows.filter((_, position) => position !== index));
  }

  protected async create(): Promise<void> {
    const outcome = await this.store.create({
      cheese_type: this.cheeseType(),
      production_date: this.productionDate(),
      vat_number: this.vatNumber().trim(),
      tank_usages: this.validRows(),
    });
    if (this.feedback.report(outcome, 'DAIRY.VAT.CREATED')) {
      await this.lookups.load(true);
      this.step.set(1);
    }
  }

  protected async process(): Promise<void> {
    const batch = this.store.current();
    if (batch === null) {
      return;
    }
    const ph_log: DairyPhPoint[] = this.phRows()
      .filter((row) => row.ph !== null && row.temperature !== null && row.at !== '')
      .map((row) => ({
        at: new Date(row.at).toISOString(),
        ph: row.ph as number,
        temperature_c: row.temperature as number,
      }));
    const outcome = await this.store.process(batch.id, {
      starter_culture: blankToNull(this.starterCulture()),
      starter_amount: this.starterAmount(),
      rennet_type: blankToNull(this.rennetType()),
      rennet_ml: this.rennetMl(),
      ph_log,
      curd_yield_kg: this.curdYield(),
    });
    if (this.feedback.report(outcome, 'DAIRY.MSG.SAVED')) {
      this.step.set(2);
    }
  }

  protected async complete(): Promise<void> {
    const batch = this.store.current();
    if (batch === null) {
      return;
    }
    const outcome = await this.store.complete(batch.id, {
      fresh_yield_24h_kg: this.freshYield() ?? 0,
      plaque_prefix: this.plaquePrefix().trim(),
      plaque_from: this.plaqueFrom() ?? 0,
      plaque_to: this.plaqueTo() ?? 0,
      wheels_count: this.wheelCount(),
      initial_weight_kg: this.initialWeight() ?? 0,
      rack_id: this.rackId(),
    });
    this.feedback.report(outcome, 'DAIRY.VAT.WHEELS_GENERATED', { count: this.wheelCount() });
  }
}
