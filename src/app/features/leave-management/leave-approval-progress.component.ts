import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LeaveApprovalStepRecord } from '@core';
import { TranslatePipe } from '@shared';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { approverKey, currentStepIndex, decisionKey, sortedSteps, stepVisualStatus } from './leave-approval.util';

/**
 * Progress of the approval chain of a leave request: one step per approver with the decision, the comment and, for a
 * substitute, on whose behalf it was taken. Presentation only (no chain means nothing is drawn).
 */
@Component({
  selector: 'app-leave-approval-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NzStepsModule, NzTagModule, TranslatePipe],
  template: `
    @if (steps().length > 0) {
      <nz-steps nzSize="small" [nzCurrent]="current()" [nzDirection]="vertical() ? 'vertical' : 'horizontal'" data-testid="approval-steps">
        @for (step of steps(); track step.id; let index = $index) {
          <nz-step [nzTitle]="title" [nzStatus]="statusOf(step, index)" [nzDescription]="description">
            <ng-template #title>
              <span data-testid="step-title">
                @if (step.label) {
                  {{ step.label }}
                } @else {
                  {{ 'HCM_MD.APPROVAL_STEP' | translate: { n: step.step_order } }}
                }
              </span>
              <span class="text-secondary">
                ({{ approverKey(step) | translate }}@if (step.approver_role) {: {{ step.approver_role }}})
              </span>
            </ng-template>
            <ng-template #description>
              <nz-tag [nzColor]="colorOf(step)" data-testid="step-decision">{{ decisionKey(step) | translate }}</nz-tag>
              @if (step.decided_at) {
                <span class="text-secondary">{{ step.decided_at | date: 'short' }}</span>
              }
              @if (step.on_behalf_of_user_id) {
                <div class="text-secondary" data-testid="step-on-behalf">{{ 'HCM_MD.ON_BEHALF_OF' | translate }} {{ step.on_behalf_of_user_id }}</div>
              }
              @if (step.comment) {
                <div data-testid="step-comment">{{ step.comment }}</div>
              }
            </ng-template>
          </nz-step>
        }
      </nz-steps>
    }
  `,
})
export class LeaveApprovalProgressComponent {
  readonly approvalSteps = input<LeaveApprovalStepRecord[] | null | undefined>([]);
  /** Stacks the steps (drawer) instead of laying them out in a row (table cell). */
  readonly vertical = input(false);

  protected readonly steps = computed(() => sortedSteps(this.approvalSteps()));
  protected readonly current = computed(() => {
    const index = currentStepIndex(this.steps());

    return index === -1 ? this.steps().length : index;
  });

  protected statusOf(step: LeaveApprovalStepRecord, index: number): ReturnType<typeof stepVisualStatus> {
    return stepVisualStatus(step, index, currentStepIndex(this.steps()));
  }

  protected decisionKey(step: LeaveApprovalStepRecord): string {
    return decisionKey(step.decision);
  }

  protected colorOf(step: LeaveApprovalStepRecord): string {
    return step.decision === 'approved' ? 'green' : step.decision === 'rejected' ? 'red' : step.decision === 'pending' ? 'gold' : 'default';
  }

  protected approverKey(step: LeaveApprovalStepRecord): string {
    return approverKey(step);
  }
}
