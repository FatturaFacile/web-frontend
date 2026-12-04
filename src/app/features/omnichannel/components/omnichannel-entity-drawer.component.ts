import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { OmnichannelApiService } from '../data-access/omnichannel-api.service';
import { OmnichannelRealtimeService } from '../data-access/omnichannel-realtime.service';
import {
  OmnichannelEntityContext,
  OmnichannelEntityType,
  OmnichannelMessage,
  OmnichannelTemplate,
} from '../models/omnichannel.models';
import { apiErrorText, applyDeliveryUpdate, placeholderIndexes, renderBody } from '../omnichannel.util';
import { OmnichannelMessageBubbleComponent } from './omnichannel-message-bubble.component';

/**
 * Slide over chat of one ERP record (invoice, quote, appointment, sales order, support ticket or contact): the
 * conversation with the customer, a template sender with live variable preview, switches for the PDF (for example the
 * QR-bill invoice) and the payment link, and a reply composer for the open conversation window.
 */
@Component({
  selector: 'app-omnichannel-entity-drawer',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDividerModule,
    NzDrawerModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTagModule,
    TranslatePipe,
    OmnichannelMessageBubbleComponent,
  ],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzTitle]="'OMNICHANNEL.DRAWER.TITLE' | translate"
      [nzWidth]="520"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <nz-spin [nzSpinning]="loading()">
          @if (loadError()) {
            <nz-alert nzType="error" nzShowIcon [nzMessage]="'OMNICHANNEL.DRAWER.LOAD_ERROR' | translate" data-testid="load-error"></nz-alert>
          }
          @if (context(); as ctx) {
            <div class="recipient">
              <strong>{{ ctx.contact_name ?? ('OMNICHANNEL.DRAWER.UNKNOWN_CONTACT' | translate) }}</strong>
              <input nz-input type="tel" [ngModel]="phone()" (ngModelChange)="phone.set($event)" [attr.aria-label]="'OMNICHANNEL.DRAWER.RECIPIENT_PHONE' | translate" [placeholder]="'OMNICHANNEL.DRAWER.RECIPIENT_PHONE' | translate" data-testid="recipient-phone" />
            </div>

            <section class="thread" data-testid="thread" [attr.aria-label]="'OMNICHANNEL.DRAWER.THREAD' | translate">
              @for (msg of messages(); track msg.id) {
                <app-omnichannel-message-bubble [message]="msg" />
              } @empty {
                <p class="empty">{{ 'OMNICHANNEL.DRAWER.NO_MESSAGES' | translate }}</p>
              }
            </section>

            <nz-divider [nzText]="'OMNICHANNEL.DRAWER.SEND_TEMPLATE' | translate"></nz-divider>

            @if (ctx.templates.length === 0) {
              <nz-alert nzType="warning" nzShowIcon [nzMessage]="'OMNICHANNEL.DRAWER.NO_TEMPLATES' | translate" data-testid="no-templates"></nz-alert>
            } @else {
              <nz-select class="full" [ngModel]="templateId()" (ngModelChange)="selectTemplate($event)" [nzPlaceHolder]="'OMNICHANNEL.DRAWER.TEMPLATE' | translate" data-testid="template-select">
                @for (tpl of ctx.templates; track tpl.id) {
                  <nz-option [nzValue]="tpl.id" [nzLabel]="tpl.template_code + ' · ' + tpl.locale_code"></nz-option>
                }
              </nz-select>

              @if (selectedTemplate(); as tpl) {
                <div class="variables">
                  @for (index of indexes(); track index) {
                    <label class="variable">
                      <span>{{ variableLabel(index) }}</span>
                      <input nz-input [ngModel]="variables()[index]" (ngModelChange)="setVariable(index, $event)" [attr.data-testid]="'variable-' + index" />
                    </label>
                  }
                </div>
                <div class="preview" data-testid="preview">
                  <div class="preview-title">{{ 'OMNICHANNEL.DRAWER.PREVIEW' | translate }}</div>
                  <div class="preview-body">{{ preview() }}</div>
                  @for (button of tpl.interactive_buttons; track button.id) {
                    <nz-tag nzColor="blue">{{ button.label }}</nz-tag>
                  }
                </div>

                <div class="switches">
                  <label>
                    <nz-switch [ngModel]="attachPdf()" (ngModelChange)="attachPdf.set($event)" [nzDisabled]="!ctx.document_available" data-testid="attach-pdf"></nz-switch>
                    {{ 'OMNICHANNEL.DRAWER.ATTACH_PDF' | translate }}
                  </label>
                  <label>
                    <nz-switch [ngModel]="includePayment()" (ngModelChange)="includePayment.set($event)" [nzDisabled]="!ctx.payment_link_available" data-testid="include-payment"></nz-switch>
                    {{ 'OMNICHANNEL.DRAWER.INCLUDE_PAYMENT_LINK' | translate }}
                  </label>
                </div>

                <button nz-button nzType="primary" type="button" [nzLoading]="sending()" [disabled]="!canSend()" (click)="send()" data-testid="send-template">
                  <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
                  {{ 'OMNICHANNEL.DRAWER.SEND_TEMPLATE_ACTION' | translate }}
                </button>
              }
            }

            @if (ctx.thread) {
              <nz-divider [nzText]="'OMNICHANNEL.DRAWER.REPLY' | translate"></nz-divider>
              <div class="reply">
                <textarea nz-input rows="3" [ngModel]="replyBody()" (ngModelChange)="replyBody.set($event)" [placeholder]="'OMNICHANNEL.DRAWER.REPLY_PLACEHOLDER' | translate" [attr.aria-label]="'OMNICHANNEL.DRAWER.REPLY' | translate" data-testid="reply-input"></textarea>
                <button nz-button type="button" [nzLoading]="replying()" [disabled]="replyBody().trim() === ''" (click)="reply()" data-testid="reply-send">
                  {{ 'OMNICHANNEL.DRAWER.SEND_REPLY' | translate }}
                </button>
              </div>
            }
          }
        </nz-spin>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .full {
      width: 100%;
    }
    .recipient {
      display: flex;
      flex-direction: column;
      gap: 6px;
      margin-bottom: 12px;
    }
    .thread {
      max-height: 320px;
      overflow-y: auto;
      padding: 8px;
      background: var(--ant-color-fill-quaternary, #fafafa);
      border-radius: 8px;
    }
    .empty {
      text-align: center;
      opacity: 0.6;
    }
    .variables {
      display: grid;
      gap: 8px;
      margin: 12px 0;
    }
    .variable {
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 12px;
    }
    .preview {
      padding: 10px;
      border-radius: 8px;
      border: 1px dashed var(--ant-color-border, #d9d9d9);
      margin-bottom: 12px;
    }
    .preview-title {
      font-size: 12px;
      opacity: 0.7;
    }
    .preview-body {
      white-space: pre-wrap;
      margin-bottom: 6px;
    }
    .switches {
      display: flex;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
    .reply {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  `,
})
export class OmnichannelEntityDrawerComponent {
  private readonly api = inject(OmnichannelApiService);
  private readonly realtime = inject(OmnichannelRealtimeService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  readonly entityType = input.required<OmnichannelEntityType>();
  readonly entityId = input.required<string>();
  readonly open = input<boolean>(false);
  readonly closed = output<void>();
  /** Emitted with the queued message after a template was sent. */
  readonly dispatched = output<OmnichannelMessage>();

  protected readonly loading = signal(false);
  protected readonly loadError = signal(false);
  protected readonly context = signal<OmnichannelEntityContext | null>(null);
  protected readonly messages = signal<OmnichannelMessage[]>([]);
  protected readonly templateId = signal<string | null>(null);
  protected readonly variables = signal<Record<string, string>>({});
  protected readonly phone = signal('');
  protected readonly attachPdf = signal(false);
  protected readonly includePayment = signal(false);
  protected readonly sending = signal(false);
  protected readonly replyBody = signal('');
  protected readonly replying = signal(false);

  protected readonly selectedTemplate = computed<OmnichannelTemplate | null>(
    () => this.context()?.templates.find((tpl) => tpl.id === this.templateId()) ?? null,
  );
  protected readonly indexes = computed(() => placeholderIndexes(this.selectedTemplate()?.body_text ?? ''));
  protected readonly preview = computed(() => renderBody(this.selectedTemplate()?.body_text ?? '', this.variables()));
  protected readonly canSend = computed(
    () => this.selectedTemplate() !== null && this.phone().trim() !== '' && !this.sending(),
  );

  constructor() {
    effect(() => {
      if (this.open() && this.entityId()) {
        untracked(() => this.load());
      }
    });
    effect(() => {
      const event = this.realtime.lastMessage();
      const threadId = untracked(() => this.context()?.thread?.id);
      if (event !== null && threadId !== undefined && event.thread_id === threadId) {
        untracked(() => this.upsert(event.message));
      }
    });
    effect(() => {
      const update = this.realtime.lastDeliveryUpdate();
      if (update !== null) {
        untracked(() =>
          this.messages.update((list) =>
            list.map((item) => (item.id === update.message_id ? applyDeliveryUpdate(item, update) : item)),
          ),
        );
      }
    });
  }

  protected variableLabel(index: number): string {
    const schema = this.selectedTemplate()?.body_placeholders_schema.find((entry) => entry.index === index);
    return schema?.label ?? `{{${index}}}`;
  }

  protected selectTemplate(id: string | null): void {
    this.templateId.set(id);
    const tpl = this.context()?.templates.find((entry) => entry.id === id);
    this.attachPdf.set(tpl?.header_media_type === 'document_pdf' && (this.context()?.document_available ?? false));
  }

  protected setVariable(index: number, value: string): void {
    this.variables.update((current) => ({ ...current, [String(index)]: value }));
  }

  protected send(): void {
    const tpl = this.selectedTemplate();
    if (tpl === null || !this.canSend()) {
      return;
    }
    this.sending.set(true);
    this.api
      .dispatchMessage({
        template_id: tpl.id,
        entity_type: this.entityType(),
        entity_id: this.entityId(),
        recipient_phone: this.phone().trim(),
        account_id: tpl.account_id,
        variables: this.variables(),
        attach_pdf: this.attachPdf(),
        include_payment_link: this.includePayment(),
      })
      .subscribe({
        next: (response) => {
          this.sending.set(false);
          this.upsert(response.data);
          this.dispatched.emit(response.data);
          this.message.success(this.i18n.instant('OMNICHANNEL.DRAWER.SENT'));
        },
        error: (error: unknown) => {
          this.sending.set(false);
          this.message.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.DRAWER.SEND_ERROR')));
        },
      });
  }

  protected reply(): void {
    const thread = this.context()?.thread;
    const body = this.replyBody().trim();
    if (!thread || body === '') {
      return;
    }
    this.replying.set(true);
    this.api.replyToThread(thread.id, body).subscribe({
      next: (response) => {
        this.replying.set(false);
        this.replyBody.set('');
        this.upsert(response.data);
      },
      error: (error: unknown) => {
        this.replying.set(false);
        this.message.error(apiErrorText(error, this.i18n.instant('OMNICHANNEL.DRAWER.SEND_ERROR')));
      },
    });
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.api.getEntityContext(this.entityType(), this.entityId()).subscribe({
      next: (response) => {
        const ctx = response.data;
        this.context.set(ctx);
        this.messages.set(ctx.messages);
        this.phone.set(ctx.recipient_phone ?? '');
        this.variables.set({ ...ctx.variables });
        this.includePayment.set(false);
        this.selectTemplate(ctx.templates[0]?.id ?? null);
        this.loading.set(false);
        if (ctx.thread && ctx.thread.unread_count > 0) {
          this.api.markThreadRead(ctx.thread.id).subscribe({ error: () => undefined });
        }
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }

  private upsert(next: OmnichannelMessage): void {
    this.messages.update((list) =>
      list.some((item) => item.id === next.id) ? list.map((item) => (item.id === next.id ? next : item)) : [...list, next],
    );
  }
}
