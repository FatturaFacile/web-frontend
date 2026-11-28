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
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  BE_BOTANICAL_ORIGINS,
  BE_JAR_FORMATS,
  BeBatch,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BEEKEEPING_STYLES } from './beekeeping.styles';
import { BeekeepingStore } from './beekeeping.store';
import {
  analysisPayloadOf,
  AnalysisFormValue,
  batchPayloadOf,
  BatchFormValue,
  BEEKEEPING_MODULE,
  BeOutcome,
  emptyBatchForm,
  emptyIntakeForm,
  emptyJarringForm,
  hmfStatus,
  intakePayloadOf,
  IntakeFormValue,
  isBatchFormValid,
  isIntakeFormValid,
  isJarringFormValid,
  jarringFits,
  jarringPayloadOf,
  JarringFormValue,
  jarringWeightKg,
  moistureStatus,
  qualityColor,
  remainingKg,
  saveFile,
  warningKey,
} from './beekeeping.util';
import { HoneyStore } from './honey.store';
import { TraceTreeComponent } from './trace-tree.component';

/**
 * Honey room (Mod 296): super intake from the apiaries, extraction batches with an automatic HACCP lot code, maturation and
 * laboratory analysis (moisture, HMF with warnings), jarring with stock deduction, TMC and the jar label PDF, and the
 * forward / backward traceability viewer. Harvests and extractions are refused while a hive is in a varroa withdrawal.
 */
@Component({
  selector: 'app-bee-honey',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TraceTreeComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  providers: [BeekeepingStore, HoneyStore],
  styles: [BEEKEEPING_STYLES],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BEEKEEPING_HONEY' | translate"></app-page-header>

    @if (honey.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as failure) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="failure.errorKey ?? '' | translate: failure.context"
        [nzDescription]="failure.detail ?? ''"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="honey.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'beekeeping.honey.intakeTab' | translate">
          @if (canWrite) {
            <nz-card nzSize="small" [nzTitle]="'beekeeping.honey.newIntake' | translate">
              <div class="grid">
                <label class="field" for="bee-in-apiary">
                  <span>{{ 'beekeeping.field.apiary' | translate }}</span>
                  <nz-select
                    nzId="bee-in-apiary"
                    [ngModel]="intake().apiary_id"
                    (ngModelChange)="patchIntake({ apiary_id: $event })"
                  >
                    @for (option of bee.apiaryOptions(); track option.value) {
                      <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="bee-in-date">
                  <span>{{ 'beekeeping.field.harvestedOn' | translate }}</span>
                  <input
                    nz-input
                    id="bee-in-date"
                    type="date"
                    [ngModel]="intake().harvested_on"
                    (ngModelChange)="patchIntake({ harvested_on: $event })"
                  />
                </label>
                <label class="field" for="bee-in-origin">
                  <span>{{ 'beekeeping.field.botanicalOrigin' | translate }}</span>
                  <nz-select
                    nzId="bee-in-origin"
                    [ngModel]="intake().botanical_origin"
                    (ngModelChange)="patchIntake({ botanical_origin: $event })"
                  >
                    @for (origin of origins; track origin) {
                      <nz-option
                        [nzValue]="origin"
                        [nzLabel]="'beekeeping.origin.' + origin | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="bee-in-supers">
                  <span>{{ 'beekeeping.field.supers' | translate }}</span>
                  <nz-input-number
                    id="bee-in-supers"
                    [nzMin]="1"
                    [ngModel]="intake().supers_count"
                    (ngModelChange)="patchIntake({ supers_count: $event ?? 1 })"
                  />
                </label>
                <label class="field" for="bee-in-gross">
                  <span>{{ 'beekeeping.field.grossWeight' | translate }}</span>
                  <nz-input-number
                    id="bee-in-gross"
                    [nzMin]="0"
                    [nzStep]="0.5"
                    [ngModel]="intake().gross_weight_kg"
                    (ngModelChange)="patchIntake({ gross_weight_kg: $event })"
                  />
                </label>
                <label class="field" for="bee-in-net">
                  <span>{{ 'beekeeping.field.netWeight' | translate }}</span>
                  <nz-input-number
                    id="bee-in-net"
                    [nzMin]="0"
                    [nzStep]="0.5"
                    [ngModel]="intake().net_weight_kg"
                    (ngModelChange)="patchIntake({ net_weight_kg: $event })"
                  />
                </label>
              </div>
              <div class="actions">
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  [disabled]="!intakeValid() || honey.saving()"
                  [nzLoading]="honey.saving()"
                  (click)="addIntake()"
                >
                  {{ 'beekeeping.honey.saveIntake' | translate }}
                </button>
              </div>
            </nz-card>
          }
          <nz-table
            #intakeTable
            nzSize="small"
            class="section"
            [nzData]="honey.intakes()"
            [nzPageSize]="15"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'beekeeping.field.harvestedOn' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.apiary' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.botanicalOrigin' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.supers' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.netWeight' | translate }}</th>
                <th scope="col">{{ 'beekeeping.column.status' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of intakeTable.data; track row.id) {
                <tr>
                  <th scope="row">{{ row.harvested_on }}</th>
                  <td>{{ apiaryCode(row.apiary_id) }}</td>
                  <td>{{ 'beekeeping.origin.' + row.botanical_origin | translate }}</td>
                  <td>{{ row.supers_count }}</td>
                  <td>{{ row.net_weight_kg }}</td>
                  <td>
                    <nz-tag [nzColor]="row.extraction_batch_id ? 'green' : 'gold'">{{
                      (row.extraction_batch_id
                        ? 'beekeeping.honey.extracted'
                        : 'beekeeping.honey.pending'
                      ) | translate
                    }}</nz-tag>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'beekeeping.honey.batchTab' | translate">
          @if (canWrite) {
            <nz-card nzSize="small" [nzTitle]="'beekeeping.honey.newBatch' | translate">
              <div class="grid">
                <label class="field wide" for="bee-bt-intakes">
                  <span>{{ 'beekeeping.field.intakes' | translate }}</span>
                  <nz-select
                    nzId="bee-bt-intakes"
                    nzMode="multiple"
                    [ngModel]="batch().intake_ids"
                    (ngModelChange)="patchBatch({ intake_ids: $event })"
                  >
                    @for (row of honey.pendingIntakes(); track row.id) {
                      <nz-option
                        [nzValue]="row.id"
                        [nzLabel]="
                          row.harvested_on +
                          ' · ' +
                          apiaryCode(row.apiary_id) +
                          ' · ' +
                          row.net_weight_kg +
                          ' kg'
                        "
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field" for="bee-bt-date">
                  <span>{{ 'beekeeping.field.extractedOn' | translate }}</span>
                  <input
                    nz-input
                    id="bee-bt-date"
                    type="date"
                    [ngModel]="batch().extracted_on"
                    (ngModelChange)="patchBatch({ extracted_on: $event })"
                  />
                </label>
                <label class="field" for="bee-bt-kg">
                  <span>{{ 'beekeeping.field.extractedKg' | translate }}</span>
                  <nz-input-number
                    id="bee-bt-kg"
                    [nzMin]="0"
                    [nzStep]="0.5"
                    [ngModel]="batch().extracted_kg"
                    (ngModelChange)="patchBatch({ extracted_kg: $event })"
                  />
                </label>
                <label class="field" for="bee-bt-tank">
                  <span>{{ 'beekeeping.field.tank' | translate }}</span>
                  <input
                    nz-input
                    id="bee-bt-tank"
                    [ngModel]="batch().tank_code"
                    (ngModelChange)="patchBatch({ tank_code: $event })"
                  />
                </label>
              </div>
              <div class="actions">
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  [disabled]="!batchValid() || honey.saving()"
                  [nzLoading]="honey.saving()"
                  (click)="createBatch()"
                >
                  {{ 'beekeeping.honey.createBatch' | translate }}
                </button>
              </div>
            </nz-card>
          }
          <nz-table
            #batchTable
            nzSize="small"
            class="section"
            [nzData]="honey.batches()"
            [nzPageSize]="10"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'beekeeping.field.lot' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.botanicalOrigin' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.extractedKg' | translate }}</th>
                <th scope="col">{{ 'beekeeping.column.yield' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.moisture' | translate }}</th>
                <th scope="col">{{ 'beekeeping.field.hmf' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (row of batchTable.data; track row.id) {
                <tr>
                  <th scope="row">{{ row.lot_code }}</th>
                  <td>{{ 'beekeeping.origin.' + row.botanical_origin | translate }}</td>
                  <td>
                    {{ row.extracted_kg }} ({{
                      'beekeeping.honey.remaining' | translate: { kg: remaining(row) }
                    }})
                  </td>
                  <td>{{ row.yield_per_hive_kg ?? '—' }}</td>
                  <td>
                    <nz-tag [nzColor]="color(row.moisture_status)">{{
                      row.moisture_pct ?? '—'
                    }}</nz-tag>
                  </td>
                  <td>
                    <nz-tag [nzColor]="color(row.hmf_status)">{{ row.hmf_mg_kg ?? '—' }}</nz-tag>
                  </td>
                  <td class="actions">
                    @for (code of row.quality_warnings; track code) {
                      <nz-tag nzColor="orange">{{ warningKey(code) | translate }}</nz-tag>
                    }
                    @if (canWrite) {
                      <button nz-button nzSize="small" type="button" (click)="openAnalysis(row)">
                        {{ 'beekeeping.honey.analysis' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        [disabled]="!row.is_marketable"
                        (click)="openJarring(row)"
                      >
                        {{ 'beekeeping.honey.jarring' | translate }}
                      </button>
                    }
                    <button nz-button nzSize="small" type="button" (click)="downloadHaccp(row)">
                      HACCP
                    </button>
                    <button nz-button nzSize="small" type="button" (click)="traceBatch(row)">
                      {{ 'beekeeping.trace.forward' | translate }}
                    </button>
                  </td>
                </tr>
                @for (run of row.jarring_runs ?? []; track run.id) {
                  <tr>
                    <td colspan="7">
                      ↳ {{ run.jar_lot_code }} · {{ run.jar_format_g }} g × {{ run.jars_count }} ·
                      {{ 'beekeeping.field.bestBefore' | translate }} {{ run.best_before }}
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        (click)="downloadLabel(run.id, run.jar_lot_code)"
                      >
                        {{ 'beekeeping.honey.label' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        (click)="traceLot(run.jar_lot_code)"
                      >
                        {{ 'beekeeping.trace.backward' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              }
            </tbody>
          </nz-table>
          @if (honey.batches().length === 0) {
            <nz-empty [nzNotFoundContent]="'beekeeping.honey.empty' | translate"></nz-empty>
          }
        </nz-tab>

        <nz-tab [nzTitle]="'beekeeping.trace.tab' | translate">
          <div class="toolbar">
            <label class="field" for="bee-tr-lot">
              <span>{{ 'beekeeping.trace.lotCode' | translate }}</span>
              <input
                nz-input
                id="bee-tr-lot"
                [ngModel]="lotCode()"
                (ngModelChange)="lotCode.set($event)"
                (keyup.enter)="traceLot(lotCode())"
              />
            </label>
            <button
              nz-button
              nzType="primary"
              type="button"
              [disabled]="lotCode().trim() === ''"
              [nzLoading]="honey.saving()"
              (click)="traceLot(lotCode())"
            >
              {{ 'beekeeping.trace.backward' | translate }}
            </button>
            <label class="field" for="bee-tr-apiary">
              <span>{{ 'beekeeping.field.apiary' | translate }}</span>
              <nz-select
                nzId="bee-tr-apiary"
                nzAllowClear
                [ngModel]="null"
                (ngModelChange)="traceApiary($event)"
              >
                @for (option of bee.apiaryOptions(); track option.value) {
                  <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
                }
              </nz-select>
            </label>
          </div>
          <app-bee-trace-tree [trace]="honey.trace()"></app-bee-trace-tree>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <nz-modal
      [nzVisible]="analysisBatch() !== null"
      [nzTitle]="'beekeeping.honey.analysis' | translate"
      [nzOkText]="'beekeeping.action.save' | translate"
      (nzOnOk)="saveAnalysis()"
      (nzOnCancel)="analysisBatch.set(null)"
    >
      <ng-container *nzModalContent>
        <div class="grid">
          <label class="field" for="bee-an-tank">
            <span>{{ 'beekeeping.field.tank' | translate }}</span>
            <input
              nz-input
              id="bee-an-tank"
              [ngModel]="analysis().tank_code"
              (ngModelChange)="patchAnalysis({ tank_code: $event })"
            />
          </label>
          <label class="field" for="bee-an-decanted">
            <span>{{ 'beekeeping.field.decantedOn' | translate }}</span>
            <input
              nz-input
              id="bee-an-decanted"
              type="date"
              [ngModel]="analysis().decanted_on"
              (ngModelChange)="patchAnalysis({ decanted_on: $event })"
            />
          </label>
          <label class="field" for="bee-an-moisture">
            <span
              >{{ 'beekeeping.field.moisture' | translate }}
              <nz-tag [nzColor]="color(moistureLive())">{{
                'beekeeping.quality.' + moistureLive() | translate
              }}</nz-tag></span
            >
            <nz-input-number
              id="bee-an-moisture"
              [nzMin]="10"
              [nzMax]="40"
              [nzStep]="0.1"
              [ngModel]="analysis().moisture_pct"
              (ngModelChange)="patchAnalysis({ moisture_pct: $event })"
            />
          </label>
          <label class="field" for="bee-an-hmf">
            <span
              >{{ 'beekeeping.field.hmf' | translate }}
              <nz-tag [nzColor]="color(hmfLive())">{{
                'beekeeping.quality.' + hmfLive() | translate
              }}</nz-tag></span
            >
            <nz-input-number
              id="bee-an-hmf"
              [nzMin]="0"
              [nzMax]="500"
              [nzStep]="0.5"
              [ngModel]="analysis().hmf_mg_kg"
              (ngModelChange)="patchAnalysis({ hmf_mg_kg: $event })"
            />
          </label>
          <label class="field wide" for="bee-an-notes">
            <span>{{ 'beekeeping.field.organoleptic' | translate }}</span>
            <textarea
              nz-input
              id="bee-an-notes"
              rows="2"
              [ngModel]="analysis().organoleptic_notes"
              (ngModelChange)="patchAnalysis({ organoleptic_notes: $event })"
            ></textarea>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="jarringBatch() !== null"
      [nzTitle]="'beekeeping.honey.jarring' | translate"
      [nzOkText]="'beekeeping.action.save' | translate"
      [nzOkDisabled]="!jarringOk()"
      (nzOnOk)="saveJarring()"
      (nzOnCancel)="jarringBatch.set(null)"
    >
      <ng-container *nzModalContent>
        <div class="grid">
          <label class="field" for="bee-jr-date">
            <span>{{ 'beekeeping.field.jarredOn' | translate }}</span>
            <input
              nz-input
              id="bee-jr-date"
              type="date"
              [ngModel]="jarring().jarred_on"
              (ngModelChange)="patchJarring({ jarred_on: $event })"
            />
          </label>
          <label class="field" for="bee-jr-format">
            <span>{{ 'beekeeping.field.jarFormat' | translate }}</span>
            <nz-select
              nzId="bee-jr-format"
              [ngModel]="jarring().jar_format_g"
              (ngModelChange)="patchJarring({ jar_format_g: $event })"
            >
              @for (format of formats; track format) {
                <nz-option [nzValue]="format" [nzLabel]="format + ' g'"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="bee-jr-count">
            <span>{{ 'beekeeping.field.jarsCount' | translate }}</span>
            <nz-input-number
              id="bee-jr-count"
              [nzMin]="1"
              [ngModel]="jarring().jars_count"
              (ngModelChange)="patchJarring({ jars_count: $event ?? 1 })"
            />
          </label>
          <label class="field" for="bee-jr-warehouse">
            <span>{{ 'beekeeping.field.warehouse' | translate }}</span>
            <input
              nz-input
              id="bee-jr-warehouse"
              [ngModel]="jarring().warehouse_id"
              (ngModelChange)="patchJarring({ warehouse_id: $event || null })"
            />
          </label>
          <label class="field" for="bee-jr-jar">
            <span>{{ 'beekeeping.field.jarProduct' | translate }}</span>
            <input
              nz-input
              id="bee-jr-jar"
              [ngModel]="jarring().jar_product_id"
              (ngModelChange)="patchJarring({ jar_product_id: $event || null })"
            />
          </label>
          <label class="field" for="bee-jr-cap">
            <span>{{ 'beekeeping.field.capProduct' | translate }}</span>
            <input
              nz-input
              id="bee-jr-cap"
              [ngModel]="jarring().cap_product_id"
              (ngModelChange)="patchJarring({ cap_product_id: $event || null })"
            />
          </label>
          <label class="field" for="bee-jr-label">
            <span>{{ 'beekeeping.field.labelProduct' | translate }}</span>
            <input
              nz-input
              id="bee-jr-label"
              [ngModel]="jarring().label_product_id"
              (ngModelChange)="patchJarring({ label_product_id: $event || null })"
            />
          </label>
        </div>
        <p class="section">
          {{ 'beekeeping.honey.jarringWeight' | translate: { kg: jarringKg() } }}
        </p>
      </ng-container>
    </nz-modal>
  `,
})
export class HoneyComponent implements OnInit {
  readonly honey = inject(HoneyStore);
  readonly bee = inject(BeekeepingStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  readonly canWrite = inject(PermissionsService).canWrite(BEEKEEPING_MODULE);

  readonly origins = BE_BOTANICAL_ORIGINS;
  readonly formats = BE_JAR_FORMATS;
  readonly color = qualityColor;
  readonly warningKey = warningKey;

  readonly intake = signal<IntakeFormValue>(emptyIntakeForm());
  readonly intakeValid = computed(() => isIntakeFormValid(this.intake()));
  readonly batch = signal<BatchFormValue>(emptyBatchForm());
  readonly batchValid = computed(() => isBatchFormValid(this.batch()));
  readonly feedback = signal<BeOutcome | null>(null);
  readonly lotCode = signal('');

  readonly analysisBatch = signal<BeBatch | null>(null);
  readonly analysis = signal<AnalysisFormValue>({
    tank_code: '',
    decanted_on: '',
    moisture_pct: null,
    hmf_mg_kg: null,
    organoleptic_notes: '',
  });
  readonly moistureLive = computed(() =>
    moistureStatus(
      this.analysis().moisture_pct,
      this.bee.lookups()?.parameters.moisture_warning,
      this.bee.lookups()?.parameters.moisture_limit,
    ),
  );
  readonly hmfLive = computed(() =>
    hmfStatus(
      this.analysis().hmf_mg_kg,
      this.bee.lookups()?.parameters.hmf_warning,
      this.bee.lookups()?.parameters.hmf_limit,
    ),
  );

  readonly jarringBatch = signal<BeBatch | null>(null);
  readonly jarring = signal<JarringFormValue>(emptyJarringForm());
  readonly jarringKg = computed(() =>
    jarringWeightKg(this.jarring().jar_format_g, this.jarring().jars_count),
  );
  readonly jarringOk = computed(() => {
    const batch = this.jarringBatch();
    return (
      batch !== null &&
      isJarringFormValid(this.jarring()) &&
      jarringFits(
        remainingKg(batch.extracted_kg, batch.jarred_kg),
        this.jarring().jar_format_g,
        this.jarring().jars_count,
      )
    );
  });

  ngOnInit(): void {
    void this.bee.loadLookups();
    void this.bee.loadApiaries();
    void this.honey.load();
  }

  apiaryCode(id: string): string {
    return this.bee.apiaries().find((apiary) => apiary.id === id)?.code ?? '';
  }

  remaining(batch: BeBatch): string {
    return remainingKg(batch.extracted_kg, batch.jarred_kg).toFixed(2);
  }

  patchIntake(change: Partial<IntakeFormValue>): void {
    this.intake.update((form) => ({ ...form, ...change }));
  }

  patchBatch(change: Partial<BatchFormValue>): void {
    this.batch.update((form) => ({ ...form, ...change }));
  }

  patchAnalysis(change: Partial<AnalysisFormValue>): void {
    this.analysis.update((form) => ({ ...form, ...change }));
  }

  patchJarring(change: Partial<JarringFormValue>): void {
    this.jarring.update((form) => ({ ...form, ...change }));
  }

  private settle(result: BeOutcome, successKey: string): boolean {
    this.feedback.set(result.ok ? null : result);
    if (result.ok) {
      this.message.success(this.i18n.instant(successKey));
    }
    return result.ok;
  }

  async addIntake(): Promise<void> {
    if (
      this.intakeValid() &&
      this.settle(
        await this.honey.addIntake(intakePayloadOf(this.intake())),
        'beekeeping.message.intakeRecorded',
      )
    ) {
      this.intake.set(emptyIntakeForm());
    }
  }

  async createBatch(): Promise<void> {
    if (
      this.batchValid() &&
      this.settle(
        await this.honey.createBatch(batchPayloadOf(this.batch())),
        'beekeeping.message.batchCreated',
      )
    ) {
      this.batch.set(emptyBatchForm());
    }
  }

  openAnalysis(batch: BeBatch): void {
    this.analysis.set({
      tank_code: batch.tank_code ?? '',
      decanted_on: batch.decanted_on ?? '',
      moisture_pct: batch.moisture_pct === null ? null : Number(batch.moisture_pct),
      hmf_mg_kg: batch.hmf_mg_kg === null ? null : Number(batch.hmf_mg_kg),
      organoleptic_notes: batch.organoleptic_notes ?? '',
    });
    this.analysisBatch.set(batch);
  }

  async saveAnalysis(): Promise<void> {
    const batch = this.analysisBatch();
    if (
      batch !== null &&
      this.settle(
        await this.honey.saveAnalysis(batch.id, analysisPayloadOf(this.analysis())),
        'beekeeping.message.analysisRecorded',
      )
    ) {
      this.analysisBatch.set(null);
    }
  }

  openJarring(batch: BeBatch): void {
    this.jarring.set(emptyJarringForm());
    this.jarringBatch.set(batch);
  }

  async saveJarring(): Promise<void> {
    const batch = this.jarringBatch();
    if (
      batch !== null &&
      this.jarringOk() &&
      this.settle(
        await this.honey.jar(batch.id, jarringPayloadOf(this.jarring())),
        'beekeeping.message.jarringRecorded',
      )
    ) {
      this.jarringBatch.set(null);
    }
  }

  async downloadLabel(runId: string, lotCode: string): Promise<void> {
    const result = await this.honey.downloadLabel(runId, this.i18n.currentLanguage());
    if (result.ok && result.value) {
      saveFile(result.value, `jar-label-${lotCode}.pdf`);
    } else {
      this.feedback.set(result);
    }
  }

  async downloadHaccp(batch: BeBatch): Promise<void> {
    const result = await this.honey.downloadHaccp(batch.id, this.i18n.currentLanguage());
    if (result.ok && result.value) {
      saveFile(result.value, `haccp-${batch.lot_code}.pdf`);
    } else {
      this.feedback.set(result);
    }
  }

  async traceLot(code: string): Promise<void> {
    this.lotCode.set(code);
    const result = await this.honey.traceBackward(code);
    this.feedback.set(result.ok ? null : result);
  }

  async traceBatch(batch: BeBatch): Promise<void> {
    await this.honey.traceForward('batch', batch.id);
  }

  async traceApiary(apiaryId: string | null): Promise<void> {
    if (apiaryId !== null) {
      await this.honey.traceForward('apiary', apiaryId);
    }
  }
}
