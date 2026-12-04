import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, PlgCatalogPlugin, PlgConsent, PlgRisk, PlgSettings } from '@core';
import { ModalComponent, TranslatePipe } from '@shared';
import { PlgConfigState, PluginDynamicConfigComponent } from './plugin-dynamic-config.component';
import {
  consentOf,
  isMajorChange,
  permissionHelpKey,
  permissionKey,
  riskColor,
  riskKey,
} from './plugins.util';

export type PlgReviewMode = 'install' | 'upgrade';

/** What the administrator confirmed: the consent to the exact scopes and hosts, the settings and the acceptance of a breaking version. */
export interface PlgReviewResult {
  consent: PlgConsent;
  settings: PlgSettings;
  acceptBreaking: boolean;
}

/**
 * The review that stands before an installation or an upgrade: every requested RBAC scope with its risk, the exact list of outbound HTTPS domains and,
 * for a new major version, the breaking change. Nothing is sent until the administrator ticks the consent (and the breaking change when there is one) and
 * confirms; the confirmation carries the consent payload the API checks against the signed manifest.
 */
@Component({
  selector: 'app-plugin-permission-review-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ModalComponent,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzTagModule,
    PluginDynamicConfigComponent,
    TranslatePipe,
  ],
  template: `
    <app-modal [(open)]="open" [heading]="heading()">
      @if (plugin(); as p) {
        <div class="review" data-test="review">
          <p>{{ 'PLUGINS.REVIEW.intro' | translate }}</p>

          @if (!p.is_verified) {
            <nz-alert
              data-test="unverified"
              nzType="warning"
              nzShowIcon
              [nzMessage]="'PLUGINS.REVIEW.unverified' | translate"
            />
          }

          @if (majorChange()) {
            <nz-alert
              data-test="breaking"
              nzType="warning"
              nzShowIcon
              [nzMessage]="'PLUGINS.REVIEW.breaking' | translate"
            />
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label
              nz-checkbox
              data-test="accept-breaking"
              [ngModel]="acceptBreaking()"
              (ngModelChange)="acceptBreaking.set($event)"
            >
              {{ 'PLUGINS.REVIEW.accept_breaking' | translate }}
            </label>
          }

          <h3>{{ 'PLUGINS.REVIEW.scopes' | translate }}</h3>
          <ul class="scopes" data-test="scopes">
            @for (permission of p.required_permissions; track permission.scope) {
              <li [attr.data-test]="'scope-' + permission.scope">
                <nz-tag [nzColor]="color(permission.risk)" [attr.data-risk]="permission.risk">
                  {{ 'PLUGINS.REVIEW.risk' | translate: { risk: riskLabel(permission.risk) } }}
                </nz-tag>
                <strong>{{ permissionLabel(permission.scope) | translate }}</strong>
                <code>{{ permission.scope }}</code>
                <p class="help">{{ permissionHelp(permission.scope) | translate }}</p>
              </li>
            }
          </ul>

          <h3>{{ 'PLUGINS.REVIEW.domains' | translate }}</h3>
          @if (p.allowed_outbound_domains.length > 0) {
            <ul class="domains" data-test="domains">
              @for (domain of p.allowed_outbound_domains; track domain) {
                <li>
                  <code>https://{{ domain }}</code>
                </li>
              }
            </ul>
          } @else {
            <p data-test="no-domains">{{ 'PLUGINS.REVIEW.no_domains' | translate }}</p>
          }

          @if (p.config_schema) {
            <h3>{{ 'PLUGINS.REVIEW.settings_title' | translate }}</h3>
            <app-plugin-dynamic-config
              [schema]="p.config_schema"
              [i18nPrefix]="p.i18n_prefix"
              [initial]="currentSettings()"
              [showSubmit]="false"
              (stateChange)="settings.set($event)"
            />
          }

          @if (error(); as message) {
            <nz-alert data-test="error" nzType="error" nzShowIcon [nzMessage]="message" />
          }

          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            nz-checkbox
            class="consent"
            data-test="consent"
            [ngModel]="consent()"
            (ngModelChange)="consent.set($event)"
          >
            {{ 'PLUGINS.REVIEW.consent' | translate }}
          </label>
        </div>
      }

      <div appModalFooter>
        <button nz-button type="button" data-test="cancel" (click)="cancel()">
          {{ 'PLUGINS.REVIEW.cancel' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="confirm"
          [disabled]="!canConfirm()"
          [nzLoading]="busy()"
          (click)="confirm()"
        >
          {{ confirmKey() | translate }}
        </button>
      </div>
    </app-modal>
  `,
  styles: `
    .scopes,
    .domains {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .scopes li {
      padding: 8px 0;
      border-bottom: 1px solid var(--ff-color-border, #e5e7eb);
    }

    .help {
      margin: 4px 0 0;
      color: var(--ff-color-text-muted, #6b7280);
    }

    .consent {
      display: block;
      margin-top: 16px;
    }
  `,
})
export class PluginPermissionReviewModalComponent {
  private readonly i18n = inject(I18nService);

  readonly open = model(false);
  readonly plugin = input<PlgCatalogPlugin | null>(null);
  readonly mode = input<PlgReviewMode>('install');
  /** The version installed now, to tell a breaking (major) upgrade. */
  readonly installedVersion = input<string | null>(null);
  /** The stored settings of an upgrade (secrets masked). */
  readonly currentSettings = input<PlgSettings>({});
  readonly busy = input(false);
  /** The translated refusal of the last attempt. */
  readonly error = input<string | null>(null);

  readonly confirmed = output<PlgReviewResult>();
  readonly cancelled = output<void>();

  protected readonly consent = signal(false);
  protected readonly acceptBreaking = signal(false);
  protected readonly settings = signal<PlgConfigState>({ payload: {}, valid: true });

  protected readonly color = riskColor;
  protected readonly permissionLabel = permissionKey;
  protected readonly permissionHelp = permissionHelpKey;

  protected readonly majorChange = computed(() => {
    const from = this.installedVersion();
    const to = this.plugin()?.version;

    return this.mode() === 'upgrade' && !!from && !!to && isMajorChange(from, to);
  });

  protected readonly heading = computed(() => {
    const plugin = this.plugin();

    if (!plugin) {
      return '';
    }

    return this.mode() === 'upgrade'
      ? this.i18n.translate('PLUGINS.REVIEW.title_upgrade', {
          name: plugin.name,
          version: plugin.version,
        })
      : this.i18n.translate('PLUGINS.REVIEW.title_install', { name: plugin.name });
  });

  protected readonly confirmKey = computed(() =>
    this.mode() === 'upgrade' ? 'PLUGINS.REVIEW.confirm_upgrade' : 'PLUGINS.REVIEW.confirm_install',
  );

  protected readonly canConfirm = computed(
    () =>
      this.plugin() !== null &&
      this.consent() &&
      (!this.majorChange() || this.acceptBreaking()) &&
      this.settings().valid &&
      !this.busy(),
  );

  constructor() {
    // Every opening starts without consent: the administrator confirms each installation and upgrade on its own.
    effect(() => {
      if (this.open()) {
        untracked(() => {
          this.consent.set(false);
          this.acceptBreaking.set(false);
        });
      }
    });
  }

  protected riskLabel(risk: PlgRisk): string {
    return this.i18n.translate(riskKey(risk));
  }

  protected cancel(): void {
    this.open.set(false);
    this.cancelled.emit();
  }

  protected confirm(): void {
    const plugin = this.plugin();

    if (!plugin || !this.canConfirm()) {
      return;
    }

    this.confirmed.emit({
      consent: consentOf(plugin),
      settings: this.settings().payload,
      acceptBreaking: this.majorChange() && this.acceptBreaking(),
    });
  }
}
