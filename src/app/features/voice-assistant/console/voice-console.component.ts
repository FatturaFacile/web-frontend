import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { VoiceAssistantApiService } from '../data-access/voice-assistant-api.service';
import { VoiceSpeechService } from '../data-access/voice-speech.service';
import { VOICE_LOCALES, VoiceIntentCatalogEntry, VoiceLocale, VoiceResponse } from '../models/voice-assistant.models';
import { apiErrorText, newSessionId } from '../voice-assistant.util';
import { PickByVoicePanelComponent } from './pick-by-voice-panel.component';

export type ConsoleMessageRole = 'user' | 'assistant' | 'error';

export interface ConsoleMessage {
  id: number;
  role: ConsoleMessageRole;
  text: string;
  success?: boolean;
  pinRequired?: boolean;
}

export type ConsoleTab = 'console' | 'pick';

/**
 * The browser voice console: a command bar that takes typed text or a recorded clip (MediaRecorder, sent to the speech to text endpoint), reads the
 * answers aloud with the browser speech synthesis, challenges for the Voice PIN inline, and hosts the hands-free pick-by-voice mode.
 */
@Component({
  selector: 'app-voice-console',
  imports: [
    FormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    NzSwitchModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    PickByVoicePanelComponent,
  ],
  template: `
    <app-page-header [title]="'VOICE.CONSOLE.TITLE' | translate" [subtitle]="'VOICE.CONSOLE.SUBTITLE' | translate" />
    <nz-card>
      <div class="options">
        <label>
          {{ 'VOICE.CONSOLE.LOCALE' | translate }}
          <nz-select [ngModel]="locale()" (ngModelChange)="locale.set($event)" data-testid="console-locale">
            @for (option of locales; track option) {
              <nz-option [nzValue]="option" [nzLabel]="('VOICE.LOCALE.' + localeKey(option)) | translate"></nz-option>
            }
          </nz-select>
        </label>
        <label>
          <nz-switch [ngModel]="speakAnswers()" (ngModelChange)="speakAnswers.set($event)" data-testid="console-speak"></nz-switch>
          {{ 'VOICE.CONSOLE.SPEAK_ANSWERS' | translate }}
        </label>
      </div>

      <nz-tabs [nzSelectedIndex]="tab() === 'console' ? 0 : 1" (nzSelectedIndexChange)="tab.set($event === 0 ? 'console' : 'pick')">
        <nz-tab [nzTitle]="'VOICE.CONSOLE.MODE_CONSOLE' | translate">
          <div class="conversation" data-testid="console-messages" aria-live="polite">
            @for (message of messages(); track message.id) {
              <div class="bubble" [class.user]="message.role === 'user'" [class.error]="message.role === 'error'" [attr.data-testid]="'message-' + message.role">
                <span class="who">{{ (message.role === 'user' ? 'VOICE.CONSOLE.YOU' : 'VOICE.CONSOLE.ASSISTANT') | translate }}</span>
                <span>{{ message.text }}</span>
              </div>
            } @empty {
              <p class="empty">{{ 'VOICE.CONSOLE.EMPTY' | translate }}</p>
            }
          </div>

          @if (suggestions().length > 0) {
            <div class="suggestions">
              @for (suggestion of suggestions(); track suggestion) {
                <nz-tag nzMode="default" class="chip" (click)="send(suggestion)" data-testid="console-suggestion">{{ suggestion }}</nz-tag>
              }
            </div>
          }

          @if (pinChallenge()) {
            <nz-alert nzType="warning" nzShowIcon [nzMessage]="'VOICE.CONSOLE.PIN_CHALLENGE' | translate" data-testid="console-pin-alert" />
            <div class="command">
              <input nz-input type="password" inputmode="numeric" autocomplete="off" maxlength="6" [(ngModel)]="pinText" [placeholder]="'VOICE.CONSOLE.PIN_PLACEHOLDER' | translate" (keyup.enter)="submitPin()" data-testid="console-pin" />
              <button nz-button nzType="primary" type="button" [disabled]="busy() || pinText.length < 4" (click)="submitPin()" data-testid="console-pin-submit">{{ 'VOICE.CONSOLE.PIN_SUBMIT' | translate }}</button>
            </div>
          } @else {
            <div class="command">
              <input nz-input [(ngModel)]="text" [placeholder]="'VOICE.CONSOLE.PLACEHOLDER' | translate" (keyup.enter)="sendTyped()" [disabled]="busy()" data-testid="console-input" />
              <button nz-button nzType="primary" type="button" [disabled]="busy() || text.trim() === ''" (click)="sendTyped()" data-testid="console-send">{{ 'VOICE.CONSOLE.SEND' | translate }}</button>
              <button nz-button type="button" [nzType]="recording() ? 'primary' : 'default'" [nzDanger]="recording()" [disabled]="busy() && !recording()" (click)="toggleRecording()" data-testid="console-mic">
                {{ (recording() ? 'VOICE.CONSOLE.MIC_STOP' : 'VOICE.CONSOLE.MIC_START') | translate }}
              </button>
              <button nz-button type="button" (click)="clear()" data-testid="console-clear">{{ 'VOICE.CONSOLE.CLEAR' | translate }}</button>
            </div>
          }
          @if (!canRecord) {
            <p class="note">{{ 'VOICE.CONSOLE.NO_MIC' | translate }}</p>
          }
        </nz-tab>
        <nz-tab [nzTitle]="'VOICE.CONSOLE.MODE_PICK' | translate">
          @if (tab() === 'pick') {
            <app-pick-by-voice-panel [locale]="locale()" [speak]="speakAnswers()" />
          }
        </nz-tab>
      </nz-tabs>
    </nz-card>
  `,
  styles: `
    .options {
      align-items: center;
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
      margin-bottom: 16px;
    }
    .conversation {
      background: rgba(0, 0, 0, 0.03);
      border-radius: 6px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-bottom: 12px;
      max-height: 420px;
      min-height: 160px;
      overflow-y: auto;
      padding: 12px;
    }
    .bubble {
      background: #fff;
      border-radius: 8px;
      max-width: 80%;
      padding: 8px 12px;
    }
    .bubble.user {
      align-self: flex-end;
      background: #e6f4ff;
    }
    .bubble.error {
      background: #fff1f0;
    }
    .who {
      color: rgba(0, 0, 0, 0.45);
      display: block;
      font-size: 11px;
      text-transform: uppercase;
    }
    .empty,
    .note {
      color: rgba(0, 0, 0, 0.45);
    }
    .command {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
    .suggestions {
      margin-bottom: 8px;
    }
    .chip {
      cursor: pointer;
      margin-bottom: 4px;
    }
  `,
})
export class VoiceConsoleComponent implements OnInit, OnDestroy {
  private readonly api = inject(VoiceAssistantApiService);
  private readonly speech = inject(VoiceSpeechService);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  private readonly route = inject(ActivatedRoute);

  protected readonly locales = VOICE_LOCALES;
  protected readonly locale = signal<VoiceLocale>('it-CH');
  protected readonly speakAnswers = signal(true);
  protected readonly tab = signal<ConsoleTab>('console');
  protected readonly messages = signal<ConsoleMessage[]>([]);
  protected readonly busy = signal(false);
  protected readonly recording = signal(false);
  protected readonly pinChallenge = signal(false);
  protected readonly catalog = signal<VoiceIntentCatalogEntry[]>([]);
  protected readonly canRecord = this.speech.canRecord();
  protected readonly suggestions = computed(() => {
    const samples = this.catalog()
      .filter((entry) => entry.slots.length === 0 && entry.name !== 'verify_spoken_security_pin')
      .map((entry) => entry.sample_utterances[this.locale()]?.[0])
      .filter((sample): sample is string => typeof sample === 'string' && sample !== '');
    return samples.slice(0, 6);
  });

  protected text = '';
  protected pinText = '';
  private sessionId = newSessionId();
  private nextId = 1;

  ngOnInit(): void {
    this.tab.set(this.route.snapshot.data['tab'] === 'pick' ? 'pick' : 'console');
    this.loadCatalog();
  }

  ngOnDestroy(): void {
    this.speech.cancelSpeech();
    this.speech.release();
  }

  protected localeKey(locale: VoiceLocale): string {
    return locale.replace('-', '_').toUpperCase();
  }

  protected sendTyped(): void {
    const value = this.text.trim();
    if (value === '') {
      return;
    }
    this.text = '';
    this.send(value);
  }

  protected send(utterance: string): void {
    if (this.busy()) {
      return;
    }
    this.push('user', utterance);
    this.busy.set(true);
    this.api.execute({ utterance, session_id: this.sessionId, locale: this.locale(), voice_platform: 'in_app_voice_webrtc' }).subscribe({
      next: (response) => this.handle(response.data),
      error: (error: unknown) => this.fail(error),
    });
  }

  protected submitPin(): void {
    const pin = this.pinText.trim();
    if (pin.length < 4 || this.busy()) {
      return;
    }
    this.pinText = '';
    this.push('user', '••••');
    this.busy.set(true);
    this.api
      .execute({ intent: 'verify_spoken_security_pin', slots: { pin }, session_id: this.sessionId, locale: this.locale(), voice_platform: 'in_app_voice_webrtc' })
      .subscribe({
        next: (response) => this.handle(response.data),
        error: (error: unknown) => this.fail(error),
      });
  }

  protected async toggleRecording(): Promise<void> {
    if (this.recording()) {
      await this.finishRecording();
      return;
    }
    try {
      await this.speech.startRecording();
      this.recording.set(true);
    } catch {
      this.toast.error(this.i18n.translate('VOICE.CONSOLE.NO_MIC'));
    }
  }

  protected clear(): void {
    this.messages.set([]);
    this.pinChallenge.set(false);
    this.sessionId = newSessionId();
    this.speech.cancelSpeech();
  }

  private async finishRecording(): Promise<void> {
    this.recording.set(false);
    this.busy.set(true);
    try {
      const clip = await this.speech.stopRecording();
      this.api.transcribeAndExecute(clip, { locale: this.locale(), sessionId: this.sessionId }).subscribe({
        next: (response) => {
          if (response.data.transcript) {
            this.push('user', response.data.transcript);
          }
          this.handle(response.data);
        },
        error: (error: unknown) => this.fail(error),
      });
    } catch (error) {
      this.fail(error);
    }
  }

  private handle(response: VoiceResponse): void {
    this.busy.set(false);
    this.push('assistant', response.speech, response.success, response.pin_required);
    this.pinChallenge.set(response.pin_required);

    if (this.speakAnswers()) {
      this.speech.speak(response.speech, this.locale());
    }

    if (response.end_session && !response.pin_required) {
      this.sessionId = newSessionId();
    }
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.push('error', apiErrorText(error, this.i18n.translate('VOICE.CONSOLE.ERROR')));
  }

  private push(role: ConsoleMessageRole, text: string, success?: boolean, pinRequired?: boolean): void {
    this.messages.update((rows) => [...rows, { id: this.nextId++, role, text, success, pinRequired }]);
  }

  private loadCatalog(): void {
    this.api.getIntentCatalog(this.locale()).subscribe({
      next: (response) => this.catalog.set(response.data),
      error: () => this.catalog.set([]),
    });
  }
}
