import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { VoiceAssistantApiService } from '../data-access/voice-assistant-api.service';
import { VoiceOAuthAuthorizeRequest, VoiceOAuthPlatformSetup } from '../models/voice-assistant.models';
import { apiErrorText, platformIcon } from '../voice-assistant.util';

/**
 * The consent page of the OAuth 2.0 account linking (authorization code with PKCE): the Alexa or Google app sends the signed-in user here with the
 * standard parameters; approving asks the API for the single-use code and goes back to the platform with it and with the state it sent.
 */
@Component({
  selector: 'app-voice-oauth-consent',
  imports: [TranslatePipe, NzAlertModule, NzButtonModule, NzCardModule, NzSpinModule, PageHeaderComponent],
  template: `
    <app-page-header [title]="'VOICE.LINK.TITLE' | translate" />
    <nz-card>
      <nz-spin [nzSpinning]="loading()">
        @if (invalid()) {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="'VOICE.LINK.INVALID_REQUEST' | translate" data-testid="consent-invalid" />
        } @else if (platform(); as current) {
          <p class="intro" data-testid="consent-intro">
            <i [class]="icon()" aria-hidden="true"></i>
            {{ 'VOICE.LINK.INTRO' | translate: { platform: ('VOICE.PLATFORM.' + current.platform.toUpperCase() | translate) } }}
          </p>
          <p class="note">{{ 'VOICE.LINK.SCOPE_NOTE' | translate }}</p>
          @if (error() !== '') {
            <nz-alert nzType="error" nzShowIcon [nzMessage]="error()" data-testid="consent-error" />
          }
          <div class="actions">
            <button nz-button nzType="primary" type="button" [disabled]="busy()" (click)="approve()" data-testid="consent-approve">{{ 'VOICE.LINK.APPROVE' | translate }}</button>
            <button nz-button type="button" [disabled]="busy()" (click)="deny()" data-testid="consent-deny">{{ 'VOICE.LINK.DENY' | translate }}</button>
          </div>
        }
      </nz-spin>
    </nz-card>
  `,
  styles: `
    .intro {
      font-size: 16px;
    }
    .note {
      color: rgba(0, 0, 0, 0.55);
    }
    .actions {
      display: flex;
      gap: 8px;
      margin-top: 16px;
    }
  `,
})
export class VoiceOAuthConsentComponent implements OnInit {
  private readonly api = inject(VoiceAssistantApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly document = inject(DOCUMENT);
  private readonly i18n = inject(TranslateService);

  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly platform = signal<VoiceOAuthPlatformSetup | null>(null);
  protected readonly request = signal<VoiceOAuthAuthorizeRequest | null>(null);
  protected readonly invalid = computed(() => !this.loading() && (this.request() === null || this.platform() === null));
  protected readonly icon = computed(() => {
    const current = this.platform();
    return current === null ? '' : platformIcon(current.platform);
  });

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const clientId = params.get('client_id');
    const redirectUri = params.get('redirect_uri');

    if (clientId === null || redirectUri === null || params.get('response_type') !== 'code') {
      this.loading.set(false);
      return;
    }

    const challenge = params.get('code_challenge');
    this.request.set({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: redirectUri,
      ...(params.get('state') ? { state: params.get('state') as string } : {}),
      ...(challenge ? { code_challenge: challenge, code_challenge_method: 'S256' as const } : {}),
    });

    this.api.getOAuthSetup().subscribe({
      next: (response) => {
        const match = response.data.platforms.find((entry) => entry.client_id === clientId && entry.redirect_uris.includes(redirectUri)) ?? null;
        this.platform.set(match);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(apiErrorText(error, this.i18n.translate('VOICE.LINK.ERROR')));
      },
    });
  }

  protected approve(): void {
    const request = this.request();
    if (request === null) {
      return;
    }
    this.busy.set(true);
    this.api.authorizeOAuth(request).subscribe({
      next: (response) => {
        this.document.defaultView?.location.assign(response.data.redirect_to);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.error.set(apiErrorText(error, this.i18n.translate('VOICE.LINK.ERROR')));
      },
    });
  }

  /** Back to the platform with access_denied and its own state: the redirect URI was checked against the registered ones before the page showed. */
  protected deny(): void {
    const request = this.request();
    if (request === null) {
      return;
    }
    const separator = request.redirect_uri.includes('?') ? '&' : '?';
    const state = request.state ? `&state=${encodeURIComponent(request.state)}` : '';
    this.document.defaultView?.location.assign(`${request.redirect_uri}${separator}error=access_denied${state}`);
  }
}
