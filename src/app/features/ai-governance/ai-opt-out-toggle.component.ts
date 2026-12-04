import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Observable } from 'rxjs';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { Envelope, OptOut, OptOutStatus, OptOutSubjectType } from './ai-governance.models';

/**
 * One click objection to the AI processing, reusable on any screen. `subjectType="self"` is the signed-in user (every member may toggle it); a customer,
 * supplier, employee or user subject needs the permission to manage opt-outs and is reflected immediately by the gateway.
 *
 * Usage: `<ff-ai-opt-out-toggle subjectType="customer" [subjectId]="client.id" />`
 */
@Component({
  // The reusable switch keeps the `ff-` prefix of the shared controls of the product.
  // eslint-disable-next-line @angular-eslint/component-selector
  selector: 'ff-ai-opt-out-toggle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, TranslatePipe, NzSwitchModule, NzTagModule],
  template: `
    <span class="ff-ai-opt-out" data-testid="ai-opt-out">
      <nz-switch
        data-testid="ai-opt-out-switch"
        [ngModel]="optedOut()"
        [nzLoading]="busy()"
        [nzDisabled]="busy() || !ready()"
        [attr.aria-label]="'AI_GOV.TOGGLE_LABEL' | translate"
        (ngModelChange)="toggle($event)"
      ></nz-switch>
      <span class="label">{{ 'AI_GOV.TOGGLE_LABEL' | translate }}</span>
      @if (ready()) {
        <nz-tag data-testid="ai-opt-out-state" [nzColor]="optedOut() ? 'volcano' : 'success'">{{
          (optedOut() ? 'AI_GOV.TOGGLE_ON' : 'AI_GOV.TOGGLE_OFF') | translate
        }}</nz-tag>
      }
    </span>
  `,
  styles: `
    .ff-ai-opt-out {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
  `,
})
export class AiOptOutToggleComponent {
  private readonly api = inject(AiGovernanceApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly subjectType = input.required<OptOutSubjectType | 'self'>();
  readonly subjectId = input<string | null>(null);

  protected readonly optedOut = signal(false);
  protected readonly ready = signal(false);
  protected readonly busy = signal(false);
  private current: OptOut | null = null;

  constructor() {
    effect(() => {
      const type = this.subjectType();
      const id = this.subjectId();

      this.ready.set(false);

      if (type !== 'self' && !id) {
        return;
      }

      const status$: Observable<Envelope<OptOutStatus>> =
        type === 'self' ? this.api.selfOptOut() : this.api.optOutStatus(type, id as string);

      status$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (response) => this.apply(response.data),
        error: () => this.ready.set(false),
      });
    });
  }

  protected toggle(optedOut: boolean): void {
    const type = this.subjectType();
    const id = this.subjectId();
    this.busy.set(true);

    let request: Observable<Envelope<OptOutStatus | OptOut>>;

    if (type === 'self') {
      request = this.api.setSelfOptOut(optedOut);
    } else if (optedOut) {
      request = this.api.createOptOut(type, id as string, null);
    } else if (this.current) {
      request = this.api.revokeOptOut(this.current.id);
    } else {
      this.busy.set(false);

      return;
    }

    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        const data = response.data;
        this.apply(
          'opted_out' in data ? data : { opted_out: optedOut, opt_out: optedOut ? data : null },
        );
        this.busy.set(false);
      },
      error: () => {
        this.busy.set(false);
        this.message.error(this.i18n.translate('AI_GOV.TOGGLE_ERROR'));
      },
    });
  }

  private apply(status: OptOutStatus): void {
    this.current = status.opt_out;
    this.optedOut.set(status.opted_out);
    this.ready.set(true);
  }
}
