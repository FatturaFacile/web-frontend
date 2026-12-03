import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  QI_CERTIFICATE_LOCALES,
  QI_CERTIFICATE_TYPES,
  QiCertificate,
  QiCertificateLocale,
  QiCertificateType,
  QiPlanParameter,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { InspectionsStore } from './inspections.store';
import { QiErrorComponent } from './qi-error.component';
import {
  attachmentOf,
  canConcede,
  CellDraft,
  cellKey,
  cellState,
  certificateLocaleFor,
  draftFromMeasurements,
  EMPTY_CELL,
  inspectionProgress,
  inspectionStatusColor,
  isEditable,
  measurementInputs,
  parseNumber,
  QiOutcome,
  QUALITY_INSPECTION_MODULE,
  resultColor,
  sampleCountOf,
  ToleranceState,
} from './quality-inspection.util';
import { ReferenceStore } from './reference.store';
import { ToleranceGaugeComponent } from './tolerance-gauge.component';

/** How many sampled units are shown at a time per parameter (the grid grows by this step). */
const SAMPLE_PAGE = 20;

/**
 * The entry screen of an inspection: the per-sample measurement grid with the live LSL / nominal / USL gauge, the file
 * parameters, the evaluation, the concession of a failed inspection, the cancel, the link to the NCR the failure opened,
 * the release status and the EN 10204 2.1 / 3.1 certificates.
 */
@Component({
  selector: 'app-qi-inspection-entry',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    QiErrorComponent,
    RouterLink,
    ToleranceGaugeComponent,
    TranslatePipe,
  ],
  providers: [InspectionsStore],
  styleUrl: './quality-inspection.scss',
  template: `
    <app-page-header
      [title]="(store.current()?.number ?? '') + ' · ' + ('PAGE_TITLE.QI_INSPECTIONS' | translate)"
      [subtitle]="store.current()?.plan?.name ?? ''"
    ></app-page-header>

    <p>
      <a nz-button [routerLink]="['/quality/inspections']">{{
        'QI.A.back_to_queue' | translate
      }}</a>
    </p>

    <app-qi-error [errorKey]="store.error()"></app-qi-error>
    <app-qi-error [outcome]="feedback()" (dismiss)="feedback.set(null)"></app-qi-error>

    <nz-spin [nzSpinning]="store.loadingCurrent()">
      @if (store.current(); as inspection) {
        <div class="toolbar">
          <nz-tag [nzColor]="statusColor(inspection.status)">{{
            'QI.V.' + inspection.status | translate
          }}</nz-tag>
          <nz-tag [nzColor]="resultColor(inspection.result)" data-test="result">{{
            'QI.V.' + inspection.result | translate
          }}</nz-tag>
          @if (inspection.status !== 'cancelled') {
            @if (inspection.blocks_release) {
              <nz-tag nzColor="red" class="badge-blocking" data-test="blocking">{{
                'QI.F.blocks_release' | translate
              }}</nz-tag>
            } @else {
              <nz-tag nzColor="green" data-test="released">{{
                'QI.F.released' | translate
              }}</nz-tag>
            }
          }
          @if (inspection.ncr_id) {
            <a
              nz-button
              nzSize="small"
              data-test="ncr-link"
              [routerLink]="['/quality/ncrs']"
              [queryParams]="{ ncr: inspection.ncr_id }"
              >{{ 'QI.A.open_ncr' | translate }}</a
            >
          }
        </div>

        <div class="form-grid">
          <div>
            <span class="muted">{{ 'QI.F.trigger_stage' | translate }}</span><br />{{
              'QI.V.' + inspection.trigger_stage | translate
            }}
          </div>
          <div>
            <span class="muted">{{ 'QI.F.product' | translate }}</span><br />{{
              reference.productLabel(inspection.product_id)
            }}
          </div>
          <div>
            <span class="muted">{{ 'QI.F.lot' | translate }}</span><br />{{ inspection.lot_code }}
          </div>
          <div>
            <span class="muted">{{ 'QI.F.lot_quantity' | translate }}</span><br />{{
              inspection.lot_quantity | number: '1.0-3'
            }}
          </div>
          <div>
            <span class="muted">{{ 'QI.F.sample_size' | translate }}</span><br />{{ sampleCount() }}
            @if (inspection.accept_number !== null) {
              <span class="muted">
                · {{ 'QI.F.accept_number' | translate }} {{ inspection.accept_number }} ·
                {{ 'QI.F.reject_number' | translate }} {{ inspection.reject_number }}</span
              >
            }
          </div>
          <div>
            <span class="muted">{{ 'QI.F.inspected_at' | translate }}</span><br />{{
              inspection.inspected_at | date: 'short'
            }}
          </div>
        </div>

        @if (inspection.plan?.instructions; as instructions) {
          <nz-alert nzType="info" nzShowIcon class="feedback" [nzMessage]="instructions"></nz-alert>
        }
        @if (inspection.concession_notes; as notes) {
          <nz-alert
            nzType="warning"
            nzShowIcon
            class="feedback"
            data-test="concession-notes"
            [nzMessage]="'QI.F.concession_notes' | translate"
            [nzDescription]="notes"
          ></nz-alert>
        }
        @if (store.releaseCheck(); as release) {
          @if (!release.releasable) {
            <nz-alert
              nzType="error"
              nzShowIcon
              class="feedback"
              data-test="release-blocked"
              [nzMessage]="'QI.M.release_blocked' | translate"
              [nzDescription]="blockingNumbers()"
            ></nz-alert>
          }
        }

        @if (editable()) {
          <div class="kpi-grid">
            <div class="kpi">
              <div class="kpi-label">{{ 'QI.F.progress' | translate }}</div>
              <div class="kpi-value" data-test="progress">
                {{ progress().filled }} / {{ progress().expected }}
              </div>
            </div>
            <div class="kpi" [class.red]="progress().failing > 0">
              <div class="kpi-label">{{ 'QI.F.out_of_tolerance' | translate }}</div>
              <div class="kpi-value" data-test="failing">{{ progress().failing }}</div>
            </div>
          </div>
        }

        @for (parameter of inspection.parameters ?? []; track parameter.id) {
          <h4 class="section-title" [attr.data-test]="'parameter-' + parameter.id">
            {{ parameter.name }}
            @if (parameter.is_critical) {
              <nz-tag nzColor="red">{{ 'QI.F.critical' | translate }}</nz-tag>
            }
            <nz-tag>{{ 'QI.V.' + parameter.check_type | translate }}</nz-tag>
            @if (parameter.check_type === 'quantitative_measurement') {
              <span class="muted"
                >{{ 'QI.F.lsl' | translate }} {{ parameter.lower_limit }} ·
                {{ 'QI.F.nominal' | translate }} {{ parameter.nominal_value }} ·
                {{ 'QI.F.usl' | translate }} {{ parameter.upper_limit }} {{ parameter.unit }}</span
              >
            }
          </h4>

          <nz-table
            nzSize="small"
            [nzData]="samplesOf(parameter)"
            [nzShowPagination]="false"
            [nzScroll]="{ x: '720px' }"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'QI.F.sample' | translate }}</th>
                <th scope="col">{{ valueHeader(parameter) | translate }}</th>
                @if (parameter.check_type === 'quantitative_measurement') {
                  <th scope="col">{{ 'QI.F.tolerance' | translate }}</th>
                }
                <th scope="col">{{ 'QI.F.note' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (sample of samplesOf(parameter); track sample) {
                <tr [attr.data-test]="'cell-' + parameter.id + '-' + sample">
                  <th scope="row">{{ sample }}</th>
                  <td>
                    @switch (parameter.check_type) {
                      @case ('quantitative_measurement') {
                        <input
                          nz-input
                          inputmode="decimal"
                          data-test="value"
                          [id]="'qi-val-' + parameter.id + '-' + sample"
                          [attr.aria-label]="('QI.F.measured_value' | translate) + ' ' + sample"
                          [disabled]="!editable() || !canWrite"
                          [ngModel]="cell(parameter.id, sample).value"
                          (ngModelChange)="setValue(parameter.id, sample, $event)"
                        />
                      }
                      @case ('pass_fail_visual') {
                        <div class="verdict">
                          <button
                            nz-button
                            nzSize="small"
                            type="button"
                            data-test="pass"
                            [nzType]="
                              cell(parameter.id, sample).passed === true ? 'primary' : 'default'
                            "
                            [disabled]="!editable() || !canWrite"
                            (click)="setPassed(parameter.id, sample, true)"
                          >
                            {{ 'QI.V.pass' | translate }}
                          </button>
                          <button
                            nz-button
                            nzSize="small"
                            type="button"
                            data-test="fail"
                            [nzType]="
                              cell(parameter.id, sample).passed === false ? 'primary' : 'default'
                            "
                            [nzDanger]="cell(parameter.id, sample).passed === false"
                            [disabled]="!editable() || !canWrite"
                            (click)="setPassed(parameter.id, sample, false)"
                          >
                            {{ 'QI.V.fail' | translate }}
                          </button>
                          @if (stateOf(parameter, sample) !== 'empty') {
                            <nz-tag
                              [nzColor]="stateOf(parameter, sample) === 'pass' ? 'green' : 'red'"
                              >{{ 'QI.V.' + stateOf(parameter, sample) | translate }}</nz-tag
                            >
                          }
                        </div>
                      }
                      @default {
                        <div class="cell-input">
                          @if (attachment(parameter.id, sample); as stored) {
                            <span data-test="attachment"
                              ><i class="fa-solid fa-paperclip" aria-hidden="true"></i>
                              {{ stored.attachment_name }}</span
                            >
                          }
                          @if (editable() && canWrite) {
                            <input
                              type="file"
                              data-test="file"
                              [id]="'qi-file-' + parameter.id + '-' + sample"
                              [attr.aria-label]="'QI.A.upload_file' | translate"
                              [accept]="
                                parameter.check_type === 'photo_evidence'
                                  ? 'image/*'
                                  : '.pdf,.doc,.docx,.xls,.xlsx'
                              "
                              (change)="upload(parameter, sample, $event)"
                            />
                          }
                        </div>
                      }
                    }
                  </td>
                  @if (parameter.check_type === 'quantitative_measurement') {
                    <td>
                      <app-qi-gauge
                        [lsl]="parameter.lower_limit"
                        [nominal]="parameter.nominal_value"
                        [usl]="parameter.upper_limit"
                        [value]="numeric(parameter.id, sample)"
                      ></app-qi-gauge>
                    </td>
                  }
                  <td>
                    <input
                      nz-input
                      maxlength="500"
                      [attr.aria-label]="('QI.F.note' | translate) + ' ' + sample"
                      [disabled]="!editable() || !canWrite"
                      [ngModel]="cell(parameter.id, sample).note"
                      (ngModelChange)="setNote(parameter.id, sample, $event)"
                    />
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (sampleCount() > shown()) {
            <p>
              <button
                nz-button
                nzSize="small"
                type="button"
                data-test="more-samples"
                (click)="showMore()"
              >
                {{ 'QI.A.show_more_samples' | translate }}
              </button>
            </p>
          }
        }

        @if (canWrite && editable()) {
          <p class="row-actions">
            <button
              nz-button
              type="button"
              data-test="save"
              [nzLoading]="store.saving()"
              (click)="save(false)"
            >
              {{ 'QI.A.save_measurements' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="complete"
              [nzLoading]="store.saving()"
              nz-popconfirm
              [nzPopconfirmTitle]="'QI.M.confirm_complete' | translate"
              (nzOnConfirm)="save(true)"
            >
              {{ 'QI.A.complete_inspection' | translate }}
            </button>
            <button
              nz-button
              nzDanger
              type="button"
              data-test="cancel"
              nz-popconfirm
              [nzPopconfirmTitle]="'QI.M.confirm_cancel_inspection' | translate"
              (nzOnConfirm)="cancel()"
            >
              {{ 'QI.A.cancel_inspection' | translate }}
            </button>
          </p>
        }

        @if (canWrite && concedable()) {
          <h4 class="section-title">{{ 'QI.S.concession' | translate }}</h4>
          <label class="field full" for="qi-concession">
            <span>{{ 'QI.F.concession_notes' | translate }}</span>
            <textarea
              nz-input
              id="qi-concession"
              rows="3"
              maxlength="2000"
              data-test="concession-input"
              [ngModel]="concessionNotes()"
              (ngModelChange)="concessionNotes.set($event)"
            ></textarea>
          </label>
          <p>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="concede"
              [disabled]="concessionNotes().trim() === '' || store.saving()"
              (click)="concede()"
            >
              {{ 'QI.A.concede' | translate }}
            </button>
          </p>
        }

        <h4 class="section-title">{{ 'QI.S.certificates' | translate }}</h4>
        @if (canWrite && inspection.status === 'completed') {
          <div class="toolbar">
            <label class="field" for="qi-cert-type">
              <span>{{ 'QI.F.certificate_type' | translate }}</span>
              <nz-select
                nzId="qi-cert-type"
                [ngModel]="certType()"
                (ngModelChange)="certType.set($event)"
              >
                @for (type of certTypes; track type) {
                  <nz-option [nzValue]="type" [nzLabel]="certTypeKey(type) | translate"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="qi-cert-locale">
              <span>{{ 'QI.F.language' | translate }}</span>
              <nz-select
                nzId="qi-cert-locale"
                [ngModel]="certLocale()"
                (ngModelChange)="certLocale.set($event)"
              >
                @for (locale of certLocales; track locale) {
                  <nz-option
                    [nzValue]="locale"
                    [nzLabel]="'QI.F.lang_' + locale | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <button
              nz-button
              nzType="primary"
              type="button"
              data-test="generate-certificate"
              [nzLoading]="store.saving()"
              [disabled]="inspection.blocks_release"
              (click)="generateCertificate()"
            >
              {{ 'QI.A.generate_certificate' | translate }}
            </button>
          </div>
        }
        <nz-table nzSize="small" [nzData]="store.certificates()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th scope="col">{{ 'QI.F.number' | translate }}</th>
              <th scope="col">{{ 'QI.F.certificate_type' | translate }}</th>
              <th scope="col">{{ 'QI.F.language' | translate }}</th>
              <th scope="col">{{ 'QI.F.generated_at' | translate }}</th>
              <th scope="col" class="num">{{ 'QI.F.file_size' | translate }}</th>
              <th scope="col">{{ 'QI.F.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (certificate of store.certificates(); track certificate.id) {
              <tr [attr.data-test]="'certificate-' + certificate.id">
                <th scope="row">{{ certificate.number }}</th>
                <td>{{ certTypeKey(certificate.certificate_type) | translate }}</td>
                <td>{{ certificate.locale }}</td>
                <td>{{ certificate.generated_at | date: 'short' }}</td>
                <td class="num">{{ fileKb(certificate) | number: '1.0-1' }} KB</td>
                <td class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="preview"
                    (click)="openCertificate(certificate)"
                  >
                    {{ 'QI.A.preview' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="download"
                    (click)="downloadCertificate(certificate)"
                  >
                    {{ 'QI.A.download' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (store.certificates().length === 0) {
          <p class="muted">{{ 'QI.M.no_certificates' | translate }}</p>
        }
      }
    </nz-spin>
  `,
})
export class InspectionEntryComponent implements OnInit {
  protected readonly store = inject(InspectionsStore);
  protected readonly reference = inject(ReferenceStore);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(QUALITY_INSPECTION_MODULE);
  protected readonly statusColor = inspectionStatusColor;
  protected readonly resultColor = resultColor;
  protected readonly certTypes = QI_CERTIFICATE_TYPES;
  protected readonly certLocales = QI_CERTIFICATE_LOCALES;

  protected readonly feedback = signal<QiOutcome | null>(null);
  protected readonly draft = signal<Record<string, CellDraft>>({});
  protected readonly shown = signal(SAMPLE_PAGE);
  protected readonly concessionNotes = signal('');
  protected readonly certType = signal<QiCertificateType>('3.1');
  protected readonly certLocale = signal<QiCertificateLocale>(
    certificateLocaleFor(this.i18n.currentLanguage()),
  );

  protected readonly sampleCount = computed(() => {
    const inspection = this.store.current();

    return inspection === null ? 1 : sampleCountOf(inspection);
  });
  protected readonly editable = computed(() => {
    const inspection = this.store.current();

    return inspection !== null && isEditable(inspection);
  });
  protected readonly concedable = computed(() => {
    const inspection = this.store.current();

    return inspection !== null && canConcede(inspection);
  });
  protected readonly progress = computed(() =>
    inspectionProgress(this.store.current()?.parameters ?? [], this.sampleCount(), this.draft()),
  );
  protected readonly blockingNumbers = computed(() =>
    (this.store.releaseCheck()?.blocking ?? []).map((blocking) => blocking.number).join(', '),
  );

  private inspectionId = '';

  ngOnInit(): void {
    this.inspectionId = this.route.snapshot.paramMap.get('id') ?? '';
    void this.reference.loadLookups();
    void this.load();
  }

  private async load(): Promise<void> {
    await this.store.open(this.inspectionId);
    this.resetDraft();
    void this.reference.ensureProducts([this.store.current()?.product_id ?? null]);
  }

  private resetDraft(): void {
    this.draft.set(draftFromMeasurements(this.store.current()?.measurements ?? []));
  }

  // --- Grid ---

  /** The sample numbers shown for a parameter; the grid grows with "show more". */
  protected samplesOf(_parameter: QiPlanParameter): number[] {
    return Array.from(
      { length: Math.min(this.sampleCount(), this.shown()) },
      (_, index) => index + 1,
    );
  }

  protected showMore(): void {
    this.shown.update((count) => count + SAMPLE_PAGE);
  }

  protected valueHeader(parameter: QiPlanParameter): string {
    switch (parameter.check_type) {
      case 'quantitative_measurement':
        return 'QI.F.measured_value';
      case 'pass_fail_visual':
        return 'QI.F.verdict';
      default:
        return 'QI.F.evidence';
    }
  }

  protected cell(parameterId: string, sample: number): CellDraft {
    return this.draft()[cellKey(parameterId, sample)] ?? EMPTY_CELL;
  }

  protected numeric(parameterId: string, sample: number): number | null {
    return parseNumber(this.cell(parameterId, sample).value);
  }

  protected stateOf(parameter: QiPlanParameter, sample: number): ToleranceState {
    return cellState(parameter, this.draft()[cellKey(parameter.id, sample)]);
  }

  protected attachment(parameterId: string, sample: number) {
    return attachmentOf(this.store.current()?.measurements ?? [], parameterId, sample);
  }

  private patchCell(parameterId: string, sample: number, change: Partial<CellDraft>): void {
    const key = cellKey(parameterId, sample);
    this.draft.update((draft) => ({
      ...draft,
      [key]: { ...(draft[key] ?? EMPTY_CELL), ...change },
    }));
  }

  protected setValue(parameterId: string, sample: number, value: string): void {
    this.patchCell(parameterId, sample, { value });
  }

  protected setPassed(parameterId: string, sample: number, passed: boolean): void {
    this.patchCell(parameterId, sample, { passed });
  }

  protected setNote(parameterId: string, sample: number, note: string): void {
    this.patchCell(parameterId, sample, { note });
  }

  // --- Writes ---

  protected async save(complete: boolean): Promise<void> {
    const inspection = this.store.current();
    if (inspection === null) {
      return;
    }
    const inputs = measurementInputs(inspection.parameters ?? [], this.sampleCount(), this.draft());
    const outcome = await this.store.saveMeasurements(inspection.id, inputs, complete);
    if (outcome.ok) {
      this.feedback.set(null);
      this.resetDraft();
      this.message.success(
        this.i18n.instant(complete ? 'QI.M.inspection_completed' : 'QI.M.saved'),
      );
      if (complete) {
        await this.store.loadCertificates(inspection.id);
      }
    } else {
      this.feedback.set(outcome);
    }
  }

  protected async upload(parameter: QiPlanParameter, sample: number, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    const inspection = this.store.current();
    if (!file || inspection === null) {
      return;
    }
    const outcome = await this.store.uploadEvidence(inspection.id, {
      parameter_id: parameter.id,
      sample_index: sample,
      file,
      note: this.cell(parameter.id, sample).note.trim() || null,
    });
    input.value = '';
    this.report(outcome, 'QI.M.evidence_uploaded');
  }

  protected async cancel(): Promise<void> {
    const inspection = this.store.current();
    if (inspection !== null) {
      this.report(await this.store.cancel(inspection.id), 'QI.M.inspection_cancelled');
    }
  }

  protected async concede(): Promise<void> {
    const inspection = this.store.current();
    if (inspection === null || this.concessionNotes().trim() === '') {
      return;
    }
    const outcome = await this.store.concede(inspection.id, this.concessionNotes().trim());
    if (outcome.ok) {
      this.concessionNotes.set('');
    }
    this.report(outcome, 'QI.M.concession_recorded');
  }

  protected async generateCertificate(): Promise<void> {
    const inspection = this.store.current();
    if (inspection === null) {
      return;
    }
    this.report(
      await this.store.generateCertificate(inspection.id, {
        certificate_type: this.certType(),
        locale: this.certLocale(),
      }),
      'QI.M.certificate_generated',
    );
  }

  private report(outcome: QiOutcome, successKey: string): void {
    if (outcome.ok) {
      this.feedback.set(null);
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.feedback.set(outcome);
    }
  }

  // --- Certificates ---

  /** Dictionary key of a certificate type: `QI.CERT_TYPE.21` for EN 10204 2.1 and `QI.CERT_TYPE.31` for 3.1. */
  protected certTypeKey(type: QiCertificateType): string {
    return `QI.CERT_TYPE.${type.replace('.', '')}`;
  }

  protected fileKb(certificate: QiCertificate): number {
    return (certificate.file_size ?? 0) / 1024;
  }

  /** Shows the PDF of a certificate in a new tab. */
  protected async openCertificate(certificate: QiCertificate): Promise<void> {
    const blob = await this.store.downloadCertificate(certificate.id);
    if (blob === null) {
      return;
    }
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  protected async downloadCertificate(certificate: QiCertificate): Promise<void> {
    const blob = await this.store.downloadCertificate(certificate.id);
    if (blob === null) {
      return;
    }
    const url = URL.createObjectURL(new Blob([blob], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${certificate.number}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
