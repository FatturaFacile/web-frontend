import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzUploadFile, NzUploadModule } from 'ng-zorro-antd/upload';
import { BSI_FILE_FORMATS, BSI_PROVIDER_TYPES, BsiProfile, I18nService } from '@core';
import { TranslatePipe } from '@shared';
import { BankImportProfileDrawerComponent } from './bank-import-profile-drawer.component';
import {
  BankImportEnumPipe,
  BankImportProblemComponent,
  BankImportProfileDescriptionPipe,
} from './bank-import-shared.components';
import { BankImportLookup, BankImportProfilesStore } from './bank-import.stores';
import { BSI_OK, BsiOutcome, parseProfileDocument, providerColor } from './bank-import.util';

/**
 * Profiles tab: system presets (read only, with a lock tag and a clone button) and the profiles of the company
 * (editable and deletable), create / edit drawer, clone, export to a JSON file and import from one.
 */
@Component({
  selector: 'app-bank-import-profiles-tab',
  providers: [BankImportProfilesStore],
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    NzUploadModule,
    TranslatePipe,
    BankImportEnumPipe,
    BankImportProblemComponent,
    BankImportProfileDescriptionPipe,
    BankImportProfileDrawerComponent,
  ],
  template: `
    <div class="toolbar">
      <input
        nz-input
        class="search"
        data-test="profile-search"
        [attr.aria-label]="'BANK_IMPORT.F.SEARCH' | translate"
        [placeholder]="'BANK_IMPORT.PLACEHOLDER.SEARCH' | translate"
        [ngModel]="search()"
        (ngModelChange)="search.set($event)"
        (keyup.enter)="load()"
      />
      <nz-select
        class="filter"
        nzAllowClear
        [attr.aria-label]="'BANK_IMPORT.F.PROVIDER_TYPE' | translate"
        [nzPlaceHolder]="'BANK_IMPORT.F.PROVIDER_TYPE' | translate"
        [ngModel]="providerFilter()"
        (ngModelChange)="providerFilter.set($event); load()"
      >
        @for (provider of providerTypes; track provider) {
          <nz-option
            [nzValue]="provider"
            [nzLabel]="provider | biEnum: 'PROVIDER_TYPE'"
          ></nz-option>
        }
      </nz-select>
      <nz-select
        class="filter"
        nzAllowClear
        [attr.aria-label]="'BANK_IMPORT.F.FILE_FORMAT' | translate"
        [nzPlaceHolder]="'BANK_IMPORT.F.FILE_FORMAT' | translate"
        [ngModel]="formatFilter()"
        (ngModelChange)="formatFilter.set($event); load()"
      >
        @for (format of fileFormats; track format) {
          <nz-option [nzValue]="format" [nzLabel]="format | biEnum: 'FILE_FORMAT'"></nz-option>
        }
      </nz-select>
      <span class="spacer"></span>
      <nz-upload
        nzAccept=".json,application/json"
        [nzShowUploadList]="false"
        [nzBeforeUpload]="beforeImport"
      >
        <button nz-button type="button" data-test="import-profile">
          {{ 'BANK_IMPORT.BTN.IMPORT_PROFILE' | translate }}
        </button>
      </nz-upload>
      <button nz-button nzType="primary" type="button" data-test="new-profile" (click)="openNew()">
        {{ 'BANK_IMPORT.BTN.NEW_PROFILE' | translate }}
      </button>
    </div>

    <app-bank-import-problem [problem]="store.problem()" />

    <nz-table
      nzSize="small"
      data-test="profiles-table"
      [nzData]="store.profiles()"
      [nzLoading]="store.loading() || store.busy()"
      [nzShowPagination]="false"
      [nzPageSize]="500"
      [nzNoResult]="noProfiles"
    >
      <thead>
        <tr>
          <th>{{ 'BANK_IMPORT.COL.NAME' | translate }}</th>
          <th>{{ 'BANK_IMPORT.COL.CODE' | translate }}</th>
          <th>{{ 'BANK_IMPORT.COL.PROVIDER' | translate }}</th>
          <th>{{ 'BANK_IMPORT.COL.FORMAT' | translate }}</th>
          <th>{{ 'BANK_IMPORT.COL.RULES_COUNT' | translate }}</th>
          <th>{{ 'BANK_IMPORT.COL.STATUS' | translate }}</th>
          <th>
            <span class="sr-only">{{ 'BANK_IMPORT.COL.ACTIONS' | translate }}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        @for (profile of store.profiles(); track profile.id) {
          <tr data-test="profile-row">
            <td>
              <strong>{{ profile.name }}</strong>
              @if (profile.is_system_preset) {
                <nz-tag nzColor="default" data-test="lock-tag"
                  >&#128274; {{ 'BANK_IMPORT.TAG.SYSTEM' | translate }}</nz-tag
                >
              }
              <div class="description">{{ profile | biProfileDescription }}</div>
            </td>
            <td class="mono">{{ profile.code }}</td>
            <td>
              <nz-tag [nzColor]="providerColor(profile.provider_type)">{{
                profile.provider_type | biEnum: 'PROVIDER_TYPE'
              }}</nz-tag>
            </td>
            <td>{{ profile.file_format | biEnum: 'FILE_FORMAT' }}</td>
            <td>{{ profile.rules_count ?? 0 }}</td>
            <td>
              <nz-tag [nzColor]="profile.is_active ? 'green' : 'default'">
                {{
                  (profile.is_active ? 'BANK_IMPORT.TAG.ACTIVE' : 'BANK_IMPORT.TAG.INACTIVE')
                    | translate
                }}
              </nz-tag>
            </td>
            <td class="actions">
              <button
                nz-button
                nzSize="small"
                type="button"
                data-test="edit-profile"
                (click)="openEdit(profile)"
              >
                {{
                  (profile.is_system_preset ? 'BANK_IMPORT.BTN.VIEW' : 'BANK_IMPORT.BTN.EDIT')
                    | translate
                }}
              </button>
              <button
                nz-button
                nzSize="small"
                type="button"
                data-test="clone-profile"
                (click)="openClone(profile)"
              >
                {{ 'BANK_IMPORT.BTN.CLONE' | translate }}
              </button>
              <button
                nz-button
                nzSize="small"
                type="button"
                data-test="export-profile"
                (click)="exportProfile(profile)"
              >
                {{ 'BANK_IMPORT.BTN.EXPORT' | translate }}
              </button>
              @if (!profile.is_system_preset) {
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  data-test="delete-profile"
                  [nzPopconfirmTitle]="'BANK_IMPORT.CONFIRM.DELETE_PROFILE' | translate"
                  [nzOkText]="'BANK_IMPORT.BTN.DELETE' | translate"
                  [nzCancelText]="'BANK_IMPORT.BTN.CANCEL' | translate"
                  (nzOnConfirm)="remove(profile)"
                >
                  {{ 'BANK_IMPORT.BTN.DELETE' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    <ng-template #noProfiles>{{ 'BANK_IMPORT.EMPTY.PROFILES' | translate }}</ng-template>

    <app-bank-import-profile-drawer
      [visible]="drawerOpen()"
      [profile]="editing()"
      (saved)="onSaved($event)"
      (closed)="drawerOpen.set(false)"
    />

    <nz-modal
      [nzVisible]="cloning() !== null"
      [nzTitle]="'BANK_IMPORT.TITLE.CLONE_PROFILE' | translate"
      [nzOkText]="'BANK_IMPORT.BTN.CLONE' | translate"
      [nzCancelText]="'BANK_IMPORT.BTN.CANCEL' | translate"
      [nzOkLoading]="store.busy()"
      (nzOnOk)="clone()"
      (nzOnCancel)="cloning.set(null)"
    >
      <ng-container *nzModalContent>
        <label for="bi-clone-name">{{ 'BANK_IMPORT.F.PROFILE_NAME' | translate }}</label>
        <input
          nz-input
          id="bi-clone-name"
          [ngModel]="cloneName()"
          (ngModelChange)="cloneName.set($event)"
        />
      </ng-container>
    </nz-modal>
  `,
  styles: `
    :host {
      display: block;
    }
    .toolbar {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }
    .search {
      width: 240px;
    }
    .filter {
      min-width: 180px;
    }
    .spacer {
      flex: 1;
    }
    .description {
      color: var(--ant-color-text-secondary, #666);
      font-size: 12px;
    }
    .mono {
      font-family: var(--font-mono, monospace);
    }
    .actions {
      white-space: nowrap;
    }
    .actions button {
      margin-right: 4px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
    }
  `,
})
export class BankImportProfilesTabComponent implements OnInit {
  protected readonly store = inject(BankImportProfilesStore);
  private readonly lookup = inject(BankImportLookup);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly providerTypes = BSI_PROVIDER_TYPES;
  protected readonly fileFormats = BSI_FILE_FORMATS;
  protected readonly providerColor = providerColor;

  protected readonly search = signal('');
  protected readonly providerFilter = signal<string | null>(null);
  protected readonly formatFilter = signal<string | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<BsiProfile | null>(null);
  protected readonly cloning = signal<BsiProfile | null>(null);
  protected readonly cloneName = signal('');

  /** Reads the chosen file as an exported profile; nothing is uploaded as a file. */
  protected readonly beforeImport = (file: NzUploadFile): boolean => {
    void this.importFile(file as unknown as File);
    return false;
  };

  ngOnInit(): void {
    this.lookup.loadAll();
    void this.load();
  }

  protected load(): Promise<void> {
    return this.store.load({
      search: this.search().trim() || undefined,
      provider_type: this.providerFilter() ?? undefined,
      file_format: this.formatFilter() ?? undefined,
    });
  }

  protected openNew(): void {
    this.editing.set(null);
    this.drawerOpen.set(true);
  }

  protected openEdit(profile: BsiProfile): void {
    this.editing.set(profile);
    this.drawerOpen.set(true);
  }

  protected onSaved(_profile: BsiProfile): void {
    this.drawerOpen.set(false);
    this.notify(BSI_OK, 'BANK_IMPORT.MSG.profile_saved');
    void this.load();
  }

  protected openClone(profile: BsiProfile): void {
    this.cloneName.set('');
    this.cloning.set(profile);
  }

  protected async clone(): Promise<void> {
    const profile = this.cloning();
    if (!profile) {
      return;
    }
    const name = this.cloneName().trim();
    const outcome = await this.store.clone(profile.id, name === '' ? {} : { name });
    if (outcome.ok) {
      this.cloning.set(null);
      this.notify(outcome, 'BANK_IMPORT.MSG.profile_cloned');
    }
  }

  protected async exportProfile(profile: BsiProfile): Promise<void> {
    const outcome = await this.store.exportToFile(profile.id);
    this.notify(outcome, 'BANK_IMPORT.MSG.profile_exported');
  }

  protected async remove(profile: BsiProfile): Promise<void> {
    const outcome = await this.store.remove(profile.id);
    this.notify(outcome, 'BANK_IMPORT.MSG.profile_deleted');
  }

  private async importFile(file: File): Promise<void> {
    const document = parseProfileDocument(await file.text());
    if (!document) {
      this.message.error(this.i18n.translate('BANK_IMPORT.ERR.import_payload_invalid'));
      return;
    }
    const outcome = await this.store.importDocument(document);
    this.notify(outcome, 'BANK_IMPORT.MSG.profile_imported');
  }

  private notify(outcome: BsiOutcome, key: string): void {
    if (outcome.ok) {
      this.message.success(this.i18n.translate(key));
    }
  }
}
