import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ADR_GHS_PICTOGRAMS,
  ADR_H_CODES,
  ADR_LANGUAGES,
  ADR_P_CODES,
  ADR_QUANTITY_BASES,
  ADR_SIGNAL_WORDS,
  AdrSdsRevision,
  AdrUnEntry,
} from '@core';
import { TranslatePipe } from '@shared';
import { AdrCatalogStore, AdrOutcome, AdrProfileStore } from './dangerous-goods.stores';
import {
  AdrProfileForm,
  AdrSdsForm,
  blankSdsForm,
  canPublish,
  classText,
  formatUfiInput,
  isoDate,
  isUfiValid,
  profileProblem,
  sdsStatusColor,
  shortHash,
} from './dangerous-goods.util';

/**
 * "Dangerous goods" tab of the product editor (Mod 236): ADR classification with a UN autocomplete, CLP / GHS labelling, UFI and SZID codes and
 * the manager of the safety data sheet revisions. Publishing a revision asks for confirmation and shows how many customers will receive it.
 */
@Component({
  selector: 'app-adr-product-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  providers: [AdrProfileStore, AdrCatalogStore],
  styleUrl: './dangerous-goods.scss',
  template: `
    <nz-spin [nzSpinning]="store.loading()">
      @if (message(); as notice) {
        <nz-alert
          class="feedback"
          data-test="adr-feedback"
          nzShowIcon
          [nzType]="notice.type"
          [nzMessage]="notice.text ?? (notice.key | translate)"
        ></nz-alert>
      }

      <nz-card [nzTitle]="'ADR.UI.profile_title' | translate">
        <label class="field">
          <span>{{ 'ADR.UI.is_dangerous' | translate }}</span>
          <nz-switch
            data-test="is-dangerous"
            [ngModel]="store.form().is_dangerous_good"
            (ngModelChange)="store.patchForm({ is_dangerous_good: $event })"
          ></nz-switch>
        </label>

        @if (store.form().is_dangerous_good) {
          <h4 class="section-title">{{ 'ADR.UI.section_adr' | translate }}</h4>
          <div class="form-grid">
            <label class="field wide">
              <span>{{ 'ADR.UI.un_search' | translate }}</span>
              <nz-select
                nzShowSearch
                nzServerSearch
                nzAllowClear
                data-test="un-select"
                [nzPlaceHolder]="'ADR.UI.un_search_placeholder' | translate"
                [ngModel]="store.form().adr_un_catalog_id"
                (nzOnSearch)="searchCatalog($event)"
                (ngModelChange)="selectEntry($event)"
              >
                @for (entry of options(); track entry.id) {
                  <nz-option [nzValue]="entry.id" [nzLabel]="labelOf(entry)"></nz-option>
                }
              </nz-select>
              @if (selected(); as entry) {
                <span class="hint" data-test="un-selected">
                  {{ 'ADR.UI.col_class' | translate }} {{ classText(entry) }}
                  @if (entry.packing_group) {
                    · {{ 'ADR.UI.col_pg' | translate }} {{ entry.packing_group }}
                  }
                  · {{ 'ADR.UI.col_category' | translate }} {{ entry.transport_category }}
                  @if (entry.tunnel_restriction_code) {
                    · {{ 'ADR.UI.col_tunnel' | translate }} {{ entry.tunnel_restriction_code }}
                  }
                </span>
              }
            </label>
            @for (language of languages; track language) {
              <label class="field">
                <span>{{ 'ADR.UI.tech_name_' + language | translate }}</span>
                <input
                  nz-input
                  [attr.data-test]="'tech-name-' + language"
                  [ngModel]="technicalName(language)"
                  (ngModelChange)="setTechnicalName(language, $event)"
                />
              </label>
            }
            <label class="field">
              <span>{{ 'ADR.UI.nem' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [ngModel]="store.form().net_explosive_mass_kg"
                (ngModelChange)="store.patchForm({ net_explosive_mass_kg: $event })"
              ></nz-input-number>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.density' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [nzStep]="0.01"
                [ngModel]="store.form().density_kg_l"
                (ngModelChange)="store.patchForm({ density_kg_l: $event })"
              ></nz-input-number>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.content_per_unit' | translate }}</span>
              <nz-input-number
                [nzMin]="0"
                [nzStep]="0.1"
                [ngModel]="store.form().content_per_unit"
                (ngModelChange)="store.patchForm({ content_per_unit: $event })"
              ></nz-input-number>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.content_unit' | translate }}</span>
              <nz-select
                nzAllowClear
                [ngModel]="store.form().content_unit"
                (ngModelChange)="store.patchForm({ content_unit: $event })"
              >
                @for (basis of bases; track basis) {
                  <nz-option [nzValue]="basis" [nzLabel]="basis"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.lq_flag' | translate }}</span>
              <nz-switch
                data-test="lq-flag"
                [ngModel]="store.form().is_limited_quantity"
                (ngModelChange)="store.patchForm({ is_limited_quantity: $event })"
              ></nz-switch>
            </label>
            <label class="field">
              <span>{{ 'ADR.UI.eq_flag' | translate }}</span>
              <nz-switch
                [ngModel]="store.form().is_excepted_quantity"
                (ngModelChange)="store.patchForm({ is_excepted_quantity: $event })"
              ></nz-switch>
            </label>
          </div>
        }

        <h4 class="section-title">{{ 'ADR.UI.section_clp' | translate }}</h4>
        <div class="form-grid">
          <div class="field wide">
            <span>{{ 'ADR.UI.ghs_title' | translate }}</span>
            <div class="badges" data-test="ghs">
              @for (code of pictograms; track code) {
                <label
                  nz-checkbox
                  for="adr-cb-1"
                  nzId="adr-cb-1"
                  [ngModel]="store.form().ghs_pictograms.includes(code)"
                  (ngModelChange)="togglePictogram(code, $event)"
                >
                  {{ 'ADR.GHS.' + code | translate }}
                </label>
              }
            </div>
          </div>
          <label class="field">
            <span>{{ 'ADR.UI.signal_word' | translate }}</span>
            <nz-select
              [ngModel]="store.form().signal_word"
              (ngModelChange)="store.patchForm({ signal_word: $event })"
            >
              @for (word of signalWords; track word) {
                <nz-option
                  [nzValue]="word"
                  [nzLabel]="'ADR.V.SIGNAL_WORD.' + word | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field wide">
            <span>{{ 'ADR.UI.h_phrases' | translate }}</span>
            <nz-select
              nzMode="multiple"
              data-test="h-phrases"
              [ngModel]="store.form().hazard_statements"
              (ngModelChange)="store.patchForm({ hazard_statements: $event })"
            >
              @for (code of hCodes; track code) {
                <nz-option
                  [nzValue]="code"
                  [nzLabel]="code + ' — ' + ('ADR.H.' + code | translate)"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field wide">
            <span>{{ 'ADR.UI.p_phrases' | translate }}</span>
            <nz-select
              nzMode="multiple"
              data-test="p-phrases"
              [ngModel]="store.form().precautionary_statements"
              (ngModelChange)="store.patchForm({ precautionary_statements: $event })"
            >
              @for (code of pCodes; track code) {
                <nz-option
                  [nzValue]="code"
                  [nzLabel]="code + ' — ' + ('ADR.P.' + code | translate)"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>

        <h4 class="section-title">{{ 'ADR.UI.section_reach' | translate }}</h4>
        <div class="form-grid">
          <label class="field">
            <span>{{ 'ADR.UI.ufi' | translate }}</span>
            <input
              nz-input
              class="mono"
              data-test="ufi"
              maxlength="19"
              placeholder="XXXX-XXXX-XXXX-XXXX"
              [class.ant-input-status-error]="!ufiValid()"
              [ngModel]="store.form().ufi_code"
              (ngModelChange)="store.patchForm({ ufi_code: maskUfi($event) })"
            />
            @if (!ufiValid()) {
              <span class="hint" data-test="ufi-error">{{ 'ADR.UI.ufi_invalid' | translate }}</span>
            } @else {
              <span class="hint">{{ 'ADR.UI.ufi_hint' | translate }}</span>
            }
          </label>
          <label class="field">
            <span>{{ 'ADR.UI.szid' | translate }}</span>
            <input
              nz-input
              class="mono"
              data-test="szid"
              [ngModel]="store.form().swiss_rpc_szid"
              (ngModelChange)="store.patchForm({ swiss_rpc_szid: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'ADR.UI.cas' | translate }}</span>
            <input
              nz-input
              [ngModel]="store.form().cas_numbers"
              (ngModelChange)="store.patchForm({ cas_numbers: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'ADR.UI.ec' | translate }}</span>
            <input
              nz-input
              [ngModel]="store.form().ec_numbers"
              (ngModelChange)="store.patchForm({ ec_numbers: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'ADR.UI.storage_class' | translate }}</span>
            <input
              nz-input
              [ngModel]="store.form().storage_class_trgs510"
              (ngModelChange)="store.patchForm({ storage_class_trgs510: $event })"
            />
          </label>
          <label class="field wide">
            <span>{{ 'ADR.UI.suva_notes' | translate }}</span>
            <textarea
              nz-input
              rows="2"
              [ngModel]="store.form().suva_vkf_notes"
              (ngModelChange)="store.patchForm({ suva_vkf_notes: $event })"
            ></textarea>
          </label>
        </div>

        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="save-profile"
          [disabled]="problem() !== null"
          [nzLoading]="store.saving()"
          (click)="save()"
        >
          {{ 'ADR.UI.save' | translate }}
        </button>
        @if (problem() === 'un_entry_required') {
          <span class="hint"> {{ 'ADR.ERR.UN_ENTRY_REQUIRED' | translate }}</span>
        }
      </nz-card>

      <nz-card class="sds" [nzTitle]="'ADR.UI.sds_title' | translate">
        <div class="form-grid">
          <label class="field">
            <span>{{ 'ADR.UI.language' | translate }}</span>
            <nz-select [ngModel]="sds().language" (ngModelChange)="patchSds({ language: $event })">
              @for (language of languages; track language) {
                <nz-option
                  [nzValue]="language"
                  [nzLabel]="'ADR.V.LANGUAGE.' + language | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'ADR.UI.sds_version' | translate }}</span>
            <input
              nz-input
              [placeholder]="'ADR.UI.sds_version_hint' | translate"
              [ngModel]="sds().version_number"
              (ngModelChange)="patchSds({ version_number: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'ADR.UI.sds_revision_date' | translate }}</span>
            <nz-date-picker
              [ngModel]="sds().revision_date"
              (ngModelChange)="patchSds({ revision_date: $event })"
            ></nz-date-picker>
          </label>
          <label class="field">
            <span>{{ 'ADR.UI.sds_effective_date' | translate }}</span>
            <nz-date-picker
              [ngModel]="sds().effective_date"
              (ngModelChange)="patchSds({ effective_date: $event })"
            ></nz-date-picker>
          </label>
          <label class="field wide">
            <span>{{ 'ADR.UI.sds_change_summary' | translate }}</span>
            <textarea
              nz-input
              rows="2"
              [ngModel]="sds().change_summary"
              (ngModelChange)="patchSds({ change_summary: $event })"
            ></textarea>
          </label>
          <div class="field wide badges">
            <label
              nz-checkbox
              for="adr-cb-2"
              nzId="adr-cb-2"
              [ngModel]="sds().reach_compliant"
              (ngModelChange)="patchSds({ reach_compliant: $event })"
            >
              {{ 'ADR.UI.sds_reach' | translate }}
            </label>
            <label
              nz-checkbox
              for="adr-cb-3"
              nzId="adr-cb-3"
              [ngModel]="sds().opchim_compliant"
              (ngModelChange)="patchSds({ opchim_compliant: $event })"
            >
              {{ 'ADR.UI.sds_opchim' | translate }}
            </label>
            <label
              nz-checkbox
              for="adr-cb-4"
              nzId="adr-cb-4"
              [ngModel]="sds().is_extended_sds"
              (ngModelChange)="patchSds({ is_extended_sds: $event })"
            >
              {{ 'ADR.UI.sds_esds' | translate }}
            </label>
          </div>
          <label class="field wide">
            <span>{{ 'ADR.UI.sds_file' | translate }}</span>
            <input
              type="file"
              accept="application/pdf"
              data-test="sds-file"
              (change)="pickFile($event)"
            />
          </label>
        </div>
        <button
          nz-button
          nzType="default"
          type="button"
          data-test="upload-sds"
          [disabled]="file() === null"
          (click)="upload()"
        >
          {{ 'ADR.UI.sds_upload' | translate }}
        </button>

        <nz-table
          class="section-title"
          nzSize="small"
          data-test="sds-table"
          [nzData]="store.revisions()"
          [nzShowPagination]="false"
          [nzNoResult]="'ADR.UI.sds_none' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'ADR.UI.col_language' | translate }}</th>
              <th>{{ 'ADR.UI.sds_version' | translate }}</th>
              <th>{{ 'ADR.UI.sds_revision_date' | translate }}</th>
              <th>{{ 'ADR.UI.sds_hash' | translate }}</th>
              <th>{{ 'ADR.UI.col_status' | translate }}</th>
              <th>{{ 'ADR.UI.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (revision of store.revisions(); track revision.id) {
              <tr>
                <td>{{ revision.language.toUpperCase() }}</td>
                <td>{{ revision.version_number }}</td>
                <td>{{ revision.revision_date }}</td>
                <td class="mono" [title]="revision.file_hash_sha256">
                  {{ shortHash(revision.file_hash_sha256) }}
                </td>
                <td>
                  <nz-tag [nzColor]="statusColor(revision)">{{
                    'ADR.V.SDS_STATUS.' + revision.status | translate
                  }}</nz-tag>
                </td>
                <td>
                  @if (canPublish(revision)) {
                    <button
                      nz-button
                      nzSize="small"
                      nzType="primary"
                      type="button"
                      data-test="publish"
                      (click)="askPublish(revision)"
                    >
                      {{ 'ADR.UI.sds_publish' | translate }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    </nz-spin>

    <nz-modal
      class="sds-publish"
      [nzVisible]="store.audienceFor() !== null"
      [nzTitle]="'ADR.UI.sds_publish_title' | translate"
      [nzOkText]="'ADR.UI.confirm' | translate"
      [nzCancelText]="'ADR.UI.cancel' | translate"
      [nzOkLoading]="publishing()"
      (nzOnOk)="confirmPublish()"
      (nzOnCancel)="store.cancelPublication()"
    >
      <ng-container *nzModalContent>
        @if (store.audience(); as audience) {
          @if (audience.will_receive > 0) {
            <p data-test="publish-count">
              {{ 'ADR.UI.sds_publish_count' | translate: { count: audience.will_receive } }}
            </p>
          } @else {
            <p data-test="publish-none">{{ 'ADR.UI.sds_publish_none' | translate }}</p>
          }
        }
      </ng-container>
    </nz-modal>
  `,
})
export class AdrProductTabComponent {
  protected readonly store = inject(AdrProfileStore);
  private readonly catalog = inject(AdrCatalogStore);

  readonly productId = input.required<string>();

  protected readonly languages = ADR_LANGUAGES;
  protected readonly pictograms = ADR_GHS_PICTOGRAMS;
  protected readonly signalWords = ADR_SIGNAL_WORDS;
  protected readonly hCodes = ADR_H_CODES;
  protected readonly pCodes = ADR_P_CODES;
  protected readonly bases = ADR_QUANTITY_BASES;
  protected readonly classText = classText;
  protected readonly canPublish = canPublish;
  protected readonly shortHash = shortHash;

  protected readonly message = signal<{
    type: 'success' | 'error';
    key: string;
    text: string | null;
  } | null>(null);
  protected readonly searchResults = signal<AdrUnEntry[]>([]);
  protected readonly sds = signal<AdrSdsForm>(blankSdsForm());
  protected readonly file = signal<File | null>(null);
  protected readonly publishing = signal(false);

  /** The entry already linked to the product stays selectable even before the user searches. */
  protected readonly options = computed(() => {
    const linked = this.store.profile()?.catalog_entry ?? null;
    const found = this.searchResults();
    return linked !== null && !found.some((entry) => entry.id === linked.id)
      ? [linked, ...found]
      : found;
  });
  protected readonly selected = computed(
    () => this.options().find((entry) => entry.id === this.store.form().adr_un_catalog_id) ?? null,
  );
  protected readonly ufiValid = computed(() => isUfiValid(this.store.form().ufi_code));
  protected readonly problem = computed(() => profileProblem(this.store.form(), this.selected()));

  constructor() {
    effect(() => {
      const id = this.productId();
      untracked(() => void this.store.load(id));
    });
  }

  protected labelOf(entry: AdrUnEntry): string {
    return `UN ${entry.un_number} — ${entry.proper_shipping_name_en}`;
  }

  protected async searchCatalog(query: string): Promise<void> {
    if (query.trim().length >= 2) {
      this.searchResults.set(await this.catalog.search(query));
    }
  }

  protected selectEntry(id: string | null): void {
    this.store.patchForm({ adr_un_catalog_id: id ?? null });
  }

  protected maskUfi(value: string): string {
    return formatUfiInput(value ?? '');
  }

  protected technicalName(language: string): string {
    return String(
      this.store.form()[`custom_technical_name_${language}` as 'custom_technical_name_it'] ?? '',
    );
  }

  protected setTechnicalName(language: string, value: string): void {
    this.store.patchForm({
      [`custom_technical_name_${language}`]: value,
    } as Partial<AdrProfileForm>);
  }

  protected togglePictogram(code: (typeof ADR_GHS_PICTOGRAMS)[number], checked: boolean): void {
    const current = this.store.form().ghs_pictograms;
    this.store.patchForm({
      ghs_pictograms: checked
        ? [...new Set([...current, code])]
        : current.filter((item) => item !== code),
    });
  }

  protected statusColor(revision: AdrSdsRevision): string {
    return sdsStatusColor(revision.status);
  }

  protected patchSds(changes: Partial<AdrSdsForm>): void {
    this.sds.update((form) => ({ ...form, ...changes }));
  }

  protected pickFile(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.item(0) ?? null);
  }

  protected async save(): Promise<void> {
    this.report(await this.store.save(), 'ADR.UI.profile_saved');
  }

  protected async upload(): Promise<void> {
    const file = this.file();
    const form = this.sds();
    if (file === null || form.revision_date === null) {
      this.message.set({ type: 'error', key: 'ADR.UI.sds_file_required', text: null });
      return;
    }
    const outcome = await this.store.upload(file, {
      language: form.language as AdrSdsRevision['language'],
      version_number: form.version_number.trim() === '' ? null : form.version_number.trim(),
      revision_date: isoDate(form.revision_date),
      effective_date: form.effective_date === null ? null : isoDate(form.effective_date),
      reach_compliant: form.reach_compliant,
      opchim_compliant: form.opchim_compliant,
      is_extended_sds: form.is_extended_sds,
      change_summary: form.change_summary.trim() === '' ? null : form.change_summary.trim(),
    });
    if (outcome.ok) {
      this.file.set(null);
      this.sds.set(blankSdsForm());
    }
    this.report(outcome, 'ADR.UI.sds_uploaded');
  }

  protected async askPublish(revision: AdrSdsRevision): Promise<void> {
    const outcome = await this.store.previewPublication(revision.id);
    if (!outcome.ok) {
      this.report(outcome, 'ADR.UI.sds_published');
    }
  }

  protected async confirmPublish(): Promise<void> {
    this.publishing.set(true);
    const outcome = await this.store.confirmPublication();
    this.publishing.set(false);
    if (!outcome.ok) {
      this.store.cancelPublication();
    }
    this.report(outcome, 'ADR.UI.sds_published');
  }

  /** Success texts are dictionary keys translated by the template; refusals carry the localised detail of the API. */
  private report(outcome: AdrOutcome, successKey: string): void {
    this.message.set(
      outcome.ok
        ? { type: 'success', key: successKey, text: null }
        : { type: 'error', key: 'ADR.UI.save_error', text: outcome.problem?.detail ?? null },
    );
  }
}
