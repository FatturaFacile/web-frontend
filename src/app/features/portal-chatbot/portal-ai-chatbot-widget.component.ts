import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { interval } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzRateModule } from 'ng-zorro-antd/rate';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { ChatEntrance, ChatLocale, ChatMessage, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ChatInvoicePayment, ChatRichCardComponent } from './chat-rich-card.component';
import { PortalChatbotWidgetStore } from './portal-chatbot-widget.store';
import {
  CHAT_LOCALES,
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_POLL_INTERVAL_MS,
  languageOf,
  openExternal,
  safeColor,
} from './portal-chatbot.util';

/**
 * Portal AI chat widget (Mod 307): a floating launcher that opens a drawer (or a docked panel) with the 24/7 multilingual assistant of the customer
 * portal, the supplier portal or the public site. Answers carry interactive cards and a shield that tells the figures were verified against the
 * company data; the person can ask for a human operator at any time and sees when one takes over. Every text comes from the translation dictionary.
 */
@Component({
  selector: 'app-portal-ai-chatbot-widget',
  imports: [
    FormsModule,
    NgTemplateOutlet,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzRateModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    NzTooltipModule,
    TranslatePipe,
    ChatRichCardComponent,
  ],
  providers: [PortalChatbotWidgetStore],
  styleUrl: './portal-chatbot.scss',
  host: {
    '[class.pcb-docked]': 'docked()',
    '[class.pcb-left]': "position() === 'bottom-left'",
    '[style.--pcb-primary]': 'primaryColor()',
  },
  template: `
    <ng-template #panel>
      <section
        class="pcb-panel"
        [attr.aria-label]="'portalChatbot.widget.title' | translate"
        data-testid="pcb-panel"
      >
        <header class="pcb-panel-head">
          <div class="pcb-panel-title">
            <i class="fa-solid fa-robot" aria-hidden="true"></i>
            <strong>{{ personaName() ?? ('portalChatbot.widget.title' | translate) }}</strong>
            <nz-tag nzColor="processing">{{ 'portalChatbot.widget.badge247' | translate }}</nz-tag>
          </div>
          <div class="pcb-panel-tools">
            <label class="pcb-sr-only" for="pcb-locale">{{
              'portalChatbot.widget.language' | translate
            }}</label>
            <nz-select
              nzId="pcb-locale"
              nzSize="small"
              class="pcb-locale"
              data-testid="pcb-locale"
              [ngModel]="store.locale()"
              (ngModelChange)="changeLocale($event)"
            >
              @for (locale of store.locales(); track locale) {
                <nz-option
                  [nzValue]="locale"
                  [nzLabel]="'portalChatbot.locale.' + locale | translate"
                />
              }
            </nz-select>
          </div>
        </header>

        @if (store.error(); as error) {
          <nz-alert
            class="pcb-banner"
            nzType="error"
            nzShowIcon
            nzCloseable
            [nzMessage]="error | translate"
            (nzOnClose)="store.dismissError()"
            data-testid="pcb-error"
          />
        }

        @if (store.handedOff()) {
          <nz-alert
            class="pcb-banner"
            nzShowIcon
            [nzType]="store.operatorJoined() ? 'success' : 'info'"
            [nzMessage]="
              (store.operatorJoined()
                ? 'portalChatbot.handoff.joined'
                : 'portalChatbot.handoff.waiting'
              ) | translate
            "
            [nzDescription]="'portalChatbot.handoff.summaryPassed' | translate"
            data-testid="pcb-handoff-banner"
          />
        }

        <div
          #log
          class="pcb-log"
          role="log"
          aria-live="polite"
          [attr.aria-busy]="store.sending()"
          data-testid="pcb-log"
        >
          @if (store.starting()) {
            <nz-spin />
          }
          @for (message of store.messages(); track message.id) {
            <article
              class="pcb-bubble"
              [class.pcb-user]="message.sender_type === 'user'"
              [class.pcb-system]="message.sender_type === 'system'"
              [class.pcb-human]="message.sender_type === 'human_agent'"
              [attr.data-sender]="message.sender_type"
              [attr.data-testid]="'pcb-message-' + message.sequence"
            >
              @if (message.sender_type !== 'user') {
                <header class="pcb-bubble-head">
                  <span>{{ 'portalChatbot.sender.' + message.sender_type | translate }}</span>
                  @if (showShield(message)) {
                    <i
                      class="fa-solid pcb-shield"
                      [class.fa-shield-halved]="message.guardrail_status !== 'blocked'"
                      [class.fa-shield-virus]="message.guardrail_status === 'blocked'"
                      [class.pcb-shield-corrected]="message.guardrail_status === 'corrected'"
                      role="img"
                      nz-tooltip
                      [nzTooltipTitle]="
                        'portalChatbot.guardrail.' + message.guardrail_status | translate
                      "
                      [attr.aria-label]="
                        'portalChatbot.guardrail.' + message.guardrail_status | translate
                      "
                      [attr.data-testid]="'pcb-shield-' + message.guardrail_status"
                    ></i>
                  }
                </header>
              }
              <p class="pcb-text">{{ message.content }}</p>
              @for (card of message.cards; track $index) {
                <app-chat-rich-card
                  [card]="card"
                  (downloadInvoice)="downloadInvoice($event)"
                  (payInvoice)="payInvoice($event)"
                  (inquire)="inquire($event)"
                  (slotSelected)="bookSlot($event)"
                />
              }
            </article>
          }
          @if (store.pendingText(); as pending) {
            <article class="pcb-bubble pcb-user pcb-pending" data-testid="pcb-pending">
              <p class="pcb-text">{{ pending }}</p>
            </article>
            <p class="pcb-typing" role="status">
              {{ 'portalChatbot.widget.thinking' | translate }}
            </p>
          }
        </div>

        @if (store.closed()) {
          <footer class="pcb-footer pcb-rating" data-testid="pcb-rating">
            @if (store.rated()) {
              <span>{{ 'portalChatbot.rating.thanks' | translate }}</span>
            } @else {
              <span id="pcb-rate-label">{{ 'portalChatbot.rating.ask' | translate }}</span>
              <nz-rate
                aria-labelledby="pcb-rate-label"
                [ngModel]="0"
                (ngModelChange)="rate($event)"
                data-testid="pcb-rate"
              />
            }
            <button
              nz-button
              nzSize="small"
              type="button"
              data-testid="pcb-new-conversation"
              (click)="newConversation()"
            >
              {{ 'portalChatbot.widget.newConversation' | translate }}
            </button>
          </footer>
        } @else {
          <footer class="pcb-footer">
            <div class="pcb-human-row">
              <button
                nz-button
                nzSize="small"
                type="button"
                data-testid="pcb-human"
                [disabled]="store.handedOff() || !store.hasSession() || store.sending()"
                (click)="store.requestHuman()"
              >
                <i class="fa-solid fa-headset" aria-hidden="true"></i>
                {{ 'portalChatbot.widget.talkToHuman' | translate }}
              </button>
            </div>
            <div class="pcb-composer">
              <label class="pcb-sr-only" for="pcb-input">{{
                'portalChatbot.widget.inputLabel' | translate
              }}</label>
              <textarea
                nz-input
                id="pcb-input"
                rows="2"
                data-testid="pcb-input"
                [maxlength]="maxLength"
                [placeholder]="'portalChatbot.widget.placeholder' | translate"
                [ngModel]="draft()"
                (ngModelChange)="draft.set($event)"
                (keydown.enter)="onEnter($event)"
                [disabled]="!store.hasSession() || store.sending()"
              ></textarea>
              <button
                nz-button
                nzType="primary"
                type="button"
                data-testid="pcb-send"
                [disabled]="!canSend()"
                [nzLoading]="store.sending()"
                [attr.aria-label]="'portalChatbot.widget.send' | translate"
                (click)="submit()"
              >
                <i class="fa-solid fa-paper-plane" aria-hidden="true"></i>
              </button>
            </div>
          </footer>
        }
      </section>
    </ng-template>

    @if (docked()) {
      <ng-container [ngTemplateOutlet]="panel" />
    } @else {
      <button
        type="button"
        class="pcb-launcher"
        data-testid="pcb-launcher"
        [attr.aria-label]="launcherLabel() ?? ('portalChatbot.widget.open' | translate)"
        [attr.aria-expanded]="open()"
        (click)="toggle()"
      >
        <nz-badge [nzCount]="unread()" nzSize="small">
          <i class="fa-solid fa-comments" aria-hidden="true"></i>
        </nz-badge>
        @if (launcherLabel(); as label) {
          <span class="pcb-launcher-label">{{ label }}</span>
        }
      </button>
      <nz-drawer
        [nzVisible]="open()"
        nzPlacement="right"
        [nzWidth]="420"
        [nzClosable]="true"
        [nzTitle]="'portalChatbot.widget.title' | translate"
        (nzOnClose)="close()"
      >
        <ng-container *nzDrawerContent>
          <ng-container [ngTemplateOutlet]="panel" />
        </ng-container>
      </nz-drawer>
    }
  `,
})
export class PortalAiChatbotWidgetComponent implements OnInit {
  protected readonly store = inject(PortalChatbotWidgetStore);
  private readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  /** Where the widget lives: the customer portal, the supplier portal or a public page. */
  readonly mode = input<'portal' | 'supplier' | 'public'>('portal');
  readonly publicKey = input<string | null>(null);
  readonly supplierToken = input<string | null>(null);
  /** Docked: the panel fills its container instead of floating over the page. */
  readonly docked = input(false);
  readonly startOpen = input(false);

  protected readonly open = signal(false);
  protected readonly draft = signal('');
  protected readonly maxLength = CHAT_MAX_MESSAGE_LENGTH;
  private readonly seen = signal(0);
  private readonly log = viewChild<ElementRef<HTMLElement>>('log');

  protected readonly canSend = computed(
    () =>
      this.store.hasSession() &&
      !this.store.sending() &&
      this.draft().trim() !== '' &&
      this.draft().length <= CHAT_MAX_MESSAGE_LENGTH,
  );
  protected readonly unread = computed(() =>
    this.open() || this.docked()
      ? 0
      : this.store
          .messages()
          .filter((message) => message.sequence > this.seen() && message.sender_type !== 'user')
          .length,
  );
  protected readonly personaName = computed(() => this.store.config()?.persona.name ?? null);
  protected readonly launcherLabel = computed(
    () => this.store.config()?.widget_appearance.launcher_label ?? null,
  );
  readonly position = computed(
    () => this.store.config()?.widget_appearance.position ?? 'bottom-right',
  );
  readonly primaryColor = computed(() =>
    safeColor(this.store.config()?.widget_appearance.primary_color),
  );

  constructor() {
    // Keep the newest message in view.
    effect(() => {
      this.store.messages();
      this.store.pendingText();
      queueMicrotask(() => {
        const element = this.log()?.nativeElement;
        if (element) {
          element.scrollTop = element.scrollHeight;
        }
      });
    });
  }

  ngOnInit(): void {
    this.store.configure(this.entrance());
    this.store.setLocale(this.initialLocale());
    void this.store.loadConfig();

    // A live operator answers in the conversation: poll for the replies while it is open.
    interval(CHAT_POLL_INTERVAL_MS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (
          (this.open() || this.docked()) &&
          this.store.hasSession() &&
          this.store.handedOff() &&
          !this.store.closed()
        ) {
          void this.store.poll();
        }
      });

    if (this.docked() || this.startOpen()) {
      this.openPanel();
    }
  }

  protected toggle(): void {
    if (this.open()) {
      this.close();
    } else {
      this.openPanel();
    }
  }

  protected close(): void {
    this.open.set(false);
  }

  private openPanel(): void {
    this.open.set(true);
    this.seen.set(this.store.lastSequence());
    void this.store.start();
  }

  protected submit(): void {
    const text = this.draft().trim();
    if (!this.canSend()) {
      return;
    }
    this.draft.set('');
    void this.store.send(text).then((result) => {
      if (!result.ok) {
        this.draft.set(text);
      }
    });
  }

  protected onEnter(event: Event): void {
    const keyboard = event as KeyboardEvent;
    if (!keyboard.shiftKey) {
      keyboard.preventDefault();
      this.submit();
    }
  }

  protected changeLocale(locale: ChatLocale): void {
    this.store.setLocale(locale);
    // The interface follows the language of the conversation (the dictionary is served by the API).
    void this.i18n.setLanguage(languageOf(locale));
  }

  protected showShield(message: ChatMessage): boolean {
    return (
      message.sender_type === 'assistant' &&
      (message.cards.length > 0 || message.guardrail_status !== 'verified')
    );
  }

  protected async downloadInvoice(invoiceId: string): Promise<void> {
    const url = await this.store.invoiceLink(invoiceId);
    if (url) {
      openExternal(url);
    }
  }

  protected async payInvoice(payment: ChatInvoicePayment): Promise<void> {
    const url = await this.store.paymentLink(payment.invoiceId, payment.method);
    if (url) {
      openExternal(url);
    }
  }

  /** The quick inquiry of a stock card goes to the bot as a normal question in the language of the conversation. */
  protected inquire(sku: string): void {
    void this.store.send(this.i18n.instant('portalChatbot.card.stock.inquiryMessage', { sku }));
  }

  /** The slot picked on an appointment card is booked by asking the bot, which re-checks the calendar. */
  protected bookSlot(slot: string): void {
    const [date, time] = slot.split(' ');
    void this.store.send(
      this.i18n.instant('portalChatbot.card.appointment.bookMessage', {
        date: date ?? '',
        time: time ?? '',
      }),
    );
  }

  protected rate(rating: number): void {
    if (rating > 0) {
      void this.store.rate(rating, null);
    }
  }

  protected newConversation(): void {
    this.store.reset();
    void this.store.start();
  }

  private entrance(): ChatEntrance {
    switch (this.mode()) {
      case 'supplier':
        return { mode: 'supplier', supplierToken: this.supplierToken() ?? '' };
      case 'public':
        return { mode: 'public', publicKey: this.publicKey() ?? '' };
      default:
        return { mode: 'portal' };
    }
  }

  /** The locale of the interface when the bot speaks it, English otherwise. */
  private initialLocale(): ChatLocale {
    const current = this.i18n.locale() as ChatLocale;

    return CHAT_LOCALES.includes(current) ? current : 'en';
  }
}
