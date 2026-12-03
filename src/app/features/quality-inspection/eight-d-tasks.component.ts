import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  QI_ACTION_STATUSES,
  QiActionKind,
  QiActionPayload,
  QiActionStatus,
  QiActionUpdatePayload,
  QiEightDAction,
} from '@core';
import { TranslatePipe } from '@shared';
import { actionStatusColor, isActionOverdue, QiPickerOption } from './quality-inspection.util';

export interface ActionChange {
  id: string;
  payload: QiActionUpdatePayload;
}

/**
 * The task list of D3 (containment), D5 (corrective) or D7 (preventive): description, assignee, due date and status,
 * with the overdue tasks highlighted. A new task is added at the bottom; the owner screen persists every change.
 */
@Component({
  selector: 'app-qi-eight-d-tasks',
  imports: [FormsModule, NzButtonModule, NzInputModule, NzSelectModule, NzTagModule, TranslatePipe],
  styleUrl: './quality-inspection.scss',
  template: `
    @for (action of actions(); track action.id) {
      <div
        class="task-row"
        [class.overdue]="overdue(action)"
        [attr.data-test]="'task-' + action.id"
        [attr.data-overdue]="overdue(action)"
      >
        <span>{{ action.description }}</span>
        <span>{{ memberLabel(action.assignee_id) }}</span>
        <span>
          {{ action.due_date }}
          @if (overdue(action)) {
            <nz-tag nzColor="red" data-test="overdue">{{ 'QI.F.overdue' | translate }}</nz-tag>
          }
        </span>
        <span>
          @if (readonly()) {
            <nz-tag [nzColor]="statusColor(action.status)">{{
              'QI.V.' + action.status | translate
            }}</nz-tag>
          } @else {
            <nz-select
              data-test="status"
              [attr.aria-label]="'QI.F.status' | translate"
              [ngModel]="action.status"
              (ngModelChange)="changeStatus(action, $event)"
            >
              @for (status of statuses; track status) {
                <nz-option [nzValue]="status" [nzLabel]="'QI.V.' + status | translate"></nz-option>
              }
            </nz-select>
          }
        </span>
        @if (!readonly()) {
          <button
            nz-button
            nzSize="small"
            nzDanger
            type="button"
            data-test="remove-task"
            (click)="remove.emit(action.id)"
          >
            {{ 'QI.A.remove' | translate }}
          </button>
        }
      </div>
    }
    @if (actions().length === 0) {
      <p class="muted">{{ 'QI.M.no_tasks' | translate }}</p>
    }

    @if (!readonly()) {
      <div class="toolbar">
        <label class="field wide" [attr.for]="'qi-task-description-' + kind()">
          <span>{{ 'QI.F.task_description' | translate }}</span>
          <input
            nz-input
            maxlength="1000"
            data-test="task-description"
            [id]="'qi-task-description-' + kind()"
            [ngModel]="description()"
            (ngModelChange)="description.set($event)"
          />
        </label>
        <label class="field" [attr.for]="'qi-task-assignee-' + kind()">
          <span>{{ 'QI.F.assignee' | translate }}</span>
          <nz-select
            nzShowSearch
            nzAllowClear
            [nzId]="'qi-task-assignee-' + kind()"
            [ngModel]="assignee()"
            (ngModelChange)="assignee.set($event)"
          >
            @for (member of members(); track member.id) {
              <nz-option [nzValue]="member.id" [nzLabel]="member.label"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" [attr.for]="'qi-task-due-' + kind()">
          <span>{{ 'QI.F.due_date' | translate }}</span>
          <input
            nz-input
            type="date"
            data-test="task-due"
            [id]="'qi-task-due-' + kind()"
            [ngModel]="dueDate()"
            (ngModelChange)="dueDate.set($event)"
          />
        </label>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="add-task"
          [disabled]="description().trim() === ''"
          (click)="addTask()"
        >
          {{ 'QI.A.add_task' | translate }}
        </button>
      </div>
    }
  `,
})
export class EightDTasksComponent {
  readonly actions = input<QiEightDAction[]>([]);
  readonly kind = input.required<QiActionKind>();
  readonly members = input<QiPickerOption[]>([]);
  readonly readonly = input(false);
  /** The moment the overdue state is judged at (the clock of the screen). */
  readonly now = input<Date>(new Date());

  readonly add = output<QiActionPayload>();
  readonly taskChange = output<ActionChange>();
  readonly remove = output<string>();

  protected readonly statuses = QI_ACTION_STATUSES;
  protected readonly statusColor = actionStatusColor;
  protected readonly description = signal('');
  protected readonly assignee = signal<string | null>(null);
  protected readonly dueDate = signal('');
  protected readonly labels = computed(
    () => new Map(this.members().map((member) => [member.id, member.label] as const)),
  );

  protected memberLabel(id: string | null): string {
    return id === null ? '' : (this.labels().get(id) ?? '');
  }

  protected overdue(action: QiEightDAction): boolean {
    return action.is_overdue || isActionOverdue(action, this.now());
  }

  protected changeStatus(action: QiEightDAction, status: QiActionStatus): void {
    if (status !== action.status) {
      this.taskChange.emit({ id: action.id, payload: { status } });
    }
  }

  protected addTask(): void {
    const description = this.description().trim();
    if (description === '') {
      return;
    }
    this.add.emit({
      kind: this.kind(),
      description,
      assignee_id: this.assignee(),
      due_date: this.dueDate() === '' ? null : this.dueDate(),
    });
    this.description.set('');
    this.assignee.set(null);
    this.dueDate.set('');
  }
}
