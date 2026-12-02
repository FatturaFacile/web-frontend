import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AuthApiService, I18nService, MobileDevice, TwoFactorStatus } from '@core';
import { TranslatePipe } from '@shared';

/**
 * The mobile push approval as a second factor: the user picks one of the mobile devices already registered by the app
 * and lets it approve sign-ins by choosing the number shown on the sign-in screen. Turning it off affects every device.
 */
@Component({
  selector: 'app-push-approval-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, NzAlertModule, NzButtonModule, NzCardModule, NzIconModule, NzSelectModule, NzTagModule, TranslatePipe],
  template: `
    <nz-card [nzTitle]="'security.push.title' | translate">
      <p>{{ 'security.push.description' | translate }}</p>

      <div class="status">
        @if (enabled()) {
          <nz-tag nzColor="success" data-testid="push-status-on"><nz-icon nzType="check-circle" /> {{ 'security.mfa.methods.enabled' | translate }}</nz-tag>
        } @else {
          <nz-tag nzColor="default" data-testid="push-status-off"><nz-icon nzType="close-circle" /> {{ 'security.mfa.methods.disabled' | translate }}</nz-tag>
        }
      </div>

      @if (errorText(); as text) {
        <nz-alert class="gap" nzType="error" nzShowIcon [nzMessage]="text" data-testid="push-error" />
      }

      @if (enabledDevices().length > 0) {
        <ul class="devices" data-testid="push-enabled-devices">
          @for (device of enabledDevices(); track device.id) {
            <li><nz-icon nzType="mobile" /> {{ device.device_name || device.device_id }}</li>
          }
        </ul>
      }

      @if (enabled()) {
        <button nz-button nzDanger type="button" data-testid="push-disable" [nzLoading]="busy()" (click)="disable()">
          <nz-icon nzType="stop" /> {{ 'security.push.disable' | translate }}
        </button>
      } @else if (candidates().length === 0) {
        <nz-alert nzType="info" nzShowIcon [nzMessage]="'security.push.no_devices' | translate" data-testid="push-no-devices" />
      } @else {
        <label class="label" for="push-device">{{ 'security.push.pick_device' | translate }}</label>
        <nz-select id="push-device" class="picker" data-testid="push-device" [ngModel]="selected()" (ngModelChange)="selected.set($event)" [nzPlaceHolder]="'security.push.pick_device' | translate">
          @for (device of candidates(); track device.id) {
            <nz-option [nzValue]="device.device_id" [nzLabel]="device.device_name || device.device_id"></nz-option>
          }
        </nz-select>
        <button nz-button nzType="primary" type="button" data-testid="push-enable" [nzLoading]="busy()" [disabled]="selected() === null" (click)="enable()">
          <nz-icon nzType="bell" /> {{ 'security.push.enable' | translate }}
        </button>
      }
    </nz-card>
  `,
  styles: `
    .status { margin-bottom: 16px; }
    .gap { display: block; margin-bottom: 16px; }
    .devices { margin: 0 0 16px; padding-left: 20px; }
    .label { display: block; margin-bottom: 8px; }
    .picker { display: block; width: 100%; max-width: 360px; margin-bottom: 16px; }
  `,
})
export class PushApprovalCardComponent implements OnInit {
  private readonly api = inject(AuthApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly status = input<TwoFactorStatus | null>(null);
  /** The factor was turned on or off: the page reloads the status. */
  readonly changed = output<void>();

  protected readonly devices = signal<MobileDevice[]>([]);
  protected readonly selected = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly errorText = signal<string | null>(null);

  protected readonly enabledDevices = computed(() => this.devices().filter((device) => !device.is_revoked && device.push_approval_enabled === true));
  protected readonly candidates = computed(() => this.devices().filter((device) => !device.is_revoked));
  protected readonly enabled = computed(() => this.enabledDevices().length > 0 || (this.status()?.methods ?? []).includes('push'));

  ngOnInit(): void {
    this.loadDevices();
  }

  protected enable(): void {
    const deviceId = this.selected();
    if (deviceId === null) {
      return;
    }
    this.busy.set(true);
    this.errorText.set(null);
    this.api.enablePushApproval(deviceId).subscribe({
      next: () => {
        this.busy.set(false);
        this.message.success(this.i18n.translate('security.push.enabled_toast'));
        this.loadDevices();
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorText.set(this.problem(error, 'security.push.enable_failed'));
      },
    });
  }

  protected disable(): void {
    this.busy.set(true);
    this.errorText.set(null);
    this.api.disablePushApproval().subscribe({
      next: () => {
        this.busy.set(false);
        this.message.success(this.i18n.translate('security.push.disabled_toast'));
        this.loadDevices();
        this.changed.emit();
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorText.set(this.problem(error, 'security.push.disable_failed'));
      },
    });
  }

  private loadDevices(): void {
    this.api.listMobileDevices().subscribe({
      next: (response) => this.devices.set(Array.isArray(response.data) ? response.data : []),
      error: () => this.devices.set([]),
    });
  }

  private problem(error: unknown, fallbackKey: string): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error as { detail?: unknown } | null;
      if (typeof body?.detail === 'string' && body.detail !== '') {
        return body.detail;
      }
    }
    return this.i18n.translate(fallbackKey);
  }
}
