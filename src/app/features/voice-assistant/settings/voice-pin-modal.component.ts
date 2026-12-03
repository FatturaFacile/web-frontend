import { Component, computed, inject, input, output, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { VoiceAssistantApiService } from '../data-access/voice-assistant-api.service';
import { VoiceLinking } from '../models/voice-assistant.models';
import { apiErrorText, isValidPin, minutesUntil, pinState, VOICE_PIN_MAX_LENGTH, VOICE_PIN_MIN_LENGTH } from '../voice-assistant.util';

/** Sets, changes or resets the personal Voice PIN of a linking: numeric and masked, with the lockout state of the PIN. */
@Component({
  selector: 'app-voice-pin-modal',
  imports: [ReactiveFormsModule, TranslatePipe, NzAlertModule, NzButtonModule, NzFormModule, NzInputModule, NzModalModule, NzPopconfirmModule, NzTagModule],
  template: `
    <nz-modal
      [nzVisible]="linking() !== null"
      [nzTitle]="'VOICE.PIN.TITLE' | translate"
      [nzOkText]="'VOICE.PIN.SAVE' | translate"
      [nzCancelText]="'VOICE.PIN.CANCEL' | translate"
      [nzOkLoading]="saving()"
      [nzOkDisabled]="!canSave()"
      nzWidth="480px"
      (nzOnOk)="save()"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        @if (linking(); as current) {
          <p class="state">
            @switch (state()) {
              @case ('locked') {
                <nz-tag nzColor="red" data-testid="pin-state">{{ 'VOICE.PIN.STATE_LOCKED' | translate }}</nz-tag>
              }
              @case ('set') {
                <nz-tag nzColor="green" data-testid="pin-state">{{ 'VOICE.PIN.STATE_SET' | translate }}</nz-tag>
              }
              @default {
                <nz-tag nzColor="orange" data-testid="pin-state">{{ 'VOICE.PIN.STATE_NOT_SET' | translate }}</nz-tag>
              }
            }
          </p>
          @if (state() === 'locked') {
            <nz-alert nzType="error" nzShowIcon [nzMessage]="'VOICE.PIN.LOCKED_NOTICE' | translate: { minutes: lockMinutes() }" data-testid="pin-locked" />
          }
          <p class="hint">{{ 'VOICE.PIN.HINT' | translate: { min: min, max: max } }}</p>
          <form nz-form nzLayout="vertical" [formGroup]="form">
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'VOICE.PIN.NEW_PIN' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="'VOICE.PIN.INVALID' | translate: { min: min, max: max }">
                <input nz-input type="password" inputmode="numeric" autocomplete="off" [maxLength]="max" formControlName="pin" data-testid="pin-input" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'VOICE.PIN.CONFIRM_PIN' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="'VOICE.PIN.MISMATCH' | translate">
                <input nz-input type="password" inputmode="numeric" autocomplete="off" [maxLength]="max" formControlName="pin_confirmation" data-testid="pin-confirm" />
              </nz-form-control>
            </nz-form-item>
          </form>
          <p class="security">{{ 'VOICE.PIN.SECURITY_NOTE' | translate }}</p>
          @if (current.has_pin) {
            <button nz-button nzDanger nzSize="small" type="button" nz-popconfirm [nzPopconfirmTitle]="'VOICE.PIN.CONFIRM_RESET' | translate" (nzOnConfirm)="reset()" data-testid="pin-reset">
              {{ 'VOICE.PIN.RESET' | translate }}
            </button>
          }
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .hint,
    .security {
      color: rgba(0, 0, 0, 0.55);
      font-size: 13px;
    }
  `,
})
export class VoicePinModalComponent {
  private readonly api = inject(VoiceAssistantApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  readonly linking = input<VoiceLinking | null>(null);
  readonly closed = output<void>();
  readonly saved = output<VoiceLinking>();

  protected readonly min = VOICE_PIN_MIN_LENGTH;
  protected readonly max = VOICE_PIN_MAX_LENGTH;
  protected readonly saving = signal(false);
  protected readonly form = this.fb.group({
    pin: this.fb.control('', [Validators.required, Validators.pattern(`^\\d{${VOICE_PIN_MIN_LENGTH},${VOICE_PIN_MAX_LENGTH}}$`)]),
    pin_confirmation: this.fb.control('', Validators.required),
  });
  private readonly value = signal({ pin: '', pin_confirmation: '' });

  protected readonly state = computed(() => {
    const current = this.linking();
    return current === null ? 'not_set' : pinState(current);
  });
  protected readonly lockMinutes = computed(() => minutesUntil(this.linking()?.pin_locked_until ?? null));
  protected readonly canSave = computed(() => isValidPin(this.value().pin) && this.value().pin === this.value().pin_confirmation && !this.saving());

  constructor() {
    this.form.valueChanges.subscribe((value) => this.value.set({ pin: value.pin ?? '', pin_confirmation: value.pin_confirmation ?? '' }));
  }

  protected save(): void {
    const current = this.linking();
    if (current === null || !this.canSave()) {
      return;
    }
    this.saving.set(true);
    this.api.setPin(current.id, this.form.getRawValue()).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.form.reset();
        this.toast.success(this.i18n.translate('VOICE.PIN.SAVED'));
        this.saved.emit(response.data);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toast.error(apiErrorText(error, this.i18n.translate('VOICE.PIN.SAVE_ERROR')));
      },
    });
  }

  protected reset(): void {
    const current = this.linking();
    if (current === null) {
      return;
    }
    this.api.resetPin(current.id).subscribe({
      next: (response) => {
        this.form.reset();
        this.toast.success(this.i18n.translate('VOICE.PIN.RESET_OK'));
        this.saved.emit(response.data);
      },
      error: (error: unknown) => this.toast.error(apiErrorText(error, this.i18n.translate('VOICE.PIN.SAVE_ERROR'))),
    });
  }
}
