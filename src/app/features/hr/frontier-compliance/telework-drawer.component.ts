import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  FrontierCrossBorderApiService,
  I18nService,
  TeleworkLog,
  TeleworkRequestValidation,
  TeleworkWorker,
  teleworkLevelTagColor,
} from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { reportHttpError } from '../shared/hr-http.util';

/** Side drawer of a frontier worker: the daily location log, the HR notice and the pre-approval check of telework days. */
@Component({
  selector: 'app-telework-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="worker() !== null"
      [nzWidth]="640"
      [nzTitle]="worker()?.employee_name ?? ''"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (worker(); as w) {
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="2" class="mb-3">
            <nz-descriptions-item [nzTitle]="'xborder.col.ratio' | translate">{{ w.remote_ratio_percent }}%</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.col.projected' | translate">{{ w.projected_ratio_percent }}%</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.col.usedDays' | translate">{{ w.remote_days }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.col.remainingDays' | translate">{{ w.remaining_remote_days }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.col.level' | translate">
              <nz-tag [nzColor]="tagColor(w)">{{ 'xborder.code.' + w.level | translate }}</nz-tag>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'xborder.col.chDays' | translate">{{ w.ch_days }}</nz-descriptions-item>
          </nz-descriptions>

          @if (canWrite()) {
            <button nz-button nzType="primary" nzDanger class="mb-3" [disabled]="sending()" (click)="notify(w)">
              {{ 'xborder.telework.sendNotice' | translate }}
            </button>
            <button nz-button class="mb-3 ml-2" [nzLoading]="importing()" (click)="importAttendance(w)">
              {{ 'RES.A.import_attendance' | translate }}
            </button>
          }

          <h4>{{ 'xborder.telework.validatorTitle' | translate }}</h4>
          <div class="flex gap-2 mb-2 items-center">
            <input nz-input type="date" [ngModel]="startDate()" (ngModelChange)="startDate.set($event)" [attr.aria-label]="'xborder.field.startDate' | translate" />
            <input nz-input type="date" [ngModel]="endDate()" (ngModelChange)="endDate.set($event)" [attr.aria-label]="'xborder.field.endDate' | translate" />
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-checkbox [ngModel]="includeWeekends()" (ngModelChange)="includeWeekends.set($event)">{{ 'xborder.field.includeWeekends' | translate }}</label>
            <button nz-button (click)="validate(w)" [disabled]="!startDate() || !endDate()">{{ 'xborder.telework.validate' | translate }}</button>
          </div>
          @if (validation(); as v) {
            <nz-alert
              class="mb-2"
              [nzType]="v.approved ? 'success' : 'error'"
              nzShowIcon
              [nzMessage]="(v.approved ? 'xborder.telework.approved' : 'xborder.telework.notApproved') | translate"
              [nzDescription]="validationText(v)"
            />
            @for (warning of v.warnings; track warning) {
              <nz-alert class="mb-1" nzType="warning" nzShowIcon [nzMessage]="'xborder.code.' + warning | translate" />
            }
            @for (risk of v.risks; track risk) {
              <nz-alert class="mb-1" nzType="error" nzShowIcon [nzMessage]="'xborder.code.' + risk | translate" />
            }
          }

          <h4 class="mt-3">{{ 'xborder.telework.logsTitle' | translate }}</h4>
          <nz-table #logTable [nzData]="logs()" [nzFrontPagination]="true" [nzPageSize]="10" nzSize="small">
            <thead>
              <tr>
                <th>{{ 'xborder.field.date' | translate }}</th>
                <th>{{ 'xborder.field.location' | translate }}</th>
                <th>{{ 'xborder.field.dayFraction' | translate }}</th>
                <th>{{ 'xborder.field.source' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (log of logTable.data; track log.id) {
                <tr>
                  <td>{{ log.work_date }}</td>
                  <td>{{ 'xborder.code.' + log.location | translate }}</td>
                  <td>{{ log.day_fraction }}</td>
                  <td>{{ log.source }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class TeleworkDrawerComponent {
  readonly worker = input<TeleworkWorker | null>(null);
  readonly year = input.required<number>();
  readonly canWrite = input(false);
  readonly closed = output<void>();
  readonly changed = output<void>();

  private readonly api = inject(FrontierCrossBorderApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly logs = signal<TeleworkLog[]>([]);
  protected readonly validation = signal<TeleworkRequestValidation | null>(null);
  protected readonly sending = signal(false);
  protected readonly importing = signal(false);
  protected readonly startDate = signal('');
  protected readonly endDate = signal('');
  protected readonly includeWeekends = signal(false);

  constructor() {
    effect(() => {
      const worker = this.worker();
      this.validation.set(null);
      this.logs.set([]);
      if (worker) {
        this.api.getTeleworkLogs(worker.employee_id, this.year()).subscribe({
          next: (res) => this.logs.set(res.data.logs),
          error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
        });
      }
    });
  }

  protected tagColor(worker: TeleworkWorker): string {
    return teleworkLevelTagColor(worker.level);
  }

  protected validate(worker: TeleworkWorker): void {
    this.api
      .validateTeleworkRequest(worker.employee_id, {
        start_date: this.startDate(),
        end_date: this.endDate(),
        include_weekends: this.includeWeekends(),
      })
      .subscribe({
        next: (res) => this.validation.set(res.data),
        error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
      });
  }

  protected validationText(v: TeleworkRequestValidation): string {
    return this.i18n.translate('xborder.telework.validationSummary', {
      days: v.requested_days,
      current: v.current_ratio_percent,
      projected: v.projected_ratio_percent,
    });
  }

  /** Fills the ledger of the year from the attendance; days entered by hand are left to the API to keep. */
  protected importAttendance(worker: TeleworkWorker): void {
    this.importing.set(true);
    this.api.importAttendance(worker.employee_id, this.year()).subscribe({
      next: (res) => {
        this.importing.set(false);
        this.logs.set(res.data.ledger.logs);
        this.message.success(this.i18n.translate('RES.MSG.DONE'));
        this.changed.emit();
      },
      error: (err: unknown) => {
        this.importing.set(false);
        reportHttpError(err, this.message, this.i18n);
      },
    });
  }

  protected notify(worker: TeleworkWorker): void {
    this.sending.set(true);
    this.api.sendTeleworkNotice(worker.employee_id, this.year()).subscribe({
      next: () => {
        this.sending.set(false);
        this.message.success(this.i18n.translate('xborder.telework.noticeSent'));
        this.changed.emit();
      },
      error: (err: unknown) => {
        this.sending.set(false);
        reportHttpError(err, this.message, this.i18n);
      },
    });
  }
}
