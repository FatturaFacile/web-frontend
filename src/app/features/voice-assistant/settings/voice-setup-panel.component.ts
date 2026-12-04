import { Component, inject, OnInit, signal } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { VoiceAssistantApiService } from '../data-access/voice-assistant-api.service';
import { VoiceOAuthSetup } from '../models/voice-assistant.models';
import { apiErrorText, platformIcon } from '../voice-assistant.util';

/** The values to enter in the Alexa, Google and mobile consoles for the OAuth 2.0 account linking (authorization code with PKCE), and the endpoints. */
@Component({
  selector: 'app-voice-setup-panel',
  imports: [TranslatePipe, NzButtonModule, NzCardModule, NzDescriptionsModule, NzSpinModule, NzTagModule],
  template: `
    <nz-spin [nzSpinning]="loading()">
      <p class="intro">{{ 'VOICE.SETUP.INTRO' | translate }}</p>
      @if (setup(); as current) {
        @for (platform of current.platforms; track platform.platform) {
          <nz-card class="platform" [nzTitle]="titleTpl" data-testid="setup-platform">
            <ng-template #titleTpl>
              <i [class]="iconOf(platform.platform)" aria-hidden="true"></i> {{ 'VOICE.PLATFORM.' + platform.platform.toUpperCase() | translate }}
            </ng-template>
            <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
              <nz-descriptions-item [nzTitle]="'VOICE.SETUP.CLIENT_ID' | translate">
                <code>{{ platform.client_id }}</code>
                <button nz-button nzSize="small" nzType="link" type="button" (click)="copy(platform.client_id)">{{ 'VOICE.SETUP.COPY' | translate }}</button>
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'VOICE.SETUP.AUTH_URL' | translate">
                <code>{{ platform.authorization_url }}</code>
                <button nz-button nzSize="small" nzType="link" type="button" (click)="copy(platform.authorization_url)">{{ 'VOICE.SETUP.COPY' | translate }}</button>
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'VOICE.SETUP.TOKEN_URL' | translate">
                <code>{{ platform.token_url }}</code>
                <button nz-button nzSize="small" nzType="link" type="button" (click)="copy(platform.token_url)">{{ 'VOICE.SETUP.COPY' | translate }}</button>
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'VOICE.SETUP.REDIRECT_URIS' | translate">
                @for (uri of platform.redirect_uris; track uri) {
                  <div><code>{{ uri }}</code></div>
                } @empty {
                  <span>-</span>
                }
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'VOICE.SETUP.SCOPES' | translate">
                @for (scope of platform.scopes; track scope) {
                  <nz-tag>{{ scope }}</nz-tag>
                }
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'VOICE.SETUP.PKCE' | translate">{{ platform.pkce }}</nz-descriptions-item>
            </nz-descriptions>
          </nz-card>
        }
        <nz-card [nzTitle]="'VOICE.SETUP.ENDPOINTS' | translate" data-testid="setup-endpoints">
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
            <nz-descriptions-item [nzTitle]="'VOICE.SETUP.ALEXA_WEBHOOK' | translate"><code>{{ current.webhooks.alexa }}</code></nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.SETUP.GOOGLE_WEBHOOK' | translate"><code>{{ current.webhooks.google_assistant }}</code></nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.SETUP.EXECUTE_ENDPOINT' | translate"><code>{{ current.webhooks.intents_execute }}</code></nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.SETUP.AUDIO_ENDPOINT' | translate"><code>{{ current.webhooks.audio_transcribe }}</code></nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'VOICE.SETUP.MANIFESTS_ENDPOINT' | translate"><code>{{ current.webhooks.manifests }}</code></nz-descriptions-item>
          </nz-descriptions>
        </nz-card>
      }
    </nz-spin>
  `,
  styles: `
    .intro {
      color: rgba(0, 0, 0, 0.55);
    }
    .platform {
      margin-bottom: 16px;
    }
  `,
})
export class VoiceSetupPanelComponent implements OnInit {
  private readonly api = inject(VoiceAssistantApiService);
  private readonly toast = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly setup = signal<VoiceOAuthSetup | null>(null);
  protected readonly loading = signal(false);

  ngOnInit(): void {
    this.loading.set(true);
    this.api.getOAuthSetup().subscribe({
      next: (response) => {
        this.setup.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.toast.error(apiErrorText(error, this.i18n.translate('VOICE.SETUP.LOAD_ERROR')));
      },
    });
  }

  protected iconOf(platform: Parameters<typeof platformIcon>[0]): string {
    return platformIcon(platform);
  }

  protected copy(value: string): void {
    void navigator.clipboard?.writeText(value).then(() => this.toast.success(this.i18n.translate('VOICE.SETUP.COPIED')));
  }
}
