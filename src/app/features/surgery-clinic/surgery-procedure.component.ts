import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, SC_DRUG_ROUTES, ScAnesthesiaVital } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  SurgeryChecklistWizardComponent,
  ScSignRequest,
} from './surgery-checklist-wizard.component';
import { SurgeryLookupStore, SurgeryProcedureStore } from './surgery-clinic.stores';
import { countsDifference, errorText, nextAction, ScOutcome } from './surgery-clinic.util';
import {
  ScFeedback,
  SurgeryFeedbackComponent,
  SurgeryStatusTagComponent,
} from './surgery-shared.components';
import { SurgeryUdiInputComponent } from './surgery-udi-input.component';

/**
 * Operating room registry of one procedure (tablet friendly): the status and the next gated step, the WHO checklist wizard, the gauze and instrument
 * counts, the anaesthesia chart, the drug and narcotics log and the UDI scanner with the implant list.
 */
@Component({
  selector: 'app-surgery-procedure',
  imports: [
    DatePipe,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    SurgeryChecklistWizardComponent,
    SurgeryFeedbackComponent,
    SurgeryStatusTagComponent,
    SurgeryUdiInputComponent,
    TranslatePipe,
  ],
  providers: [SurgeryProcedureStore],
  styleUrl: './surgery-clinic.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SURGERY_REGISTRY' | translate"
      [subtitle]="store.procedure()?.procedure_code ?? ''"
    ></app-page-header>

    <app-surgery-feedback [feedback]="feedback()" />
    @if (loadError(); as message) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="message"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.procedure(); as procedure) {
        <div class="toolbar" data-test="summary">
          <app-surgery-status-tag enumName="PROCEDURE_STATUS" [value]="procedure.status" />
          <span>
            <strong>{{ procedure.procedure_name }}</strong> — {{ procedure.patient_name }} ({{
              procedure.patient_reference
            }})
          </span>
          <span class="hint">
            {{ procedure.surgery_start_at | date: 'short' }} ·
            {{ procedure.operating_room?.code }} · {{ procedure.team?.lead_surgeon }}
          </span>
          <span class="spacer"></span>
          @if (action(); as step) {
            @if (step === 'check_in') {
              <button
                nz-button
                nzType="primary"
                class="touch"
                data-test="check-in"
                [disabled]="store.busy()"
                (click)="advance('checked_in')"
              >
                {{ 'SURGERY.UI.registry.checkIn' | translate }}
              </button>
            }
            @if (step === 'incision') {
              <button
                nz-button
                nzType="primary"
                nzDanger
                class="touch"
                data-test="incision"
                [disabled]="store.busy()"
                (click)="advance('in_surgery')"
              >
                {{ 'SURGERY.UI.registry.incision' | translate }}
              </button>
            }
            @if (step === 'close') {
              <button
                nz-button
                nzType="primary"
                class="touch"
                data-test="close"
                [disabled]="store.busy()"
                (click)="advance('completed')"
              >
                {{ 'SURGERY.UI.registry.close' | translate }}
              </button>
            }
          }
          <a
            nz-button
            class="touch"
            [routerLink]="['/surgery-clinic/procedures', procedure.id, 'billing']"
            >{{ 'SURGERY.UI.btn.billing' | translate }}</a
          >
        </div>

        <nz-tabs>
          <nz-tab [nzTitle]="'SURGERY.UI.registry.tabChecklist' | translate">
            <app-surgery-checklist-wizard
              [procedure]="procedure"
              [checklists]="store.checklists()"
              [busy]="store.busy()"
              (signed)="sign($event)"
            />

            <h4 class="section-title">{{ 'SURGERY.UI.registry.counts' | translate }}</h4>
            <div class="form-grid" data-test="counts">
              <div class="wide hint">
                {{
                  'SURGERY.UI.registry.countsState'
                    | translate
                      : {
                          gauzeInitial: procedure.counts.gauze_initial ?? '—',
                          gauzeFinal: procedure.counts.gauze_final ?? '—',
                          instrumentsInitial: procedure.counts.instruments_initial ?? '—',
                          instrumentsFinal: procedure.counts.instruments_final ?? '—',
                        }
                }}
              </div>
              <label class="field" for="sc-counts-stage">
                <span>{{ 'SURGERY.UI.registry.countStage' | translate }}</span>
                <nz-select nzId="sc-counts-stage" [formControl]="stage">
                  <nz-option
                    nzValue="initial"
                    [nzLabel]="'SURGERY.UI.registry.stageInitial' | translate"
                  ></nz-option>
                  <nz-option
                    nzValue="final"
                    [nzLabel]="'SURGERY.UI.registry.stageFinal' | translate"
                  ></nz-option>
                </nz-select>
              </label>
              <label class="field" for="sc-counts-gauze">
                <span>{{ 'SURGERY.UI.registry.gauze' | translate }}</span>
                <nz-input-number
                  nzId="sc-counts-gauze"
                  [nzMin]="0"
                  [formControl]="gauze"
                ></nz-input-number>
              </label>
              <label class="field" for="sc-counts-instr">
                <span>{{ 'SURGERY.UI.registry.instruments' | translate }}</span>
                <nz-input-number
                  nzId="sc-counts-instr"
                  [nzMin]="0"
                  [formControl]="instruments"
                ></nz-input-number>
              </label>
              <div class="field">
                <span>&nbsp;</span>
                <button
                  nz-button
                  nzType="primary"
                  class="touch"
                  data-test="save-counts"
                  [disabled]="store.busy()"
                  (click)="saveCounts()"
                >
                  {{ 'SURGERY.UI.registry.saveCounts' | translate }}
                </button>
              </div>
            </div>
            @if (difference(); as diff) {
              @if (procedure.counts.mismatch) {
                <nz-alert
                  class="blocker"
                  data-test="counts-mismatch"
                  nzType="error"
                  nzShowIcon
                  [nzMessage]="
                    'SURGERY.UI.registry.countsMismatch'
                      | translate: { gauze: diff.gauze, instruments: diff.instruments }
                  "
                ></nz-alert>
              } @else {
                <nz-alert
                  class="blocker"
                  data-test="counts-ok"
                  nzType="success"
                  nzShowIcon
                  [nzMessage]="'SURGERY.UI.registry.countsOk' | translate"
                ></nz-alert>
              }
            }
          </nz-tab>

          <nz-tab [nzTitle]="'SURGERY.UI.registry.tabAnesthesia' | translate">
            <form [formGroup]="anesthesia" class="form-grid" data-test="anesthesia">
              <label class="field" for="sc-an-asa">
                <span>{{ 'SURGERY.UI.anesthesia.asaClass' | translate }}</span>
                <nz-input-number
                  nzId="sc-an-asa"
                  [nzMin]="1"
                  [nzMax]="6"
                  formControlName="asa_class"
                ></nz-input-number>
              </label>
              <label class="field" for="sc-an-tech">
                <span>{{ 'SURGERY.UI.anesthesia.technique' | translate }}</span>
                <input nz-input id="sc-an-tech" maxlength="60" formControlName="technique" />
              </label>
              <label class="field" for="sc-an-airway">
                <span>{{ 'SURGERY.UI.anesthesia.airway' | translate }}</span>
                <input nz-input id="sc-an-airway" maxlength="60" formControlName="airway" />
              </label>
              <label class="field wide" for="sc-an-notes">
                <span>{{ 'SURGERY.UI.anesthesia.notes' | translate }}</span>
                <textarea
                  nz-input
                  id="sc-an-notes"
                  rows="3"
                  maxlength="5000"
                  formControlName="notes"
                ></textarea>
              </label>
            </form>
            <h4 class="section-title">{{ 'SURGERY.UI.anesthesia.vitals' | translate }}</h4>
            <nz-table
              #vitalsTable
              [nzData]="vitals()"
              [nzShowPagination]="false"
              nzSize="small"
              data-test="vitals"
            >
              <thead>
                <tr>
                  <th>{{ 'SURGERY.UI.anesthesia.at' | translate }}</th>
                  <th>{{ 'SURGERY.UI.anesthesia.heartRate' | translate }}</th>
                  <th>{{ 'SURGERY.UI.anesthesia.systolic' | translate }}</th>
                  <th>{{ 'SURGERY.UI.anesthesia.diastolic' | translate }}</th>
                  <th>{{ 'SURGERY.UI.anesthesia.spo2' | translate }}</th>
                  <th>{{ 'SURGERY.UI.anesthesia.temperature' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (row of vitalsTable.data; track $index) {
                  <tr>
                    <td>{{ row.at | date: 'short' }}</td>
                    <td>{{ row.heart_rate }}</td>
                    <td>{{ row.systolic }}</td>
                    <td>{{ row.diastolic }}</td>
                    <td>{{ row.spo2 }}</td>
                    <td>{{ row.temperature }}</td>
                    <td>
                      <button nz-button nzSize="small" (click)="removeVital($index)">
                        {{ 'SURGERY.UI.btn.remove' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <form
              [formGroup]="vitalForm"
              class="split-row"
              data-test="vital-form"
              (ngSubmit)="addVital()"
            >
              <label class="field" for="sc-vt-hr">
                <span>{{ 'SURGERY.UI.anesthesia.heartRate' | translate }}</span>
                <nz-input-number
                  nzId="sc-vt-hr"
                  [nzMin]="0"
                  [nzMax]="300"
                  formControlName="heart_rate"
                ></nz-input-number>
              </label>
              <label class="field" for="sc-vt-sys">
                <span>{{ 'SURGERY.UI.anesthesia.systolic' | translate }}</span>
                <nz-input-number
                  nzId="sc-vt-sys"
                  [nzMin]="0"
                  [nzMax]="350"
                  formControlName="systolic"
                ></nz-input-number>
              </label>
              <label class="field" for="sc-vt-dia">
                <span>{{ 'SURGERY.UI.anesthesia.diastolic' | translate }}</span>
                <nz-input-number
                  nzId="sc-vt-dia"
                  [nzMin]="0"
                  [nzMax]="250"
                  formControlName="diastolic"
                ></nz-input-number>
              </label>
              <label class="field" for="sc-vt-spo2">
                <span>{{ 'SURGERY.UI.anesthesia.spo2' | translate }}</span>
                <nz-input-number
                  nzId="sc-vt-spo2"
                  [nzMin]="0"
                  [nzMax]="100"
                  formControlName="spo2"
                ></nz-input-number>
              </label>
              <label class="field" for="sc-vt-temp">
                <span>{{ 'SURGERY.UI.anesthesia.temperature' | translate }}</span>
                <nz-input-number
                  nzId="sc-vt-temp"
                  [nzMin]="20"
                  [nzMax]="45"
                  [nzStep]="0.1"
                  formControlName="temperature"
                ></nz-input-number>
              </label>
              <div class="field">
                <span>&nbsp;</span>
                <button nz-button class="touch" type="submit" data-test="add-vital">
                  {{ 'SURGERY.UI.anesthesia.addVital' | translate }}
                </button>
              </div>
            </form>
            <button
              nz-button
              nzType="primary"
              class="touch"
              data-test="save-anesthesia"
              [disabled]="store.busy()"
              (click)="saveAnesthesia()"
            >
              {{ 'SURGERY.UI.anesthesia.save' | translate }}
            </button>
          </nz-tab>

          <nz-tab [nzTitle]="'SURGERY.UI.registry.tabDrugs' | translate">
            <form
              [formGroup]="drugForm"
              class="form-grid"
              data-test="drug-form"
              (ngSubmit)="logDrug()"
            >
              <label class="field" for="sc-dr-name">
                <span>{{ 'SURGERY.UI.drug.name' | translate }}</span>
                <input nz-input id="sc-dr-name" maxlength="160" formControlName="drug_name" />
              </label>
              <label class="field" for="sc-dr-atc">
                <span>{{ 'SURGERY.UI.drug.atc' | translate }}</span>
                <input nz-input id="sc-dr-atc" maxlength="12" formControlName="atc_code" />
              </label>
              <label class="field" for="sc-dr-lot">
                <span>{{ 'SURGERY.UI.drug.lot' | translate }}</span>
                <input nz-input id="sc-dr-lot" maxlength="40" formControlName="lot_number" />
              </label>
              <label class="field" for="sc-dr-qty">
                <span>{{ 'SURGERY.UI.drug.quantity' | translate }}</span>
                <nz-input-number
                  nzId="sc-dr-qty"
                  [nzMin]="0"
                  [nzStep]="0.5"
                  formControlName="quantity"
                ></nz-input-number>
              </label>
              <label class="field" for="sc-dr-unit">
                <span>{{ 'SURGERY.UI.drug.unit' | translate }}</span>
                <input nz-input id="sc-dr-unit" maxlength="12" formControlName="unit" />
              </label>
              <label class="field" for="sc-dr-route">
                <span>{{ 'SURGERY.UI.drug.route' | translate }}</span>
                <nz-select nzId="sc-dr-route" formControlName="route">
                  @for (route of routes; track route) {
                    <nz-option
                      [nzValue]="route"
                      [nzLabel]="'SURGERY.V.DRUG_ROUTE.' + route | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="sc-dr-by">
                <span>{{ 'SURGERY.UI.drug.administeredBy' | translate }}</span>
                <nz-select nzId="sc-dr-by" formControlName="administered_by_id">
                  @for (member of lookups.staff(); track member.id) {
                    <nz-option [nzValue]="member.id" [nzLabel]="member.name"></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="sc-dr-witness">
                <span>{{ 'SURGERY.UI.drug.witness' | translate }}</span>
                <nz-select nzId="sc-dr-witness" nzAllowClear formControlName="witness_id">
                  @for (member of lookups.staff(); track member.id) {
                    <nz-option [nzValue]="member.id" [nzLabel]="member.name"></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field inline" for="sc-dr-narcotic">
                <input
                  id="sc-dr-narcotic"
                  type="checkbox"
                  formControlName="is_narcotic"
                  data-test="narcotic"
                />
                <span>{{ 'SURGERY.UI.drug.narcotic' | translate }}</span>
              </label>
              <div class="field">
                <span>&nbsp;</span>
                <button
                  nz-button
                  nzType="primary"
                  class="touch"
                  type="submit"
                  data-test="log-drug"
                  [disabled]="store.busy() || drugForm.invalid || witnessMissing()"
                >
                  {{ 'SURGERY.UI.drug.log' | translate }}
                </button>
              </div>
            </form>
            @if (witnessMissing()) {
              <p class="hint" data-test="witness-hint">
                {{ 'SURGERY.UI.drug.witnessRequired' | translate }}
              </p>
            }
            <nz-table
              #drugsTable
              [nzData]="store.drugs()"
              [nzShowPagination]="false"
              nzSize="small"
              data-test="drugs"
            >
              <thead>
                <tr>
                  <th>{{ 'SURGERY.UI.drug.name' | translate }}</th>
                  <th>{{ 'SURGERY.UI.drug.quantity' | translate }}</th>
                  <th>{{ 'SURGERY.UI.drug.route' | translate }}</th>
                  <th>{{ 'SURGERY.UI.drug.administeredBy' | translate }}</th>
                  <th>{{ 'SURGERY.UI.drug.registerNumber' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (drug of drugsTable.data; track drug.id) {
                  <tr>
                    <td>
                      {{ drug.drug_name }}
                      @if (drug.is_narcotic) {
                        <nz-tag nzColor="red">{{ 'SURGERY.UI.drug.narcotic' | translate }}</nz-tag>
                      }
                    </td>
                    <td>{{ drug.quantity }} {{ drug.unit }}</td>
                    <td>{{ 'SURGERY.V.DRUG_ROUTE.' + drug.route | translate }}</td>
                    <td>
                      {{ drug.administered_by }}
                      @if (drug.witness) {
                        / {{ drug.witness }}
                      }
                    </td>
                    <td>{{ drug.register_number }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>

            <h4 class="section-title">{{ 'SURGERY.UI.drug.register' | translate }}</h4>
            <button
              nz-button
              class="touch"
              data-test="load-register"
              (click)="store.loadRegister()"
            >
              {{ 'SURGERY.UI.drug.loadRegister' | translate }}
            </button>
            <nz-table
              #registerTable
              [nzData]="store.register()"
              [nzShowPagination]="false"
              nzSize="small"
              data-test="register"
            >
              <thead>
                <tr>
                  <th>{{ 'SURGERY.UI.drug.registerNumber' | translate }}</th>
                  <th>{{ 'SURGERY.UI.drug.name' | translate }}</th>
                  <th>{{ 'SURGERY.UI.drug.quantity' | translate }}</th>
                  <th>{{ 'SURGERY.UI.drug.administeredBy' | translate }}</th>
                  <th>{{ 'SURGERY.UI.drug.witness' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (entry of registerTable.data; track entry.id) {
                  <tr>
                    <td>{{ entry.register_number }}</td>
                    <td>{{ entry.drug_name }}</td>
                    <td>{{ entry.quantity }} {{ entry.unit }}</td>
                    <td>{{ entry.administered_by }}</td>
                    <td>{{ entry.witness }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>

          <nz-tab [nzTitle]="'SURGERY.UI.registry.tabImplants' | translate">
            @if (procedure.status !== 'in_surgery') {
              <nz-alert
                class="blocker"
                data-test="implant-blocker"
                nzType="info"
                nzShowIcon
                [nzMessage]="'SURGERY.UI.udi.onlyInSurgery' | translate"
              ></nz-alert>
            }
            <app-surgery-udi-input
              [busy]="store.busy() || procedure.status !== 'in_surgery'"
              (scanned)="scan($event)"
            />
            @if (store.lastImplant(); as last) {
              <nz-alert
                class="blocker"
                data-test="last-implant"
                nzType="success"
                nzShowIcon
                [nzMessage]="
                  'SURGERY.UI.udi.logged'
                    | translate: { device: last.device_name, lot: last.lot_number ?? '—' }
                "
              ></nz-alert>
            }
            <nz-table
              #implantsTable
              [nzData]="store.implants()"
              [nzShowPagination]="false"
              nzSize="small"
              data-test="implants"
            >
              <thead>
                <tr>
                  <th>{{ 'SURGERY.UI.udi.device' | translate }}</th>
                  <th>{{ 'SURGERY.UI.udi.gtinLabel' | translate }}</th>
                  <th>{{ 'SURGERY.UI.udi.lot' | translate }}</th>
                  <th>{{ 'SURGERY.UI.udi.serial' | translate }}</th>
                  <th>{{ 'SURGERY.UI.udi.expiry' | translate }}</th>
                  <th>{{ 'SURGERY.UI.udi.quantity' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (implant of implantsTable.data; track implant.id) {
                  <tr>
                    <td>
                      {{ implant.device_name }}<br /><span class="hint">{{
                        implant.manufacturer
                      }}</span>
                    </td>
                    <td>{{ implant.gtin }}</td>
                    <td>{{ implant.lot_number }}</td>
                    <td>{{ implant.serial_number }}</td>
                    <td>{{ implant.expiry_date }}</td>
                    <td>{{ implant.quantity }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>
        </nz-tabs>
      }
    </nz-spin>
  `,
})
export class SurgeryProcedureComponent implements OnInit {
  protected readonly store = inject(SurgeryProcedureStore);
  protected readonly lookups = inject(SurgeryLookupStore);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder);
  private readonly i18n = inject(I18nService);

  protected readonly routes = SC_DRUG_ROUTES;
  protected readonly feedback = signal<ScFeedback | null>(null);
  protected readonly vitals = signal<ScAnesthesiaVital[]>([]);

  protected readonly stage = this.fb.nonNullable.control<'initial' | 'final'>('initial');
  protected readonly gauze = this.fb.nonNullable.control(0);
  protected readonly instruments = this.fb.nonNullable.control(0);

  protected readonly anesthesia = this.fb.nonNullable.group({
    asa_class: this.fb.nonNullable.control<number | null>(null),
    technique: [''],
    airway: [''],
    notes: [''],
  });
  protected readonly vitalForm = this.fb.nonNullable.group({
    heart_rate: this.fb.nonNullable.control<number | null>(null),
    systolic: this.fb.nonNullable.control<number | null>(null),
    diastolic: this.fb.nonNullable.control<number | null>(null),
    spo2: this.fb.nonNullable.control<number | null>(null),
    temperature: this.fb.nonNullable.control<number | null>(null),
  });
  protected readonly drugForm = this.fb.nonNullable.group({
    drug_name: ['', [Validators.required, Validators.maxLength(160)]],
    atc_code: [''],
    lot_number: [''],
    quantity: this.fb.nonNullable.control<number | null>(null, [
      Validators.required,
      Validators.min(0.001),
    ]),
    unit: ['mg'],
    route: this.fb.nonNullable.control<(typeof SC_DRUG_ROUTES)[number]>('iv'),
    administered_by_id: ['', Validators.required],
    witness_id: this.fb.nonNullable.control<string | null>(null),
    is_narcotic: [false],
  });

  protected readonly loadError = computed(() => {
    const error = this.store.error();

    return error ? errorText(error, (key, params) => this.i18n.translate(key, params)) : null;
  });
  protected readonly action = computed(() => {
    const status = this.store.procedure()?.status;

    return status ? nextAction(status) : null;
  });
  protected readonly difference = computed(() => {
    const procedure = this.store.procedure();

    return procedure ? countsDifference(procedure.counts) : null;
  });

  /** A narcotic needs a witness other than the person who gives it. */
  protected witnessMissing(): boolean {
    const value = this.drugForm.getRawValue();

    return (
      value.is_narcotic && (!value.witness_id || value.witness_id === value.administered_by_id)
    );
  }

  constructor() {
    // The anaesthesia chart form follows the saved chart.
    effect(() => {
      const record = this.store.procedure()?.anesthesia_record ?? null;
      this.anesthesia.patchValue({
        asa_class: record?.asa_class ?? null,
        technique: record?.technique ?? '',
        airway: record?.airway ?? '',
        notes: record?.notes ?? '',
      });
      this.vitals.set(record?.vitals ?? []);
    });
  }

  ngOnInit(): void {
    void this.lookups.load();
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      void this.store.load(id);
    }
  }

  private async report(work: Promise<ScOutcome>, successKey: string): Promise<boolean> {
    const outcome = await work;
    this.feedback.set({ outcome, successKey });

    return outcome.ok;
  }

  protected advance(target: 'checked_in' | 'in_surgery' | 'completed'): Promise<boolean> {
    return this.report(this.store.advance(target), 'SURGERY.MSG.procedure_advanced');
  }

  protected sign(request: ScSignRequest): Promise<boolean> {
    return this.report(
      this.store.signPhase(request.phase, request.items),
      'SURGERY.MSG.checklist_completed',
    );
  }

  protected saveCounts(): Promise<boolean> {
    return this.report(
      this.store.recordCounts({
        stage: this.stage.value,
        gauze_count: this.gauze.value,
        instrument_count: this.instruments.value,
      }),
      'SURGERY.MSG.counts_recorded',
    );
  }

  protected addVital(): void {
    const value = this.vitalForm.getRawValue();
    this.vitals.update((rows) => [...rows, { at: new Date().toISOString(), ...value }]);
    this.vitalForm.reset();
  }

  protected removeVital(index: number): void {
    this.vitals.update((rows) => rows.filter((_, position) => position !== index));
  }

  protected saveAnesthesia(): Promise<boolean> {
    const value = this.anesthesia.getRawValue();

    return this.report(
      this.store.saveAnesthesia({ ...value, vitals: this.vitals() }),
      'SURGERY.MSG.anesthesia_saved',
    );
  }

  protected async logDrug(): Promise<void> {
    if (this.drugForm.invalid || this.witnessMissing()) {
      return;
    }
    const value = this.drugForm.getRawValue();
    const ok = await this.report(
      this.store.logDrug({
        drug_name: value.drug_name,
        atc_code: value.atc_code || null,
        lot_number: value.lot_number || null,
        quantity: value.quantity ?? 0,
        unit: value.unit || null,
        route: value.route,
        is_narcotic: value.is_narcotic,
        administered_by_id: value.administered_by_id,
        witness_id: value.witness_id,
      }),
      'SURGERY.MSG.drug_logged',
    );
    if (ok) {
      this.drugForm.patchValue({
        drug_name: '',
        atc_code: '',
        lot_number: '',
        quantity: null,
        witness_id: null,
        is_narcotic: false,
      });
    }
  }

  protected scan(barcode: string): Promise<boolean> {
    return this.report(
      this.store.logImplant({ udi_barcode: barcode, quantity: 1 }),
      'SURGERY.MSG.implant_logged',
    );
  }
}
