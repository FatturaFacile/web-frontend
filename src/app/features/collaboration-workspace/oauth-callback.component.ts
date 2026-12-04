import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzResultModule } from 'ng-zorro-antd/result';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { CollaborationIntegrationService } from './data-access/collaboration-integration.service';
import { apiErrorText, OAUTH_PENDING_KEY, PendingOAuth } from './collaboration-workspace.util';

/**
 * Where the provider sends the browser back after the consent: it posts the authorisation code and the anti CSRF state to the API (which checks the state
 * is the one it issued to this user, once) and returns to the collaboration page.
 */
@Component({
  selector: 'app-collaboration-oauth-callback',
  imports: [NzAlertModule, NzButtonModule, NzResultModule, NzSpinModule, TranslatePipe],
  template: `
    @if (failure(); as message) {
      <nz-result nzStatus="error" [nzTitle]="'COLLAB_WS_UI.CALLBACK.FAILED' | translate" [nzSubTitle]="message" data-testid="callback-failed">
        <div nz-result-extra>
          <button nz-button nzType="primary" type="button" (click)="back()" data-testid="callback-back">{{ 'COLLAB_WS_UI.CALLBACK.BACK' | translate }}</button>
        </div>
      </nz-result>
    } @else {
      <nz-spin [nzSpinning]="true" [nzTip]="'COLLAB_WS_UI.CALLBACK.WORKING' | translate">
        <div class="placeholder"></div>
      </nz-spin>
    }
  `,
  styles: `
    .placeholder {
      min-height: 240px;
    }
  `,
})
export class CollaborationOAuthCallbackComponent implements OnInit {
  private readonly api = inject(CollaborationIntegrationService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly translate = inject(TranslateService);

  protected readonly failure = signal<string | null>(null);

  ngOnInit(): void {
    const query = this.route.snapshot.queryParamMap;
    const code = query.get('code');
    const state = query.get('state');
    const pending = this.readPending();

    sessionStorage.removeItem(OAUTH_PENDING_KEY);

    if (query.get('error') !== null || code === null || state === null || pending === null || pending.state !== state) {
      this.failure.set(query.get('error_description') ?? this.translate.instant('COLLAB_WS_UI.CALLBACK.INVALID'));
      return;
    }

    this.api.completeOAuth(pending.platform, { code, state, purpose: pending.purpose }).subscribe({
      next: () => void this.router.navigate(['/integrations/collaboration']),
      error: (error: unknown) => this.failure.set(apiErrorText(error, this.translate.instant('COLLAB_WS_UI.CALLBACK.INVALID'))),
    });
  }

  protected back(): void {
    void this.router.navigate(['/integrations/collaboration']);
  }

  private readPending(): PendingOAuth | null {
    try {
      const raw = sessionStorage.getItem(OAUTH_PENDING_KEY);
      return raw === null ? null : (JSON.parse(raw) as PendingOAuth);
    } catch {
      return null;
    }
  }
}
