import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { CollaborationIntegrationService } from '../data-access/collaboration-integration.service';
import { apiErrorText, cardStateColor, platformIcon } from '../collaboration-workspace.util';
import {
  APPROVAL_CARD_STATES,
  ApprovalCardDelivery,
  ApprovalCardState,
  ApprovalDeliveryFilter,
  CHAT_PLATFORMS,
  CollaborationPlatform,
} from '../models/collaboration-workspace.models';

/** The audit log of the approval cards sent to Teams and Slack: platform, recipient, card state and action time, filterable and paged. */
@Component({
  selector: 'app-approval-delivery-log',
  imports: [DatePipe, FormsModule, TranslatePipe, NzButtonModule, NzSelectModule, NzTableModule, NzTagModule],
  template: `
    <div class="filters">
      <nz-select nzAllowClear [nzPlaceHolder]="'COLLAB_WS_UI.LOG.PLATFORM' | translate" [ngModel]="platform()" (ngModelChange)="setPlatform($event)" data-testid="log-platform">
        @for (item of platforms; track item) {
          <nz-option [nzValue]="item" [nzLabel]="'COLLAB_WS_UI.PLATFORM.' + item.toUpperCase() | translate"></nz-option>
        }
      </nz-select>
      <nz-select nzAllowClear [nzPlaceHolder]="'COLLAB_WS_UI.LOG.STATE' | translate" [ngModel]="state()" (ngModelChange)="setState($event)" data-testid="log-state">
        @for (item of states; track item) {
          <nz-option [nzValue]="item" [nzLabel]="'COLLAB_WS_UI.CARD_STATE.' + item.toUpperCase() | translate"></nz-option>
        }
      </nz-select>
      <button nz-button type="button" (click)="reload()" data-testid="log-reload">{{ 'COLLAB_WS_UI.COMMON.REFRESH' | translate }}</button>
    </div>

    <nz-table
      #table
      nzSize="small"
      [nzData]="rows()"
      [nzLoading]="loading()"
      [nzFrontPagination]="false"
      [nzTotal]="total()"
      [nzPageIndex]="page()"
      [nzPageSize]="pageSize"
      (nzPageIndexChange)="goTo($event)"
    >
      <thead>
        <tr>
          <th>{{ 'COLLAB_WS_UI.LOG.SENT' | translate }}</th>
          <th>{{ 'COLLAB_WS_UI.LOG.PLATFORM' | translate }}</th>
          <th>{{ 'COLLAB_WS_UI.LOG.RECIPIENT' | translate }}</th>
          <th>{{ 'COLLAB_WS_UI.LOG.STATE' | translate }}</th>
          <th>{{ 'COLLAB_WS_UI.LOG.ACTIONED' | translate }}</th>
          <th>{{ 'COLLAB_WS_UI.LOG.COMMENT' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.id) {
          <tr data-testid="log-row">
            <td>{{ row.created_at | date: 'short' }}</td>
            <td><i [class]="iconOf(row.platform_type)" aria-hidden="true"></i> {{ 'COLLAB_WS_UI.PLATFORM.' + row.platform_type.toUpperCase() | translate }}</td>
            <td>{{ row.recipient_name || row.recipient_user_id }}</td>
            <td><nz-tag [nzColor]="colorOf(row.card_state)" data-testid="log-state-tag">{{ 'COLLAB_WS_UI.CARD_STATE.' + row.card_state.toUpperCase() | translate }}</nz-tag></td>
            <td>{{ row.actioned_at ? (row.actioned_at | date: 'short') : '—' }}</td>
            <td>{{ row.action_comment || '—' }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .filters nz-select {
      min-width: 200px;
    }
  `,
})
export class ApprovalDeliveryLogComponent implements OnInit {
  private readonly api = inject(CollaborationIntegrationService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  protected readonly platforms = CHAT_PLATFORMS;
  protected readonly states = APPROVAL_CARD_STATES;
  protected readonly pageSize = 25;

  protected readonly rows = signal<ApprovalCardDelivery[]>([]);
  protected readonly loading = signal(false);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly platform = signal<CollaborationPlatform | null>(null);
  protected readonly state = signal<ApprovalCardState | null>(null);

  ngOnInit(): void {
    this.reload();
  }

  protected iconOf(platform: CollaborationPlatform): string {
    return platformIcon(platform);
  }

  protected colorOf(state: ApprovalCardState): string {
    return cardStateColor(state);
  }

  protected setPlatform(platform: CollaborationPlatform | null): void {
    this.platform.set(platform);
    this.page.set(1);
    this.reload();
  }

  protected setState(state: ApprovalCardState | null): void {
    this.state.set(state);
    this.page.set(1);
    this.reload();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.reload();
  }

  reload(): void {
    const filter: ApprovalDeliveryFilter = { page: this.page(), per_page: this.pageSize };
    const platform = this.platform();
    const state = this.state();

    if (platform) {
      filter.platform_type = platform;
    }
    if (state) {
      filter.card_state = state;
    }

    this.loading.set(true);
    this.api.getDeliveries(filter).subscribe({
      next: (response) => {
        this.loading.set(false);
        this.rows.set(response.data);
        this.total.set(response.meta.total);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.message.error(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.COMMON.ERROR')));
      },
    });
  }
}
