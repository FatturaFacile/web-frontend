import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  PW_COMPLIANCE_STATUSES,
  PW_CORRECTIVE_ACTION_CODES,
  PW_REGISTER_ENTRY_TYPES,
  PW_STANDARD_PROFILES,
  PoolWellnessApiService,
  PwComplianceStatus,
  PwManualEntryType,
  PwParameterKey,
  PwRegisterEntry,
  PwRegisterEntryPayload,
  PwRegisterEntryType,
  PwRegisterFilters,
  PwStandardProfile,
  TranslateService,
} from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { PoolTagComponent } from './pool-status-tag.component';
import { PoolWellnessLookupStore, PoolWellnessRegisterStore } from './pool-wellness.stores';
import {
  actionLabel,
  blankToNull,
  cleanParams,
  complianceColor,
  complianceIcon,
  failureOf,
  feedbackOf,
  formatReading,
  isOutOfSpec,
  isValidPeriod,
  localToIso,
  PwFeedback,
  readingRows,
  todayIso,
  toLocalDateTime,
} from './pool-wellness.util';

/** What the filters of the register hold. */
export interface PwRegisterFilterState {
  installationId: string | null;
  from: string;
  to: string;
  standard: PwStandardProfile | null;
  status: PwComplianceStatus | null;
  entryType: PwRegisterEntryType | null;
  outOfSpecOnly: boolean;
}

/** Filters shared by the list and the CSV export (the export is not paginated). */
export function registerExportFilters(
  state: PwRegisterFilterState,
): Omit<PwRegisterFilters, 'page' | 'per_page'> {
  return {
    installation_id: state.installationId ?? '',
    from: state.from,
    to: state.to,
    standard_profile: state.standard ?? '',
    compliance_status: state.status ?? '',
    entry_type: state.entryType ?? '',
    out_of_spec_only: state.outOfSpecOnly ? 1 : '',
  };
}

export function registerFilters(state: PwRegisterFilterState, page = 1): PwRegisterFilters {
  return { ...registerExportFilters(state), page };
}

/** The entry types an operator adds by hand (the water tests come from the chemistry logs). */
export const MANUAL_ENTRY_TYPES: readonly PwManualEntryType[] = PW_REGISTER_ENTRY_TYPES.filter(
  (type): type is PwManualEntryType => type !== 'WATER_TEST',
);

/** What the entry dialog holds. */
export interface PwEntryDraft {
  installation_id: string | null;
  entry_type: PwManualEntryType;
  recorded_at: string;
  quantity_m3: number | null;
  notes: string;
  corrective_action_code: string | null;
}

export function blankEntry(now: Date = new Date()): PwEntryDraft {
  return {
    installation_id: null,
    entry_type: 'FILTER_BACKWASH',
    recorded_at: toLocalDateTime(now),
    quantity_m3: null,
    notes: '',
    corrective_action_code: null,
  };
}

/** The make-up water entry records a volume; the corrective action entry can name the action taken. */
export function entryNeedsQuantity(type: PwManualEntryType): boolean {
  return type === 'WATER_MAKEUP';
}

/** The entry request; null while the installation, the moment or (for make-up water) the volume is missing. */
export function entryPayloadOf(draft: PwEntryDraft): PwRegisterEntryPayload | null {
  const recordedAt = localToIso(draft.recorded_at);
  if (draft.installation_id === null || recordedAt === null) {
    return null;
  }
  if (
    entryNeedsQuantity(draft.entry_type) &&
    (draft.quantity_m3 === null || draft.quantity_m3 <= 0)
  ) {
    return null;
  }
  const notes = blankToNull(draft.notes);
  return {
    installation_id: draft.installation_id,
    entry_type: draft.entry_type,
    recorded_at: recordedAt,
    ...(entryNeedsQuantity(draft.entry_type) && draft.quantity_m3 !== null
      ? { quantity_m3: draft.quantity_m3 }
      : {}),
    ...(notes === null ? {} : { notes }),
    ...(draft.entry_type === 'CORRECTIVE_ACTION' && draft.corrective_action_code !== null
      ? { corrective_action_code: draft.corrective_action_code }
      : {}),
  };
}

/** Sanitary self-control register: every water test, backwash, make-up water, sanitization and corrective action of the pools. */
@Component({
  selector: 'app-pool-wellness-register',
  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    PoolTagComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PoolWellnessRegisterStore],
  styleUrl: './pool-wellness.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.POOL_WELLNESS_REGISTER' | translate"
      [subtitle]="'POOL.UI.register.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('POOL.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="register-feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="pw-reg-installation">
        <span>{{ 'POOL.UI.field.installation' | translate }}</span>
        <nz-select
          nzId="pw-reg-installation"
          nzAllowClear
          nzShowSearch
          [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
          [ngModel]="installationId()"
          (ngModelChange)="installationId.set($event ?? null); search()"
        >
          @for (installation of lookup.installations(); track installation.id) {
            <nz-option [nzValue]="installation.id" [nzLabel]="installation.name"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="pw-reg-from">
        <span>{{ 'POOL.UI.filter.from' | translate }}</span>
        <input
          nz-input
          id="pw-reg-from"
          type="date"
          data-test="filter-from"
          [ngModel]="from()"
          (ngModelChange)="from.set($event); search()"
        />
      </label>
      <label class="field" for="pw-reg-to">
        <span>{{ 'POOL.UI.filter.to' | translate }}</span>
        <input
          nz-input
          id="pw-reg-to"
          type="date"
          data-test="filter-to"
          [ngModel]="to()"
          (ngModelChange)="to.set($event); search()"
        />
      </label>
      <label class="field" for="pw-reg-standard">
        <span>{{ 'POOL.UI.field.standardProfile' | translate }}</span>
        <nz-select
          nzId="pw-reg-standard"
          nzAllowClear
          [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
          [ngModel]="standard()"
          (ngModelChange)="standard.set($event ?? null); search()"
        >
          @for (option of profiles; track option) {
            <nz-option [nzValue]="option" [nzLabel]="'POOL.V.' + option | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="pw-reg-status">
        <span>{{ 'POOL.UI.column.status' | translate }}</span>
        <nz-select
          nzId="pw-reg-status"
          nzAllowClear
          [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); search()"
        >
          @for (option of statuses; track option) {
            <nz-option [nzValue]="option" [nzLabel]="'POOL.V.' + option | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="pw-reg-type">
        <span>{{ 'POOL.UI.column.entryType' | translate }}</span>
        <nz-select
          nzId="pw-reg-type"
          nzAllowClear
          [nzPlaceHolder]="'POOL.UI.filter.all' | translate"
          [ngModel]="entryType()"
          (ngModelChange)="entryType.set($event ?? null); search()"
        >
          @for (option of entryTypes; track option) {
            <nz-option [nzValue]="option" [nzLabel]="'POOL.V.' + option | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label for="pw-reg-out-of-spec">
        <nz-switch
          nzId="pw-reg-out-of-spec"
          data-test="filter-out-of-spec"
          [ngModel]="outOfSpecOnly()"
          (ngModelChange)="outOfSpecOnly.set($event); search()"
        ></nz-switch>
        {{ 'POOL.UI.register.outOfSpecOnly' | translate }}
      </label>
      <span class="spacer"></span>
      <button nz-button data-test="export-csv" [nzLoading]="exporting()" (click)="exportCsv()">
        <i class="fa-solid fa-file-csv" aria-hidden="true"></i>
        {{ 'POOL.UI.register.exportCsv' | translate }}
      </button>
      <button nz-button nzType="primary" data-test="new-entry" (click)="openEntry()">
        {{ 'POOL.UI.register.newEntry' | translate }}
      </button>
    </div>

    @if (store.summary(); as summary) {
      <div class="kpi-grid" data-test="register-summary">
        <nz-card>
          <nz-statistic
            [nzTitle]="'POOL.UI.register.entriesTotal' | translate"
            [nzValue]="summary.entries_total"
          ></nz-statistic>
        </nz-card>
        <nz-card data-test="kpi-out-of-spec" [class.kpi-alert]="summary.out_of_spec_total > 0">
          <nz-statistic
            [nzTitle]="'POOL.UI.register.outOfSpecTotal' | translate"
            [nzValue]="summary.out_of_spec_total"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'POOL.UI.register.backwashTotal' | translate"
            [nzValue]="summary.backwash_total"
          ></nz-statistic>
        </nz-card>
        <nz-card>
          <nz-statistic
            [nzTitle]="'POOL.UI.register.makeupTotal' | translate"
            [nzValue]="summary.water_makeup_m3_total"
          ></nz-statistic>
        </nz-card>
      </div>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="store.entries()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzShowPagination]="(store.meta()?.last_page ?? 1) > 1"
        [nzNoResult]="'POOL.UI.empty.register' | translate"
        (nzPageIndexChange)="goTo($event)"
      >
        <thead>
          <tr>
            <th>{{ 'POOL.UI.column.loggedAt' | translate }}</th>
            <th>{{ 'POOL.UI.field.installation' | translate }}</th>
            <th>{{ 'POOL.UI.column.entryType' | translate }}</th>
            <th>{{ 'POOL.UI.column.status' | translate }}</th>
            <th>{{ 'POOL.UI.register.readings' | translate }}</th>
            <th>{{ 'POOL.UI.register.details' | translate }}</th>
            <th>{{ 'POOL.UI.column.operator' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (entry of table.data; track entry.id) {
            <tr
              data-test="register-row"
              [class.out-of-spec]="entry.out_of_spec_parameters.length > 0"
            >
              <td>{{ entry.recorded_at | date: 'short' }}</td>
              <td>
                <a [routerLink]="['/pool-wellness/installations', entry.installation_id]">{{
                  entry.installation_name ?? '—'
                }}</a>
              </td>
              <td>{{ 'POOL.V.' + entry.entry_type | translate }}</td>
              <td>
                @if (entry.compliance_status; as status) {
                  <app-pool-tag
                    [value]="status"
                    [color]="color(status)"
                    [icon]="icon(status)"
                  ></app-pool-tag>
                } @else {
                  —
                }
              </td>
              <td>
                @for (row of rowsOf(entry); track row.key) {
                  <nz-tag
                    class="status-tag"
                    data-test="reading-tag"
                    [nzColor]="outOfSpec(entry, row.key) ? 'red' : 'default'"
                  >
                    @if (outOfSpec(entry, row.key)) {
                      <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
                    }
                    <span
                      >{{ 'POOL.PARAM.' + row.key | translate }}
                      {{ reading(row.value, row.decimals) }}</span
                    >
                    @if (outOfSpec(entry, row.key)) {
                      <span class="visually-hidden">{{
                        'POOL.UI.register.outOfSpec' | translate
                      }}</span>
                    }
                  </nz-tag>
                }
                @if (entry.out_of_spec_parameters.length > 0) {
                  <div class="error" data-test="out-of-spec-flag">
                    <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
                    {{ 'POOL.UI.register.outOfSpec' | translate }}
                  </div>
                }
              </td>
              <td>
                @if (entry.quantity_m3 !== null) {
                  <div>{{ entry.quantity_m3 | number: '1.0-2' }} m³</div>
                }
                @if (entry.lsi_state) {
                  <div>{{ 'POOL.V.' + entry.lsi_state | translate }}</div>
                }
                @for (action of entry.corrective_actions; track action.code) {
                  <div>{{ 'POOL.ACTION.' + action.code | translate: params(action.params) }}</div>
                }
                @if (entry.notes) {
                  <div class="hint">{{ entry.notes }}</div>
                }
              </td>
              <td>{{ entry.operator_name ?? '—' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="entryOpen()"
      [nzTitle]="'POOL.UI.register.newEntry' | translate"
      [nzOkText]="'POOL.UI.action.save' | translate"
      [nzCancelText]="'POOL.UI.action.cancel' | translate"
      [nzOkDisabled]="entryPayload() === null"
      [nzOkLoading]="saving()"
      (nzOnOk)="saveEntry()"
      (nzOnCancel)="entryOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            data-test="entry-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          ></nz-alert>
        }
        <div class="form-grid single">
          <label class="field" for="pw-entry-installation">
            <span>{{ 'POOL.UI.field.installation' | translate }} *</span>
            <nz-select
              nzShowSearch
              nzId="pw-entry-installation"
              data-test="entry-installation"
              [ngModel]="entry().installation_id"
              (ngModelChange)="patchEntry({ installation_id: $event ?? null })"
            >
              @for (installation of lookup.activeInstallations(); track installation.id) {
                <nz-option [nzValue]="installation.id" [nzLabel]="installation.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-entry-type">
            <span>{{ 'POOL.UI.column.entryType' | translate }} *</span>
            <nz-select
              nzId="pw-entry-type"
              data-test="entry-type"
              [ngModel]="entry().entry_type"
              (ngModelChange)="patchEntry({ entry_type: $event })"
            >
              @for (option of manualTypes; track option) {
                <nz-option
                  [nzValue]="option"
                  [nzLabel]="'POOL.V.' + option | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-entry-at">
            <span>{{ 'POOL.UI.column.loggedAt' | translate }} *</span>
            <input
              nz-input
              id="pw-entry-at"
              type="datetime-local"
              [ngModel]="entry().recorded_at"
              (ngModelChange)="patchEntry({ recorded_at: $event })"
            />
          </label>
          @if (needsQuantity()) {
            <label class="field" for="pw-entry-quantity">
              <span>{{ 'POOL.UI.register.quantity' | translate }} *</span>
              <nz-input-number
                nzId="pw-entry-quantity"
                data-test="entry-quantity"
                [nzMin]="0"
                [nzStep]="0.5"
                [ngModel]="entry().quantity_m3"
                (ngModelChange)="patchEntry({ quantity_m3: $event })"
              ></nz-input-number>
            </label>
          }
          @if (entry().entry_type === 'CORRECTIVE_ACTION') {
            <label class="field" for="pw-entry-action">
              <span>{{ 'POOL.UI.register.correctiveAction' | translate }}</span>
              <nz-select
                nzAllowClear
                nzId="pw-entry-action"
                [ngModel]="entry().corrective_action_code"
                (ngModelChange)="patchEntry({ corrective_action_code: $event ?? null })"
              >
                @for (code of actionCodes; track code) {
                  <nz-option [nzValue]="code" [nzLabel]="actionText(code)"></nz-option>
                }
              </nz-select>
            </label>
          }
          <label class="field" for="pw-entry-notes">
            <span>{{ 'POOL.UI.field.notes' | translate }}</span>
            <textarea
              nz-input
              id="pw-entry-notes"
              rows="3"
              [ngModel]="entry().notes"
              (ngModelChange)="patchEntry({ notes: $event })"
            ></textarea>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class PoolWellnessRegisterComponent implements OnInit {
  protected readonly store = inject(PoolWellnessRegisterStore);
  protected readonly lookup = inject(PoolWellnessLookupStore);
  private readonly api = inject(PoolWellnessApiService);
  private readonly i18n = inject(TranslateService);

  protected readonly profiles = PW_STANDARD_PROFILES;
  protected readonly statuses = PW_COMPLIANCE_STATUSES;
  protected readonly entryTypes = PW_REGISTER_ENTRY_TYPES;
  protected readonly manualTypes = MANUAL_ENTRY_TYPES;
  protected readonly actionCodes = PW_CORRECTIVE_ACTION_CODES;

  protected readonly installationId = signal<string | null>(null);
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly standard = signal<PwStandardProfile | null>(null);
  protected readonly status = signal<PwComplianceStatus | null>(null);
  protected readonly entryType = signal<PwRegisterEntryType | null>(null);
  protected readonly outOfSpecOnly = signal(false);

  protected readonly entryOpen = signal(false);
  protected readonly entry = signal<PwEntryDraft>(blankEntry());
  protected readonly saving = signal(false);
  protected readonly exporting = signal(false);
  protected readonly dialogError = signal<PwFeedback | null>(null);
  protected readonly feedback = signal<PwFeedback | null>(null);

  protected readonly color = complianceColor;
  protected readonly icon = complianceIcon;
  protected readonly entryPayload = computed(() => entryPayloadOf(this.entry()));
  protected readonly needsQuantity = computed(() => entryNeedsQuantity(this.entry().entry_type));

  async ngOnInit(): Promise<void> {
    await Promise.all([this.search(), this.lookup.load()]);
  }

  private state(): PwRegisterFilterState {
    return {
      installationId: this.installationId(),
      from: this.from(),
      to: this.to(),
      standard: this.standard(),
      status: this.status(),
      entryType: this.entryType(),
      outOfSpecOnly: this.outOfSpecOnly(),
    };
  }

  protected search(): Promise<void> {
    return this.goTo(1);
  }

  protected goTo(page: number): Promise<void> {
    if (this.from() !== '' && this.to() !== '' && !isValidPeriod(this.from(), this.to())) {
      return Promise.resolve();
    }
    return this.store.load(registerFilters(this.state(), page));
  }

  protected rowsOf(entry: PwRegisterEntry) {
    return readingRows(entry.readings, this.lookup.parameters());
  }

  protected outOfSpec(entry: PwRegisterEntry, key: PwParameterKey): boolean {
    return isOutOfSpec(entry, key);
  }

  protected reading(value: number, decimals: number): string {
    return formatReading(value, decimals);
  }

  protected params(
    params: Record<string, string | number | null>,
  ): Record<string, string | number> {
    return cleanParams(params);
  }

  /** The text of a corrective action as a label of the select: the placeholders of the template are shown as ellipses. */
  protected actionText(code: string): string {
    return actionLabel(this.i18n.translate(`POOL.ACTION.${code}`));
  }

  protected openEntry(): void {
    this.dialogError.set(null);
    this.entry.set({ ...blankEntry(), installation_id: this.installationId() });
    this.entryOpen.set(true);
  }

  protected patchEntry(change: Partial<PwEntryDraft>): void {
    this.entry.update((draft) => ({ ...draft, ...change }));
  }

  protected async saveEntry(): Promise<void> {
    const payload = this.entryPayload();
    if (payload === null) {
      return;
    }
    this.saving.set(true);
    this.dialogError.set(null);
    const outcome = await this.store.addEntry(payload);
    this.saving.set(false);
    if (outcome.ok) {
      this.entryOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'POOL.UI.msg.entrySaved'));
      await this.goTo(this.store.meta()?.current_page ?? 1);
      return;
    }
    this.dialogError.set(feedbackOf(outcome, 'POOL.UI.msg.entrySaved'));
  }

  /** Downloads the CSV of the register with the filters of the screen. */
  protected async exportCsv(): Promise<void> {
    this.exporting.set(true);
    try {
      const blob = await firstValueFrom(
        this.api.exportRegister(registerExportFilters(this.state())),
      );
      downloadBlob(blob, `pool-wellness-register-${todayIso()}.csv`);
    } catch (error) {
      this.feedback.set(feedbackOf(failureOf(error), 'POOL.UI.msg.entrySaved'));
    } finally {
      this.exporting.set(false);
    }
  }
}
