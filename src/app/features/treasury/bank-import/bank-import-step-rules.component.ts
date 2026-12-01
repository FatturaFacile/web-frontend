import { Component, computed, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { BankImportProblemComponent } from './bank-import-shared.components';
import { BankImportRulesPanelComponent } from './bank-import-rules-panel.component';
import { BankImportProfilesStore, BankImportWizardStore } from './bank-import.stores';
import { testSamplesOf } from './bank-import.util';

/**
 * Step 3: the rules of the chosen profile. The live tester of the rule form runs on the lines of the current preview, so
 * the preview is read when the step opens (and again when the rules change, in the next step).
 */
@Component({
  selector: 'app-bank-import-step-rules',
  providers: [BankImportProfilesStore],
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzSpinModule,
    TranslatePipe,
    BankImportProblemComponent,
    BankImportRulesPanelComponent,
  ],
  template: `
    <app-bank-import-problem [problem]="wizard.problem()" />
    <app-bank-import-problem [problem]="profiles.problem()" />

    @if (wizard.profile()?.is_system_preset) {
      <nz-alert
        class="alert"
        nzShowIcon
        nzType="info"
        data-test="preset-readonly"
        [nzMessage]="'BANK_IMPORT.HINT.PRESET_RULES_READONLY' | translate"
      >
      </nz-alert>
      <button
        nz-button
        type="button"
        class="clone"
        data-test="clone-profile"
        [nzLoading]="profiles.busy()"
        (click)="clone()"
      >
        {{ 'BANK_IMPORT.BTN.CLONE_PROFILE' | translate }}
      </button>
    }

    <nz-spin [nzSpinning]="wizard.previewBusy()">
      <p class="hint" data-test="samples-hint">
        {{ 'BANK_IMPORT.HINT.TESTER_SAMPLES' | translate: { count: samples().length } }}
        <button nz-button nzSize="small" type="button" (click)="refresh()">
          {{ 'BANK_IMPORT.BTN.REFRESH_PREVIEW' | translate }}
        </button>
      </p>
      <app-bank-import-rules-panel
        [profile]="wizard.profile()"
        [samples]="samples()"
        (changed)="onRulesChanged()"
        (cloneProfile)="clone()"
      />
    </nz-spin>
  `,
  styles: `
    :host {
      display: block;
    }
    .alert {
      margin-bottom: 12px;
    }
    .clone {
      margin-bottom: 12px;
    }
    .hint {
      color: var(--ant-color-text-secondary, #666);
      margin-bottom: 12px;
    }
  `,
})
export class BankImportStepRulesComponent implements OnInit {
  protected readonly wizard = inject(BankImportWizardStore);
  protected readonly profiles = inject(BankImportProfilesStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly samples = computed(() => testSamplesOf(this.wizard.lines()));

  ngOnInit(): void {
    if (!this.wizard.preview() || this.wizard.previewStale()) {
      void this.wizard.runPreview();
    }
  }

  protected refresh(): void {
    void this.wizard.runPreview();
  }

  protected onRulesChanged(): void {
    // The next preview applies the new rules.
    this.wizard.markStale();
  }

  /** The rules of a system preset cannot be changed: the user works on a copy of the profile. */
  protected async clone(): Promise<void> {
    const profile = this.wizard.profile();
    if (!profile) {
      return;
    }
    const outcome = await this.profiles.clone(profile.id);
    if (outcome.ok) {
      const copy = this.profiles.profiles().at(-1) ?? null;
      this.message.success(this.i18n.translate('BANK_IMPORT.MSG.profile_cloned'));
      if (copy) {
        this.wizard.selectProfile(copy);
        void this.wizard.runPreview();
      }
    }
  }
}
