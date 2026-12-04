import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { TranslationInspectorService } from '@core/i18n/customizer/translation-inspector.service';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { DictionaryExplorerComponent } from './dictionary-explorer.component';
import { ImportExportPanelComponent } from './import-export-panel.component';
import { PresetManagerComponent } from './preset-manager.component';

/** Terminology and translations: dictionary explorer, vertical presets and import/export, for owners, administrators and consultants. */
@Component({
  selector: 'app-i18n-customizer-admin-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NzTabsModule,
    TranslatePipe,
    DictionaryExplorerComponent,
    PresetManagerComponent,
    ImportExportPanelComponent,
  ],
  template: `
    <h1>{{ 'I18N_CUSTOMIZER.TITLE' | translate }}</h1>
    <p>{{ 'I18N_CUSTOMIZER.SUBTITLE' | translate }}</p>
    @if (inspector.canEdit()) {
      <nz-tabs>
        <nz-tab [nzTitle]="'I18N_CUSTOMIZER.ADMIN.TAB_DICTIONARY' | translate">
          <ng-template nz-tab><app-dictionary-explorer /></ng-template>
        </nz-tab>
        <nz-tab [nzTitle]="'I18N_CUSTOMIZER.ADMIN.TAB_PRESETS' | translate">
          <ng-template nz-tab><app-preset-manager /></ng-template>
        </nz-tab>
        <nz-tab [nzTitle]="'I18N_CUSTOMIZER.ADMIN.TAB_EXCHANGE' | translate">
          <ng-template nz-tab><app-import-export-panel /></ng-template>
        </nz-tab>
      </nz-tabs>
    }
  `,
})
export class I18nCustomizerAdminPageComponent {
  readonly inspector = inject(TranslationInspectorService);
}
