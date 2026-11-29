import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  DAIRY_BATCH_CARE_SCOPES,
  DAIRY_CARE_SCOPES,
  DAIRY_CARE_STATUSES,
  DAIRY_CARE_TYPES,
  DairyCareLog,
  DairyCareScope,
  DairyCareType,
} from '@core';
import { TranslatePipe } from '@shared';
import { BatchCareModalComponent } from './batch-care-modal.component';
import { CellarStore } from './cellar.store';
import { blankToNull, enumKey, statusColor, TargetOption, today } from './dairy-cheese.util';
import { DairyFeedback } from './dairy-feedback';

/**
 * Care scheduler (Mod 298): the scheduled and executed care operations (brining, turning, brushing, rind washing, piercing,
 * expert grading) with the overdue ones highlighted, the scheduling dialog, the execution of a single task and the execution
 * for a whole shelf, rack or batch at once.
 */
@Component({
  selector: 'app-dairy-care-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BatchCareModalComponent,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="toolbar">
      <label class="field" for="dairy-care-status">
        <span>{{ 'DAIRY.FIELD.STATUS' | translate }}</span>
        <nz-select
          nzId="dairy-care-status"
          class="medium"
          nzAllowClear
          [nzPlaceHolder]="'DAIRY.ACTION.ALL' | translate"
          [ngModel]="store.careStatus()"
          (ngModelChange)="store.setCareFilters({ careStatus: $event ?? null })"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="enumKey('care_status', status) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="dairy-care-type">
        <span>{{ 'DAIRY.FIELD.CARE_TYPE' | translate }}</span>
        <nz-select
          nzId="dairy-care-type"
          class="medium"
          nzAllowClear
          [nzPlaceHolder]="'DAIRY.ACTION.ALL' | translate"
          [ngModel]="store.careType()"
          (ngModelChange)="store.setCareFilters({ careType: $event ?? null })"
        >
          @for (type of careTypes; track type) {
            <nz-option
              [nzValue]="type"
              [nzLabel]="enumKey('care_type', type) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label
        for="dairy-cb-1"
        nzId="dairy-cb-1"
        nz-checkbox
        [ngModel]="store.onlyOverdue()"
        (ngModelChange)="store.setCareFilters({ onlyOverdue: $event })"
        >{{ 'DAIRY.CELLAR.ONLY_OVERDUE' | translate }}</label
      >
      @if (canWrite()) {
        <button nz-button nzType="primary" (click)="openSchedule()">
          {{ 'DAIRY.CARE.SCHEDULE' | translate }}
        </button>
        <button nz-button (click)="batchOpen.set(true)">
          {{ 'DAIRY.CARE.BATCH_TITLE' | translate }}
        </button>
      }
    </div>

    <nz-table #careTable nzSize="small" [nzData]="store.careLogs()" [nzPageSize]="15">
      <thead>
        <tr>
          <th>{{ 'DAIRY.FIELD.CARE_TYPE' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.SCOPE' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.TARGET' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.SCHEDULED_FOR' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.EXECUTED_AT' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.WHEELS_AFFECTED' | translate }}</th>
          <th>{{ 'DAIRY.FIELD.STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (care of careTable.data; track care.id) {
          <tr [class.overdue]="care.is_overdue">
            <td>{{ enumKey('care_type', care.care_type) | translate }}</td>
            <td>{{ enumKey('care_scope', care.scope) | translate }}</td>
            <td>{{ targetLabel(care) }}</td>
            <td>{{ care.scheduled_for }}</td>
            <td>{{ care.executed_at ?? '' }}</td>
            <td>{{ care.wheels_affected }}</td>
            <td>
              <nz-tag [nzColor]="color(care.status)">{{
                enumKey('care_status', care.status) | translate
              }}</nz-tag>
              @if (care.is_overdue) {
                <nz-tag nzColor="red">{{ 'DAIRY.FIELD.OVERDUE' | translate }}</nz-tag>
              }
            </td>
            <td>
              @if (canWrite() && care.status === 'scheduled') {
                <button nz-button nzType="link" (click)="execute(care)">
                  {{ 'DAIRY.CARE.EXECUTE' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <app-dairy-batch-care-modal
      [open]="batchOpen()"
      [rackOptions]="rackOptions()"
      [shelfOptions]="rackOptions()"
      [batchOptions]="batchOptions()"
      (closed)="batchOpen.set(false)"
    ></app-dairy-batch-care-modal>

    <nz-modal
      [nzVisible]="scheduleOpen()"
      [nzTitle]="'DAIRY.CARE.SCHEDULE' | translate"
      [nzOkText]="'DAIRY.ACTION.SAVE' | translate"
      [nzCancelText]="'DAIRY.ACTION.CANCEL' | translate"
      [nzOkDisabled]="targetId() === null || scheduledFor() === ''"
      [nzOkLoading]="store.saving()"
      (nzOnCancel)="scheduleOpen.set(false)"
      (nzOnOk)="schedule()"
    >
      <ng-container *nzModalContent>
        <div class="form">
          <label class="field" for="dairy-sch-type">
            <span>{{ 'DAIRY.FIELD.CARE_TYPE' | translate }}</span>
            <nz-select
              nzId="dairy-sch-type"
              [ngModel]="careType()"
              (ngModelChange)="careType.set($event)"
            >
              @for (type of careTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="enumKey('care_type', type) | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-sch-scope">
            <span>{{ 'DAIRY.FIELD.SCOPE' | translate }}</span>
            <nz-select
              nzId="dairy-sch-scope"
              [ngModel]="scope()"
              (ngModelChange)="changeScope($event)"
            >
              @for (option of scopes; track option) {
                <nz-option
                  [nzValue]="option"
                  [nzLabel]="enumKey('care_scope', option) | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-sch-target">
            <span>{{ 'DAIRY.FIELD.TARGET' | translate }}</span>
            <nz-select
              nzId="dairy-sch-target"
              nzShowSearch
              [ngModel]="targetId()"
              (ngModelChange)="targetId.set($event)"
            >
              @for (option of targetOptions(); track option.id) {
                <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="dairy-sch-date">
            <span>{{ 'DAIRY.FIELD.SCHEDULED_FOR' | translate }}</span>
            <input
              nz-input
              id="dairy-sch-date"
              type="date"
              [ngModel]="scheduledFor()"
              (ngModelChange)="scheduledFor.set($event)"
            />
          </label>
          <label class="field" for="dairy-sch-notes">
            <span>{{ 'DAIRY.FIELD.NOTES' | translate }}</span>
            <input
              nz-input
              id="dairy-sch-notes"
              [ngModel]="notes()"
              (ngModelChange)="notes.set($event)"
            />
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 12px;
    }

    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
    }

    .medium {
      min-width: 160px;
    }

    .form {
      display: grid;
      gap: 12px;
    }

    tr.overdue td {
      background: #fff1f0;
    }
  `,
})
export class CarePanelComponent {
  readonly canWrite = input.required<boolean>();
  readonly batchOptions = input<TargetOption[]>([]);

  readonly store = inject(CellarStore);
  private readonly feedback = inject(DairyFeedback);

  protected readonly statuses = DAIRY_CARE_STATUSES;
  protected readonly careTypes = DAIRY_CARE_TYPES;
  protected readonly scopes = DAIRY_CARE_SCOPES;
  protected readonly batchScopes = DAIRY_BATCH_CARE_SCOPES;

  protected readonly batchOpen = signal(false);
  protected readonly scheduleOpen = signal(false);
  protected readonly careType = signal<DairyCareType>('turning');
  protected readonly scope = signal<DairyCareScope>('rack');
  protected readonly targetId = signal<string | null>(null);
  protected readonly scheduledFor = signal(today());
  protected readonly notes = signal('');

  protected readonly rackOptions = computed<TargetOption[]>(() =>
    this.store
      .racks()
      .map((rack) => ({ id: rack.id, label: `${rack.room} / ${rack.rack} / ${rack.shelf}` })),
  );

  protected readonly targetOptions = computed<TargetOption[]>(() => {
    switch (this.scope()) {
      case 'batch':
        return this.batchOptions();
      case 'wheel':
        return this.store.wheels().map((wheel) => ({ id: wheel.id, label: wheel.serial }));
      default:
        return this.rackOptions();
    }
  });

  protected enumKey(group: string, value: string): string {
    return enumKey(group, value);
  }

  protected color(status: string): string {
    return statusColor(status);
  }

  protected targetLabel(care: DairyCareLog): string {
    const options =
      care.scope === 'batch'
        ? this.batchOptions()
        : care.scope === 'wheel'
          ? this.store.wheels().map((wheel) => ({ id: wheel.id, label: wheel.serial }))
          : this.rackOptions();
    return options.find((option) => option.id === care.target_id)?.label ?? care.target_id;
  }

  protected openSchedule(): void {
    this.targetId.set(null);
    this.notes.set('');
    this.scheduledFor.set(today());
    this.scheduleOpen.set(true);
  }

  protected changeScope(scope: DairyCareScope): void {
    this.scope.set(scope);
    this.targetId.set(null);
  }

  protected async schedule(): Promise<void> {
    const target = this.targetId();
    if (target === null) {
      return;
    }
    const outcome = await this.store.scheduleCare({
      care_type: this.careType(),
      scope: this.scope(),
      target_id: target,
      scheduled_for: this.scheduledFor(),
      notes: blankToNull(this.notes()),
    });
    if (this.feedback.report(outcome, 'DAIRY.CARE.SCHEDULED')) {
      this.scheduleOpen.set(false);
    }
  }

  protected async execute(care: DairyCareLog): Promise<void> {
    this.feedback.report(await this.store.executeCare(care.id, null), 'DAIRY.CARE.EXECUTED');
  }
}
