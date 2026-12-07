import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PlatformApiService, PlatformNotification } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';

@Component({
  selector: 'app-notification-center-page',
  imports: [DatePipe, PageHeaderComponent, TranslatePipe, NzButtonModule, NzCardModule, NzTableModule, NzTagModule],
  template: `
    <app-page-header
      [title]="'PLATFORM.NOTIFICATION_CENTER' | translate"
      [subtitle]="'PLATFORM.NOTIFICATION_PREFERENCES_SUBTITLE' | translate"
    ></app-page-header>

    <nz-card>
      <div style="display: flex; gap: 8px; margin-bottom: 12px;">
        <button nz-button [nzType]="unreadOnly() ? 'default' : 'primary'" type="button" (click)="setFilter(false)">
          {{ 'PLATFORM.NOTIFICATIONS' | translate }}
        </button>
        <button nz-button [nzType]="unreadOnly() ? 'primary' : 'default'" type="button" (click)="setFilter(true)">
          Unread
        </button>
        <button nz-button type="button" (click)="markAllRead()">
          {{ 'PLATFORM.MARK_ALL_READ' | translate }}
        </button>
      </div>

      <nz-table [nzData]="notifications()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>Title</th>
            <th>Category</th>
            <th>Date</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (item of notifications(); track item.id) {
            <tr>
              <td>
                <button type="button" nz-button nzType="link" nzSize="small" (click)="open(item)">{{ item.data.title ?? item.data.message ?? item.type }}</button>
              </td>
              <td>
                <nz-tag>{{ item.data['category'] ?? 'system' }}</nz-tag>
              </td>
              <td>{{ item.created_at | date: 'short' }}</td>
              <td>
                <button nz-button nzSize="small" type="button" (click)="archive(item)">
                  {{ 'PLATFORM.ARCHIVE' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
  `,
})
export class NotificationCenterPageComponent implements OnInit {
  private readonly api = inject(PlatformApiService);
  private readonly router = inject(Router);

  readonly notifications = signal<PlatformNotification[]>([]);
  readonly unreadOnly = signal(false);

  ngOnInit(): void {
    this.load();
  }

  setFilter(unread: boolean): void {
    this.unreadOnly.set(unread);
    this.load();
  }

  load(): void {
    this.api.getNotifications(this.unreadOnly(), 25).subscribe({
      next: (res) => this.notifications.set(res.data ?? []),
    });
  }

  markAllRead(): void {
    this.api.markAllNotificationsRead().subscribe({
      next: () => this.load(),
    });
  }

  archive(item: PlatformNotification): void {
    this.api.archiveNotification(item.id).subscribe({
      next: () => this.load(),
    });
  }

  open(item: PlatformNotification): void {
    if (!item.read_at) {
      this.api.markNotificationRead(item.id).subscribe();
    }
    if (item.data.url) {
      this.router.navigateByUrl(item.data.url);
    }
  }
}
