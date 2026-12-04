import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { VoiceAssistantApiService } from '../data-access/voice-assistant-api.service';
import { VOICE_LOCALES, VOICE_PLATFORMS, VoiceLinking, VoiceLocale, VoicePairingCode, VoicePlatform } from '../models/voice-assistant.models';
import { apiErrorText, minutesUntil, pinState, platformColor, platformIcon, usesOAuthLinking } from '../voice-assistant.util';
import { VoicePermissionsDrawerComponent } from './voice-permissions-drawer.component';
import { VoicePinModalComponent } from './voice-pin-modal.component';

export type LinkStep = 'form' | 'oauth' | 'pairing';

/** The voice surfaces of the user: Amazon Alexa, Google Assistant, Siri Shortcuts and the in-app console, with their Voice PIN, intents and revoking. */
@Component({
  selector: 'app-voice-linkings-panel',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    VoicePinModalComponent,
    VoicePermissionsDrawerComponent,
  ],
  template: `
    <div class="toolbar">
      <button nz-button nzType="primary" type="button" (click)="openLink()" data-testid="linking-add">{{ 'VOICE.LINKINGS.ADD' | translate }}</button>
    </div>

    <nz-table #table [nzData]="linkings()" [nzLoading]="loading()" [nzFrontPagination]="false" nzSize="small" [nzNoResult]="'VOICE.LINKINGS.EMPTY' | translate">
      <thead>
        <tr>
          <th>{{ 'VOICE.LINKINGS.PLATFORM' | translate }}</th>
          <th>{{ 'VOICE.LINKINGS.NAME' | translate }}</th>
          <th>{{ 'VOICE.LINKINGS.LOCALE' | translate }}</th>
          <th>{{ 'VOICE.LINKINGS.STATUS' | translate }}</th>
          <th>{{ 'VOICE.LINKINGS.PIN' | translate }}</th>
          <th>{{ 'VOICE.LINKINGS.LAST_USED' | translate }}</th>
          <th>{{ 'VOICE.LINKINGS.ACTIONS' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (linking of table.data; track linking.id) {
          <tr data-testid="linking-row">
            <td>
              <nz-tag [nzColor]="colorOf(linking.voice_platform)"><i [class]="iconOf(linking.voice_platform)" aria-hidden="true"></i> {{ 'VOICE.PLATFORM.' + linking.voice_platform.toUpperCase() | translate }}</nz-tag>
            </td>
            <td>{{ linking.display_name ?? '-' }}</td>
            <td>{{ 'VOICE.LOCALE.' + localeKey(linking.locale) | translate }}</td>
            <td>
              <nz-tag [nzColor]="linking.is_active ? 'green' : 'default'">{{ (linking.is_active ? 'VOICE.LINKINGS.ACTIVE' : 'VOICE.LINKINGS.REVOKED') | translate }}</nz-tag>
            </td>
            <td>
              @switch (stateOf(linking)) {
                @case ('locked') {
                  <nz-tag nzColor="red" data-testid="pin-tag">{{ 'VOICE.LINKINGS.PIN_LOCKED' | translate: { minutes: lockMinutes(linking) } }}</nz-tag>
                }
                @case ('set') {
                  <nz-tag nzColor="green" data-testid="pin-tag">{{ 'VOICE.LINKINGS.PIN_SET' | translate }}</nz-tag>
                }
                @default {
                  <nz-tag nzColor="orange" data-testid="pin-tag">{{ 'VOICE.LINKINGS.PIN_NOT_SET' | translate }}</nz-tag>
                }
              }
            </td>
            <td>{{ linking.last_used_at ? (linking.last_used_at | date: 'short') : ('VOICE.LINKINGS.NEVER' | translate) }}</td>
            <td>
              @if (linking.is_active) {
                <button nz-button nzSize="small" type="button" (click)="pinTarget.set(linking)" data-testid="linking-pin">{{ 'VOICE.LINKINGS.SET_PIN' | translate }}</button>
                <button nz-button nzSize="small" type="button" (click)="permissionsTarget.set(linking)" data-testid="linking-permissions">{{ 'VOICE.LINKINGS.PERMISSIONS' | translate }}</button>
                <button nz-button nzSize="small" nzDanger type="button" nz-popconfirm [nzPopconfirmTitle]="'VOICE.LINKINGS.CONFIRM_REVOKE' | translate" (nzOnConfirm)="revoke(linking)" data-testid="linking-revoke">
                  {{ 'VOICE.LINKINGS.REVOKE' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="linkOpen()"
      [nzTitle]="'VOICE.LINKINGS.LINK_TITLE' | translate"
      [nzOkText]="(step() === 'form' ? 'VOICE.LINKINGS.LINK_CONTINUE' : 'VOICE.LINKINGS.LINK_DONE') | translate"
      [nzCancelText]="'VOICE.LINKINGS.CANCEL' | translate"
      [nzOkLoading]="saving()"
      [nzOkDisabled]="form.invalid"
      nzWidth="560px"
      (nzOnOk)="confirmLink()"
      (nzOnCancel)="closeLink()"
    >
      <ng-container *nzModalContent>
        @switch (step()) {
          @case ('form') {
            <form nz-form nzLayout="vertical" [formGroup]="form">
              <nz-form-item>
                <nz-form-label nzRequired>{{ 'VOICE.LINKINGS.PLATFORM' | translate }}</nz-form-label>
                <nz-form-control>
                  <nz-select formControlName="voice_platform" data-testid="link-platform">
                    @for (platform of platforms; track platform) {
                      <nz-option [nzValue]="platform" [nzLabel]="('VOICE.PLATFORM.' + platform.toUpperCase()) | translate"></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzRequired>{{ 'VOICE.LINKINGS.LOCALE' | translate }}</nz-form-label>
                <nz-form-control>
                  <nz-select formControlName="locale" data-testid="link-locale">
                    @for (locale of locales; track locale) {
                      <nz-option [nzValue]="locale" [nzLabel]="('VOICE.LOCALE.' + localeKey(locale)) | translate"></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>{{ 'VOICE.LINKINGS.NAME' | translate }}</nz-form-label>
                <nz-form-control><input nz-input formControlName="display_name" data-testid="link-name" /></nz-form-control>
              </nz-form-item>
            </form>
          }
          @case ('oauth') {
            <nz-alert nzType="info" nzShowIcon [nzMessage]="'VOICE.PAIRING.OAUTH_TITLE' | translate" [nzDescription]="'VOICE.PAIRING.OAUTH_INFO' | translate" data-testid="oauth-info" />
          }
          @case ('pairing') {
            @if (pairing(); as code) {
              <div class="pairing" data-testid="pairing">
                <p>{{ 'VOICE.PAIRING.HINT' | translate }}</p>
                <div class="code" data-testid="pairing-code">{{ code.code }}</div>
                <p>
                  <strong>{{ 'VOICE.PAIRING.DEEP_LINK' | translate }}</strong>
                  <br />
                  <code data-testid="pairing-link">{{ code.deep_link }}</code>
                </p>
                <p class="expires">{{ 'VOICE.PAIRING.EXPIRES' | translate: { time: (code.expires_at | date: 'shortTime') ?? '' } }}</p>
              </div>
            }
          }
        }
      </ng-container>
    </nz-modal>

    <app-voice-pin-modal [linking]="pinTarget()" (closed)="pinTarget.set(null)" (saved)="onUpdated($event, true)" />
    <app-voice-permissions-drawer [linking]="permissionsTarget()" (closed)="permissionsTarget.set(null)" (saved)="onUpdated($event, false)" />
  `,
  styles: `
    .toolbar {
      margin-bottom: 12px;
    }
    td button + button {
      margin-left: 4px;
    }
    .pairing {
      text-align: center;
    }
    .code {
      font-family: monospace;
      font-size: 32px;
      letter-spacing: 6px;
      margin: 12px 0;
    }
    .expires {
      color: rgba(0, 0, 0, 0.55);
    }
  `,
})
export class VoiceLinkingsPanelComponent implements OnInit {
  private readonly api = inject(VoiceAssistantApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly platforms = VOICE_PLATFORMS;
  protected readonly locales = VOICE_LOCALES;
  protected readonly linkings = signal<VoiceLinking[]>([]);
  protected readonly loading = signal(false);
  protected readonly linkOpen = signal(false);
  protected readonly saving = signal(false);
  protected readonly step = signal<LinkStep>('form');
  protected readonly pairing = signal<VoicePairingCode | null>(null);
  protected readonly pinTarget = signal<VoiceLinking | null>(null);
  protected readonly permissionsTarget = signal<VoiceLinking | null>(null);

  protected readonly form = this.fb.group({
    voice_platform: this.fb.control<VoicePlatform>('in_app_voice_webrtc', Validators.required),
    locale: this.fb.control<VoiceLocale>('it-CH', Validators.required),
    display_name: this.fb.control('', Validators.maxLength(160)),
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.getLinkings({ per_page: 100 }).subscribe({
      next: (response) => {
        this.linkings.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.toast.error(apiErrorText(error, this.i18n.translate('VOICE.LINKINGS.LOAD_ERROR')));
      },
    });
  }

  protected iconOf(platform: VoicePlatform): string {
    return platformIcon(platform);
  }

  protected colorOf(platform: VoicePlatform): string {
    return platformColor(platform);
  }

  protected localeKey(locale: VoiceLocale): string {
    return locale.replace('-', '_').toUpperCase();
  }

  protected stateOf(linking: VoiceLinking): string {
    return pinState(linking);
  }

  protected lockMinutes(linking: VoiceLinking): number {
    return minutesUntil(linking.pin_locked_until);
  }

  protected openLink(): void {
    this.step.set('form');
    this.pairing.set(null);
    this.form.reset({ voice_platform: 'in_app_voice_webrtc', locale: 'it-CH', display_name: '' });
    this.linkOpen.set(true);
  }

  protected closeLink(): void {
    this.linkOpen.set(false);
  }

  /** The primary button of the link dialog: the first press acts on the chosen platform, the next ones close it. */
  protected confirmLink(): void {
    if (this.step() !== 'form') {
      this.closeLink();
      return;
    }
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();

    if (usesOAuthLinking(value.voice_platform)) {
      this.step.set('oauth');
      return;
    }

    this.saving.set(true);

    if (value.voice_platform === 'apple_siri_app_shortcuts') {
      this.api.createPairingCode(value.voice_platform, value.locale).subscribe({
        next: (response) => {
          this.saving.set(false);
          this.pairing.set(response.data);
          this.step.set('pairing');
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.toast.error(apiErrorText(error, this.i18n.translate('VOICE.LINKINGS.SAVE_ERROR')));
        },
      });
      return;
    }

    this.api.createLinking({ voice_platform: value.voice_platform, locale: value.locale, display_name: value.display_name || null }).subscribe({
      next: () => {
        this.saving.set(false);
        this.linkOpen.set(false);
        this.toast.success(this.i18n.translate('VOICE.LINKINGS.LINKED_OK'));
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.toast.error(apiErrorText(error, this.i18n.translate('VOICE.LINKINGS.SAVE_ERROR')));
      },
    });
  }

  protected revoke(linking: VoiceLinking): void {
    this.api.revokeLinking(linking.id).subscribe({
      next: () => {
        this.toast.success(this.i18n.translate('VOICE.LINKINGS.REVOKED_OK'));
        this.load();
      },
      error: (error: unknown) => this.toast.error(apiErrorText(error, this.i18n.translate('VOICE.LINKINGS.SAVE_ERROR'))),
    });
  }

  protected onUpdated(updated: VoiceLinking, closePin: boolean): void {
    this.linkings.update((rows) => rows.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)));
    if (closePin) {
      this.pinTarget.set(null);
    } else {
      this.permissionsTarget.set(null);
    }
  }
}
