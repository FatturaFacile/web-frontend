import {
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { catchError, debounceTime, EMPTY, Observable, of, Subject, switchMap, tap } from 'rxjs';
import {
  MspCloudSubscription,
  MspEnvelope,
  MspSeatChangePayload,
  MspSeatPreview,
  MspSeatPreviewQuery,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  canPreviewSeats,
  errorKey,
  failureOf,
  MSP_PREVIEW_DEBOUNCE_MS,
  MspFeedback,
  todayIso,
} from '../msp.util';
import { MspProrataBreakdownComponent } from './msp-prorata-breakdown.component';

/** Loads the pro-rata preview of a seat change (the staff and the portal endpoints differ). */
export type MspSeatPreviewLoader = (
  subscriptionId: string,
  query: MspSeatPreviewQuery,
) => Observable<MspEnvelope<MspSeatPreview>>;

/** Seat or storage change of a subscription with the live pro-rata cost: the preview is asked again on every change of the inputs. */
@Component({
  selector: 'app-msp-seat-change-form',
  imports: [
    FormsModule,
    MspProrataBreakdownComponent,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSpinModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  styleUrl: '../msp.scss',
  template: `
    <div class="form-grid">
      <label class="field" for="msp-seat-quantity">
        <span>{{ 'MSP.UI.seats.newQuantity' | translate }}</span>
        <nz-input-number
          nzId="msp-seat-quantity"
          data-test="seat-quantity"
          [nzMin]="0"
          [nzStep]="1"
          [ngModel]="quantity()"
          (ngModelChange)="onChange({ quantity: $event })"
        ></nz-input-number>
      </label>
      <label class="field" for="msp-seat-date">
        <span>{{ 'MSP.UI.seats.effectiveDate' | translate }}</span>
        <input
          nz-input
          id="msp-seat-date"
          type="date"
          data-test="seat-date"
          [ngModel]="effectiveDate()"
          (ngModelChange)="onChange({ date: $event })"
        />
      </label>
      <label class="field wide" for="msp-seat-reason">
        <span>{{ 'MSP.UI.field.reason' | translate }}</span>
        <input
          nz-input
          id="msp-seat-reason"
          [ngModel]="reason()"
          (ngModelChange)="reason.set($event)"
        />
      </label>
      @if (showApproval()) {
        <label class="field wide" for="msp-seat-approval">
          <span>{{ 'MSP.UI.seats.requiresApproval' | translate }}</span>
          <nz-switch
            nzId="msp-seat-approval"
            data-test="seat-approval"
            [ngModel]="requiresApproval()"
            (ngModelChange)="requiresApproval.set($event)"
          ></nz-switch>
        </label>
      }
    </div>

    <nz-spin [nzSpinning]="loading()">
      <div class="section-title" aria-live="polite">
        @if (error(); as key) {
          <p class="error" data-test="preview-error">{{ key | translate }}</p>
        } @else if (preview(); as p) {
          <app-msp-prorata-breakdown [preview]="p"></app-msp-prorata-breakdown>
        } @else {
          <p class="hint" data-test="preview-hint">{{ 'MSP.UI.seats.previewHint' | translate }}</p>
        }
      </div>
    </nz-spin>

    @if (feedback(); as f) {
      <p [class]="f.type === 'error' ? 'error' : 'hint'" data-test="seat-feedback">
        {{ f.text ?? (f.key | translate: f.params) }}
      </p>
    }

    <div class="toolbar section-title">
      <button
        nz-button
        nzType="primary"
        data-test="seat-submit"
        [nzLoading]="busy()"
        [disabled]="!canSubmit()"
        (click)="submit()"
      >
        {{ (showApproval() ? 'MSP.UI.seats.apply' : 'MSP.UI.seats.request') | translate }}
      </button>
    </div>
  `,
})
export class MspSeatChangeFormComponent {
  private readonly destroyRef = inject(DestroyRef);

  readonly subscription = input.required<MspCloudSubscription>();
  readonly loadPreview = input.required<MspSeatPreviewLoader>();
  /** Staff may let the customer approve the change first; the customer always requests. */
  readonly showApproval = input(false);
  readonly busy = input(false);
  readonly feedback = input<MspFeedback | null>(null);
  readonly submitted = output<MspSeatChangePayload>();

  protected readonly quantity = signal<number | null>(null);
  protected readonly effectiveDate = signal(todayIso());
  protected readonly reason = signal('');
  protected readonly requiresApproval = signal(false);
  protected readonly preview = signal<MspSeatPreview | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly request$ = new Subject<void>();

  constructor() {
    effect(() => {
      const subscription = this.subscription();
      untracked(() => {
        this.quantity.set(subscription.quantity);
        this.effectiveDate.set(todayIso());
        this.reason.set('');
        this.preview.set(null);
        this.error.set(null);
      });
    });

    this.request$
      .pipe(
        tap(() => this.loading.set(true)),
        debounceTime(MSP_PREVIEW_DEBOUNCE_MS),
        switchMap(() => {
          const subscription = this.subscription();
          const quantity = this.quantity();
          if (
            quantity === null ||
            !canPreviewSeats(subscription.quantity, quantity, this.effectiveDate())
          ) {
            this.preview.set(null);
            this.error.set(null);
            this.loading.set(false);
            return of(null);
          }
          return this.loadPreview()(subscription.id, {
            new_quantity: quantity,
            effective_date: this.effectiveDate(),
          }).pipe(
            tap((response) => {
              this.preview.set(response.data);
              this.error.set(null);
              this.loading.set(false);
            }),
            catchError((failure: unknown) => {
              this.preview.set(null);
              this.error.set(errorKey(failureOf(failure).code));
              this.loading.set(false);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  protected onChange(change: { quantity?: number | null; date?: string }): void {
    if (change.quantity !== undefined) {
      this.quantity.set(change.quantity);
    }
    if (change.date !== undefined) {
      this.effectiveDate.set(change.date);
    }
    this.request$.next();
  }

  protected canSubmit(): boolean {
    const quantity = this.quantity();
    return (
      quantity !== null &&
      canPreviewSeats(this.subscription().quantity, quantity, this.effectiveDate()) &&
      this.preview() !== null
    );
  }

  protected submit(): void {
    const quantity = this.quantity();
    if (quantity === null || !this.canSubmit()) {
      return;
    }
    this.submitted.emit({
      new_quantity: quantity,
      effective_date: this.effectiveDate(),
      reason: this.reason().trim() || null,
      ...(this.showApproval() ? { requires_customer_approval: this.requiresApproval() } : {}),
    });
  }
}
