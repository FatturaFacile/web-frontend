import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import { I18nCustomizerApiService } from '@core/api/i18n-customizer-api.service';
import { I18nService } from '@core/i18n/i18n.service';
import { PresetPreviewRow, TerminologyPreset } from '@core/i18n/customizer/customizer.models';
import { TranslationInspectorService } from '@core/i18n/customizer/translation-inspector.service';
import { TranslatePipe } from '@shared/pipes/translate.pipe';

/**
 * Vertical terminology presets (funeral, legal, real estate, construction...): each card shows the size of the preset per locale,
 * whether it is applied (and whether a newer version exists), a side-by-side preview of the changes, "apply" (manual edits are kept
 * unless "overwrite" is ticked) and "roll back" (restores the system texts and the manual edits the preset had replaced).
 */
@Component({
  selector: 'app-preset-manager',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-spin [nzSpinning]="loading()">
      @if (presets().length === 0 && !loading()) {
        <p>{{ 'I18N_CUSTOMIZER.PRESETS.EMPTY' | translate }}</p>
      }
      <div
        style="display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px"
      >
        @for (preset of presets(); track preset.vertical_code) {
          <nz-card [nzTitle]="preset.name_key | translate">
            @if (preset.description_key) {
              <p>{{ preset.description_key | translate }}</p>
            }
            <p>
              <nz-tag [nzColor]="preset.applied ? 'green' : 'default'">
                {{
                  (preset.applied
                    ? 'I18N_CUSTOMIZER.PRESETS.APPLIED'
                    : 'I18N_CUSTOMIZER.PRESETS.NOT_APPLIED'
                  ) | translate
                }}
              </nz-tag>
              @if (preset.application?.outdated) {
                <nz-tag nzColor="orange">{{
                  'I18N_CUSTOMIZER.PRESETS.OUTDATED' | translate
                }}</nz-tag>
              }
              @if (preset.auto_apply_on_module_activation) {
                <nz-tag>{{ 'I18N_CUSTOMIZER.PRESETS.AUTO_APPLY' | translate }}</nz-tag>
              }
            </p>
            <p>{{ 'I18N_CUSTOMIZER.PRESETS.KEYS' | translate: { total: preset.total_keys } }}</p>
            <div style="display: flex; flex-wrap: wrap; gap: 8px">
              <button nz-button (click)="openPreview(preset)">
                {{ 'I18N_CUSTOMIZER.PRESETS.PREVIEW' | translate }}
              </button>
              <button nz-button nzType="primary" [disabled]="busy()" (click)="openPreview(preset)">
                {{ 'I18N_CUSTOMIZER.PRESETS.APPLY' | translate }}
              </button>
              @if (preset.applied) {
                <button
                  nz-button
                  nzDanger
                  nz-popconfirm
                  [disabled]="busy()"
                  [nzPopconfirmTitle]="'I18N_CUSTOMIZER.PRESETS.ROLLBACK_CONFIRM' | translate"
                  (nzOnConfirm)="rollback(preset)"
                >
                  {{ 'I18N_CUSTOMIZER.PRESETS.ROLLBACK' | translate }}
                </button>
              }
            </div>
          </nz-card>
        }
      </div>
    </nz-spin>

    <nz-modal
      [nzVisible]="selected() !== null"
      [nzTitle]="'I18N_CUSTOMIZER.PRESETS.PREVIEW_TITLE' | translate"
      [nzWidth]="900"
      [nzOkText]="'I18N_CUSTOMIZER.PRESETS.APPLY' | translate"
      [nzCancelText]="'I18N_CUSTOMIZER.DRAWER.CLOSE' | translate"
      [nzOkLoading]="busy()"
      (nzOnOk)="apply()"
      (nzOnCancel)="selected.set(null)"
    >
      <ng-container *nzModalContent>
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-checkbox [ngModel]="overwrite()" (ngModelChange)="overwrite.set($event)">
          {{ 'I18N_CUSTOMIZER.PRESETS.OVERWRITE_LABEL' | translate }}
        </label>
        <p style="font-size: 12px; opacity: 0.7">
          {{ 'I18N_CUSTOMIZER.PRESETS.OVERWRITE_HELP' | translate }}
        </p>
        <nz-spin [nzSpinning]="previewLoading()">
          <nz-table #rows [nzData]="preview()" nzSize="small" [nzPageSize]="10">
            <thead>
              <tr>
                <th>{{ 'I18N_CUSTOMIZER.ADMIN.COL_KEY' | translate }}</th>
                <th>{{ 'I18N_CUSTOMIZER.EXCHANGE.COL_LOCALE' | translate }}</th>
                <th>{{ 'I18N_CUSTOMIZER.PRESETS.COL_CURRENT' | translate }}</th>
                <th>{{ 'I18N_CUSTOMIZER.PRESETS.COL_PRESET' | translate }}</th>
                <th>{{ 'I18N_CUSTOMIZER.PRESETS.COL_STATUS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows.data; track row.resource_key + row.locale_code) {
                <tr>
                  <td>
                    <code>{{ row.resource_key }}</code>
                  </td>
                  <td>{{ row.locale_code }}</td>
                  <td>{{ row.current_value }}</td>
                  <td>{{ row.preset_value }}</td>
                  <td>{{ row.status }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </ng-container>
    </nz-modal>
  `,
})
export class PresetManagerComponent implements OnInit {
  private readonly api = inject(I18nCustomizerApiService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);
  private readonly inspector = inject(TranslationInspectorService);

  readonly presets = signal<readonly TerminologyPreset[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly selected = signal<TerminologyPreset | null>(null);
  readonly preview = signal<readonly PresetPreviewRow[]>([]);
  readonly previewLoading = signal(false);
  readonly overwrite = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.presets.set((await firstValueFrom(this.api.listPresets())).data);
    } catch {
      this.message.error(this.i18n.translate('I18N_CUSTOMIZER.PRESETS.LOAD_ERROR'));
    } finally {
      this.loading.set(false);
    }
  }

  async openPreview(preset: TerminologyPreset): Promise<void> {
    this.selected.set(preset);
    this.overwrite.set(false);
    this.preview.set([]);
    this.previewLoading.set(true);
    try {
      this.preview.set((await firstValueFrom(this.api.previewPreset(preset.vertical_code))).data);
    } catch {
      this.message.error(this.i18n.translate('I18N_CUSTOMIZER.PRESETS.LOAD_ERROR'));
    } finally {
      this.previewLoading.set(false);
    }
  }

  async apply(): Promise<void> {
    const preset = this.selected();
    if (preset === null) {
      return;
    }
    await this.run(async () => {
      await firstValueFrom(this.api.applyPreset(preset.vertical_code, this.overwrite()));
      this.message.success(this.i18n.translate('I18N_CUSTOMIZER.PRESETS.APPLIED_RESULT'));
      this.selected.set(null);
    });
  }

  rollback(preset: TerminologyPreset): Promise<void> {
    return this.run(async () => {
      await firstValueFrom(this.api.rollbackPreset(preset.vertical_code));
      this.message.success(this.i18n.translate('I18N_CUSTOMIZER.PRESETS.ROLLED_BACK'));
    });
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
      await this.inspector.revalidateLoadedDictionaries();
      await this.inspector.refreshMetadata();
      await this.load();
    } catch {
      this.message.error(this.i18n.translate('I18N_CUSTOMIZER.PRESETS.ACTION_ERROR'));
    } finally {
      this.busy.set(false);
    }
  }
}
