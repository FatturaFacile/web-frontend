import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AuthStore } from '@core/auth/auth.store';
import { I18nService } from '@core/i18n/i18n.service';
import { SandboxDemoApi } from '../data-access/sandbox-demo-api.service';
import { SinkholePage, SinkholeQuery } from '../models/sandbox-demo.models';
import { badgeColor, formatCountdown } from '../sandbox-demo.util';
import { SandboxDemoStore } from '../store/sandbox-demo.store';
import { SinkholeLogsDrawerComponent } from './sinkhole-logs-drawer.component';
import { Observable } from 'rxjs';

/**
 * Persistent banner of the main layout while the active tenant is a sandbox (demo or staging copy): badge, message,
 * expiry countdown, sink-hole indicator, persona switcher and reset. It renders nothing for a production tenant.
 */
@Component({
  selector: 'app-demo-banner',
  imports: [FormsModule, NzButtonModule, NzModalModule, NzSegmentedModule, NzTagModule, SinkholeLogsDrawerComponent],
  template: `
    @if (demo.current(); as status) {
      <section
        class="demo-banner"
        [class.demo-banner--collapsed]="demo.collapsed()"
        [class.demo-banner--staging]="isStaging()"
        role="region"
        [attr.aria-label]="demo.t('banner.title')"
        data-testid="demo-banner"
      >
        <nz-tag class="demo-banner__badge" [nzColor]="color()" data-testid="demo-banner-badge">{{
          status.badge_label
        }}</nz-tag>

        @if (!demo.collapsed()) {
          <span class="demo-banner__message" data-testid="demo-banner-message">{{ status.banner_message }}</span>
        }

        @if (status.expires_at) {
          <span class="demo-banner__ttl" data-testid="demo-banner-ttl">
            @if (demo.expired()) {
              {{ demo.t('banner.expired') }}
            } @else {
              {{ demo.t('banner.ttl_label') }} <strong>{{ countdown() }}</strong>
            }
          </span>
        }

        @if (!demo.collapsed()) {
          @if (demo.sinkholeActive()) {
            <button
              type="button"
              class="demo-banner__sinkhole"
              [attr.title]="sinkholeTooltip()"
              [attr.aria-label]="sinkholeTooltip()"
              (click)="openSinkhole()"
              data-testid="demo-banner-sinkhole"
            >
              <i class="fa-solid fa-shield-halved" aria-hidden="true"></i>
              {{ demo.t('banner.sinkhole_active') }}
              <span class="demo-banner__count" data-testid="demo-banner-sinkhole-count">{{
                demo.sinkholeCount()
              }}</span>
            </button>
          }

          @if (status.personas.length > 1) {
            <span class="demo-banner__persona" data-testid="demo-banner-personas">
              <span class="demo-banner__persona-label">{{ demo.t('banner.persona_label') }}</span>
              <nz-segmented
                nzSize="small"
                [nzOptions]="personaOptions()"
                [nzDisabled]="demo.busy() !== null"
                [ngModel]="status.active_persona"
                (nzValueChange)="switchPersona($event)"
                [attr.aria-label]="demo.t('banner.persona_label')"
              ></nz-segmented>
            </span>
          }

          @if (status.can_reset) {
            <button
              nz-button
              nzSize="small"
              nzDanger
              type="button"
              [nzLoading]="demo.busy() === 'reset'"
              (click)="resetOpen.set(true)"
              data-testid="demo-banner-reset"
            >
              {{ demo.t('banner.reset_button') }}
            </button>
          }
        }

        <button
          type="button"
          class="demo-banner__toggle"
          [attr.aria-expanded]="!demo.collapsed()"
          [attr.aria-label]="demo.collapsed() ? demo.t('banner.expand') : demo.t('banner.collapse')"
          [attr.title]="demo.collapsed() ? demo.t('banner.expand') : demo.t('banner.collapse')"
          (click)="demo.toggleCollapsed()"
          data-testid="demo-banner-toggle"
        >
          <i
            class="fa-solid"
            [class.fa-chevron-down]="demo.collapsed()"
            [class.fa-chevron-up]="!demo.collapsed()"
            aria-hidden="true"
          ></i>
        </button>
      </section>

      <nz-modal
        [nzVisible]="resetOpen()"
        [nzTitle]="demo.t('reset.title')"
        [nzOkText]="demo.t('reset.confirm')"
        [nzCancelText]="demo.t('reset.cancel')"
        [nzOkLoading]="demo.busy() === 'reset'"
        nzOkDanger
        (nzOnOk)="confirmReset()"
        (nzOnCancel)="resetOpen.set(false)"
      >
        <ng-container *nzModalContent>
          <p data-testid="demo-reset-body">{{ demo.t('reset.body') }}</p>
        </ng-container>
      </nz-modal>

      @defer (when sinkholeRequested()) {
        <app-sinkhole-logs-drawer [(visible)]="sinkholeOpen" [loader]="loadLogs" />
      }
    }
  `,
  styles: [
    `
      :host {
        display: block;
        position: sticky;
        top: 0;
        z-index: 20;
      }
      .demo-banner {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 16px;
        padding: 6px 16px;
        background: rgba(245, 34, 45, 0.12);
        border-bottom: 2px solid #f5222d;
      }
      .demo-banner--staging {
        background: rgba(250, 140, 22, 0.14);
        border-bottom-color: #fa8c16;
      }
      .demo-banner--collapsed {
        padding-block: 2px;
      }
      .demo-banner__badge {
        margin: 0;
        font-weight: 600;
      }
      .demo-banner__message {
        flex: 1 1 260px;
        min-width: 0;
      }
      .demo-banner__ttl {
        margin-left: auto;
        font-variant-numeric: tabular-nums;
      }
      .demo-banner__message + .demo-banner__ttl {
        margin-left: 0;
      }
      .demo-banner__sinkhole,
      .demo-banner__toggle {
        border: 0;
        background: transparent;
        color: inherit;
        cursor: pointer;
        padding: 4px 8px;
        min-height: 28px;
        border-radius: 4px;
      }
      .demo-banner__sinkhole:hover,
      .demo-banner__toggle:hover {
        background: rgba(0, 0, 0, 0.08);
      }
      .demo-banner__sinkhole:focus-visible,
      .demo-banner__toggle:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 1px;
      }
      .demo-banner__count {
        display: inline-block;
        min-width: 20px;
        padding: 0 6px;
        border-radius: 10px;
        background: #1677ff;
        color: #fff;
        text-align: center;
        font-size: 12px;
      }
      .demo-banner__persona {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      .demo-banner__toggle {
        margin-left: auto;
      }
      .demo-banner__ttl ~ .demo-banner__toggle {
        margin-left: 0;
      }
    `,
  ],
})
export class DemoBannerComponent {
  protected readonly demo = inject(SandboxDemoStore);
  private readonly authStore = inject(AuthStore);
  private readonly i18n = inject(I18nService);
  private readonly api = inject(SandboxDemoApi);

  protected readonly resetOpen = signal(false);
  protected readonly sinkholeOpen = signal(false);
  protected readonly sinkholeRequested = signal(false);

  protected readonly color = computed(() => badgeColor(this.demo.current()?.badge_code ?? ''));
  protected readonly isStaging = computed(() => (this.demo.current()?.badge_code ?? '').startsWith('STAGING_SANDBOX'));
  protected readonly countdown = computed(() => formatCountdown(this.demo.remainingSeconds() ?? 0));
  protected readonly sinkholeTooltip = computed(() =>
    this.demo.t('banner.sinkhole_tooltip', { count: this.demo.sinkholeCount() }),
  );
  protected readonly personaOptions = computed(() =>
    this.demo.personas().map((persona) => ({ label: persona.label, value: persona.code })),
  );

  /** Asks the API whether the tenant is a sandbox after login, on tenant switch, on language change and at app start. */
  private readonly sync = effect(() => {
    const authenticated = this.authStore.isAuthenticated();
    this.authStore.activeTenantId();
    this.i18n.currentLanguage();
    untracked(() => {
      if (authenticated) {
        void this.demo.refreshCurrent();
      } else {
        this.demo.clearCurrent();
      }
    });
  });

  protected readonly loadLogs = (query: SinkholeQuery): Observable<SinkholePage> =>
    this.api.getCurrentSinkholeLogs(query);

  protected openSinkhole(): void {
    this.sinkholeRequested.set(true);
    this.sinkholeOpen.set(true);
  }

  protected switchPersona(value: string | number): void {
    void this.demo.switchPersona(String(value));
  }

  protected async confirmReset(): Promise<void> {
    const done = await this.demo.reset();
    if (done) {
      this.resetOpen.set(false);
    }
  }
}
