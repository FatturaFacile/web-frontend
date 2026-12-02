import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { debounceTime } from 'rxjs';
import {
  ActiveBranchStore,
  AuthStore,
  BRANCH_DOCUMENT_TYPES,
  BranchDocumentType,
  SectionalSequence,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SequencesStore } from './multi-branch.stores';
import { isoDate } from './multi-branch.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/** Sectional document sequences per branch, document type and fiscal year, with the live preview of the prefix pattern and the allocation of the next number. */
@Component({
  selector: 'app-multi-branch-sequences',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [SequencesStore],
  styleUrl: './multi-branch.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MULTI_BRANCH_SEQUENCES' | translate"
      [subtitle]="'BRANCH.UI.sequences_hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-sequence"
        (click)="openNew()"
      >
        {{ 'BRANCH.UI.new_sequence' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('BRANCH.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field">
        <span>{{ 'BRANCH.UI.f_branch' | translate }}</span>
        <nz-select
          nzAllowClear
          data-test="filter-branch"
          [(ngModel)]="filterBranch"
          (ngModelChange)="reload()"
        >
          @for (branch of store.branches(); track branch.id) {
            <nz-option
              [nzValue]="branch.id"
              [nzLabel]="branch.branch_code + ' · ' + branch.name"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'BRANCH.UI.f_document_type' | translate }}</span>
        <nz-select
          nzAllowClear
          data-test="filter-type"
          [(ngModel)]="filterType"
          (ngModelChange)="reload()"
        >
          @for (type of types; track type) {
            <nz-option
              [nzValue]="type"
              [nzLabel]="'BRANCH.V.DOCUMENT_TYPE.' + type | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'BRANCH.UI.f_fiscal_year' | translate }}</span>
        <nz-input-number
          data-test="filter-year"
          [(ngModel)]="filterYear"
          (ngModelChange)="reload()"
          [nzMin]="2000"
          [nzMax]="2100"
        ></nz-input-number>
      </label>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        [nzData]="store.items()"
        [nzShowPagination]="false"
        nzSize="small"
        data-test="sequences-table"
      >
        <thead>
          <tr>
            <th>{{ 'BRANCH.UI.c_branch' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_document_type' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_year' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_pattern' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_counter' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_next_number' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_last_date' | translate }}</th>
            <th>{{ 'BRANCH.UI.c_lock' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (sequence of table.data; track sequence.id) {
            <tr [attr.data-test]="'sequence-row-' + sequence.id">
              <td>
                {{ sequence.branch_code }}
                @if (sequence.activity_code) {
                  · {{ sequence.activity_code }}
                }
              </td>
              <td>{{ 'BRANCH.V.DOCUMENT_TYPE.' + sequence.document_type | translate }}</td>
              <td>{{ sequence.fiscal_year }}</td>
              <td>
                <code>{{ sequence.prefix_pattern }}</code>
                @if (sequence.sdi_series_code) {
                  · SDI {{ sequence.sdi_series_code }}
                }
              </td>
              <td>{{ sequence.current_last_number }}</td>
              <td>{{ sequence.next_formatted_number }}</td>
              <td>{{ sequence.last_issued_document_date }}</td>
              <td>
                <nz-tag [nzColor]="sequence.strict_chronological_lock ? 'green' : 'default'">
                  {{
                    (sequence.strict_chronological_lock
                      ? 'BRANCH.UI.lock_on'
                      : 'BRANCH.UI.lock_off'
                    ) | translate
                  }}
                </nz-tag>
              </td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="allocate"
                  (click)="openAllocate(sequence)"
                >
                  {{ 'BRANCH.UI.allocate_number' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="edit"
                  (click)="openEdit(sequence)"
                >
                  {{ 'BRANCH.UI.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'BRANCH.UI.confirm_delete_sequence' | translate"
                  (nzOnConfirm)="remove(sequence)"
                  data-test="delete"
                >
                  {{ 'BRANCH.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="9" data-test="empty">{{ 'BRANCH.UI.no_sequences' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="(editing() ? 'BRANCH.UI.edit_sequence' : 'BRANCH.UI.new_sequence') | translate"
      [nzOkText]="'BRANCH.UI.save' | translate"
      [nzCancelText]="'BRANCH.UI.cancel' | translate"
      [nzOkDisabled]="form.invalid || saving()"
      (nzOnOk)="save()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form [formGroup]="form" class="mb-form" data-test="sequence-form">
          <label class="field">
            <span>{{ 'BRANCH.UI.f_branch' | translate }}</span>
            <nz-select formControlName="branch_id" data-test="f-branch">
              @for (branch of store.branches(); track branch.id) {
                <nz-option
                  [nzValue]="branch.id"
                  [nzLabel]="branch.branch_code + ' · ' + branch.name"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_document_type' | translate }}</span>
            <nz-select formControlName="document_type" data-test="f-type">
              @for (type of types; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'BRANCH.V.DOCUMENT_TYPE.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_fiscal_year' | translate }}</span>
            <nz-input-number
              formControlName="fiscal_year"
              [nzMin]="2000"
              [nzMax]="2100"
              data-test="f-year"
            ></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_prefix_pattern' | translate }}</span>
            <input
              nz-input
              formControlName="prefix_pattern"
              [placeholder]="patternExample"
              data-test="f-pattern"
            />
            <small class="hint">{{ 'BRANCH.UI.hint_pattern' | translate }}</small>
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_padding' | translate }}</span>
            <nz-input-number
              formControlName="padding_length"
              [nzMin]="1"
              [nzMax]="12"
              data-test="f-padding"
            ></nz-input-number>
          </label>
          @if (isIt()) {
            <label class="field">
              <span>{{ 'BRANCH.UI.f_art36_activity' | translate }}</span>
              <nz-select
                nzAllowClear
                formControlName="separate_vat_activity_art36_id"
                data-test="f-activity"
              >
                @for (activity of store.activities(); track activity.id) {
                  <nz-option
                    [nzValue]="activity.id"
                    [nzLabel]="activity.activity_code + ' — ' + activity.description"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_sdi_series' | translate }}</span>
              <input nz-input formControlName="sdi_series_code" data-test="f-sdi" />
            </label>
          }
          <label nz-checkbox for="mb-sequence-strict-lock" nzId="mb-sequence-strict-lock" formControlName="strict_chronological_lock" data-test="f-lock">{{
            'BRANCH.UI.f_strict_lock' | translate
          }}</label>
          <p class="hint">{{ 'BRANCH.UI.hint_strict_lock' | translate }}</p>

          <div class="preview" data-test="pattern-preview">
            <strong>{{ 'BRANCH.UI.preview' | translate }}</strong>
            @if (store.preview(); as preview) {
              <ul>
                @for (example of preview.examples; track example) {
                  <li>{{ example }}</li>
                }
              </ul>
            } @else {
              <span class="hint">{{ 'BRANCH.UI.preview_empty' | translate }}</span>
            }
          </div>
          @if (serverError(); as detail) {
            <p class="error" data-test="server-error">{{ detail }}</p>
          }
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="allocating() !== null"
      [nzTitle]="'BRANCH.UI.allocate_number' | translate"
      [nzOkText]="'BRANCH.UI.allocate' | translate"
      [nzCancelText]="'BRANCH.UI.cancel' | translate"
      (nzOnOk)="allocate()"
      (nzOnCancel)="allocating.set(null)"
    >
      <ng-container *nzModalContent>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_document_date' | translate }}</span>
          <input nz-input type="date" data-test="f-allocate-date" [(ngModel)]="allocateDate" />
        </label>
        @if (store.allocated(); as number) {
          <p class="success" data-test="allocated">
            {{ 'BRANCH.UI.allocated' | translate }}: <strong>{{ number.formatted_number }}</strong>
          </p>
        }
        @if (allocateError(); as detail) {
          <p class="error" data-test="allocate-error">{{ detail }}</p>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class MultiBranchSequencesComponent implements OnInit {
  protected readonly store = inject(SequencesStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly auth = inject(AuthStore);
  private readonly active = inject(ActiveBranchStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly types = BRANCH_DOCUMENT_TYPES;
  protected readonly patternExample = '{{Year}}/{{BranchCode}}/';
  protected filterBranch: string | null = null;
  protected filterType: BranchDocumentType | null = null;
  protected filterYear: number | null = new Date().getFullYear();
  protected allocateDate = isoDate(new Date());
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly formOpen = signal(false);
  protected readonly editing = signal<SectionalSequence | null>(null);
  protected readonly allocating = signal<SectionalSequence | null>(null);
  protected readonly saving = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly allocateError = signal<string | null>(null);
  protected readonly isIt = computed(() => this.auth.activeJurisdiction() !== 'CH');

  readonly form = this.fb.group({
    branch_id: ['', Validators.required],
    document_type: ['SalesInvoice' as BranchDocumentType, Validators.required],
    fiscal_year: [new Date().getFullYear(), Validators.required],
    prefix_pattern: ['', [Validators.required, Validators.maxLength(120)]],
    padding_length: [4, [Validators.required, Validators.min(1), Validators.max(12)]],
    separate_vat_activity_art36_id: [''],
    sdi_series_code: [''],
    strict_chronological_lock: [true],
  });

  constructor() {
    effect(() => {
      this.active.revision();
      untracked(() => void this.reload());
    });

    this.form.valueChanges
      .pipe(debounceTime(250), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.refreshPreview());
  }

  ngOnInit(): void {
    void this.store.loadLookups();
  }

  protected reload(): Promise<void> {
    return this.store.load({
      ...(this.filterBranch ? { branch_id: this.filterBranch } : {}),
      ...(this.filterType ? { document_type: this.filterType } : {}),
      ...(this.filterYear ? { fiscal_year: this.filterYear } : {}),
    });
  }

  private refreshPreview(): void {
    const value = this.form.getRawValue();
    if (!value.branch_id || value.prefix_pattern.trim() === '') {
      return;
    }
    void this.store.previewPattern({
      branch_id: value.branch_id,
      fiscal_year: value.fiscal_year,
      prefix_pattern: value.prefix_pattern,
      padding_length: value.padding_length,
      current_last_number: this.editing()?.current_last_number ?? 0,
      ...(value.separate_vat_activity_art36_id
        ? { separate_vat_activity_art36_id: value.separate_vat_activity_art36_id }
        : {}),
    });
  }

  protected openNew(): void {
    this.editing.set(null);
    this.serverError.set(null);
    this.form.reset({
      fiscal_year: new Date().getFullYear(),
      padding_length: 4,
      strict_chronological_lock: true,
      document_type: 'SalesInvoice',
    });
    this.formOpen.set(true);
  }

  protected openEdit(sequence: SectionalSequence): void {
    this.editing.set(sequence);
    this.serverError.set(null);
    this.form.reset({
      branch_id: sequence.branch_id,
      document_type: sequence.document_type,
      fiscal_year: sequence.fiscal_year,
      prefix_pattern: sequence.prefix_pattern,
      padding_length: sequence.padding_length,
      separate_vat_activity_art36_id: sequence.separate_vat_activity_art36_id ?? '',
      sdi_series_code: sequence.sdi_series_code ?? '',
      strict_chronological_lock: sequence.strict_chronological_lock,
    });
    this.formOpen.set(true);
    this.refreshPreview();
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.serverError.set(null);
    const outcome = await this.store.save(
      {
        ...value,
        separate_vat_activity_art36_id: value.separate_vat_activity_art36_id || null,
        sdi_series_code: value.sdi_series_code || null,
      },
      this.editing()?.id,
    );
    this.saving.set(false);

    if (outcome.ok) {
      this.formOpen.set(false);
      this.feedback.set({ type: 'success', key: 'BRANCH.UI.saved', text: null });
    } else {
      this.serverError.set(outcome.problem?.detail ?? null);
    }
  }

  protected async remove(sequence: SectionalSequence): Promise<void> {
    const outcome = await this.store.remove(sequence.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'BRANCH.UI.deleted', text: null }
        : { type: 'error', key: 'BRANCH.UI.delete_failed', text: outcome.problem?.detail ?? null },
    );
  }

  protected openAllocate(sequence: SectionalSequence): void {
    this.allocateError.set(null);
    this.allocating.set(sequence);
  }

  protected async allocate(): Promise<void> {
    const sequence = this.allocating();
    if (!sequence) {
      return;
    }
    const outcome = await this.store.allocate({
      sequence_id: sequence.id,
      document_date: this.allocateDate,
    });
    this.allocateError.set(outcome.ok ? null : (outcome.problem?.detail ?? null));
  }
}
