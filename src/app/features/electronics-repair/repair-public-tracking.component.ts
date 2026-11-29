import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ElectronicsRepairApiService, SupportedLanguage, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { RepairPublicStore } from './electronics-repair.stores';
import { ErFeedback, feedbackOf, formatCountdown } from './electronics-repair.util';

const LANGUAGES: readonly SupportedLanguage[] = ['it', 'en', 'de', 'fr'];

/** Steps of the progress bar of the customer, in order; the index of a status says how far the repair is. */
export const TRACKING_STEPS = ['intake', 'in_progress', 'ready_for_pickup', 'delivered'] as const;

/** Maps a ticket status to the step it shows on the progress bar (the waiting states belong to the repair step). */
export function trackingStep(status: string): number {
  switch (status) {
    case 'intake':
      return 0;
    case 'waiting_parts':
    case 'in_progress':
    case 'in_microsoldering':
    case 'waiting_quote_approval':
      return 1;
    case 'ready_for_pickup':
      return 2;
    case 'delivered':
      return 3;
    default:
      return 0;
  }
}

/**
 * The public tracking page behind the QR code of the receipt (`/repair/track/:token`, no login, no application shell): the live progress of the
 * repair with the express countdown, the balance and the shop hours once the device is ready, the confirmation that the PIN and the pattern
 * were wiped, and — when the customer comes from the link of the message (`?quote=`) — the microscope finding with its photo and the 1-click
 * Approve / Reject buttons of the extra cost. Every text comes from the seeded dictionary.
 */
@Component({
  selector: 'app-repair-public-tracking',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [RepairPublicStore],
  styleUrl: './electronics-repair.scss',
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      padding: 16px;
      background: #f5f7fa;
    }
    .photo {
      max-width: 100%;
      border-radius: 8px;
      margin: 8px 0;
    }
    .answers {
      display: flex;
      gap: 12px;
      margin-top: 12px;
    }
  `,
  template: `
    <div class="stepper-card">
      <div class="toolbar">
        <h2>{{ 'PAGE_TITLE.EREPAIR_TRACKING' | translate }}</h2>
        <span class="spacer"></span>
        <nz-select data-test="language" [ngModel]="language()" (ngModelChange)="setLanguage($event)" [attr.aria-label]="'erepair.public.language' | translate">
          @for (code of languages; track code) {
            <nz-option [nzValue]="code" [nzLabel]="code.toUpperCase()"></nz-option>
          }
        </nz-select>
      </div>

      <nz-spin [nzSpinning]="store.loading()">
        @if (store.error(); as key) {
          <nz-alert data-test="not-found" nzType="error" nzShowIcon [nzMessage]="'erepair.public.notFound' | translate"></nz-alert>
        } @else if (store.ticket(); as ticket) {
          <nz-card>
            <h3 data-test="ticket-number">{{ ticket.ticket_number }} · {{ ticket.device }}</h3>
            <nz-steps [nzCurrent]="step()" nzSize="small" data-test="steps">
              <nz-step [nzTitle]="'erepair.public.step.intake' | translate"></nz-step>
              <nz-step [nzTitle]="'erepair.public.step.repair' | translate"></nz-step>
              <nz-step [nzTitle]="'erepair.public.step.ready' | translate"></nz-step>
              <nz-step [nzTitle]="'erepair.public.step.delivered' | translate"></nz-step>
            </nz-steps>
            <p class="er-gap">
              <nz-tag nzColor="blue" data-test="status">{{ 'erepair.status.' + ticket.status | translate }}</nz-tag>
              @if (remaining() !== null) {
                <nz-tag [nzColor]="(remaining() ?? 0) < 0 ? 'error' : 'processing'" data-test="remaining">
                  {{ 'erepair.public.remaining' | translate: { time: countdown() } }}
                </nz-tag>
              }
            </p>
            @if (ticket.ready_at && ticket.balance_due !== null) {
              <nz-alert nzType="success" nzShowIcon data-test="ready" [nzMessage]="'erepair.public.ready' | translate" [nzDescription]="'erepair.public.balance' | translate: { balance: ticket.balance_due, currency: ticket.currency, hours: ticket.store_hours }"></nz-alert>
            }
            @if (ticket.credentials_wiped) {
              <nz-tag nzColor="green" class="er-gap" data-test="wiped">{{ 'erepair.public.wiped' | translate }}</nz-tag>
            } @else {
              <p class="hint" data-test="wipe-notice">{{ 'erepair.public.wipeNotice' | translate }}</p>
            }
            @if (ticket.pending_quote && !store.quote()) {
              <nz-alert nzType="warning" nzShowIcon class="er-gap" data-test="quote-waiting" [nzMessage]="'erepair.public.quoteWaiting' | translate"></nz-alert>
            }
          </nz-card>

          @if (store.quote(); as quote) {
            <nz-card class="er-gap" data-test="quote" [nzTitle]="'erepair.public.quoteTitle' | translate">
              @if (quoteToken(); as token) {
                <img class="photo" data-test="quote-photo" [src]="photo(token)" [alt]="'erepair.field.photo' | translate" />
              }
              <p>{{ quote.finding }}</p>
              <p>
                <strong>{{ 'erepair.field.extraCost' | translate }}: {{ quote.quote_delta }} {{ quote.currency }}</strong>
              </p>
              @if (quote.status === 'pending' && !quote.expired) {
                <div class="answers">
                  <button nz-button nzType="primary" nzSize="large" type="button" data-test="approve" [disabled]="answering()" (click)="answer(true)">{{ 'erepair.public.approve' | translate }}</button>
                  <button nz-button nzDanger nzSize="large" type="button" data-test="reject" [disabled]="answering()" (click)="answer(false)">{{ 'erepair.public.reject' | translate }}</button>
                </div>
                @if (quote.expires_at) {
                  <p class="hint">{{ 'erepair.public.expires' | translate: { at: (quote.expires_at | date: 'short') ?? '' } }}</p>
                }
              } @else if (quote.status === 'pending') {
                <nz-alert nzType="warning" nzShowIcon data-test="quote-expired" [nzMessage]="'erepair.error.quote_expired' | translate"></nz-alert>
              } @else {
                <nz-tag [nzColor]="quote.status === 'approved' ? 'green' : 'red'" data-test="quote-answered">{{ 'erepair.quoteStatus.' + quote.status | translate }}</nz-tag>
              }
              @if (feedback(); as notice) {
                <nz-alert class="er-gap" data-test="feedback" [nzType]="notice.type" nzShowIcon [nzMessage]="notice.key | translate: notice.params"></nz-alert>
              }
            </nz-card>
          }
        }
      </nz-spin>
    </div>
  `,
})
export class RepairPublicTrackingComponent implements OnInit {
  protected readonly store = inject(RepairPublicStore);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ElectronicsRepairApiService);
  private readonly i18n = inject(TranslateService);

  protected readonly languages = LANGUAGES;
  protected readonly language = this.i18n.currentLanguage;

  readonly answering = signal(false);
  readonly feedback = signal<ErFeedback | null>(null);
  readonly quoteToken = signal<string | null>(null);

  readonly step = computed(() => trackingStep(this.store.ticket()?.status ?? 'intake'));
  readonly remaining = computed(() => this.store.ticket()?.seconds_remaining ?? null);
  readonly countdown = computed(() => formatCountdown(this.remaining() ?? 0));

  ngOnInit(): void {
    const token = this.route.snapshot.paramMap.get('token') ?? '';
    const quote = this.route.snapshot.queryParamMap.get('quote');
    this.quoteToken.set(quote);
    void this.store.load(token, quote);
  }

  protected setLanguage(language: SupportedLanguage): void {
    void this.i18n.setLanguage(language);
  }

  protected photo(token: string): string {
    return this.api.publicQuotePhotoUrl(token);
  }

  protected async answer(approve: boolean): Promise<void> {
    const token = this.quoteToken();
    if (token === null) {
      return;
    }
    this.answering.set(true);
    const outcome = await this.store.answer(token, approve);
    this.answering.set(false);
    this.feedback.set(feedbackOf(outcome, approve ? 'erepair.message.quoteApproved' : 'erepair.message.quoteRejected'));
  }
}
