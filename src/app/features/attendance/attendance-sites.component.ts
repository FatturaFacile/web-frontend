import { Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ATTENDANCE_JURISDICTIONS,
  AttendanceApiService,
  AttendanceGeofenceSite,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { AttendanceQrComponent } from './attendance-qr.component';
import {
  emptySiteForm,
  formToSitePayload,
  SITE_CODE_PATTERN,
  siteToForm,
} from './attendance-profile.util';
import { enumKey, errorMessage } from './attendance.util';

/** Geofence sites: where an employee can punch, the Wi-Fi networks that verify it, and the kiosk / terminal tokens. */
@Component({
  selector: 'app-attendance-sites',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    AttendanceQrComponent,
    NzAlertModule,
    NzButtonModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  styles: `
    .toolbar {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 12px;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .switch-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .token {
      display: block;
      padding: 12px;
      margin: 12px 0;
      border: 1px dashed var(--ant-border-color-base, #d9d9d9);
      border-radius: 6px;
      font-family: monospace;
      word-break: break-all;
      user-select: all;
    }
  `,
  template: `
    <div class="toolbar">
      <button nz-button nzType="primary" data-test="new-site" (click)="openForm(null)">
        {{ 'ATTENDANCE.SITE_NEW' | translate }}
      </button>
    </div>

    @if (loadFailure(); as failure) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="describe(failure)"></nz-alert>
    }

    <nz-table
      nzSize="small"
      [nzData]="sites()"
      [nzLoading]="loading()"
      [nzShowPagination]="false"
      [nzPageSize]="200"
      [nzNoResult]="'ATTENDANCE.SITE_NONE' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'ATTENDANCE.SITE_NAME' | translate }}</th>
          <th>{{ 'ATTENDANCE.SITE_CODE' | translate }}</th>
          <th>{{ 'ATTENDANCE.SITE_COUNTRY' | translate }}</th>
          <th>{{ 'ATTENDANCE.SITE_RADIUS' | translate }}</th>
          <th>{{ 'ATTENDANCE.SITE_WIFI' | translate }}</th>
          <th>{{ 'ATTENDANCE.SITE_TOKEN' | translate }}</th>
          <th>{{ 'ATTENDANCE.COL_STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (site of sites(); track site.id) {
          <tr data-test="site-row">
            <td>{{ site.name }}</td>
            <td>{{ site.code }}</td>
            <td>{{ countryKey(site.country_code) | translate }}</td>
            <td>{{ 'ATTENDANCE.METERS' | translate: { value: site.radius_meters } }}</td>
            <td>{{ site.allowed_wifi_ssids.join(', ') }}</td>
            <td>
              @if (site.has_kiosk_token) {
                <nz-tag nzColor="green">{{ 'ATTENDANCE.SITE_TOKEN_ACTIVE' | translate }}</nz-tag>
              } @else {
                <nz-tag>{{ 'ATTENDANCE.SITE_TOKEN_NONE' | translate }}</nz-tag>
              }
            </td>
            <td>
              <nz-tag [nzColor]="site.is_active ? 'green' : 'default'">{{
                (site.is_active ? 'ATTENDANCE.ACTIVE' : 'ATTENDANCE.INACTIVE') | translate
              }}</nz-tag>
            </td>
            <td>
              <div class="actions">
                <button nz-button nzSize="small" data-test="edit-site" (click)="openForm(site)">
                  {{ 'ATTENDANCE.EDIT' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  data-test="issue-token"
                  nz-popconfirm
                  [nzPopconfirmTitle]="
                    (site.has_kiosk_token
                      ? 'ATTENDANCE.SITE_TOKEN_REPLACE_CONFIRM'
                      : 'ATTENDANCE.SITE_TOKEN_ISSUE_CONFIRM'
                    ) | translate
                  "
                  (nzOnConfirm)="issueToken(site)"
                >
                  {{ 'ATTENDANCE.SITE_TOKEN_ISSUE' | translate }}
                </button>
                @if (site.has_kiosk_token) {
                  <button
                    nz-button
                    nzSize="small"
                    data-test="revoke-token"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'ATTENDANCE.SITE_TOKEN_REVOKE_CONFIRM' | translate"
                    (nzOnConfirm)="revokeToken(site)"
                  >
                    {{ 'ATTENDANCE.SITE_TOKEN_REVOKE' | translate }}
                  </button>
                }
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  data-test="delete-site"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'ATTENDANCE.SITE_DELETE_CONFIRM' | translate"
                  (nzOnConfirm)="remove(site)"
                >
                  {{ 'ATTENDANCE.DELETE' | translate }}
                </button>
              </div>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'ATTENDANCE.SITE_TITLE' | translate"
      [nzOkText]="'ATTENDANCE.SAVE' | translate"
      [nzCancelText]="'ATTENDANCE.CANCEL' | translate"
      [nzOkDisabled]="form.invalid || saving()"
      [nzOkLoading]="saving()"
      (nzOnCancel)="formOpen.set(false)"
      (nzOnOk)="save()"
    >
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="form">
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="site-name">{{
                'ATTENDANCE.SITE_NAME' | translate
              }}</nz-form-label>
              <nz-form-control>
                <input nz-input id="site-name" maxlength="160" formControlName="name" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="site-code">{{
                'ATTENDANCE.SITE_CODE' | translate
              }}</nz-form-label>
              <nz-form-control [nzErrorTip]="'ATTENDANCE.SITE_CODE_HINT' | translate">
                <input nz-input id="site-code" maxlength="40" formControlName="code" />
              </nz-form-control>
            </nz-form-item>
          </div>
          <nz-form-item>
            <nz-form-label nzFor="site-address">{{
              'ATTENDANCE.SITE_ADDRESS' | translate
            }}</nz-form-label>
            <nz-form-control>
              <input nz-input id="site-address" maxlength="255" formControlName="address" />
            </nz-form-control>
          </nz-form-item>
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="site-country">{{
                'ATTENDANCE.SITE_COUNTRY' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-select nzId="site-country" formControlName="countryCode">
                  @for (country of countries; track country) {
                    <nz-option
                      [nzValue]="country"
                      [nzLabel]="countryKey(country) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="site-radius">{{
                'ATTENDANCE.SITE_RADIUS' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-input-number
                  nzId="site-radius"
                  formControlName="radiusMeters"
                  [nzMin]="10"
                  [nzMax]="5000"
                  [nzStep]="10"
                ></nz-input-number>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="site-latitude">{{
                'ATTENDANCE.SITE_LATITUDE' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-input-number
                  nzId="site-latitude"
                  formControlName="latitude"
                  [nzMin]="-90"
                  [nzMax]="90"
                  [nzStep]="0.0001"
                  [nzPrecision]="6"
                ></nz-input-number>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="site-longitude">{{
                'ATTENDANCE.SITE_LONGITUDE' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-input-number
                  nzId="site-longitude"
                  formControlName="longitude"
                  [nzMin]="-180"
                  [nzMax]="180"
                  [nzStep]="0.0001"
                  [nzPrecision]="6"
                ></nz-input-number>
              </nz-form-control>
            </nz-form-item>
          </div>
          <nz-form-item>
            <nz-form-label nzFor="site-wifi">{{
              'ATTENDANCE.SITE_WIFI' | translate
            }}</nz-form-label>
            <nz-form-control [nzExtra]="'ATTENDANCE.SITE_WIFI_HINT' | translate">
              <nz-select
                nzId="site-wifi"
                nzMode="tags"
                formControlName="wifiSsids"
                [nzMaxMultipleCount]="20"
              ></nz-select>
            </nz-form-control>
          </nz-form-item>
          <label class="switch-row" for="site-active">
            <nz-switch nzId="site-active" formControlName="isActive"></nz-switch>
            {{ 'ATTENDANCE.ACTIVE' | translate }}
          </label>
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="issued() !== null"
      [nzTitle]="'ATTENDANCE.TOKEN_TITLE' | translate"
      [nzFooter]="tokenFooter"
      (nzOnCancel)="closeToken()"
    >
      <ng-container *nzModalContent>
        <nz-alert
          nzType="warning"
          nzShowIcon
          [nzMessage]="'ATTENDANCE.TOKEN_ONCE' | translate"
        ></nz-alert>
        <code
          class="token"
          data-test="token"
          [attr.aria-label]="'ATTENDANCE.TOKEN_TITLE' | translate"
          >{{ issued()?.token }}</code
        >
        @if (issued(); as token) {
          <app-attendance-qr
            data-test="token-qr"
            [value]="token.token"
            [label]="'ATTENDANCE.TOKEN_QR' | translate"
          ></app-attendance-qr>
        }
        <p>{{ 'ATTENDANCE.TOKEN_USE' | translate: { site: issued()?.site ?? '' } }}</p>
      </ng-container>
      <ng-template #tokenFooter>
        <button nz-button data-test="copy-token" (click)="copyToken()">
          {{ 'ATTENDANCE.TOKEN_COPY' | translate }}
        </button>
        <button nz-button nzType="primary" (click)="closeToken()">
          {{ 'ATTENDANCE.CLOSE' | translate }}
        </button>
      </ng-template>
    </nz-modal>
  `,
})
export class AttendanceSitesComponent implements OnInit {
  private readonly api = inject(AttendanceApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly countries = ATTENDANCE_JURISDICTIONS;
  readonly sites = signal<AttendanceGeofenceSite[]>([]);
  readonly loading = signal(false);
  readonly loadFailure = signal<unknown>(null);
  readonly saving = signal(false);
  readonly formOpen = signal(false);
  readonly editing = signal<AttendanceGeofenceSite | null>(null);
  /** The one-time token of a site: shown once and forgotten when the dialog closes. */
  readonly issued = signal<{ site: string; token: string } | null>(null);

  readonly form = this.fb.group({
    name: this.fb.control('', [Validators.required, Validators.maxLength(160)]),
    code: this.fb.control('', [
      Validators.required,
      Validators.maxLength(40),
      Validators.pattern(SITE_CODE_PATTERN),
    ]),
    address: this.fb.control('', Validators.maxLength(255)),
    countryCode: this.fb.control<'CH' | 'IT'>('CH', Validators.required),
    latitude: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(-90),
      Validators.max(90),
    ]),
    longitude: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(-180),
      Validators.max(180),
    ]),
    radiusMeters: this.fb.control(150, [
      Validators.required,
      Validators.min(10),
      Validators.max(5000),
    ]),
    wifiSsids: this.fb.control<string[]>([]),
    isActive: this.fb.control(true),
  });

  ngOnInit(): void {
    void this.load();
  }

  countryKey(country: string): string {
    return enumKey('JURISDICTION', country);
  }

  describe(error: unknown): string {
    return errorMessage(error, (key, params) => this.translate.instant(key, params));
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.loadFailure.set(null);
    try {
      const response = await firstValueFrom(this.api.getSites());
      this.sites.set(response.data);
    } catch (error) {
      this.loadFailure.set(error);
    } finally {
      this.loading.set(false);
    }
  }

  openForm(site: AttendanceGeofenceSite | null): void {
    this.editing.set(site);
    this.form.reset(site ? siteToForm(site) : emptySiteForm());
    this.formOpen.set(true);
  }

  async save(): Promise<void> {
    const raw = this.form.getRawValue();
    const payload = formToSitePayload(raw);
    if (payload === null || this.form.invalid) {
      return;
    }
    const editing = this.editing();
    this.saving.set(true);
    try {
      await firstValueFrom(
        editing ? this.api.updateSite(editing.id, payload) : this.api.createSite(payload),
      );
      this.formOpen.set(false);
      this.message.success(this.translate.instant('ATTENDANCE.MSG_SITE_SAVED'));
      await this.load();
    } catch (error) {
      this.message.error(this.describe(error));
    } finally {
      this.saving.set(false);
    }
  }

  async remove(site: AttendanceGeofenceSite): Promise<void> {
    try {
      await firstValueFrom(this.api.deleteSite(site.id));
      this.message.success(this.translate.instant('ATTENDANCE.MSG_SITE_DELETED'));
      await this.load();
    } catch (error) {
      this.message.error(this.describe(error));
    }
  }

  async issueToken(site: AttendanceGeofenceSite): Promise<void> {
    try {
      const response = await firstValueFrom(this.api.issueKioskToken(site.id));
      this.issued.set({ site: response.data.site.name, token: response.data.kiosk_token });
      await this.load();
    } catch (error) {
      this.message.error(this.describe(error));
    }
  }

  async revokeToken(site: AttendanceGeofenceSite): Promise<void> {
    try {
      await firstValueFrom(this.api.revokeKioskToken(site.id));
      this.message.success(this.translate.instant('ATTENDANCE.MSG_TOKEN_REVOKED'));
      await this.load();
    } catch (error) {
      this.message.error(this.describe(error));
    }
  }

  async copyToken(): Promise<void> {
    const token = this.issued()?.token;
    if (!token) {
      return;
    }
    try {
      await navigator.clipboard.writeText(token);
      this.message.success(this.translate.instant('ATTENDANCE.MSG_TOKEN_COPIED'));
    } catch {
      this.message.warning(this.translate.instant('ATTENDANCE.MSG_TOKEN_COPY_FAILED'));
    }
  }

  /** The token is shown once: closing the dialog forgets it. */
  closeToken(): void {
    this.issued.set(null);
  }
}
