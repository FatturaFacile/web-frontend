import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PermissionsService, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { OcrInboxApiService } from './ocr-inbox-api.service';
import {
  OCR_PROVIDERS,
  OcrConfiguration,
  OcrProviderCode,
  OcrProviderSettingsPayload,
} from './ocr-inbox.models';

interface EngineForm {
  endpoint: string;
  model: string;
  languages: string;
  apiKey: string;
  apiKeySet: boolean;
}

/**
 * Extraction engines of the AI inbox. The API replaces the settings of all engines together, so every engine is sent back
 * each time; a key that was not typed is left out and stays stored. Stored keys are never sent to the browser.
 */
@Component({
  selector: 'app-ocr-settings',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .grid label {
      display: block;
    }
  `,
  template: `
    <app-page-header [title]="'PAGE_TITLE.OCR_SETTINGS' | translate"></app-page-header>
    @if (failed()) {
      <nz-alert
        class="mb-3"
        nzType="error"
        nzShowIcon
        [nzMessage]="'RES.ERR.REQUEST_FAILED' | translate"
      />
    }
    <nz-spin [nzSpinning]="busy()">
      @if (loaded()) {
        <form (ngSubmit)="save()">
          <div class="grid">
            <div>
              <label for="ocr-primary">{{ 'RES.F.primary_provider' | translate }}</label>
              <nz-select
                nzId="ocr-primary"
                name="primary"
                class="w-full"
                [ngModel]="primary()"
                (ngModelChange)="primary.set($event)"
              >
                @for (code of providers; track code) {
                  <nz-option [nzValue]="code" [nzLabel]="'RES.V.' + code | translate" />
                }
              </nz-select>
            </div>
            <div>
              <label for="ocr-fallback">{{ 'RES.F.fallback_provider' | translate }}</label>
              <nz-select
                nzId="ocr-fallback"
                name="fallback"
                class="w-full"
                nzAllowClear
                [ngModel]="fallback()"
                (ngModelChange)="fallback.set($event)"
              >
                @for (code of providers; track code) {
                  <nz-option
                    [nzValue]="code"
                    [nzLabel]="'RES.V.' + code | translate"
                    [nzDisabled]="code === primary()"
                  />
                }
              </nz-select>
            </div>
            <div>
              <label for="ocr-threshold">{{
                'RES.F.auto_confirm_confidence_threshold' | translate
              }}</label>
              <nz-input-number
                nzId="ocr-threshold"
                name="threshold"
                [nzMin]="50"
                [nzMax]="100"
                [ngModel]="threshold()"
                (ngModelChange)="threshold.set($event)"
              />
            </div>
            <div>
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label
                nz-checkbox
                name="autoConfirm"
                [ngModel]="autoConfirm()"
                (ngModelChange)="autoConfirm.set($event)"
                >{{ 'RES.F.auto_confirm_enabled' | translate }}</label
              >
            </div>
          </div>
          @for (code of providers; track code) {
            <nz-card class="mb-3" nzSize="small" [nzTitle]="'RES.V.' + code | translate">
              <div class="grid">
                <div>
                  <label [for]="'ocr-endpoint-' + code">{{ 'RES.F.endpoint' | translate }}</label>
                  <input
                    nz-input
                    type="url"
                    maxlength="255"
                    [id]="'ocr-endpoint-' + code"
                    [name]="'endpoint-' + code"
                    [ngModel]="engines()[code].endpoint"
                    (ngModelChange)="patch(code, { endpoint: $event })"
                  />
                </div>
                <div>
                  <label [for]="'ocr-model-' + code">{{ 'RES.F.model' | translate }}</label>
                  <input
                    nz-input
                    maxlength="100"
                    [id]="'ocr-model-' + code"
                    [name]="'model-' + code"
                    [ngModel]="engines()[code].model"
                    (ngModelChange)="patch(code, { model: $event })"
                  />
                </div>
                <div>
                  <label [for]="'ocr-languages-' + code">{{ 'RES.F.languages' | translate }}</label>
                  <input
                    nz-input
                    maxlength="50"
                    [id]="'ocr-languages-' + code"
                    [name]="'languages-' + code"
                    [ngModel]="engines()[code].languages"
                    (ngModelChange)="patch(code, { languages: $event })"
                  />
                </div>
                <div>
                  <label [for]="'ocr-key-' + code">{{ 'RES.F.api_key' | translate }}</label>
                  @if (engines()[code].apiKeySet) {
                    <nz-tag nzColor="green">{{ 'RES.F.api_key_set' | translate }}</nz-tag>
                  }
                  <input
                    nz-input
                    type="password"
                    autocomplete="new-password"
                    maxlength="500"
                    [id]="'ocr-key-' + code"
                    [name]="'key-' + code"
                    [ngModel]="engines()[code].apiKey"
                    (ngModelChange)="patch(code, { apiKey: $event })"
                  />
                </div>
              </div>
            </nz-card>
          }
          @if (canWrite()) {
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-testid="save-ocr-settings"
              [disabled]="!valid()"
            >
              {{ 'COMMON.SAVE' | translate }}
            </button>
          }
        </form>
      }
    </nz-spin>
  `,
})
export class OcrSettingsComponent implements OnInit {
  private readonly api = inject(OcrInboxApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly permissions = inject(PermissionsService);

  protected readonly providers = OCR_PROVIDERS;
  protected readonly canWrite = computed(() => this.permissions.canWrite('ocr_settings'));
  protected readonly loaded = signal(false);
  protected readonly busy = signal(false);
  protected readonly failed = signal(false);
  protected readonly primary = signal<OcrProviderCode>('native');
  protected readonly fallback = signal<OcrProviderCode | null>(null);
  protected readonly threshold = signal(90);
  protected readonly autoConfirm = signal(false);
  protected readonly engines = signal(this.emptyEngines());
  protected readonly valid = computed(() => this.fallback() !== this.primary());

  ngOnInit(): void {
    this.busy.set(true);
    this.api.configuration().subscribe({
      next: (res) => this.apply(res.data),
      error: () => this.fail(),
    });
  }

  protected patch(code: OcrProviderCode, change: Partial<EngineForm>): void {
    this.engines.update((all) => ({ ...all, [code]: { ...all[code], ...change } }));
  }

  protected save(): void {
    if (!this.valid()) {
      return;
    }
    this.busy.set(true);
    this.failed.set(false);
    this.api
      .saveConfiguration({
        primary_provider: this.primary(),
        fallback_provider: this.fallback(),
        provider_settings: this.payload(),
        auto_confirm_confidence_threshold: this.threshold(),
        auto_confirm_enabled: this.autoConfirm(),
      })
      .subscribe({
        next: (res) => {
          this.apply(res.data);
          this.message.success(this.i18n.instant('RES.MSG.DONE'));
        },
        error: () => this.fail(),
      });
  }

  /** Engines without any value are left out, except the ones with a stored key: leaving those out would delete the key. */
  private payload(): Partial<Record<OcrProviderCode, OcrProviderSettingsPayload>> {
    const settings: Partial<Record<OcrProviderCode, OcrProviderSettingsPayload>> = {};
    for (const code of OCR_PROVIDERS) {
      const engine = this.engines()[code];
      const key = engine.apiKey.trim();
      const entry: OcrProviderSettingsPayload = {
        endpoint: engine.endpoint.trim() || null,
        model: engine.model.trim() || null,
        languages: engine.languages.trim() || null,
        ...(key ? { api_key: key } : {}),
      };
      if (engine.apiKeySet || Object.values(entry).some((value) => value !== null)) {
        settings[code] = entry;
      }
    }
    return settings;
  }

  private apply(configuration: OcrConfiguration): void {
    const engines = this.emptyEngines();
    for (const code of OCR_PROVIDERS) {
      const stored = configuration.provider_settings[code];
      if (stored) {
        engines[code] = {
          endpoint: stored.endpoint ?? '',
          model: stored.model ?? '',
          languages: stored.languages ?? '',
          apiKey: '',
          apiKeySet: stored.api_key_set,
        };
      }
    }
    this.primary.set(configuration.primary_provider);
    this.fallback.set(configuration.fallback_provider);
    this.threshold.set(Number(configuration.auto_confirm_confidence_threshold));
    this.autoConfirm.set(configuration.auto_confirm_enabled);
    this.engines.set(engines);
    this.loaded.set(true);
    this.busy.set(false);
  }

  private fail(): void {
    this.busy.set(false);
    this.failed.set(true);
  }

  private emptyEngines(): Record<OcrProviderCode, EngineForm> {
    const empty = (): EngineForm => ({
      endpoint: '',
      model: '',
      languages: '',
      apiKey: '',
      apiKeySet: false,
    });
    return {
      native: empty(),
      tesseract: empty(),
      azure_document_intelligence: empty(),
      google_document_ai: empty(),
      aws_textract: empty(),
    };
  }
}
