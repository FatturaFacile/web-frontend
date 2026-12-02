import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { TranslatePipe } from '@shared';
import {
  BankImportEnumPipe,
  BankImportProblemComponent,
  BankImportProfileDescriptionPipe,
} from './bank-import-shared.components';
import {
  BankImportLookup,
  BankImportProfilesStore,
  BankImportWizardStore,
} from './bank-import.stores';
import { ACCEPT_ATTRIBUTE, fileRefusal, FileRefusal, providerColor } from './bank-import.util';

/** Value of the "auto-detect / custom" option of the profile picker (a real profile never has an empty id). */
const AUTO_PROFILE = '';

/** Step 1: bank account, profile or preset (or auto-detect) and the statement file. Nothing is sent to the API here. */
@Component({
  selector: 'app-bank-import-step-source',
  providers: [BankImportProfilesStore],
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzIconModule,
    NzSelectModule,
    NzTagModule,
    NzUploadModule,
    TranslatePipe,
    BankImportEnumPipe,
    BankImportProblemComponent,
    BankImportProfileDescriptionPipe,
  ],
  template: `
    <div class="grid">
      <div class="field">
        <label for="bi-source-account">{{ 'BANK_IMPORT.F.BANK_ACCOUNT' | translate }}</label>
        <nz-select
          nzId="bi-source-account"
          nzShowSearch
          data-test="account-select"
          [nzPlaceHolder]="'BANK_IMPORT.PLACEHOLDER.BANK_ACCOUNT' | translate"
          [ngModel]="wizard.bankAccountId()"
          (ngModelChange)="wizard.setBankAccount($event)"
        >
          @for (account of lookup.bankAccounts(); track account.id) {
            <nz-option
              [nzValue]="account.id"
              [nzLabel]="account.bank_name + ' ' + account.iban"
            ></nz-option>
          }
        </nz-select>
        @if (!wizard.bankAccountId()) {
          <small class="hint">{{ 'BANK_IMPORT.HINT.ACCOUNT_REQUIRED' | translate }}</small>
        }
      </div>

      <div class="field">
        <label for="bi-source-profile">{{ 'BANK_IMPORT.F.PROFILE' | translate }}</label>
        <nz-select
          nzId="bi-source-profile"
          nzShowSearch
          data-test="profile-select"
          [ngModel]="profileValue()"
          (ngModelChange)="chooseProfile($event)"
        >
          <nz-option
            [nzValue]="auto"
            [nzLabel]="'BANK_IMPORT.F.PROFILE_AUTO' | translate"
          ></nz-option>
          @if (profiles.own().length > 0) {
            <nz-option-group [nzLabel]="'BANK_IMPORT.F.PROFILE_GROUP_OWN' | translate">
              @for (profile of profiles.own(); track profile.id) {
                <nz-option [nzValue]="profile.id" [nzLabel]="profile.name"></nz-option>
              }
            </nz-option-group>
          }
          @if (profiles.presets().length > 0) {
            <nz-option-group [nzLabel]="'BANK_IMPORT.F.PROFILE_GROUP_PRESETS' | translate">
              @for (profile of profiles.presets(); track profile.id) {
                <nz-option [nzValue]="profile.id" [nzLabel]="profile.name"></nz-option>
              }
            </nz-option-group>
          }
        </nz-select>
        @if (wizard.profile(); as profile) {
          <div class="profile-card" data-test="profile-card">
            <nz-tag [nzColor]="providerColor(profile.provider_type)">
              {{ profile.provider_type | biEnum: 'PROVIDER_TYPE' }}
            </nz-tag>
            <nz-tag>{{ profile.file_format | biEnum: 'FILE_FORMAT' }}</nz-tag>
            @if (profile.is_system_preset) {
              <nz-tag nzColor="default">{{ 'BANK_IMPORT.TAG.SYSTEM' | translate }}</nz-tag>
            }
            <span class="description">{{ profile | biProfileDescription }}</span>
          </div>
        } @else {
          <small class="hint">{{ 'BANK_IMPORT.HINT.PROFILE_AUTO' | translate }}</small>
        }
      </div>
    </div>

    <app-bank-import-problem [problem]="profiles.problem()" />

    <h3 class="section">{{ 'BANK_IMPORT.TITLE.UPLOAD' | translate }}</h3>
    <nz-upload
      nzType="drag"
      data-test="upload"
      [nzAccept]="accept"
      [nzShowUploadList]="false"
      [nzBeforeUpload]="beforeUpload"
    >
      <p class="ant-upload-drag-icon"><nz-icon nzType="inbox" /></p>
      <p class="ant-upload-text">{{ 'BANK_IMPORT.HINT.UPLOAD' | translate }}</p>
      <p class="ant-upload-hint">
        {{ 'BANK_IMPORT.HINT.UPLOAD_LIMITS' | translate: { size: maxMb() } }}
      </p>
    </nz-upload>

    @if (refusal(); as reason) {
      <nz-alert
        class="alert"
        nzShowIcon
        nzType="error"
        data-test="file-refusal"
        [nzMessage]="refusalKey(reason) | translate: { size: maxMb() }"
      ></nz-alert>
    }

    @if (wizard.file(); as file) {
      <div class="chosen" data-test="chosen-file">
        <nz-icon nzType="file-text" />
        <strong>{{ file.name }}</strong>
        <span class="size">{{
          'BANK_IMPORT.HINT.FILE_SIZE_KB' | translate: { size: sizeKb(file) }
        }}</span>
        <button
          nz-button
          nzSize="small"
          type="button"
          data-test="remove-file"
          (click)="removeFile()"
        >
          {{ 'BANK_IMPORT.BTN.REMOVE_FILE' | translate }}
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
      gap: 24px;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .hint {
      color: var(--ant-color-text-secondary, #666);
    }
    .profile-card {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
    }
    .description {
      color: var(--ant-color-text-secondary, #666);
    }
    .section {
      margin: 16px 0 8px;
    }
    .alert {
      margin-top: 12px;
    }
    .chosen {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-top: 12px;
    }
    .size {
      color: var(--ant-color-text-secondary, #666);
    }
  `,
})
export class BankImportStepSourceComponent implements OnInit {
  protected readonly wizard = inject(BankImportWizardStore);
  protected readonly lookup = inject(BankImportLookup);
  protected readonly profiles = inject(BankImportProfilesStore);

  protected readonly accept = ACCEPT_ATTRIBUTE;
  protected readonly auto = AUTO_PROFILE;
  protected readonly providerColor = providerColor;
  protected readonly refusal = signal<FileRefusal | null>(null);

  protected readonly profileValue = computed(() => this.wizard.profile()?.id ?? AUTO_PROFILE);
  protected readonly maxMb = computed(() => Math.round(this.lookup.maxFileBytes() / (1024 * 1024)));

  /** Keeps the file in the store: the upload is intercepted and nothing is sent until the API is called. */
  protected readonly beforeUpload = (file: NzUploadFile): boolean => {
    this.acceptFile(file as unknown as File);
    return false;
  };

  ngOnInit(): void {
    this.lookup.loadMeta();
    this.lookup.loadBankAccounts();
    void this.profiles.load({ active: true });
  }

  protected chooseProfile(id: string): void {
    const profile =
      id === AUTO_PROFILE ? null : (this.profiles.profiles().find((p) => p.id === id) ?? null);
    this.wizard.selectProfile(profile);
  }

  protected sizeKb(file: File): number {
    return Math.max(1, Math.round(file.size / 1024));
  }

  protected removeFile(): void {
    this.refusal.set(null);
    this.wizard.setFile(null);
  }

  protected refusalKey(reason: FileRefusal): string {
    switch (reason) {
      case 'extension':
        return 'BANK_IMPORT.HINT.FILE_EXTENSION';
      case 'size':
        return 'BANK_IMPORT.HINT.FILE_SIZE';
      default:
        return 'BANK_IMPORT.HINT.FILE_EMPTY';
    }
  }

  private acceptFile(file: File): void {
    const reason = fileRefusal(file, this.lookup.maxFileBytes());
    this.refusal.set(reason);
    if (reason === null) {
      this.wizard.setFile(file);
    }
  }
}
