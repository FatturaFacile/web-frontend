import { DatePipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CertifiedMailDeadline,
  CertifiedMailUrgency,
  PermissionsService,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CertifiedMailStore } from './certified-mail.store';
import {
  CERTIFIED_MAIL_MODULE,
  CM_URGENCIES,
  countdownKey,
  urgencyColor,
} from './certified-mail.util';
import { CmEnvelopeDrawerComponent } from './cm-envelope-drawer.component';

/** Peremptory deadlines of the certified acts (Mod 306): every extracted deadline, filterable by traffic light and status. */
@Component({
  selector: 'app-cm-deadlines',
  imports: [
    DatePipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    CmEnvelopeDrawerComponent,
    NzAlertModule,
    NzButtonModule,
    NzPaginationModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  styleUrl: './certified-mail.scss',
  template: `
    <app-page-header
      [title]="'certifiedMail.deadlines.title' | translate"
      [subtitle]="'certifiedMail.deadlines.subtitle' | translate"
    />

    <div class="cmx-toolbar">
      <nz-select
        style="min-width: 200px"
        nzAllowClear
        [nzPlaceHolder]="'certifiedMail.filter.urgency' | translate"
        [ngModel]="store.deadlineFilters().urgency_level ?? null"
        (ngModelChange)="store.loadDeadlines({ urgency_level: $event })"
        data-testid="cmx-deadline-urgency"
      >
        @for (level of urgencies; track level) {
          <nz-option [nzValue]="level" [nzLabel]="'certifiedMail.urgency.' + level | translate" />
        }
      </nz-select>
      <nz-select
        style="min-width: 180px"
        [ngModel]="store.deadlineFilters().status ?? 'open'"
        (ngModelChange)="store.loadDeadlines({ status: $event })"
        [attr.aria-label]="'certifiedMail.filter.deadlineStatus' | translate"
        data-testid="cmx-deadline-status"
      >
        <nz-option nzValue="open" [nzLabel]="'certifiedMail.deadline.status.open' | translate" />
        <nz-option
          nzValue="resolved"
          [nzLabel]="'certifiedMail.deadline.status.resolved' | translate"
        />
      </nz-select>
      <span class="cmx-spacer"></span>
      <button nz-button [nzLoading]="store.deadlinesLoading()" (click)="store.loadDeadlines()">
        {{ 'certifiedMail.inbox.refresh' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.deadlinesLoading()">
      @if (store.error(); as error) {
        <nz-alert class="cmx-banner" nzType="error" nzShowIcon [nzMessage]="error | translate" />
      }
      <nz-table
        #table
        [nzData]="store.deadlines()"
        [nzShowPagination]="false"
        [nzFrontPagination]="false"
        data-testid="cmx-deadline-table"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'certifiedMail.deadlines.col.urgency' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.deadlines.col.due' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.deadlines.col.remaining' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.deadlines.col.act' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.deadlines.col.clause' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.deadlines.col.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (deadline of table.data; track deadline.id) {
            <tr [attr.data-testid]="'cmx-deadline-row-' + deadline.id">
              <td>
                <nz-tag [nzColor]="color(deadline.urgency_level)">{{
                  'certifiedMail.urgency.' + deadline.urgency_level | translate
                }}</nz-tag>
              </td>
              <td>{{ deadline.due_at | date: 'dd/MM/yyyy' }}</td>
              <td>{{ countdown(deadline) }}</td>
              <td>{{ deadline.message_subject }}</td>
              <td>{{ deadline.clause_excerpt }}</td>
              <td>
                <button nz-button nzSize="small" (click)="openMessage(deadline)">
                  {{ 'certifiedMail.deadlines.open' | translate }}
                </button>
                @if (canWrite && !deadline.resolved_at) {
                  <button
                    nz-button
                    nzSize="small"
                    [nzLoading]="store.saving()"
                    [attr.data-testid]="'cmx-deadline-resolve-' + deadline.id"
                    (click)="resolve(deadline)"
                  >
                    {{ 'certifiedMail.deadline.resolve' | translate }}
                  </button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6" data-testid="cmx-deadline-empty">
                {{ 'certifiedMail.deadlines.empty' | translate }}
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      @if (store.deadlineMeta(); as meta) {
        <nz-pagination
          class="cmx-pager"
          [nzPageIndex]="meta.current_page"
          [nzPageSize]="meta.per_page"
          [nzTotal]="meta.total"
          (nzPageIndexChange)="store.loadDeadlines({ page: $event })"
        />
      }
    </nz-spin>

    <app-cmx-envelope-drawer />
  `,
})
export class CmDeadlinesComponent implements OnInit {
  protected readonly store = inject(CertifiedMailStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  protected readonly canWrite = inject(PermissionsService).canWrite(CERTIFIED_MAIL_MODULE);

  protected readonly urgencies = CM_URGENCIES;

  ngOnInit(): void {
    void this.store.loadDeadlines();
  }

  protected color(level: CertifiedMailUrgency): string {
    return urgencyColor(level);
  }

  protected countdown(deadline: CertifiedMailDeadline): string {
    const { key, params } = countdownKey(deadline.days_remaining);

    return this.i18n.translate(key, params);
  }

  protected openMessage(deadline: CertifiedMailDeadline): void {
    void this.store.select(deadline.message_id);
  }

  protected async resolve(deadline: CertifiedMailDeadline): Promise<void> {
    const outcome = await this.store.resolveDeadline(deadline.id);
    if (outcome.ok) {
      this.message.success(this.i18n.translate('certifiedMail.deadline.resolvedMessage'));
    } else {
      this.message.error(this.i18n.translate(outcome.error ?? 'certifiedMail.error.generic'));
    }
  }
}
