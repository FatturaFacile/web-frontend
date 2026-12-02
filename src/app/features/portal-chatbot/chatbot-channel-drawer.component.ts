import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  ChatbotChannelConfig,
  ChatbotChannelPayload,
  ChatbotOptions,
  ChatChannel,
  ChatLocale,
  ChatPartyRole,
  ChatTone,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  CHAT_CHANNELS,
  CHAT_LOCALES,
  CHAT_ROLES,
  CHAT_TONES,
  safeColor,
} from './portal-chatbot.util';

interface ChannelForm {
  name: string;
  channel: ChatChannel;
  is_enabled: boolean;
  enabled_locales: ChatLocale[];
  default_locale: ChatLocale;
  persona_name: string;
  tone: ChatTone;
  timezone: string;
  handoff_sentiment_threshold: number;
  max_fallback_turns: number;
  rate_limit_per_minute: number;
  allowed_tools: Record<ChatPartyRole, string[]>;
  primary_color: string;
  position: 'bottom-right' | 'bottom-left';
  launcher_label: string;
  webhook_secret: string;
}

function emptyForm(options: ChatbotOptions | null): ChannelForm {
  return {
    name: '',
    channel: 'web',
    is_enabled: true,
    enabled_locales: [...CHAT_LOCALES],
    default_locale: 'en',
    persona_name: '',
    tone: 'professional',
    timezone: 'Europe/Zurich',
    handoff_sentiment_threshold: -0.4,
    max_fallback_turns: 2,
    rate_limit_per_minute: 20,
    allowed_tools: {
      customer: [...(options?.tool_matrix.customer ?? [])],
      supplier: [...(options?.tool_matrix.supplier ?? [])],
      guest: [...(options?.tool_matrix.guest ?? [])],
    },
    primary_color: '#1677ff',
    position: 'bottom-right',
    launcher_label: '',
    webhook_secret: '',
  };
}

function fromChannel(channel: ChatbotChannelConfig, options: ChatbotOptions | null): ChannelForm {
  const base = emptyForm(options);

  return {
    ...base,
    name: channel.name,
    channel: channel.channel,
    is_enabled: channel.is_enabled,
    enabled_locales: [...channel.enabled_locales],
    default_locale: channel.default_locale,
    persona_name: channel.persona.name ?? '',
    tone: channel.persona.tone ?? 'professional',
    timezone: channel.business_hours.timezone ?? base.timezone,
    handoff_sentiment_threshold: channel.handoff_sentiment_threshold,
    max_fallback_turns: channel.max_fallback_turns,
    rate_limit_per_minute: channel.rate_limit_per_minute,
    allowed_tools: {
      customer: [...(channel.allowed_tools.customer ?? base.allowed_tools.customer)],
      supplier: [...(channel.allowed_tools.supplier ?? base.allowed_tools.supplier)],
      guest: [...(channel.allowed_tools.guest ?? base.allowed_tools.guest)],
    },
    primary_color: safeColor(channel.widget_appearance.primary_color),
    position: channel.widget_appearance.position ?? 'bottom-right',
    launcher_label: channel.widget_appearance.launcher_label ?? '',
  };
}

/** Drawer to create or edit one chatbot channel: locales, persona, handoff thresholds, tool matrix and widget look. */
@Component({
  selector: 'app-chatbot-channel-drawer',
  imports: [
    FormsModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  styleUrl: './portal-chatbot.scss',
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzWidth]="520"
      [nzTitle]="
        (channel() ? 'portalChatbot.config.editChannel' : 'portalChatbot.config.newChannel')
          | translate
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <form class="pcb-form" (submit)="submit($event)" data-testid="pcb-channel-form">
          <label for="pcb-ch-name">{{ 'portalChatbot.config.name' | translate }}</label>
          <input
            id="pcb-ch-name"
            nz-input
            name="name"
            required
            maxlength="120"
            [ngModel]="form().name"
            (ngModelChange)="patch({ name: $event })"
          />

          <label for="pcb-ch-channel">{{ 'portalChatbot.config.channel' | translate }}</label>
          <nz-select
            id="pcb-ch-channel"
            name="channel"
            [nzDisabled]="channel() !== null"
            [ngModel]="form().channel"
            (ngModelChange)="patch({ channel: $event })"
          >
            @for (item of channels; track item) {
              <nz-option [nzValue]="item" [nzLabel]="'portalChatbot.channel.' + item | translate" />
            }
          </nz-select>

          <label for="pcb-ch-enabled">{{ 'portalChatbot.config.enabled' | translate }}</label>
          <nz-switch
            id="pcb-ch-enabled"
            name="enabled"
            [ngModel]="form().is_enabled"
            (ngModelChange)="patch({ is_enabled: $event })"
          />

          <label for="pcb-ch-locales">{{ 'portalChatbot.config.locales' | translate }}</label>
          <nz-select
            id="pcb-ch-locales"
            name="locales"
            nzMode="multiple"
            [ngModel]="form().enabled_locales"
            (ngModelChange)="patch({ enabled_locales: $event })"
          >
            @for (locale of locales; track locale) {
              <nz-option
                [nzValue]="locale"
                [nzLabel]="'portalChatbot.locale.' + locale | translate"
              />
            }
          </nz-select>

          <label for="pcb-ch-default-locale">{{
            'portalChatbot.config.defaultLocale' | translate
          }}</label>
          <nz-select
            id="pcb-ch-default-locale"
            name="defaultLocale"
            [ngModel]="form().default_locale"
            (ngModelChange)="patch({ default_locale: $event })"
          >
            @for (locale of form().enabled_locales; track locale) {
              <nz-option
                [nzValue]="locale"
                [nzLabel]="'portalChatbot.locale.' + locale | translate"
              />
            }
          </nz-select>

          <label for="pcb-ch-persona">{{ 'portalChatbot.config.personaName' | translate }}</label>
          <input
            id="pcb-ch-persona"
            nz-input
            name="persona"
            maxlength="60"
            [ngModel]="form().persona_name"
            (ngModelChange)="patch({ persona_name: $event })"
          />

          <label for="pcb-ch-tone">{{ 'portalChatbot.config.tone' | translate }}</label>
          <nz-select
            id="pcb-ch-tone"
            name="tone"
            [ngModel]="form().tone"
            (ngModelChange)="patch({ tone: $event })"
          >
            @for (tone of tones; track tone) {
              <nz-option [nzValue]="tone" [nzLabel]="'portalChatbot.tone.' + tone | translate" />
            }
          </nz-select>

          <label for="pcb-ch-threshold">{{
            'portalChatbot.config.sentimentThreshold' | translate
          }}</label>
          <nz-input-number
            id="pcb-ch-threshold"
            name="threshold"
            [nzMin]="-1"
            [nzMax]="0"
            [nzStep]="0.05"
            [ngModel]="form().handoff_sentiment_threshold"
            (ngModelChange)="patch({ handoff_sentiment_threshold: $event })"
          />

          <label for="pcb-ch-fallback">{{
            'portalChatbot.config.maxFallbackTurns' | translate
          }}</label>
          <nz-input-number
            id="pcb-ch-fallback"
            name="fallback"
            [nzMin]="1"
            [nzMax]="10"
            [ngModel]="form().max_fallback_turns"
            (ngModelChange)="patch({ max_fallback_turns: $event })"
          />

          <label for="pcb-ch-rate">{{ 'portalChatbot.config.rateLimit' | translate }}</label>
          <nz-input-number
            id="pcb-ch-rate"
            name="rate"
            [nzMin]="1"
            [nzMax]="120"
            [ngModel]="form().rate_limit_per_minute"
            (ngModelChange)="patch({ rate_limit_per_minute: $event })"
          />

          <label for="pcb-ch-timezone">{{ 'portalChatbot.config.timezone' | translate }}</label>
          <input
            id="pcb-ch-timezone"
            nz-input
            name="timezone"
            maxlength="64"
            [ngModel]="form().timezone"
            (ngModelChange)="patch({ timezone: $event })"
          />

          <fieldset class="pcb-matrix" data-testid="pcb-tool-matrix">
            <legend>{{ 'portalChatbot.config.toolMatrix' | translate }}</legend>
            @for (role of roles; track role) {
              <div class="pcb-matrix-row">
                <strong>{{ 'portalChatbot.role.' + role | translate }}</strong>
                @for (tool of tools(); track tool) {
                  <label class="pcb-check">
                    <input
                      type="checkbox"
                      [name]="role + '-' + tool"
                      [checked]="form().allowed_tools[role].includes(tool)"
                      (change)="toggleTool(role, tool, isChecked($event))"
                    />
                    {{ 'portalChatbot.tool.' + tool | translate }}
                  </label>
                }
              </div>
            }
          </fieldset>

          <label for="pcb-ch-color">{{ 'portalChatbot.config.primaryColor' | translate }}</label>
          <input
            id="pcb-ch-color"
            nz-input
            type="color"
            name="color"
            [ngModel]="form().primary_color"
            (ngModelChange)="patch({ primary_color: $event })"
          />

          <label for="pcb-ch-position">{{ 'portalChatbot.config.position' | translate }}</label>
          <nz-select
            id="pcb-ch-position"
            name="position"
            [ngModel]="form().position"
            (ngModelChange)="patch({ position: $event })"
          >
            <nz-option
              nzValue="bottom-right"
              [nzLabel]="'portalChatbot.config.positionRight' | translate"
            />
            <nz-option
              nzValue="bottom-left"
              [nzLabel]="'portalChatbot.config.positionLeft' | translate"
            />
          </nz-select>

          <label for="pcb-ch-launcher">{{
            'portalChatbot.config.launcherLabel' | translate
          }}</label>
          <input
            id="pcb-ch-launcher"
            nz-input
            name="launcher"
            maxlength="40"
            [ngModel]="form().launcher_label"
            (ngModelChange)="patch({ launcher_label: $event })"
          />

          @if (form().channel === 'whatsapp' || form().channel === 'telegram') {
            <label for="pcb-ch-secret">{{
              'portalChatbot.config.webhookSecret' | translate
            }}</label>
            <input
              id="pcb-ch-secret"
              nz-input
              type="password"
              name="secret"
              autocomplete="off"
              [ngModel]="form().webhook_secret"
              (ngModelChange)="patch({ webhook_secret: $event })"
            />
            <small>{{ 'portalChatbot.config.secretHint' | translate }}</small>
          }

          <div class="pcb-form-actions">
            <button nz-button type="button" (click)="closed.emit()">
              {{ 'portalChatbot.console.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-testid="pcb-channel-save"
              [disabled]="saving() || !valid()"
            >
              {{ 'portalChatbot.config.save' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
})
export class ChatbotChannelDrawerComponent {
  readonly open = input.required<boolean>();
  readonly channel = input<ChatbotChannelConfig | null>(null);
  readonly options = input<ChatbotOptions | null>(null);
  readonly saving = input(false);

  readonly saved = output<ChatbotChannelPayload>();
  readonly closed = output<void>();

  protected readonly channels = CHAT_CHANNELS;
  protected readonly locales = CHAT_LOCALES;
  protected readonly roles = CHAT_ROLES;
  protected readonly tones = CHAT_TONES;
  protected readonly form = signal<ChannelForm>(emptyForm(null));
  protected readonly tools = computed(() => this.options()?.tools ?? []);
  protected readonly valid = computed(() => {
    const form = this.form();

    return (
      form.name.trim() !== '' &&
      form.enabled_locales.length > 0 &&
      form.enabled_locales.includes(form.default_locale)
    );
  });

  constructor() {
    // Each time the drawer opens, the form restarts from the channel being edited (or from the defaults).
    effect(() => {
      if (this.open()) {
        const channel = this.channel();
        const options = this.options();
        this.form.set(channel ? fromChannel(channel, options) : emptyForm(options));
      }
    });
  }

  protected patch(change: Partial<ChannelForm>): void {
    this.form.update((form) => {
      const next = { ...form, ...change };
      if (!next.enabled_locales.includes(next.default_locale) && next.enabled_locales.length > 0) {
        next.default_locale = next.enabled_locales[0];
      }

      return next;
    });
  }

  protected isChecked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected toggleTool(role: ChatPartyRole, tool: string, checked: boolean): void {
    this.form.update((form) => {
      const current = form.allowed_tools[role].filter((item) => item !== tool);

      return {
        ...form,
        allowed_tools: { ...form.allowed_tools, [role]: checked ? [...current, tool] : current },
      };
    });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (!this.valid()) {
      return;
    }
    const form = this.form();
    const secret = form.webhook_secret.trim();
    this.saved.emit({
      name: form.name.trim(),
      channel: form.channel,
      is_enabled: form.is_enabled,
      enabled_locales: form.enabled_locales,
      default_locale: form.default_locale,
      persona: { name: form.persona_name.trim(), tone: form.tone },
      business_hours: {
        timezone: form.timezone.trim(),
        windows: this.channel()?.business_hours.windows ?? [],
      },
      handoff_sentiment_threshold: form.handoff_sentiment_threshold,
      max_fallback_turns: form.max_fallback_turns,
      human_request_triggers: this.channel()?.human_request_triggers ?? [],
      rate_limit_per_minute: form.rate_limit_per_minute,
      allowed_tools: form.allowed_tools,
      widget_appearance: {
        primary_color: form.primary_color,
        position: form.position,
        launcher_label: form.launcher_label.trim(),
      },
      ...(secret !== '' ? { webhook_secret: secret } : {}),
    });
  }
}
