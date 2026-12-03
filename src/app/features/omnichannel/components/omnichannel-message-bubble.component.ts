import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { OmnichannelMessage } from '../models/omnichannel.models';
import { channelIcon, tickKind } from '../omnichannel.util';

/** One chat bubble: channel icon, text, interactive button badges, cascade fallback marker and the delivery ticks. */
@Component({
  selector: 'app-omnichannel-message-bubble',
  imports: [DatePipe, NzTagModule, NzTooltipModule, TranslatePipe],
  template: `
    @let msg = message();
    @if (msg.is_system) {
      <div class="system-note" data-testid="system-message">{{ msg.message_body }}</div>
    } @else {
      <div class="bubble" [class.outbound]="msg.direction === 'outbound'" [class.inbound]="msg.direction === 'inbound'" data-testid="bubble">
        <div class="meta">
          <i [class]="icon()" aria-hidden="true" data-testid="channel-icon"></i>
          <span class="who">{{ msg.sender_identifier }}</span>
          @if (msg.is_fallback_attempt) {
            <nz-tag nzColor="orange" data-testid="fallback-tag">
              <i class="fa-solid fa-share-nodes" aria-hidden="true"></i>
              {{ 'OMNICHANNEL.MESSAGE.FALLBACK' | translate }}
            </nz-tag>
          }
          @if (msg.has_attachment) {
            <i class="fa-solid fa-paperclip" [attr.aria-label]="'OMNICHANNEL.MESSAGE.ATTACHMENT' | translate" data-testid="attachment-icon"></i>
          }
        </div>
        <div class="body">{{ msg.message_body }}</div>
        @if (buttons().length > 0) {
          <div class="buttons">
            @for (button of buttons(); track button) {
              <nz-tag nzColor="blue" data-testid="button-badge">{{ button }}</nz-tag>
            }
          </div>
        }
        @if (msg.delivery_status === 'failed' && msg.failure_reason) {
          <div class="failure" data-testid="failure-reason">{{ msg.failure_reason }}</div>
        }
        <div class="foot">
          <time [attr.datetime]="msg.created_at">{{ msg.created_at | date: 'short' }}</time>
          @if (msg.direction === 'outbound') {
            <span class="ticks" [class]="'tick-' + tick()" nz-tooltip [nzTooltipTitle]="tooltip()" data-testid="ticks" [attr.data-tick]="tick()" tabindex="0" role="img" [attr.aria-label]="statusLabel()">
              @switch (tick()) {
                @case ('single') {
                  <i class="fa-solid fa-check" aria-hidden="true"></i>
                }
                @case ('double') {
                  <i class="fa-solid fa-check-double" aria-hidden="true"></i>
                }
                @case ('double-read') {
                  <i class="fa-solid fa-check-double" aria-hidden="true"></i>
                }
                @case ('failed') {
                  <i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
                }
                @case ('pending') {
                  <i class="fa-regular fa-clock" aria-hidden="true"></i>
                }
              }
            </span>
          }
        </div>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .bubble {
      max-width: 82%;
      margin: 6px 0;
      padding: 8px 12px;
      border-radius: 10px;
      background: var(--ant-color-bg-container, #fff);
      border: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    .bubble.outbound {
      margin-left: auto;
      background: var(--ant-color-success-bg, #dcf8c6);
    }
    .meta,
    .foot {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      opacity: 0.8;
    }
    .foot {
      justify-content: flex-end;
    }
    .body {
      white-space: pre-wrap;
      word-break: break-word;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 6px;
    }
    .failure {
      color: var(--ant-color-error, #ff4d4f);
      font-size: 12px;
    }
    .ticks {
      color: #8c8c8c;
    }
    .tick-double-read {
      color: #1677ff;
    }
    .tick-failed {
      color: #ff4d4f;
    }
    .system-note {
      text-align: center;
      font-size: 12px;
      margin: 8px 0;
      opacity: 0.7;
    }
  `,
})
export class OmnichannelMessageBubbleComponent {
  private readonly i18n = inject(TranslateService);

  readonly message = input.required<OmnichannelMessage>();

  protected readonly icon = computed(() => channelIcon(this.message().channel_type));
  protected readonly tick = computed(() => tickKind(this.message().delivery_status));

  /** Labels of the interactive buttons offered by the message, or the one the customer tapped. */
  protected readonly buttons = computed(() => {
    const payload = this.message().interactive_payload;
    if (payload === null) {
      return [] as string[];
    }
    const labels: string[] = [];
    const list = payload['buttons'];
    if (Array.isArray(list)) {
      for (const entry of list) {
        const item = entry as { label?: unknown; id?: unknown };
        const text = typeof item.label === 'string' ? item.label : typeof item.id === 'string' ? item.id : null;
        if (text !== null) {
          labels.push(text);
        }
      }
    }
    const tapped = payload['button_id'];
    if (typeof tapped === 'string') {
      labels.push(tapped);
    }
    return labels;
  });

  protected readonly statusLabel = computed(() =>
    this.i18n.translate(`OMNICHANNEL.STATUS.${this.message().delivery_status.toUpperCase()}`),
  );

  /** Exact timestamps of every state reached, shown on hover of the ticks. */
  protected readonly tooltip = computed(() => {
    const msg = this.message();
    const lines: string[] = [this.statusLabel()];
    const stamps: [string, string | null][] = [
      ['OMNICHANNEL.STATUS.QUEUED', msg.queued_at],
      ['OMNICHANNEL.STATUS.SENT', msg.sent_at],
      ['OMNICHANNEL.STATUS.DELIVERED', msg.delivered_at],
      ['OMNICHANNEL.STATUS.READ', msg.read_at],
      ['OMNICHANNEL.STATUS.REPLIED', msg.replied_at],
    ];
    for (const [key, value] of stamps) {
      if (value !== null) {
        lines.push(`${this.i18n.translate(key)}: ${new Date(value).toLocaleString()}`);
      }
    }
    return lines.join('\n');
  });
}
