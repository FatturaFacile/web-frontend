import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SvyRun } from '@core';
import { TranslatePipe } from '@shared';
import { SvyRunStore } from './statistical-surveys.stores';
import {
  blankToNull,
  exportNeedsConfirmation,
  feedbackOf,
  localToIso,
  plausibilityColor,
  receiptFileError,
  ReceiptFileError,
  SVY_RECEIPT_ACCEPT,
  SVY_UNKNOWN_ERROR_KEY,
  SvyFeedback,
  toLocalDateTime,
} from './statistical-surveys.util';

export interface SubmissionDraft {
  protocolNumber: string;
  submittedAt: string;
  acknowledged: boolean;
}

/** Starts from what the run already records (a receipt can be corrected) or from now. */
export function draftOfSubmission(
  run: Pick<SvyRun, 'protocol_receipt_number' | 'submitted_at'> | null,
): SubmissionDraft {
  return {
    protocolNumber: run?.protocol_receipt_number ?? '',
    submittedAt: toLocalDateTime(run?.submitted_at ? new Date(run.submitted_at) : new Date()),
    acknowledged: true,
  };
}

/**
 * Submission and receipt of a run (modal): the download of the official file (blocked while the plausibility fails, confirmed
 * on warnings), the protocol number, the submission date and the receipt file. It works on the run held by the `SvyRunStore`
 * of the screen that hosts it, so the screen loads the run before it opens the modal.
 */
@Component({
  selector: 'app-svy-submission',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSwitchModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './statistical-surveys.scss',
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'STATSURVEY.UI.submission.title' | translate"
      [nzFooter]="footer"
      nzWidth="680px"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (store.run(); as run) {
          @if (feedback(); as f) {
            <nz-alert
              class="feedback"
              data-test="submission-feedback"
              [nzType]="f.type"
              nzShowIcon
              [nzMessage]="f.text ?? (f.key | translate)"
            ></nz-alert>
          }

          <section class="drawer-section" aria-labelledby="ss-sub-export">
            <h3 id="ss-sub-export">{{ 'STATSURVEY.UI.submission.exportTitle' | translate }}</h3>
            <p>
              <nz-tag
                [nzColor]="plausibilityColor(run.plausibility_status)"
                data-test="plausibility-tag"
                >{{
                  'STATSURVEY.V.PLAUSIBILITY_STATUS.' + run.plausibility_status | translate
                }}</nz-tag
              >
              <span class="hint">{{
                'STATSURVEY.V.EXPORT_FORMAT.' + run.export_format | translate
              }}</span>
            </p>
            @if (store.exportBlocked()) {
              <nz-alert
                id="ss-sub-blocked"
                class="feedback"
                data-test="export-blocked"
                nzType="error"
                nzShowIcon
                [nzMessage]="'STATSURVEY.UI.submission.blockedTitle' | translate"
                [nzDescription]="'STATSURVEY.UI.submission.blockedExplanation' | translate"
              ></nz-alert>
              <button nz-button data-test="download" disabled aria-describedby="ss-sub-blocked">
                {{ 'STATSURVEY.UI.action.downloadFile' | translate }}
              </button>
            } @else if (needsConfirmation()) {
              <button
                nz-button
                nzType="primary"
                data-test="download"
                nz-popconfirm
                [nzPopconfirmTitle]="'STATSURVEY.UI.submission.confirmWarnings' | translate"
                (nzOnConfirm)="download()"
              >
                {{ 'STATSURVEY.UI.action.downloadFile' | translate }}
              </button>
            } @else {
              <button nz-button nzType="primary" data-test="download" (click)="download()">
                {{ 'STATSURVEY.UI.action.downloadFile' | translate }}
              </button>
            }
          </section>

          <section class="drawer-section" aria-labelledby="ss-sub-receipt">
            <h3 id="ss-sub-receipt">{{ 'STATSURVEY.UI.submission.receiptTitle' | translate }}</h3>
            @if (run.submitted_at) {
              <p data-test="submitted-info">
                {{ 'STATSURVEY.UI.submission.submittedAt' | translate }}:
                {{ run.submitted_at | date: 'medium' }}
                @if (run.protocol_receipt_number) {
                  · {{ 'STATSURVEY.UI.field.protocolNumber' | translate }}:
                  <strong>{{ run.protocol_receipt_number }}</strong>
                }
                @if (run.has_receipt_attachment) {
                  <nz-tag nzColor="green">{{
                    'STATSURVEY.UI.submission.receiptAttached' | translate
                  }}</nz-tag>
                }
              </p>
            }
            <div class="form-grid">
              <label class="field" for="ss-sub-protocol">
                <span>{{ 'STATSURVEY.UI.field.protocolNumber' | translate }}</span>
                <input
                  nz-input
                  id="ss-sub-protocol"
                  data-test="protocol"
                  [ngModel]="draft().protocolNumber"
                  (ngModelChange)="patch({ protocolNumber: $event })"
                />
              </label>
              <label class="field" for="ss-sub-date">
                <span>{{ 'STATSURVEY.UI.submission.submittedAt' | translate }}</span>
                <input
                  nz-input
                  id="ss-sub-date"
                  type="datetime-local"
                  [ngModel]="draft().submittedAt"
                  (ngModelChange)="patch({ submittedAt: $event })"
                />
              </label>
              <label class="field" for="ss-sub-ack">
                <span>{{ 'STATSURVEY.UI.submission.acknowledged' | translate }}</span>
                <nz-switch
                  nzId="ss-sub-ack"
                  [ngModel]="draft().acknowledged"
                  (ngModelChange)="patch({ acknowledged: $event })"
                ></nz-switch>
              </label>
              <label class="field" for="ss-sub-file">
                <span>{{ 'STATSURVEY.UI.submission.receiptFile' | translate }}</span>
                <input
                  id="ss-sub-file"
                  data-test="receipt-file"
                  type="file"
                  [accept]="accept"
                  (change)="onFile($event)"
                />
              </label>
            </div>
            @if (fileError(); as reason) {
              <p class="error" role="alert" data-test="file-error">
                {{
                  (reason === 'size'
                    ? 'STATSURVEY.UI.submission.fileTooLarge'
                    : 'STATSURVEY.UI.submission.fileType'
                  ) | translate
                }}
              </p>
            }
          </section>
        }
      </ng-container>
    </nz-modal>

    <ng-template #footer>
      <button nz-button data-test="submission-close" (click)="closed.emit()">
        {{ 'STATSURVEY.UI.action.close' | translate }}
      </button>
      <button
        nz-button
        nzType="primary"
        data-test="register-receipt"
        [disabled]="!valid()"
        [nzLoading]="store.saving()"
        (click)="submit()"
      >
        {{ 'STATSURVEY.UI.submission.register' | translate }}
      </button>
    </ng-template>
  `,
})
export class SvySubmissionComponent {
  protected readonly store = inject(SvyRunStore);

  readonly open = input.required<boolean>();
  /** Emitted once the API recorded the receipt (the screen refreshes its numbers). */
  readonly submitted = output<void>();
  readonly closed = output<void>();

  protected readonly accept = SVY_RECEIPT_ACCEPT;
  protected readonly plausibilityColor = plausibilityColor;

  /** Message, file and form start again each time the modal opens. */
  protected readonly feedback = linkedSignal<boolean, SvyFeedback | null>({
    source: () => this.open(),
    computation: () => null,
  });
  protected readonly file = linkedSignal<boolean, File | null>({
    source: () => this.open(),
    computation: () => null,
  });
  protected readonly fileError = computed<ReceiptFileError | null>(() => {
    const selected = this.file();
    return selected === null ? null : receiptFileError(selected);
  });

  protected readonly draft = linkedSignal<{ open: boolean; run: SvyRun | null }, SubmissionDraft>({
    source: () => ({ open: this.open(), run: this.store.run() }),
    computation: (source) => draftOfSubmission(source.run),
  });

  protected readonly needsConfirmation = computed(() => {
    const run = this.store.run();
    return run !== null && exportNeedsConfirmation(run);
  });

  protected readonly valid = computed(
    () => this.draft().protocolNumber.trim() !== '' && this.fileError() === null,
  );

  protected patch(change: Partial<SubmissionDraft>): void {
    this.draft.update((current) => ({ ...current, ...change }));
  }

  protected onFile(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.[0] ?? null);
  }

  protected async download(): Promise<void> {
    const outcome = await this.store.download();
    this.feedback.set(
      outcome.ok ? null : { type: 'error', key: SVY_UNKNOWN_ERROR_KEY, text: outcome.message },
    );
  }

  protected async submit(): Promise<void> {
    if (!this.valid()) {
      return;
    }
    const draft = this.draft();
    const outcome = await this.store.submitReceipt({
      protocol_receipt_number: blankToNull(draft.protocolNumber) ?? '',
      submitted_at: localToIso(draft.submittedAt),
      acknowledged: draft.acknowledged,
      receipt_file: this.file(),
    });
    this.feedback.set(feedbackOf(outcome, 'STATSURVEY.UI.submission.registered'));
    if (outcome.ok) {
      this.submitted.emit();
    }
  }
}
