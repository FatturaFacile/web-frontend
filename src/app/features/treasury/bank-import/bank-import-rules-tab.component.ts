import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { BsiProfile, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { BankImportRulesPanelComponent } from './bank-import-rules-panel.component';
import { BankImportProblemComponent } from './bank-import-shared.components';
import { BankImportLookup, BankImportProfilesStore } from './bank-import.stores';
import { manualSamplesOf } from './bank-import.util';

/** Value of the profile picker for the rules that belong to no profile. */
const NO_PROFILE = '';

/**
 * Rules tab: the rules of one profile (or of no profile) with the same rule form and live tester as the wizard. There is
 * no preview here, so the tester runs on sample texts the user types (one per line).
 */
@Component({
  selector: 'app-bank-import-rules-tab',
  providers: [BankImportProfilesStore],
  imports: [
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    TranslatePipe,
    BankImportProblemComponent,
    BankImportRulesPanelComponent,
  ],
  template: `
    <app-bank-import-problem [problem]="profiles.problem()" />
    <div class="toolbar">
      <div class="field">
        <label for="bi-rules-profile">{{ 'BANK_IMPORT.F.PROFILE' | translate }}</label>
        <nz-select
          nzId="bi-rules-profile"
          nzShowSearch
          class="picker"
          data-test="rules-profile"
          [ngModel]="profileId()"
          (ngModelChange)="profileId.set($event)"
        >
          <nz-option
            [nzValue]="noProfile"
            [nzLabel]="'BANK_IMPORT.F.RULES_WITHOUT_PROFILE' | translate"
          ></nz-option>
          @for (profile of profiles.profiles(); track profile.id) {
            <nz-option [nzValue]="profile.id" [nzLabel]="profile.name"></nz-option>
          }
        </nz-select>
      </div>
      @if (profile()?.is_system_preset) {
        <button
          nz-button
          type="button"
          data-test="clone-profile"
          [nzLoading]="profiles.busy()"
          (click)="clone()"
        >
          {{ 'BANK_IMPORT.BTN.CLONE_PROFILE' | translate }}
        </button>
      }
    </div>

    <div class="field samples">
      <label for="bi-rules-samples">{{ 'BANK_IMPORT.F.TEST_SAMPLES' | translate }}</label>
      <textarea
        nz-input
        id="bi-rules-samples"
        rows="4"
        data-test="manual-samples"
        [placeholder]="'BANK_IMPORT.PLACEHOLDER.TEST_SAMPLES' | translate"
        [ngModel]="samplesText()"
        (ngModelChange)="samplesText.set($event)"
      ></textarea>
      <small class="hint">{{ 'BANK_IMPORT.HINT.TEST_SAMPLES' | translate }}</small>
    </div>

    <app-bank-import-rules-panel
      [profile]="profile()"
      [samples]="samples()"
      (cloneProfile)="clone()"
    />
  `,
  styles: `
    :host {
      display: block;
    }
    .toolbar {
      display: flex;
      gap: 16px;
      align-items: flex-end;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .picker {
      min-width: 320px;
    }
    .samples {
      margin-bottom: 16px;
    }
    .hint {
      color: var(--ant-color-text-secondary, #666);
    }
  `,
})
export class BankImportRulesTabComponent implements OnInit {
  protected readonly profiles = inject(BankImportProfilesStore);
  private readonly lookup = inject(BankImportLookup);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly noProfile = NO_PROFILE;
  protected readonly profileId = signal<string>(NO_PROFILE);
  protected readonly samplesText = signal('');

  protected readonly profile = computed<BsiProfile | null>(
    () => this.profiles.profiles().find((candidate) => candidate.id === this.profileId()) ?? null,
  );
  protected readonly samples = computed(() => manualSamplesOf(this.samplesText()));

  ngOnInit(): void {
    this.lookup.loadAll();
    void this.profiles.load({});
  }

  /** The rules of a system preset cannot be changed: the user works on a copy. */
  protected async clone(): Promise<void> {
    const profile = this.profile();
    if (!profile) {
      return;
    }
    const outcome = await this.profiles.clone(profile.id);
    if (outcome.ok) {
      this.message.success(this.i18n.translate('BANK_IMPORT.MSG.profile_cloned'));
      const copy = this.profiles.profiles().at(-1);
      if (copy) {
        this.profileId.set(copy.id);
      }
    }
  }
}
