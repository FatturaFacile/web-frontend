import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { applyServerErrors, I18nService, isValidationError, Mod074LeaveRequestRecord } from '@core';
import { TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { LeaveApprovalApiService, LeaveApprovalDecision } from './leave-approval-api.service';
import { approvalErrorKey, currentStepIndex, isOpenForDecision, sortedSteps } from './leave-approval.util';
import { LeaveApprovalProgressComponent } from './leave-approval-progress.component';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valid-to cannot precede valid-from. */
function delegationDatesValidator(group: AbstractControl): ValidationErrors | null {
  const { valid_from, valid_to } = group.value as { valid_from?: string; valid_to?: string };

  return valid_from && valid_to && valid_to < valid_from ? { datesInverted: true } : null;
}

/**
 * Approval chain of one leave request: the progress of the steps, the decision of the current approver (approve, or reject
 * with a mandatory comment) and the delegation of the caller's approvals to a substitute for a period.
 */
@Component({
  selector: 'app-leave-approval-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    LeaveApprovalProgressComponent,
    NzButtonModule,
    NzDividerModule,
    NzFormModule,
    NzInputModule,
    TranslatePipe,
  ],
  template: `
    <h4 class="mb-2">{{ 'HCM360.APPROVAL_PROGRESS' | translate }}</h4>
    @if (hasSteps()) {
      <app-leave-approval-progress [approvalSteps]="request().approval_steps" [vertical]="true" />
    } @else {
      <p data-testid="no-steps">{{ 'HCM360.APPROVAL_NO_STEPS' | translate }}</p>
    }

    @if (canDecide()) {
      <nz-divider />
      <form nz-form nzLayout="vertical" [formGroup]="decisionForm" data-testid="decision-form">
        <nz-form-item>
          <nz-form-label nzFor="ap-comment">{{ 'HCM360.DECISION_COMMENT' | translate }}</nz-form-label>
          <nz-form-control [nzValidateStatus]="rejectBlocked() ? 'error' : ''" [nzErrorTip]="'HCM360.REJECT_COMMENT_REQUIRED' | translate">
            <textarea nz-input id="ap-comment" rows="2" maxlength="1000" formControlName="comment"></textarea>
          </nz-form-control>
        </nz-form-item>
        <button nz-button nzType="primary" type="button" data-testid="approve-step" [nzLoading]="busy()" (click)="decide('approve')">
          {{ 'leaveMgmt.action.approve' | translate }}
        </button>
        <button nz-button nzDanger type="button" class="ml-2" data-testid="reject-step" [nzLoading]="busy()" (click)="decide('reject')">
          {{ 'leaveMgmt.action.reject' | translate }}
        </button>
      </form>
    }

    @if (canDelegate()) {
      <nz-divider />
      <h4 class="mb-2">{{ 'HCM_MD.DELEGATIONS' | translate }}</h4>
      <form nz-form nzLayout="vertical" [formGroup]="delegationForm" data-testid="delegation-form">
        <nz-form-item>
          <nz-form-label nzRequired nzFor="dl-user">{{ 'HCM360.DELEGATE_USER' | translate }}</nz-form-label>
          <nz-form-control [nzErrorTip]="delegateError()">
            <input nz-input id="dl-user" formControlName="delegate_user_id" />
          </nz-form-control>
        </nz-form-item>
        <div class="grid grid-cols-2 gap-3">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="dl-from">{{ 'hrmCommon.from' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'hrmCommon.required' | translate">
              <input nz-input id="dl-from" type="date" formControlName="valid_from" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="dl-to">{{ 'hrmCommon.to' | translate }}</nz-form-label>
            <nz-form-control [nzValidateStatus]="delegationForm.hasError('datesInverted') ? 'error' : ''" [nzErrorTip]="(delegationForm.hasError('datesInverted') ? 'HCM360.DATES_INVERTED' : 'hrmCommon.required') | translate">
              <input nz-input id="dl-to" type="date" formControlName="valid_to" />
            </nz-form-control>
          </nz-form-item>
        </div>
        <nz-form-item>
          <nz-form-label nzFor="dl-reason">{{ 'hrmCommon.reason' | translate }}</nz-form-label>
          <nz-form-control>
            <input nz-input id="dl-reason" maxlength="500" formControlName="reason" />
          </nz-form-control>
        </nz-form-item>
        <button nz-button type="button" data-testid="create-delegation" [disabled]="delegationForm.invalid" [nzLoading]="busy()" (click)="delegate()">
          {{ 'HCM360.DELEGATE_CREATE' | translate }}
        </button>
      </form>
    }
  `,
})
export class LeaveApprovalPanelComponent {
  private readonly api = inject(LeaveApprovalApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly request = input.required<Mod074LeaveRequestRecord>();
  /** The caller may act on the chain (the server still checks that it is the current approver). */
  readonly canAct = input(false);
  /** A decision was recorded: the request as the server now has it. */
  readonly decided = output<Mod074LeaveRequestRecord>();

  protected readonly busy = signal(false);
  protected readonly rejectBlocked = signal(false);

  protected readonly decisionForm = this.fb.group({ comment: ['', Validators.maxLength(1000)] });
  protected readonly delegationForm = this.fb.group(
    {
      delegate_user_id: ['', [Validators.required, Validators.pattern(UUID_PATTERN)]],
      valid_from: ['', Validators.required],
      valid_to: ['', Validators.required],
      reason: ['', Validators.maxLength(500)],
    },
    { validators: [delegationDatesValidator] },
  );

  protected readonly hasSteps = computed(() => sortedSteps(this.request().approval_steps).length > 0);
  /** Decisions need an open request with a step still waiting. */
  protected readonly canDecide = computed(
    () =>
      this.canAct() &&
      isOpenForDecision(this.request().status) &&
      !this.request().is_locked &&
      currentStepIndex(sortedSteps(this.request().approval_steps)) !== -1,
  );
  protected readonly canDelegate = computed(() => this.canAct() && this.hasSteps());

  protected delegateError(): string {
    return this.i18n.translate(this.delegationForm.controls.delegate_user_id.hasError('pattern') ? 'HCM360.INVALID_UUID' : 'hrmCommon.required');
  }

  protected decide(decision: LeaveApprovalDecision): void {
    const comment = this.decisionForm.getRawValue().comment.trim();

    // The API refuses a rejection without a comment (422); the form says so before sending.
    this.rejectBlocked.set(decision === 'reject' && comment === '');

    if (this.rejectBlocked() || this.decisionForm.invalid) {
      return;
    }

    this.busy.set(true);
    this.api.decide(this.request().id, decision, comment === '' ? null : comment).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.decisionForm.reset();
        this.message.success(this.i18n.translate(decision === 'approve' ? 'HCM360.DECISION_APPROVED_DONE' : 'HCM360.DECISION_REJECTED_DONE'));
        this.decided.emit(res.data);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        const key = approvalErrorKey(err);

        this.message.error(this.i18n.translate(key ?? 'leaveMgmt.message.error'));
      },
    });
  }

  protected delegate(): void {
    if (this.delegationForm.invalid) {
      this.delegationForm.markAllAsTouched();

      return;
    }

    const value = this.delegationForm.getRawValue();

    this.busy.set(true);
    this.api
      .createDelegation({
        delegate_user_id: value.delegate_user_id,
        valid_from: value.valid_from,
        valid_to: value.valid_to,
        reason: value.reason.trim() || null,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.delegationForm.reset();
          this.message.success(this.i18n.translate('HCM360.DELEGATE_DONE'));
        },
        error: (err: unknown) => {
          this.busy.set(false);

          if (isValidationError(err)) {
            applyServerErrors(this.delegationForm, err);
          } else {
            this.message.error(this.i18n.translate('leaveMgmt.message.error'));
          }
        },
      });
  }
}
