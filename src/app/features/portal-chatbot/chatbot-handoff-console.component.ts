import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { interval } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ChatbotHandoff, ChatbotOperatorMessage, ChatbotToolCall, PermissionsService } from '@core';
import { TranslatePipe } from '@shared';
import { ChatCitationPillsComponent } from './chat-citation-pills.component';
import { ChatbotHandoffConsoleStore } from './chatbot-handoff-console.store';
import {
  CHAT_HANDOFF_PRIORITIES,
  CHAT_HANDOFF_STATUSES,
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_POLL_INTERVAL_MS,
  outcomeColor,
  PORTAL_CHATBOT_MODULE,
  priorityColor,
  sentimentColor,
  slaMinutesLeft,
} from './portal-chatbot.util';

/** Live handoff desk: the queue on the left, the dossier of the chosen conversation (AI summary, audit, transcript) on the right. */
@Component({
  selector: 'app-chatbot-handoff-console',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
    ChatCitationPillsComponent,
  ],
  providers: [ChatbotHandoffConsoleStore],
  styleUrl: './portal-chatbot.scss',
  template: `
    <section class="pcb-console" data-testid="pcb-console">
      <header class="pcb-console-header">
        <h1>{{ 'portalChatbot.console.title' | translate }}</h1>
        <div class="pcb-console-filters">
          <label for="pcb-filter-status">{{
            'portalChatbot.console.filter.status' | translate
          }}</label>
          <nz-select
            id="pcb-filter-status"
            data-testid="pcb-filter-status"
            [ngModel]="store.filters().status"
            (ngModelChange)="store.setFilters({ status: $event })"
            [nzAllowClear]="false"
            style="min-width: 160px"
          >
            <nz-option nzValue="" [nzLabel]="'portalChatbot.console.filter.all' | translate" />
            @for (status of statuses; track status) {
              <nz-option
                [nzValue]="status"
                [nzLabel]="'portalChatbot.handoffStatus.' + status | translate"
              />
            }
          </nz-select>
          <label for="pcb-filter-priority">{{
            'portalChatbot.console.filter.priority' | translate
          }}</label>
          <nz-select
            id="pcb-filter-priority"
            data-testid="pcb-filter-priority"
            [ngModel]="store.filters().priority"
            (ngModelChange)="store.setFilters({ priority: $event })"
            [nzAllowClear]="false"
            style="min-width: 160px"
          >
            <nz-option nzValue="" [nzLabel]="'portalChatbot.console.filter.all' | translate" />
            @for (priority of priorities; track priority) {
              <nz-option
                [nzValue]="priority"
                [nzLabel]="'portalChatbot.priority.' + priority | translate"
              />
            }
          </nz-select>
          <label for="pcb-filter-mine">{{ 'portalChatbot.console.filter.mine' | translate }}</label>
          <nz-switch
            id="pcb-filter-mine"
            data-testid="pcb-filter-mine"
            [ngModel]="store.filters().mine"
            (ngModelChange)="store.setFilters({ mine: $event })"
          />
        </div>
      </header>

      @if (store.error(); as error) {
        <nz-alert
          nzType="error"
          nzShowIcon
          nzCloseable
          [nzMessage]="error | translate"
          (nzOnClose)="store.dismissError()"
        />
      }

      <div class="pcb-console-split">
        <aside class="pcb-queue" [attr.aria-label]="'portalChatbot.console.queue' | translate">
          <nz-spin [nzSpinning]="store.loading()">
            @for (handoff of store.handoffs(); track handoff.id) {
              <button
                type="button"
                class="pcb-queue-item"
                [class.pcb-queue-item-active]="store.selectedId() === handoff.id"
                [attr.aria-current]="store.selectedId() === handoff.id"
                [attr.data-testid]="'pcb-queue-' + handoff.id"
                (click)="store.select(handoff.id)"
              >
                <span class="pcb-queue-top">
                  <nz-tag [nzColor]="priorityColor(handoff.priority)">
                    {{ 'portalChatbot.priority.' + handoff.priority | translate }}
                  </nz-tag>
                  <nz-tag>{{ 'portalChatbot.handoffStatus.' + handoff.status | translate }}</nz-tag>
                </span>
                <span class="pcb-queue-intent">
                  {{ 'portalChatbot.handoffTrigger.' + handoff.trigger_reason | translate }}
                </span>
                <span class="pcb-queue-meta">
                  <nz-tag [nzColor]="sentimentColor(handoff.sentiment_score)">
                    {{ 'portalChatbot.console.sentiment' | translate }}
                  </nz-tag>
                  @if (sla(handoff); as left) {
                    <span [class.pcb-sla-late]="left.late">{{ left.text }}</span>
                  }
                </span>
              </button>
            } @empty {
              <nz-empty [nzNotFoundContent]="'portalChatbot.console.emptyQueue' | translate" />
            }
          </nz-spin>
        </aside>

        <div class="pcb-dossier">
          <nz-spin [nzSpinning]="store.loadingDossier()">
            @if (store.dossier(); as dossier) {
              <div class="pcb-dossier-head" data-testid="pcb-dossier">
                <div>
                  <h2>
                    {{
                      dossier.party.name ?? ('portalChatbot.role.' + dossier.party.role | translate)
                    }}
                  </h2>
                  <p>
                    <nz-tag>{{ 'portalChatbot.role.' + dossier.party.role | translate }}</nz-tag>
                    <nz-tag>{{
                      'portalChatbot.channel.' + dossier.session.channel | translate
                    }}</nz-tag>
                    <nz-tag>{{
                      'portalChatbot.locale.' + dossier.session.locale | translate
                    }}</nz-tag>
                    @if (dossier.party.email) {
                      <span>{{ dossier.party.email }}</span>
                    }
                  </p>
                </div>
                @if (canWrite()) {
                  <div class="pcb-dossier-actions">
                    @if (dossier.handoff.status === 'queued') {
                      <button
                        nz-button
                        nzType="primary"
                        type="button"
                        data-testid="pcb-claim"
                        [disabled]="store.busy()"
                        (click)="claim()"
                      >
                        {{ 'portalChatbot.console.claim' | translate }}
                      </button>
                    }
                    @if (store.open()) {
                      <button
                        nz-button
                        type="button"
                        data-testid="pcb-resolve"
                        [disabled]="store.busy()"
                        (click)="openResolve()"
                      >
                        {{ 'portalChatbot.console.resolve' | translate }}
                      </button>
                    }
                  </div>
                }
              </div>

              <div class="pcb-summary" data-testid="pcb-summary">
                <h3>{{ 'portalChatbot.console.summary' | translate }}</h3>
                <dl>
                  <dt>{{ 'portalChatbot.console.intent' | translate }}</dt>
                  <dd>{{ dossier.handoff.summary.intent }}</dd>
                  <dt>{{ 'portalChatbot.console.trigger' | translate }}</dt>
                  <dd>
                    {{
                      'portalChatbot.handoffTrigger.' + dossier.handoff.summary.trigger | translate
                    }}
                  </dd>
                  <dt>{{ 'portalChatbot.console.turns' | translate }}</dt>
                  <dd>{{ dossier.handoff.summary.turns }}</dd>
                  @if (dossier.handoff.summary.verified_entities.length > 0) {
                    <dt>{{ 'portalChatbot.console.entities' | translate }}</dt>
                    <dd>
                      @for (entity of dossier.handoff.summary.verified_entities; track entity) {
                        <nz-tag>{{ entity }}</nz-tag>
                      }
                    </dd>
                  }
                  @if (dossier.handoff.summary.actions_taken.length > 0) {
                    <dt>{{ 'portalChatbot.console.actions' | translate }}</dt>
                    <dd>{{ dossier.handoff.summary.actions_taken.join(', ') }}</dd>
                  }
                  @if (dossier.handoff.resolution_note) {
                    <dt>{{ 'portalChatbot.console.resolutionNote' | translate }}</dt>
                    <dd>{{ dossier.handoff.resolution_note }}</dd>
                  }
                </dl>
              </div>

              <div class="pcb-audit" data-testid="pcb-audit">
                <h3>{{ 'portalChatbot.console.audit' | translate }}</h3>
                <nz-table
                  #audit
                  [nzData]="dossier.tool_calls"
                  [nzShowPagination]="false"
                  nzSize="small"
                >
                  <thead>
                    <tr>
                      <th>{{ 'portalChatbot.console.tool' | translate }}</th>
                      <th>{{ 'portalChatbot.console.outcome' | translate }}</th>
                      <th>{{ 'portalChatbot.console.strippedArguments' | translate }}</th>
                      <th>{{ 'portalChatbot.console.latency' | translate }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (call of audit.data; track call.id) {
                      <tr>
                        <td>{{ call.tool_name }}</td>
                        <td>
                          <nz-tag [nzColor]="outcomeColor(call.outcome)">
                            {{ 'portalChatbot.toolOutcome.' + call.outcome | translate }}
                          </nz-tag>
                        </td>
                        <td>{{ stripped(call) }}</td>
                        <td>{{ call.latency_ms }} ms</td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              </div>

              <div
                class="pcb-transcript"
                role="log"
                aria-live="polite"
                data-testid="pcb-transcript"
              >
                @for (message of dossier.messages; track message.id) {
                  <div [class]="'pcb-op-message pcb-op-' + message.sender_type">
                    <div class="pcb-op-meta">
                      <nz-tag>{{
                        'portalChatbot.sender.' + message.sender_type | translate
                      }}</nz-tag>
                      @if (message.sender_type === 'assistant') {
                        <nz-tag
                          [nzColor]="message.guardrail_status === 'verified' ? 'green' : 'orange'"
                        >
                          {{ 'portalChatbot.guardrail.' + message.guardrail_status | translate }}
                        </nz-tag>
                      }
                      <time>{{ message.created_at | date: 'short' }}</time>
                    </div>
                    <p>{{ message.content }}</p>
                    @if (hasCorrection(message)) {
                      <details class="pcb-raw">
                        <summary>{{ 'portalChatbot.console.rawAnswer' | translate }}</summary>
                        <p>{{ message.raw_content }}</p>
                      </details>
                    }
                    <app-chat-citation-pills [citations]="message.citations" />
                  </div>
                }
              </div>

              @if (canWrite() && store.open()) {
                <form class="pcb-reply" (submit)="reply($event)">
                  <label for="pcb-reply-input" class="pcb-sr-only">
                    {{ 'portalChatbot.console.replyLabel' | translate }}
                  </label>
                  <textarea
                    id="pcb-reply-input"
                    nz-input
                    rows="3"
                    name="reply"
                    data-testid="pcb-reply-input"
                    [maxlength]="maxLength"
                    [(ngModel)]="draft"
                    [placeholder]="'portalChatbot.console.replyPlaceholder' | translate"
                  ></textarea>
                  <button
                    nz-button
                    nzType="primary"
                    type="submit"
                    data-testid="pcb-reply-send"
                    [disabled]="store.busy() || draft().trim() === ''"
                  >
                    {{ 'portalChatbot.console.send' | translate }}
                  </button>
                </form>
              }
            } @else {
              <nz-empty [nzNotFoundContent]="'portalChatbot.console.select' | translate" />
            }
          </nz-spin>
        </div>
      </div>

      <nz-modal
        [nzVisible]="resolving()"
        [nzTitle]="'portalChatbot.console.resolve' | translate"
        [nzOkText]="'portalChatbot.console.resolve' | translate"
        [nzCancelText]="'portalChatbot.console.cancel' | translate"
        [nzOkLoading]="store.busy()"
        (nzOnOk)="resolve()"
        (nzOnCancel)="resolving.set(false)"
      >
        <ng-container *nzModalContent>
          <label for="pcb-resolve-note">{{
            'portalChatbot.console.resolutionNote' | translate
          }}</label>
          <textarea
            id="pcb-resolve-note"
            nz-input
            rows="3"
            name="note"
            data-testid="pcb-resolve-note"
            [(ngModel)]="note"
          ></textarea>
        </ng-container>
      </nz-modal>
    </section>
  `,
})
export class ChatbotHandoffConsoleComponent implements OnInit {
  protected readonly store = inject(ChatbotHandoffConsoleStore);
  private readonly permissions = inject(PermissionsService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = CHAT_HANDOFF_STATUSES;
  protected readonly priorities = CHAT_HANDOFF_PRIORITIES;
  protected readonly maxLength = CHAT_MAX_MESSAGE_LENGTH;
  protected readonly priorityColor = priorityColor;
  protected readonly sentimentColor = sentimentColor;
  protected readonly outcomeColor = outcomeColor;

  protected readonly draft = signal('');
  protected readonly note = signal('');
  protected readonly resolving = signal(false);
  protected readonly canWrite = computed(() => this.permissions.canWrite(PORTAL_CHATBOT_MODULE));

  ngOnInit(): void {
    void this.store.loadQueue();
    // The desk is live: new handoffs and the customer's messages show up without a reload.
    interval(CHAT_POLL_INTERVAL_MS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        void this.store.loadQueue();
        void this.store.refreshTranscript();
      });
  }

  protected sla(handoff: ChatbotHandoff): { text: string; late: boolean } | null {
    if (handoff.status === 'resolved') {
      return null;
    }
    const left = slaMinutesLeft(handoff.sla_due_at);

    return left === null ? null : { text: `${left} min`, late: left < 0 };
  }

  protected stripped(call: ChatbotToolCall): string {
    return call.stripped_arguments.length > 0 ? call.stripped_arguments.join(', ') : '—';
  }

  protected hasCorrection(message: ChatbotOperatorMessage): boolean {
    return (
      message.guardrail_status !== 'verified' &&
      message.raw_content !== '' &&
      message.raw_content !== message.content
    );
  }

  protected async claim(): Promise<void> {
    await this.store.claim();
  }

  protected openResolve(): void {
    this.note.set('');
    this.resolving.set(true);
  }

  protected async resolve(): Promise<void> {
    const outcome = await this.store.resolve(this.note().trim() || null);
    if (outcome.ok) {
      this.resolving.set(false);
    }
  }

  protected async reply(event: Event): Promise<void> {
    event.preventDefault();
    const outcome = await this.store.reply(this.draft());
    if (outcome.ok) {
      this.draft.set('');
    }
  }
}
