import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NtMui, NtMuiStatus, NtMuiTaxes } from '@core';
import { TranslatePipe } from '@shared';
import { NotaryDossierStore } from './notary.stores';
import { blankToNull, feedbackOf, muiColor, NtFeedback, toNumber, todayIso } from './notary.util';

/** Tax lines of an Italian deed (MUI) and of a Swiss deed (Grundbuch / cantonal), in the order they are shown. */
export const MUI_LINES_IT: readonly (keyof NtMuiTaxes)[] = [
  'registration_tax',
  'mortgage_tax',
  'cadastral_tax',
  'stamp_duty',
  'mortgage_fee',
  'substitute_tax',
  'first_home_credit',
];
export const MUI_LINES_CH: readonly (keyof NtMuiTaxes)[] = [
  'land_registry_fee',
  'transfer_duty',
  'stamp_emolument',
  'real_estate_gain_tax',
];

/** The steps of a submission in the order it travels (a rejection goes back to the generation). */
export const MUI_STEPS: readonly NtMuiStatus[] = [
  'generated',
  'transmitted',
  'registered',
  'transcribed_clean',
];

/** Index of the current step of the stepper (-1 before the generation). */
export function muiStepIndex(status: NtMuiStatus | null): number {
  return status === null ? -1 : MUI_STEPS.indexOf(status);
}

/** Lines to show for a submission: the credit is a deduction, zero lines of the other taxes are hidden. */
export function muiLines(mui: NtMui): { code: keyof NtMuiTaxes; amount: number; credit: boolean }[] {
  const codes = mui.jurisdiction === 'CH' ? MUI_LINES_CH : MUI_LINES_IT;

  return codes
    .map((code) => ({ code, amount: toNumber(mui.taxes[code]), credit: code === 'first_home_credit' }))
    .filter((line) => line.amount !== 0);
}

/** Tax liquidation and electronic fulfilment of the deed: XML generation, transmission, registration, transcription and cadastral transfer. */
@Component({
  selector: 'app-notary-mui',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzStepsModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './notary.scss',
  template: `
    <nz-card [nzTitle]="'NOTARY.UI.mui.title' | translate">
      @if (feedback(); as message) {
        <nz-alert
          class="feedback"
          data-test="mui-feedback"
          [nzType]="message.type"
          nzShowIcon
          [nzMessage]="message.text ?? (message.key | translate)"
        ></nz-alert>
      }

      @if (!store.stipulated()) {
        <nz-alert
          data-test="mui-not-stipulated"
          nzType="info"
          nzShowIcon
          [nzMessage]="'NOTARY.UI.mui.notStipulated' | translate"
        ></nz-alert>
      } @else {
        @if (mui(); as current) {
          <nz-steps nzSize="small" [nzCurrent]="step()" [nzStatus]="current.status === 'rejected' ? 'error' : 'process'">
            @for (item of steps; track item) {
              <nz-step [nzTitle]="'NOTARY.V.' + item | translate"></nz-step>
            }
          </nz-steps>

          <p>
            <nz-tag data-test="mui-status" [nzColor]="color(current.status)">{{
              'NOTARY.V.' + current.status | translate
            }}</nz-tag>
            @if (current.status === 'rejected' && current.rejection_reason) {
              <span class="hint" data-test="rejection">{{ current.rejection_reason }}</span>
            }
          </p>

          <nz-table nzSize="small" [nzData]="lines()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'NOTARY.UI.mui.tax' | translate }}</th>
                <th class="amount">{{ 'NOTARY.UI.mui.amount' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of lines(); track line.code) {
                <tr data-test="mui-line">
                  <td>{{ 'NOTARY.TAX.' + line.code | translate }}</td>
                  <td class="amount">
                    {{ (line.credit ? -line.amount : line.amount) | currency: current.currency }}
                  </td>
                </tr>
              }
              <tr class="total-row" data-test="mui-total">
                <td>{{ 'NOTARY.UI.mui.total' | translate }}</td>
                <td class="amount">{{ total() | currency: current.currency }}</td>
              </tr>
            </tbody>
          </nz-table>

          <nz-descriptions nzSize="small" nzBordered [nzColumn]="{ xs: 1, md: 2 }">
            <nz-descriptions-item [nzTitle]="'NOTARY.UI.mui.registrationNumber' | translate">
              {{ current.registration_number ?? '—' }} · {{ current.registration_date ?? '—' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'NOTARY.UI.mui.transcriptionNote' | translate">
              {{ current.transcription_note_number ?? '—' }} · {{ current.transcription_date ?? '—' }}
              @if (current.transcription_note_number) {
                <nz-tag [nzColor]="current.transcription_clean ? 'green' : 'red'">{{
                  (current.transcription_clean ? 'NOTARY.UI.mui.clean' : 'NOTARY.UI.mui.encumbered')
                    | translate
                }}</nz-tag>
              }
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'NOTARY.UI.mui.conservatoria' | translate">
              {{ current.conservatoria ?? '—' }}
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'NOTARY.UI.mui.voltura' | translate">
              {{ current.cadastral_transfer_reference ?? '—' }}
            </nz-descriptions-item>
          </nz-descriptions>
        }

        <div class="row-actions">
          @if (canGenerate()) {
            <button
              nz-button
              nzType="primary"
              data-test="generate-mui"
              [nzLoading]="store.busy()"
              (click)="generate()"
            >
              {{ (mui() ? 'NOTARY.UI.mui.regenerate' : 'NOTARY.UI.mui.generate') | translate }}
            </button>
          }
          @if (mui(); as current) {
            @if (current.has_xml) {
              <button nz-button data-test="download-xml" (click)="downloadXml(current)">
                {{ 'NOTARY.UI.mui.downloadXml' | translate }}
              </button>
            }
            @if (current.status === 'generated') {
              <button nz-button nzType="primary" data-test="transmit-mui" (click)="transmit(current)">
                {{ 'NOTARY.UI.mui.transmit' | translate }}
              </button>
            }
          }
        </div>

        @if (mui(); as current) {
          @if (current.status === 'transmitted') {
            <h4 class="section-title">{{ 'NOTARY.UI.mui.registerTitle' | translate }}</h4>
            <div class="form-grid">
              <label class="field" for="nt-reg-number">
                <span>{{ 'NOTARY.UI.mui.registrationNumber' | translate }}</span>
                <input
                  nz-input
                  id="nt-reg-number"
                  maxlength="60"
                  [ngModel]="registerNumber()"
                  (ngModelChange)="registerNumber.set($event)"
                />
              </label>
              <label class="field" for="nt-reg-date">
                <span>{{ 'NOTARY.UI.mui.registrationDate' | translate }}</span>
                <input
                  nz-input
                  id="nt-reg-date"
                  type="date"
                  [ngModel]="registerDate()"
                  (ngModelChange)="registerDate.set($event)"
                />
              </label>
            </div>
            <div class="row-actions">
              <button
                nz-button
                nzType="primary"
                data-test="register-mui"
                [disabled]="!registerNumber().trim() || !registerDate()"
                (click)="register(current)"
              >
                {{ 'NOTARY.UI.mui.register' | translate }}
              </button>
            </div>
          }

          @if (current.status === 'registered') {
            <h4 class="section-title">{{ 'NOTARY.UI.mui.transcribeTitle' | translate }}</h4>
            <div class="form-grid">
              <label class="field" for="nt-tr-number">
                <span>{{ 'NOTARY.UI.mui.transcriptionNote' | translate }}</span>
                <input
                  nz-input
                  id="nt-tr-number"
                  maxlength="60"
                  [ngModel]="transcribeNumber()"
                  (ngModelChange)="transcribeNumber.set($event)"
                />
              </label>
              <label class="field" for="nt-tr-date">
                <span>{{ 'NOTARY.UI.mui.transcriptionDate' | translate }}</span>
                <input
                  nz-input
                  id="nt-tr-date"
                  type="date"
                  [ngModel]="transcribeDate()"
                  (ngModelChange)="transcribeDate.set($event)"
                />
              </label>
              <label class="field" for="nt-tr-office">
                <span>{{ 'NOTARY.UI.mui.conservatoria' | translate }}</span>
                <input
                  nz-input
                  id="nt-tr-office"
                  maxlength="120"
                  [ngModel]="conservatoria()"
                  (ngModelChange)="conservatoria.set($event)"
                />
              </label>
              <label class="field" for="nt-tr-clean">
                <span>{{ 'NOTARY.UI.mui.cleanTranscription' | translate }}</span>
                <nz-switch
                  nzId="nt-tr-clean"
                  [ngModel]="clean()"
                  (ngModelChange)="clean.set($event)"
                ></nz-switch>
              </label>
            </div>
            <div class="row-actions">
              <button
                nz-button
                nzType="primary"
                data-test="transcribe-mui"
                [disabled]="!transcribeNumber().trim() || !transcribeDate()"
                (click)="transcribe(current)"
              >
                {{ 'NOTARY.UI.mui.transcribe' | translate }}
              </button>
            </div>
          }

          @if (current.status === 'registered' || current.status === 'transcribed_clean') {
            <h4 class="section-title">{{ 'NOTARY.UI.mui.volturaTitle' | translate }}</h4>
            <div class="toolbar">
              <label class="field grow" for="nt-voltura">
                <span>{{ 'NOTARY.UI.mui.voltura' | translate }}</span>
                <input
                  nz-input
                  id="nt-voltura"
                  maxlength="60"
                  [ngModel]="volturaReference()"
                  (ngModelChange)="volturaReference.set($event)"
                />
              </label>
              <button
                nz-button
                data-test="save-voltura"
                [disabled]="!volturaReference().trim()"
                (click)="saveVoltura(current)"
              >
                {{ 'NOTARY.UI.action.save' | translate }}
              </button>
            </div>
          }

          @if (current.status === 'transmitted' || current.status === 'registered') {
            <h4 class="section-title">{{ 'NOTARY.UI.mui.rejectTitle' | translate }}</h4>
            <div class="toolbar">
              <label class="field grow" for="nt-reject">
                <span>{{ 'NOTARY.UI.mui.rejectReason' | translate }}</span>
                <input
                  nz-input
                  id="nt-reject"
                  maxlength="2000"
                  [ngModel]="rejectReason()"
                  (ngModelChange)="rejectReason.set($event)"
                />
              </label>
              <button
                nz-button
                nzDanger
                data-test="reject-mui"
                [disabled]="!rejectReason().trim()"
                (click)="reject(current)"
              >
                {{ 'NOTARY.UI.mui.reject' | translate }}
              </button>
            </div>
          }
        }
      }
    </nz-card>
  `,
})
export class NotaryMuiComponent {
  protected readonly store = inject(NotaryDossierStore);

  protected readonly steps = MUI_STEPS;
  protected readonly feedback = signal<NtFeedback | null>(null);
  protected readonly registerNumber = signal('');
  protected readonly registerDate = signal(todayIso());
  protected readonly transcribeNumber = signal('');
  protected readonly transcribeDate = signal(todayIso());
  protected readonly conservatoria = signal('');
  protected readonly clean = signal(true);
  protected readonly volturaReference = signal('');
  protected readonly rejectReason = signal('');

  protected readonly mui = this.store.latestMui;
  protected readonly step = computed(() => Math.max(0, muiStepIndex(this.mui()?.status ?? null)));
  protected readonly lines = computed(() => {
    const current = this.mui();
    return current ? muiLines(current) : [];
  });
  protected readonly total = computed(() => toNumber(this.mui()?.taxes.total));
  protected readonly canGenerate = computed(() => {
    const status = this.mui()?.status ?? null;
    return status === null || status === 'generated' || status === 'rejected' || status === 'pending_generation';
  });

  protected color(status: NtMuiStatus): string {
    return muiColor(status);
  }

  protected async generate(): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.generateMui(), 'NOTARY.UI.msg.muiGenerated'));
  }

  protected async transmit(mui: NtMui): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.transmitMui(mui.id), 'NOTARY.UI.msg.muiTransmitted'));
  }

  protected async register(mui: NtMui): Promise<void> {
    const outcome = await this.store.registerMui(mui.id, {
      registration_number: this.registerNumber().trim(),
      registration_date: this.registerDate(),
    });
    this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.muiRegistered'));
  }

  protected async transcribe(mui: NtMui): Promise<void> {
    const outcome = await this.store.transcribeMui(mui.id, {
      transcription_note_number: this.transcribeNumber().trim(),
      transcription_date: this.transcribeDate(),
      conservatoria: blankToNull(this.conservatoria()),
      clean: this.clean(),
      cadastral_transfer_reference: null,
    });
    this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.muiTranscribed'));
  }

  protected async saveVoltura(mui: NtMui): Promise<void> {
    const outcome = await this.store.voltura(mui.id, this.volturaReference().trim());
    this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.muiVoltura'));
  }

  protected async reject(mui: NtMui): Promise<void> {
    const outcome = await this.store.rejectMui(mui.id, this.rejectReason().trim());
    this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.muiRejected'));
  }

  protected async downloadXml(mui: NtMui): Promise<void> {
    const dossier = this.store.dossier();
    const outcome = await this.store.downloadXml(mui.id, `${dossier?.dossier_code ?? 'mui'}.xml`);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, 'NOTARY.UI.error.unknown'));
    }
  }
}
