import { Component, inject, input, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { VoiceAssistantApiService } from '../data-access/voice-assistant-api.service';
import { VoiceSpeechService } from '../data-access/voice-speech.service';
import { VoiceLocale, VoicePickInstruction, VoiceResponse } from '../models/voice-assistant.models';
import { apiErrorText, newSessionId, pickInstruction } from '../voice-assistant.util';

export type PickMode = 'warehouse' | 'production';

/**
 * The hands-free pick-by-voice view for warehouse and shop-floor operators: big read-outs of the location, the item and the quantity, the check digits
 * and the quantity the operator confirms with (typed here, spoken in the field), and the same loop on the next pick. The simulator shows the expected
 * check digits so the loop can be tried without labels.
 */
@Component({
  selector: 'app-pick-by-voice-panel',
  imports: [FormsModule, TranslatePipe, NzAlertModule, NzButtonModule, NzInputModule, NzInputNumberModule, NzRadioModule],
  template: `
    <div class="pick" data-testid="pick-panel">
      <p class="hint">{{ 'VOICE.PICK.HINT' | translate }}</p>
      <nz-radio-group [ngModel]="mode()" (ngModelChange)="mode.set($event)" data-testid="pick-mode">
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-radio-button nzValue="warehouse">{{ 'VOICE.PICK.MODE_WAREHOUSE' | translate }}</label>
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-radio-button nzValue="production">{{ 'VOICE.PICK.MODE_PRODUCTION' | translate }}</label>
      </nz-radio-group>

      @if (instruction(); as current) {
        <div class="board" data-testid="pick-instruction">
          @if (current.mode === 'warehouse') {
            <div class="line"><span>{{ 'VOICE.PICK.LOCATION' | translate }}</span><strong class="big" data-testid="pick-location">{{ current.location }}</strong></div>
            <div class="line"><span>{{ 'VOICE.PICK.ITEM' | translate }}</span><strong>{{ current.item }}</strong></div>
          } @else {
            <div class="line"><span>{{ 'VOICE.PICK.ORDER' | translate }}</span><strong class="big" data-testid="pick-order">{{ current.order_number }}</strong></div>
            <div class="line"><span>{{ 'VOICE.PICK.OPERATION' | translate }}</span><strong>{{ current.operation }}</strong></div>
          }
          <div class="line"><span>{{ 'VOICE.PICK.QUANTITY' | translate }}</span><strong class="big" data-testid="pick-quantity">{{ current.quantity }}</strong></div>
          <p class="simulator">{{ 'VOICE.PICK.CHECK_DIGIT_SIM' | translate }} <code data-testid="pick-check-digit">{{ current.check_digit }}</code></p>
        </div>

        <div class="confirm">
          <input nz-input inputmode="numeric" autocomplete="off" [(ngModel)]="checkDigit" [placeholder]="'VOICE.PICK.CHECK_DIGIT' | translate" data-testid="pick-check-input" />
          <nz-input-number [(ngModel)]="quantity" [nzMin]="0" [nzPlaceHolder]="'VOICE.PICK.QUANTITY' | translate" data-testid="pick-quantity-input"></nz-input-number>
          <button nz-button nzType="primary" nzSize="large" type="button" [disabled]="busy()" (click)="confirm()" data-testid="pick-confirm">{{ 'VOICE.PICK.CONFIRM' | translate }}</button>
        </div>
      } @else {
        <p class="idle" data-testid="pick-idle">{{ (finished() ? 'VOICE.PICK.ALL_DONE' : 'VOICE.PICK.IDLE') | translate }}</p>
      }

      <div class="actions">
        <button nz-button nzType="primary" nzSize="large" type="button" [disabled]="busy()" (click)="next()" data-testid="pick-next">
          {{ (instruction() ? 'VOICE.PICK.REPEAT' : 'VOICE.PICK.START') | translate }}
        </button>
        <button nz-button nzSize="large" type="button" [nzType]="recording() ? 'primary' : 'default'" [nzDanger]="recording()" [disabled]="!canRecord || (busy() && !recording())" (click)="toggleRecording()" data-testid="pick-mic">
          {{ (recording() ? 'VOICE.CONSOLE.MIC_STOP' : 'VOICE.CONSOLE.MIC_START') | translate }}
        </button>
      </div>

      @if (answer() !== '') {
        <nz-alert [nzType]="lastOk() ? 'success' : 'warning'" nzShowIcon [nzMessage]="answer()" data-testid="pick-answer" />
      }
    </div>
  `,
  styles: `
    .pick {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .hint,
    .idle,
    .simulator {
      color: rgba(0, 0, 0, 0.55);
    }
    .board {
      background: #0f172a;
      border-radius: 10px;
      color: #fff;
      padding: 20px 24px;
    }
    .line {
      align-items: baseline;
      display: flex;
      gap: 16px;
      justify-content: space-between;
      padding: 4px 0;
    }
    .line span {
      color: rgba(255, 255, 255, 0.6);
    }
    .big {
      font-size: 40px;
      letter-spacing: 2px;
    }
    .simulator {
      color: rgba(255, 255, 255, 0.55);
      margin: 12px 0 0;
    }
    .confirm,
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class PickByVoicePanelComponent implements OnDestroy {
  private readonly api = inject(VoiceAssistantApiService);
  private readonly speech = inject(VoiceSpeechService);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  readonly locale = input<VoiceLocale>('it-CH');
  readonly speak = input(true);

  protected readonly mode = signal<PickMode>('warehouse');
  protected readonly instruction = signal<VoicePickInstruction | null>(null);
  protected readonly answer = signal('');
  protected readonly lastOk = signal(true);
  protected readonly busy = signal(false);
  protected readonly recording = signal(false);
  protected readonly finished = signal(false);
  protected readonly canRecord = this.speech.canRecord();

  protected checkDigit = '';
  protected quantity: number | null = null;
  private readonly sessionId = newSessionId();

  ngOnDestroy(): void {
    this.speech.cancelSpeech();
    this.speech.release();
  }

  /** Reads out the next task (or the current one again). */
  protected next(): void {
    this.run({ intent: 'get_next_pick_by_voice_task', slots: { mode: this.mode() } });
  }

  /** Confirms the current task with the check digits and the quantity of the operator. */
  protected confirm(): void {
    const slots: Record<string, string | number | null> = { mode: this.mode(), check_digit: this.checkDigit.trim() };
    if (this.quantity !== null) {
      slots['quantity'] = this.quantity;
    }
    this.run({ intent: 'confirm_pick_by_voice_task', slots });
  }

  protected async toggleRecording(): Promise<void> {
    if (!this.recording()) {
      try {
        await this.speech.startRecording();
        this.recording.set(true);
      } catch {
        this.toast.error(this.i18n.translate('VOICE.CONSOLE.NO_MIC'));
      }
      return;
    }

    this.recording.set(false);
    this.busy.set(true);
    try {
      const clip = await this.speech.stopRecording();
      this.api.transcribeAndExecute(clip, { locale: this.locale(), sessionId: this.sessionId }).subscribe({
        next: (response) => this.handle(response.data),
        error: (error: unknown) => this.fail(error),
      });
    } catch (error) {
      this.fail(error);
    }
  }

  private run(request: { intent: string; slots: Record<string, string | number | null> }): void {
    this.busy.set(true);
    this.api.execute({ ...request, session_id: this.sessionId, locale: this.locale(), voice_platform: 'in_app_voice_webrtc' }).subscribe({
      next: (response) => this.handle(response.data),
      error: (error: unknown) => this.fail(error),
    });
  }

  private handle(response: VoiceResponse): void {
    this.busy.set(false);
    this.answer.set(response.speech);
    this.lastOk.set(response.success);

    const instruction = pickInstruction(response);
    if (instruction !== null) {
      this.instruction.set(instruction);
      this.finished.set(false);
      this.checkDigit = '';
      this.quantity = null;
    } else if (response.success && response.intent === 'confirm_pick_by_voice_task') {
      this.instruction.set(null);
      this.finished.set(true);
    } else if (response.error_code === 'pin_required') {
      this.instruction.set(null);
    }

    if (this.speak()) {
      this.speech.speak(response.speech, this.locale());
    }
  }

  private fail(error: unknown): void {
    this.busy.set(false);
    this.lastOk.set(false);
    this.answer.set(apiErrorText(error, this.i18n.translate('VOICE.CONSOLE.ERROR')));
  }
}
