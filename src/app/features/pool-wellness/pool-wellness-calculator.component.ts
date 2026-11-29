import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCollapseModule } from 'ng-zorro-antd/collapse';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import {
  PW_DISINFECTION_SYSTEMS,
  PW_INGEST_DEVICES,
  PW_PARAMETER_KEYS,
  PW_READING_SOURCES,
  PW_STANDARD_PROFILES,
  PwDisinfectionSystem,
  PwDosingPrescription,
  PwEvaluatePayload,
  PwIngestDevice,
  PwInputParameterKey,
  PwInstallation,
  PwLogPayload,
  PwParameterCompliance,
  PwParameterKey,
  PwReadingSource,
  PwReadings,
  PwReadingsInput,
  PwStandardProfile,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PoolLsiGaugeComponent } from './pool-lsi-gauge.component';
import { PoolTagComponent } from './pool-status-tag.component';
import { PoolWellnessCalculatorStore, PoolWellnessLookupStore } from './pool-wellness.stores';
import {
  blankToNull,
  canEvaluate,
  cleanParams,
  complianceColor,
  complianceIcon,
  doseParams,
  feedbackOf,
  formatAmount,
  formatReading,
  parameterDefinition,
  parseVendorPayload,
  productName,
  PwFeedback,
  PW_INPUT_PARAMETER_KEYS,
  readingsPayload,
  severityColor,
  severityIcon,
} from './pool-wellness.util';

/** Milliseconds the calculator waits after the last change before it asks the API for the evaluation. */
export const EVALUATE_DEBOUNCE_MS = 350;

/** What the calculator inputs hold. */
export interface PwCalculatorInput {
  installationId: string | null;
  /** Volume in cubic meters: the one of the installation, or the custom one. */
  volume: number | null;
  standard: PwStandardProfile | null;
  disinfection: PwDisinfectionSystem | null;
  readings: PwReadingsInput;
}

/** The evaluation request; null while the pH or the volume is missing. The API reads the volume of a picked installation itself. */
export function evaluatePayloadOf(input: PwCalculatorInput): PwEvaluatePayload | null {
  if (!canEvaluate(input.readings, input.volume)) {
    return null;
  }
  return {
    ...(input.installationId === null
      ? { volume_cubic_meters: input.volume ?? undefined }
      : { installation_id: input.installationId }),
    ...(input.standard === null ? {} : { standard_profile: input.standard }),
    ...(input.disinfection === null ? {} : { disinfection_system: input.disinfection }),
    readings: readingsPayload(input.readings),
  };
}

/** The log request of an evaluation: it needs an installation. */
export function logPayloadOf(
  input: PwCalculatorInput,
  source: PwReadingSource,
  deviceId: string,
  notes: string,
): PwLogPayload | null {
  if (input.installationId === null || !canEvaluate(input.readings, input.volume)) {
    return null;
  }
  const device = blankToNull(deviceId);
  const note = blankToNull(notes);
  return {
    installation_id: input.installationId,
    ...(input.standard === null ? {} : { standard_profile: input.standard }),
    ...(input.disinfection === null ? {} : { disinfection_system: input.disinfection }),
    readings: readingsPayload(input.readings),
    source,
    ...(source !== 'MANUAL' && device !== null ? { device_id: device } : {}),
    ...(note === null ? {} : { notes: note }),
  };
}

/** The readings of a log as inputs (the computed combined chlorine is not an input). */
export function inputsOfReadings(readings: PwReadings): PwReadingsInput {
  const inputs: PwReadingsInput = {};
  for (const key of PW_INPUT_PARAMETER_KEYS) {
    const value = readings[key];
    if (value !== null && value !== undefined) {
      inputs[key] = value;
    }
  }
  return inputs;
}

/**
 * Chemistry and Langelier saturation index calculator. The chemistry is computed by the API: while the readings change the page
 * asks for the evaluation (debounced) and shows the saturation gauge, the compliance of every parameter against the standard of
 * the installation, the corrective actions and the dosing prescriptions. One click logs the reading in the register.
 */
@Component({
  selector: 'app-pool-wellness-calculator',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCollapseModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    PageHeaderComponent,
    PoolLsiGaugeComponent,
    PoolTagComponent,
    TranslatePipe,
  ],
  providers: [PoolWellnessCalculatorStore],
  styleUrl: './pool-wellness.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.POOL_WELLNESS_CALCULATOR' | translate"
      [subtitle]="'POOL.UI.calculator.subtitle' | translate"
    ></app-page-header>

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="calculator-feedback"
        [nzType]="f.type"
        nzShowIcon
        nzCloseable
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }

    <div class="calc-grid">
      <section [attr.aria-label]="'POOL.UI.calculator.inputs' | translate">
        <nz-card [nzTitle]="'POOL.UI.calculator.inputs' | translate">
          <div class="form-grid single">
            <label class="field" for="pw-calc-installation">
              <span>{{ 'POOL.UI.calculator.installation' | translate }}</span>
              <nz-select
                nzAllowClear
                nzShowSearch
                nzId="pw-calc-installation"
                data-test="calc-installation"
                [nzPlaceHolder]="'POOL.UI.calculator.customVolume' | translate"
                [ngModel]="installationId()"
                (ngModelChange)="pickInstallation($event ?? null)"
              >
                @for (installation of lookup.activeInstallations(); track installation.id) {
                  <nz-option [nzValue]="installation.id" [nzLabel]="installation.name"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="pw-calc-volume">
              <span>{{ 'POOL.UI.field.volume' | translate }} *</span>
              <nz-input-number
                nzId="pw-calc-volume"
                data-test="calc-volume"
                [nzMin]="0"
                [nzStep]="1"
                [nzDisabled]="installationId() !== null"
                [ngModel]="volume()"
                (ngModelChange)="volume.set($event)"
              ></nz-input-number>
            </label>
            <label class="field" for="pw-calc-standard">
              <span>{{ 'POOL.UI.field.standardProfile' | translate }}</span>
              <nz-select
                nzAllowClear
                nzId="pw-calc-standard"
                [nzPlaceHolder]="'POOL.V.NONE_PRIVATE' | translate"
                [ngModel]="standard()"
                (ngModelChange)="standard.set($event ?? null)"
              >
                @for (profile of profiles; track profile) {
                  <nz-option
                    [nzValue]="profile"
                    [nzLabel]="'POOL.V.' + profile | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="pw-calc-disinfection">
              <span>{{ 'POOL.UI.field.disinfection' | translate }}</span>
              <nz-select
                nzAllowClear
                nzId="pw-calc-disinfection"
                [ngModel]="disinfection()"
                (ngModelChange)="disinfection.set($event ?? null)"
              >
                @for (system of systems; track system) {
                  <nz-option
                    [nzValue]="system"
                    [nzLabel]="'POOL.V.' + system | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          </div>

          <h4 class="section-title">{{ 'POOL.UI.calculator.readings' | translate }}</h4>
          @for (row of rows(); track row.key) {
            <div
              class="parameter-row"
              data-test="parameter-row"
              [class.out-of-spec]="isCritical(row.key)"
            >
              @if (row.computed) {
                <span class="parameter-name"
                  >{{ 'POOL.PARAM.' + row.key | translate }} <small>({{ row.unit }})</small></span
                >
                <output class="mono" [attr.data-test]="'computed-' + row.key">{{
                  computedValue(row.key, row.decimals)
                }}</output>
              } @else {
                <label class="parameter-name" [attr.for]="'pw-calc-' + row.key"
                  >{{ 'POOL.PARAM.' + row.key | translate }} <small>({{ row.unit }})</small>
                  @if (row.key === 'ph') {
                    *
                  }
                </label>
                <nz-input-number
                  [nzId]="'pw-calc-' + row.key"
                  [attr.data-test]="'reading-' + row.key"
                  [nzStep]="row.step"
                  [nzPrecision]="row.decimals"
                  [ngModel]="readings()[row.input]"
                  (ngModelChange)="setReading(row.input, $event)"
                ></nz-input-number>
              }
              @if (parameterStatus(row.key); as status) {
                <app-pool-tag
                  [value]="status.status"
                  [color]="color(status.status)"
                  [icon]="icon(status.status)"
                ></app-pool-tag>
                <small class="hint">{{ rangeText(status) }}</small>
              }
              @if (row.key === 'tds_mg_l' && evaluation()?.tds_estimated) {
                <small class="hint" data-test="tds-estimated">{{
                  'POOL.UI.calculator.tdsEstimated'
                    | translate: { value: computedValue('tds_mg_l', row.decimals) }
                }}</small>
              }
            </div>
          }

          <h4 class="section-title">{{ 'POOL.UI.calculator.logOptions' | translate }}</h4>
          <div class="form-grid">
            <label class="field" for="pw-calc-source">
              <span>{{ 'POOL.UI.calculator.source' | translate }}</span>
              <nz-select
                nzId="pw-calc-source"
                [ngModel]="source()"
                (ngModelChange)="source.set($event)"
              >
                @for (option of sources; track option) {
                  <nz-option
                    [nzValue]="option"
                    [nzLabel]="'POOL.V.' + option | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            @if (source() !== 'MANUAL') {
              <label class="field" for="pw-calc-device">
                <span>{{ 'POOL.UI.calculator.deviceId' | translate }}</span>
                <input
                  nz-input
                  id="pw-calc-device"
                  [ngModel]="deviceId()"
                  (ngModelChange)="deviceId.set($event)"
                />
              </label>
            }
            <label class="field" for="pw-calc-notes">
              <span>{{ 'POOL.UI.field.notes' | translate }}</span>
              <input
                nz-input
                id="pw-calc-notes"
                [ngModel]="notes()"
                (ngModelChange)="notes.set($event)"
              />
            </label>
          </div>
        </nz-card>

        <nz-collapse class="section-title">
          <nz-collapse-panel [nzHeader]="'POOL.UI.calculator.importTitle' | translate">
            <div class="form-grid single">
              <label class="field" for="pw-ingest-device">
                <span>{{ 'POOL.UI.calculator.importDevice' | translate }}</span>
                <nz-select
                  nzId="pw-ingest-device"
                  [ngModel]="device()"
                  (ngModelChange)="device.set($event)"
                >
                  @for (option of devices; track option) {
                    <nz-option
                      [nzValue]="option"
                      [nzLabel]="'POOL.UI.device.' + option | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="pw-ingest-payload">
                <span>{{ 'POOL.UI.calculator.importPayload' | translate }}</span>
                <textarea
                  nz-input
                  id="pw-ingest-payload"
                  class="json-box"
                  data-test="ingest-payload"
                  spellcheck="false"
                  [ngModel]="payloadText()"
                  (ngModelChange)="payloadText.set($event)"
                ></textarea>
              </label>
              @if (installationId() === null) {
                <small class="hint" data-test="ingest-needs-installation">{{
                  'POOL.UI.calculator.importNeedsInstallation' | translate
                }}</small>
              }
              <div>
                <button
                  nz-button
                  data-test="ingest-submit"
                  [disabled]="installationId() === null || payloadText().trim() === ''"
                  [nzLoading]="store.saving()"
                  (click)="importPayload()"
                >
                  {{ 'POOL.UI.calculator.importSubmit' | translate }}
                </button>
              </div>
            </div>
          </nz-collapse-panel>
        </nz-collapse>
      </section>

      <section [attr.aria-label]="'POOL.UI.calculator.results' | translate" aria-live="polite">
        <nz-spin [nzSpinning]="store.evaluating()">
          @if (store.evaluateError(); as problem) {
            <nz-alert
              class="feedback"
              data-test="evaluate-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="
                problem.code
                  ? ('POOL.ERR.' + problem.code | translate)
                  : (problem.message ?? ('POOL.UI.error.unknown' | translate))
              "
            ></nz-alert>
          }

          @if (evaluation(); as result) {
            <nz-card [nzTitle]="'POOL.UI.calculator.lsiTitle' | translate">
              <app-pool-lsi-gauge [lsi]="result.lsi"></app-pool-lsi-gauge>
              <p class="hint">
                {{
                  'POOL.UI.calculator.basis'
                    | translate
                      : {
                          volume: formatAmount(result.volume_cubic_meters, 1),
                          standard: 'POOL.V.' + result.standard_profile | translate,
                        }
                }}
              </p>
            </nz-card>

            <nz-card
              class="section-title"
              [nzTitle]="'POOL.UI.calculator.complianceTitle' | translate"
            >
              <app-pool-tag
                data-test="overall-compliance"
                [value]="result.compliance.status"
                [color]="color(result.compliance.status)"
                [icon]="icon(result.compliance.status)"
              ></app-pool-tag>
            </nz-card>

            <nz-card
              class="section-title"
              [nzTitle]="'POOL.UI.calculator.actionsTitle' | translate"
            >
              @for (action of result.corrective_actions; track action.code) {
                <div class="action-item" data-test="corrective-action">
                  <app-pool-tag
                    [labelKey]="
                      action.severity === 'CRITICAL'
                        ? 'POOL.UI.severity.CRITICAL'
                        : 'POOL.UI.severity.WARNING'
                    "
                    [color]="severityColor(action.severity)"
                    [icon]="severityIcon(action.severity)"
                  ></app-pool-tag>
                  <span>{{
                    'POOL.ACTION.' + action.code | translate: actionParams(action.params)
                  }}</span>
                </div>
              } @empty {
                <p class="hint" data-test="no-actions">{{ 'POOL.UI.empty.actions' | translate }}</p>
              }
            </nz-card>

            <nz-card class="section-title" [nzTitle]="'POOL.UI.calculator.dosingTitle' | translate">
              @for (dose of result.dosing; track dose.rule_id) {
                <div class="dose-item" data-test="dose-item">
                  <strong>{{ doseAmount(dose.display_amount, dose.display_unit) }}</strong>
                  <span>{{ instruction(dose) }}</span>
                </div>
              } @empty {
                <p class="hint" data-test="no-dosing">{{ 'POOL.UI.empty.dosing' | translate }}</p>
              }
            </nz-card>

            <div class="toolbar section-title">
              <button
                nz-button
                nzType="primary"
                data-test="log-reading"
                [disabled]="logPayload() === null"
                [nzLoading]="store.saving()"
                (click)="logReading()"
              >
                <i class="fa-solid fa-floppy-disk" aria-hidden="true"></i>
                {{ 'POOL.UI.calculator.logReading' | translate }}
              </button>
              @if (installationId() === null) {
                <small class="hint">{{
                  'POOL.UI.calculator.logNeedsInstallation' | translate
                }}</small>
              }
            </div>
          } @else if (!store.evaluating()) {
            <p class="hint" data-test="calculator-empty">
              {{ 'POOL.UI.calculator.empty' | translate }}
            </p>
          }
        </nz-spin>
      </section>
    </div>
  `,
})
export class PoolWellnessCalculatorComponent implements OnInit {
  protected readonly store = inject(PoolWellnessCalculatorStore);
  protected readonly lookup = inject(PoolWellnessLookupStore);
  private readonly route = inject(ActivatedRoute);
  private readonly i18n = inject(TranslateService);

  protected readonly profiles = PW_STANDARD_PROFILES;
  protected readonly systems = PW_DISINFECTION_SYSTEMS;
  protected readonly sources = PW_READING_SOURCES;
  protected readonly devices = PW_INGEST_DEVICES;

  protected readonly installationId = signal<string | null>(null);
  protected readonly volume = signal<number | null>(null);
  protected readonly standard = signal<PwStandardProfile | null>(null);
  protected readonly disinfection = signal<PwDisinfectionSystem | null>(null);
  protected readonly readings = signal<PwReadingsInput>({});
  protected readonly source = signal<PwReadingSource>('MANUAL');
  protected readonly deviceId = signal('');
  protected readonly notes = signal('');
  protected readonly device = signal<PwIngestDevice>('POOLLAB');
  protected readonly payloadText = signal('');
  protected readonly feedback = signal<PwFeedback | null>(null);

  protected readonly evaluation = this.store.evaluation;
  protected readonly color = complianceColor;
  protected readonly icon = complianceIcon;
  protected readonly severityColor = severityColor;
  protected readonly severityIcon = severityIcon;
  protected readonly formatAmount = formatAmount;

  private readonly input = computed<PwCalculatorInput>(() => ({
    installationId: this.installationId(),
    volume: this.volume(),
    standard: this.standard(),
    disinfection: this.disinfection(),
    readings: this.readings(),
  }));

  /** The rows of the readings: unit and decimals come from the dictionary, the combined chlorine is shown but never typed. */
  protected readonly rows = computed(() =>
    PW_PARAMETER_KEYS.map((key) => {
      const definition = parameterDefinition(this.lookup.parameters(), key);
      return {
        key,
        input: key as PwInputParameterKey,
        computed: key === 'combined_chlorine_mg_l',
        unit: definition.unit,
        decimals: definition.decimals,
        step: 1 / 10 ** Math.max(0, Math.min(definition.decimals, 2)),
      };
    }),
  );

  protected readonly logPayload = computed(() =>
    logPayloadOf(this.input(), this.source(), this.deviceId(), this.notes()),
  );

  constructor() {
    // Live evaluation: every change restarts the timer, so the API is asked once the user stops typing.
    effect((onCleanup) => {
      const payload = evaluatePayloadOf(this.input());
      if (payload === null) {
        untracked(() => this.store.clear());
        return;
      }
      const timer = setTimeout(() => void this.store.evaluate(payload), EVALUATE_DEBOUNCE_MS);
      onCleanup(() => clearTimeout(timer));
    });
  }

  async ngOnInit(): Promise<void> {
    await this.lookup.load();
    const preselected = this.route.snapshot.queryParamMap.get('installation');
    if (preselected !== null) {
      this.pickInstallation(preselected);
    }
  }

  /** A picked installation brings its volume, standard and disinfection system; clearing it goes back to a custom volume. */
  protected pickInstallation(id: string | null): void {
    this.installationId.set(id);
    const installation: PwInstallation | undefined = this.lookup
      .installations()
      .find((item) => item.id === id);
    if (installation === undefined) {
      this.installationId.set(null);
      return;
    }
    this.volume.set(installation.volume_cubic_meters);
    this.standard.set(installation.standard_profile);
    this.disinfection.set(installation.disinfection_system);
  }

  protected setReading(key: PwInputParameterKey, value: number | null): void {
    this.readings.update((readings) => ({ ...readings, [key]: value }));
  }

  protected parameterStatus(key: PwParameterKey): PwParameterCompliance | null {
    return this.evaluation()?.compliance.parameters.find((item) => item.key === key) ?? null;
  }

  protected isCritical(key: PwParameterKey): boolean {
    return this.parameterStatus(key)?.status === 'NON_COMPLIANT_CRITICAL';
  }

  protected computedValue(key: PwParameterKey, decimals: number): string {
    return formatReading(this.evaluation()?.readings[key] ?? null, decimals);
  }

  /** The limits of a parameter as text ("6.5 – 7.5"), empty when the standard sets none. */
  protected rangeText(status: PwParameterCompliance): string {
    const decimals = parameterDefinition(this.lookup.parameters(), status.key).decimals;
    const low = status.ideal_min ?? status.min;
    const high = status.ideal_max ?? status.max;
    if (low === null && high === null) {
      return '';
    }
    return `${low === null ? '' : formatReading(low, decimals)} – ${high === null ? '' : formatReading(high, decimals)}`;
  }

  protected actionParams(
    params: Record<string, string | number | null>,
  ): Record<string, string | number> {
    return cleanParams(params);
  }

  protected doseAmount(amount: number, unit: string): string {
    return `${formatAmount(amount)} ${unit}`;
  }

  /** The prescription as a sentence: the template of its target filled with the product and the amounts. */
  protected instruction(dose: PwDosingPrescription): string {
    const product = productName(dose, (key) => this.i18n.translate(key));
    return this.i18n.translate(dose.instruction_key, doseParams(dose, product));
  }

  protected async logReading(): Promise<void> {
    const payload = this.logPayload();
    if (payload === null) {
      return;
    }
    const outcome = await this.store.saveLog(payload);
    this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.readingLogged'));
  }

  protected async importPayload(): Promise<void> {
    const installationId = this.installationId();
    const vendorPayload = parseVendorPayload(this.payloadText());
    if (installationId === null) {
      return;
    }
    if (vendorPayload === null) {
      this.feedback.set({
        type: 'error',
        key: 'POOL.UI.calculator.importInvalid',
        params: {},
        text: null,
      });
      return;
    }
    const outcome = await this.store.ingest({
      installation_id: installationId,
      device: this.device(),
      payload: vendorPayload,
    });
    this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.payloadImported'));
    const log = this.store.lastLog();
    if (outcome.ok && log !== null) {
      this.readings.set(inputsOfReadings(log.readings));
      this.payloadText.set('');
    }
  }
}
