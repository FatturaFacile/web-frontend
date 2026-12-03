import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzLayoutModule } from 'ng-zorro-antd/layout';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AuthStore, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OmnichannelMessageBubbleComponent } from '../components/omnichannel-message-bubble.component';
import { OmnichannelApiService } from '../data-access/omnichannel-api.service';
import { OmnichannelRealtimeService } from '../data-access/omnichannel-realtime.service';
import {
  OMNICHANNEL_CHANNEL_TYPES,
  OmnichannelAssignee,
  OmnichannelChannelType,
  OmnichannelCompliance,
  OmnichannelMessage,
  OmnichannelThread,
  OmnichannelThreadFilter,
} from '../models/omnichannel.models';
import { apiErrorText, applyDeliveryUpdate, channelIcon, entityRoute } from '../omnichannel.util';

export type InboxQuickFilter = 'all' | 'unassigned' | 'mine' | 'open' | 'resolved';

export const INBOX_QUICK_FILTERS: readonly InboxQuickFilter[] = ['all', 'unassigned', 'mine', 'open', 'resolved'];

/** Builds the API filter of the inbox tabs, the channel selector and the search box. */
export function buildThreadFilter(quick: InboxQuickFilter, channel: OmnichannelChannelType | null, search: string): OmnichannelThreadFilter {
  const filter: OmnichannelThreadFilter = { per_page: 50 };
  if (quick === 'unassigned' || quick === 'mine') {
    filter.assigned = quick;
  } else if (quick === 'open' || quick === 'resolved') {
    filter.status = quick;
  }
  if (channel !== null) {
    filter.channel_type = channel;
  }
  if (search.trim() !== '') {
    filter.search = search.trim();
  }
  return filter;
}

/** Multi operator unified inbox: thread list, live conversation, operator assignment and the compliance panel of the customer. */
@Component({
  selector: 'app-omnichannel-inbox',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    OmnichannelMessageBubbleComponent,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzLayoutModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
  ],
  template: `
    <app-page-header [title]="'OMNICHANNEL.INBOX.TITLE' | translate" [subtitle]="'OMNICHANNEL.INBOX.SUBTITLE' | translate">
      <nz-tag [nzColor]="realtime.connected() ? 'green' : 'default'" data-testid="live-indicator">
        {{ (realtime.connected() ? 'OMNICHANNEL.INBOX.LIVE_ON' : 'OMNICHANNEL.INBOX.LIVE_OFF') | translate }}
      </nz-tag>
    </app-page-header>

    <nz-layout class="inbox">
      <nz-sider nzTheme="light" [nzWidth]="340" class="threads">
        <div class="tabs" role="tablist">
          @for (key of quickFilters; track key) {
            <button nz-button nzSize="small" type="button" role="tab" [attr.aria-selected]="quick() === key" [nzType]="quick() === key ? 'primary' : 'default'" (click)="setQuick(key)" [attr.data-testid]="'filter-' + key">
              {{ 'OMNICHANNEL.INBOX.FILTER_' + key.toUpperCase() | translate }}
            </button>
          }
        </div>
        <div class="filters">
          <nz-select class="full" nzAllowClear [ngModel]="channel()" (ngModelChange)="setChannel($event)" [nzPlaceHolder]="'OMNICHANNEL.INBOX.ALL_CHANNELS' | translate" data-testid="channel-filter">
            @for (type of channelTypes; track type) {
              <nz-option [nzValue]="type" [nzLabel]="('OMNICHANNEL.CHANNEL.' + type.toUpperCase()) | translate"></nz-option>
            }
          </nz-select>
          <input nz-input type="search" [ngModel]="search()" (ngModelChange)="setSearch($event)" [placeholder]="'OMNICHANNEL.INBOX.SEARCH' | translate" [attr.aria-label]="'OMNICHANNEL.INBOX.SEARCH' | translate" data-testid="search" />
        </div>
        <nz-spin [nzSpinning]="loading()">
          <ul class="thread-list">
            @for (thread of threads(); track thread.id) {
              <li>
                <button type="button" class="thread" [class.active]="thread.id === selectedId()" (click)="select(thread)" data-testid="thread-item">
                  <i [class]="iconOf(thread)" aria-hidden="true"></i>
                  <span class="thread-main">
                    <strong>{{ thread.contact_name ?? thread.recipient_phone_e164 }}</strong>
                    <small>{{ thread.last_message_preview }}</small>
                  </span>
                  <span class="thread-side">
                    <small>{{ thread.last_message_at | date: 'shortTime' }}</small>
                    @if (thread.unread_count > 0) {
                      <nz-badge [nzCount]="thread.unread_count" data-testid="unread-badge"></nz-badge>
                    }
                  </span>
                </button>
              </li>
            } @empty {
              <nz-empty [nzNotFoundContent]="'OMNICHANNEL.INBOX.EMPTY' | translate"></nz-empty>
            }
          </ul>
        </nz-spin>
      </nz-sider>

      <nz-content class="conversation">
        @if (selected(); as thread) {
          <header class="conv-header">
            <div>
              <h3>{{ thread.contact_name ?? thread.recipient_phone_e164 }}</h3>
              <small>{{ thread.recipient_phone_e164 }}</small>
              @if (entityLink(); as link) {
                <a class="entity-link" [routerLink]="link" [queryParams]="{ id: thread.linked_entity_id }" data-testid="entity-link">
                  <nz-tag nzColor="geekblue">
                    {{ 'OMNICHANNEL.ENTITY.' + (thread.linked_entity_type ?? '').toUpperCase() | translate }}
                    {{ thread.linked_entity_label }}
                  </nz-tag>
                </a>
              }
            </div>
            <div class="conv-actions">
              <nz-select class="assignee" nzAllowClear [ngModel]="thread.assigned_user_id" (ngModelChange)="assign($event)" [nzPlaceHolder]="'OMNICHANNEL.INBOX.ASSIGN' | translate" data-testid="assignee-select">
                @for (user of assignees(); track user.id) {
                  <nz-option [nzValue]="user.id" [nzLabel]="user.name"></nz-option>
                }
              </nz-select>
              @if (thread.status !== 'resolved') {
                <button nz-button type="button" (click)="setStatus('resolved')" data-testid="resolve">{{ 'OMNICHANNEL.INBOX.RESOLVE' | translate }}</button>
              } @else {
                <button nz-button type="button" (click)="setStatus('open')" data-testid="reopen">{{ 'OMNICHANNEL.INBOX.REOPEN' | translate }}</button>
              }
            </div>
          </header>
          <section class="stream" data-testid="stream" [attr.aria-label]="'OMNICHANNEL.DRAWER.THREAD' | translate">
            @for (msg of messages(); track msg.id) {
              <app-omnichannel-message-bubble [message]="msg" />
            }
          </section>
          <footer class="composer">
            <textarea nz-input rows="2" [ngModel]="reply()" (ngModelChange)="reply.set($event)" [placeholder]="'OMNICHANNEL.DRAWER.REPLY_PLACEHOLDER' | translate" [attr.aria-label]="'OMNICHANNEL.DRAWER.REPLY' | translate" data-testid="reply-input"></textarea>
            <button nz-button nzType="primary" type="button" [nzLoading]="sending()" [disabled]="reply().trim() === ''" (click)="send()" data-testid="reply-send">
              {{ 'OMNICHANNEL.DRAWER.SEND_REPLY' | translate }}
            </button>
          </footer>
        } @else {
          <nz-empty class="pick" [nzNotFoundContent]="'OMNICHANNEL.INBOX.PICK_THREAD' | translate"></nz-empty>
        }
      </nz-content>

      <nz-sider nzTheme="light" [nzWidth]="300" class="compliance" data-testid="compliance-panel">
        <h4>{{ 'OMNICHANNEL.COMPLIANCE.TITLE' | translate }}</h4>
        @if (compliance(); as c) {
          <p>
            <nz-tag [nzColor]="c.jurisdiction === 'INTL' ? 'default' : 'blue'">{{ 'OMNICHANNEL.COMPLIANCE.JURISDICTION_' + c.jurisdiction | translate }}</nz-tag>
          </p>
          <p>
            {{ 'OMNICHANNEL.COMPLIANCE.UTILITY' | translate }}:
            <nz-tag [nzColor]="c.utility_allowed ? 'green' : 'red'" data-testid="utility-status">{{ (c.utility_allowed ? 'OMNICHANNEL.COMPLIANCE.ALLOWED' : 'OMNICHANNEL.COMPLIANCE.BLOCKED') | translate }}</nz-tag>
          </p>
          <p>
            {{ 'OMNICHANNEL.COMPLIANCE.MARKETING' | translate }}:
            <nz-tag [nzColor]="c.marketing_allowed ? 'green' : 'red'" data-testid="marketing-status">{{ (c.marketing_allowed ? 'OMNICHANNEL.COMPLIANCE.ALLOWED' : 'OMNICHANNEL.COMPLIANCE.BLOCKED') | translate }}</nz-tag>
          </p>
          @if (c.jurisdiction === 'IT') {
            <p>
              {{ 'OMNICHANNEL.COMPLIANCE.ALIAS' | translate }}:
              <nz-tag [nzColor]="c.alias_status === 'registered' ? 'green' : 'orange'" data-testid="alias-status">{{ 'OMNICHANNEL.COMPLIANCE.ALIAS_' + c.alias_status.toUpperCase() | translate }}</nz-tag>
            </p>
          }
          @if (c.opted_out) {
            <nz-alert nzType="error" nzShowIcon [nzMessage]="'OMNICHANNEL.COMPLIANCE.OPTED_OUT' | translate" data-testid="opted-out"></nz-alert>
          }
          @for (warning of c.warnings; track warning) {
            <nz-alert class="warning" nzType="warning" nzShowIcon [nzMessage]="warning.toUpperCase() | translate"></nz-alert>
          }
          <h5>{{ 'OMNICHANNEL.COMPLIANCE.CONSENTS' | translate }}</h5>
          @for (consent of c.consents; track consent.id) {
            <div class="consent">
              <i [class]="channelIconOf(consent.channel_type)" aria-hidden="true"></i>
              <nz-tag [nzColor]="consent.utility_opt_in ? 'green' : 'default'">{{ 'OMNICHANNEL.COMPLIANCE.UTILITY' | translate }}</nz-tag>
              <nz-tag [nzColor]="consent.marketing_opt_in ? 'green' : 'default'">{{ 'OMNICHANNEL.COMPLIANCE.MARKETING' | translate }}</nz-tag>
              <small>{{ consent.consent_source }}</small>
            </div>
          }
        }
      </nz-sider>
    </nz-layout>
  `,
  styles: `
    .inbox {
      height: calc(100vh - 220px);
      min-height: 480px;
      background: var(--ant-color-bg-container, #fff);
      border: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    .full {
      width: 100%;
    }
    .tabs,
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding: 8px;
    }
    .thread-list {
      list-style: none;
      margin: 0;
      padding: 0;
      overflow-y: auto;
    }
    .thread {
      display: flex;
      gap: 8px;
      width: 100%;
      padding: 10px;
      text-align: left;
      background: transparent;
      border: 0;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
      cursor: pointer;
    }
    .thread.active {
      background: var(--ant-color-primary-bg, #e6f4ff);
    }
    .thread-main {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .thread-main small {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      opacity: 0.7;
    }
    .thread-side {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
    }
    .conversation {
      display: flex;
      flex-direction: column;
      padding: 12px;
    }
    .conv-header {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    .conv-header h3 {
      margin: 0;
    }
    .conv-actions {
      display: flex;
      gap: 8px;
      align-items: flex-start;
    }
    .assignee {
      min-width: 180px;
    }
    .stream {
      flex: 1;
      overflow-y: auto;
      padding: 8px 0;
    }
    .composer {
      display: flex;
      gap: 8px;
      align-items: flex-end;
    }
    .pick {
      margin: auto;
    }
    .compliance {
      padding: 12px;
      overflow-y: auto;
    }
    .warning {
      margin-bottom: 6px;
    }
    .consent {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
      margin-bottom: 6px;
    }
  `,
})
export class OmnichannelInboxComponent implements OnInit {
  private readonly api = inject(OmnichannelApiService);
  protected readonly realtime = inject(OmnichannelRealtimeService);
  private readonly auth = inject(AuthStore);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly quickFilters = INBOX_QUICK_FILTERS;
  protected readonly channelTypes = OMNICHANNEL_CHANNEL_TYPES;

  protected readonly quick = signal<InboxQuickFilter>('all');
  protected readonly channel = signal<OmnichannelChannelType | null>(null);
  protected readonly search = signal('');
  protected readonly threads = signal<OmnichannelThread[]>([]);
  protected readonly loading = signal(false);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly messages = signal<OmnichannelMessage[]>([]);
  protected readonly assignees = signal<OmnichannelAssignee[]>([]);
  protected readonly compliance = signal<OmnichannelCompliance | null>(null);
  protected readonly reply = signal('');
  protected readonly sending = signal(false);

  protected readonly selected = computed(() => this.threads().find((thread) => thread.id === this.selectedId()) ?? null);
  protected readonly entityLink = computed(() => {
    const thread = this.selected();
    return thread === null ? null : entityRoute(thread.linked_entity_type, thread.linked_entity_id);
  });

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const event = this.realtime.lastMessage();
      if (event !== null) {
        untracked(() => this.onIncoming(event.thread_id, event.message));
      }
    });
    effect(() => {
      const update = this.realtime.lastDeliveryUpdate();
      if (update !== null) {
        untracked(() => {
          this.messages.update((list) =>
            list.map((item) => (item.id === update.message_id ? applyDeliveryUpdate(item, update) : item)),
          );
          this.threads.update((list) =>
            list.map((thread) =>
              thread.id === update.thread_id ? { ...thread, last_message_status: update.delivery_status } : thread,
            ),
          );
        });
      }
    });
  }

  ngOnInit(): void {
    this.loadThreads();
    this.api.getAssignees().subscribe({ next: (response) => this.assignees.set(response.data), error: () => undefined });
    void this.realtime.start(this.auth.activeTenantId());
  }

  protected iconOf(thread: OmnichannelThread): string {
    return thread.preferred_channel === null ? 'fa-solid fa-comments' : channelIcon(thread.preferred_channel);
  }

  protected channelIconOf(type: OmnichannelChannelType): string {
    return channelIcon(type);
  }

  protected setQuick(value: InboxQuickFilter): void {
    this.quick.set(value);
    this.loadThreads();
  }

  protected setChannel(value: OmnichannelChannelType | null): void {
    this.channel.set(value);
    this.loadThreads();
  }

  protected setSearch(value: string): void {
    this.search.set(value);
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => this.loadThreads(), 300);
  }

  protected select(thread: OmnichannelThread): void {
    this.selectedId.set(thread.id);
    this.compliance.set(null);
    this.api.getThreadMessages(thread.id).subscribe({
      next: (response) => this.messages.set(response.data),
      error: (error: unknown) => this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.INBOX.LOAD_ERROR'))),
    });
    this.api.getThreadCompliance(thread.id).subscribe({
      next: (response) => this.compliance.set(response.data),
      error: () => this.compliance.set(null),
    });
    if (thread.unread_count > 0) {
      this.api.markThreadRead(thread.id).subscribe({
        next: (response) => this.patchThread(response.data),
        error: () => undefined,
      });
    }
  }

  protected assign(userId: string | null): void {
    const id = this.selectedId();
    if (id === null) {
      return;
    }
    this.api.assignThread(id, userId ?? null).subscribe({
      next: (response) => {
        this.patchThread(response.data);
        this.toast.success(this.i18n.instant('OMNICHANNEL.INBOX.ASSIGNED'));
      },
      error: (error: unknown) => this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.INBOX.ACTION_ERROR'))),
    });
  }

  protected setStatus(status: 'open' | 'resolved'): void {
    const id = this.selectedId();
    if (id === null) {
      return;
    }
    this.api.changeThreadStatus(id, status).subscribe({
      next: (response) => this.patchThread(response.data),
      error: (error: unknown) => this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.INBOX.ACTION_ERROR'))),
    });
  }

  protected send(): void {
    const id = this.selectedId();
    const body = this.reply().trim();
    if (id === null || body === '') {
      return;
    }
    this.sending.set(true);
    this.api.replyToThread(id, body).subscribe({
      next: (response) => {
        this.sending.set(false);
        this.reply.set('');
        this.appendMessage(response.data);
      },
      error: (error: unknown) => {
        this.sending.set(false);
        this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.DRAWER.SEND_ERROR')));
      },
    });
  }

  private loadThreads(): void {
    this.loading.set(true);
    this.api.getThreads(buildThreadFilter(this.quick(), this.channel(), this.search())).subscribe({
      next: (response) => {
        this.threads.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.toast.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.INBOX.LOAD_ERROR')));
      },
    });
  }

  private patchThread(next: OmnichannelThread): void {
    this.threads.update((list) => list.map((thread) => (thread.id === next.id ? next : thread)));
  }

  private appendMessage(message: OmnichannelMessage): void {
    this.messages.update((list) => (list.some((item) => item.id === message.id) ? list : [...list, message]));
  }

  private onIncoming(threadId: string, message: OmnichannelMessage): void {
    if (threadId === this.selectedId()) {
      this.appendMessage(message);
    }
    if (this.threads().some((thread) => thread.id === threadId)) {
      this.threads.update((list) =>
        list.map((thread) =>
          thread.id === threadId
            ? {
                ...thread,
                last_message_preview: message.message_body,
                last_message_at: message.created_at,
                unread_count:
                  message.direction === 'inbound' && threadId !== this.selectedId() ? thread.unread_count + 1 : thread.unread_count,
              }
            : thread,
        ),
      );
    } else {
      this.loadThreads();
    }
  }
}
