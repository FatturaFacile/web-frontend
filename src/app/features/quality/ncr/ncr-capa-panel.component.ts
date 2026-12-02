import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule, NzTableQueryParams } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CapaListFilters,
  NCR_CAPA_STATUSES,
  NcrAnalysis,
  NcrCapa,
  NcrCapaPayload,
  NcrCapaType,
  QualityNcrApiService,
  SettingsApiService,
  TranslateService,
  UserResource,
} from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText, blankToNull, todayIso } from '../../fleet/fleet.util';
import { NcrEvidenceComponent } from './ncr-evidence.component';
import { CAPA_STATUS_COLORS } from './ncr.util';

type Dialog =
  | { kind: 'create' }
  | { kind: 'complete'; capa: NcrCapa }
  | { kind: 'schedule'; capa: NcrCapa }
  | { kind: 'verify'; capa: NcrCapa }
  | { kind: 'evidence'; capa: NcrCapa };

const DELAYS = [30, 60, 90] as const;

/**
 * Corrective and preventive actions, either of one non-conformity or as a company register with filters and paging.
 * Hosts the dialogs to raise, complete, schedule the delayed effectiveness check, verify and document an action.
 */
@Component({
  selector: 'app-ncr-capa-panel',
  styleUrl: './ncr.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NcrEvidenceComponent,
    TranslatePipe,
    NzButtonModule,

    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <div class="toolbar">
      @if (standalone()) {
        <input
          nz-input
          class="search"
          [placeholder]="'QUALITY_NCR.SEARCH' | translate"
          [ngModel]="filters().q"
          (ngModelChange)="patch({ q: $event })"
        />
        <nz-select
          nzAllowClear
          style="width: 190px"
          [nzPlaceHolder]="'QUALITY_NCR.STATUS' | translate"
          [ngModel]="filters().status"
          (ngModelChange)="patch({ status: $event })"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="'QUALITY_NCR.CAPA_STATUS_' + status.toUpperCase() | translate"
            ></nz-option>
          }
        </nz-select>
        <nz-select
          nzAllowClear
          style="width: 150px"
          [nzPlaceHolder]="'QUALITY_NCR.CAPA_TYPE' | translate"
          [ngModel]="filters().type"
          (ngModelChange)="patch({ type: $event })"
        >
          <nz-option
            nzValue="corrective"
            [nzLabel]="'QUALITY_NCR.TYPE_CORRECTIVE' | translate"
          ></nz-option>
          <nz-option
            nzValue="preventive"
            [nzLabel]="'QUALITY_NCR.TYPE_PREVENTIVE' | translate"
          ></nz-option>
        </nz-select>
        <nz-select
          nzAllowClear
          nzShowSearch
          style="width: 180px"
          [nzPlaceHolder]="'QUALITY_NCR.ASSIGNEE' | translate"
          [ngModel]="filters().owner_id"
          (ngModelChange)="patch({ owner_id: $event })"
        >
          @for (user of users(); track user.id) {
            <nz-option [nzValue]="user.id" [nzLabel]="user.name"></nz-option>
          }
        </nz-select>
        <button
          nz-button
          [nzType]="filters().overdue ? 'primary' : 'default'"
          (click)="patch({ overdue: !filters().overdue })"
        >
          {{ 'QUALITY_NCR.ONLY_OVERDUE' | translate }}
        </button>
        <button
          nz-button
          [nzType]="filters().pending_verification ? 'primary' : 'default'"
          (click)="patch({ pending_verification: !filters().pending_verification })"
        >
          {{ 'QUALITY_NCR.ONLY_PENDING_CHECK' | translate }}
        </button>
        <button
          nz-button
          [nzType]="filters().verification_overdue ? 'primary' : 'default'"
          (click)="patch({ verification_overdue: !filters().verification_overdue })"
        >
          {{ 'QUALITY_NCR.ONLY_CHECK_OVERDUE' | translate }}
        </button>
      }
      @if (editable()) {
        <button nz-button nzType="primary" (click)="openCreate()">
          {{ 'QUALITY_NCR.NEW_CAPA' | translate }}
        </button>
      }
    </div>

    <nz-table
      nzSize="small"
      [nzFrontPagination]="!standalone()"
      [nzData]="rows()"
      [nzLoading]="loading()"
      [nzTotal]="total()"
      [nzPageIndex]="filters().page ?? 1"
      [nzPageSize]="filters().per_page ?? 25"
      (nzQueryParams)="onQueryParams($event)"
    >
      <thead>
        <tr>
          <th>{{ 'QUALITY_NCR.NUMBER' | translate }}</th>
          <th>{{ 'QUALITY_NCR.CAPA_TYPE' | translate }}</th>
          <th>{{ 'QUALITY_NCR.TITLE' | translate }}</th>
          <th>{{ 'QUALITY_NCR.OWNER' | translate }}</th>
          <th>{{ 'QUALITY_NCR.DUE_DATE' | translate }}</th>
          <th>{{ 'QUALITY_NCR.STATUS' | translate }}</th>
          <th>{{ 'QUALITY_NCR.CHECK_DUE' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.id) {
          <tr>
            <td>{{ row.number }}</td>
            <td>{{ 'QUALITY_NCR.TYPE_' + row.type.toUpperCase() | translate }}</td>
            <td>{{ row.title }}</td>
            <td>{{ ownerName(row.owner_id) }}</td>
            <td>
              {{ row.due_date }}
              @if (row.is_overdue) {
                <nz-tag nzColor="red">{{ 'QUALITY_NCR.OVERDUE' | translate }}</nz-tag>
              }
            </td>
            <td>
              <nz-tag [nzColor]="statusColor(row.status)">{{
                'QUALITY_NCR.CAPA_STATUS_' + row.status.toUpperCase() | translate
              }}</nz-tag>
            </td>
            <td>
              {{ row.effectiveness_check_due_date ?? '-' }}
              @if (row.is_verification_overdue) {
                <nz-tag nzColor="red">{{ 'QUALITY_NCR.OVERDUE' | translate }}</nz-tag>
              }
            </td>
            <td>
              <div class="row-actions">
                @if (editable()) {
                  @if (row.status === 'open') {
                    <button nz-button nzType="link" nzSize="small" (click)="run(row, 'start')">
                      {{ 'QUALITY_NCR.ACTION_START' | translate }}
                    </button>
                  }
                  @if (row.status === 'open' || row.status === 'in_progress') {
                    <button
                      nz-button
                      nzType="link"
                      nzSize="small"
                      (click)="openDialog({ kind: 'complete', capa: row })"
                    >
                      {{ 'QUALITY_NCR.ACTION_COMPLETE' | translate }}
                    </button>
                  }
                  @if (
                    row.status === 'open' ||
                    row.status === 'in_progress' ||
                    row.status === 'completed'
                  ) {
                    <button
                      nz-button
                      nzType="link"
                      nzSize="small"
                      (click)="openDialog({ kind: 'schedule', capa: row })"
                    >
                      {{ 'QUALITY_NCR.ACTION_SCHEDULE' | translate }}
                    </button>
                  }
                  @if (row.status === 'completed') {
                    <button
                      nz-button
                      nzType="link"
                      nzSize="small"
                      (click)="openDialog({ kind: 'verify', capa: row })"
                    >
                      {{ 'QUALITY_NCR.ACTION_VERIFY' | translate }}
                    </button>
                  }
                  @if (row.status !== 'cancelled' && row.status !== 'verified') {
                    <button
                      nz-button
                      nzType="link"
                      nzDanger
                      nzSize="small"
                      (click)="run(row, 'cancel')"
                    >
                      {{ 'QUALITY_NCR.ACTION_CANCEL' | translate }}
                    </button>
                  }
                }
                <button
                  nz-button
                  nzType="link"
                  nzSize="small"
                  (click)="openDialog({ kind: 'evidence', capa: row })"
                >
                  {{ 'QUALITY_NCR.TAB_EVIDENCE' | translate }}
                </button>
              </div>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (!loading() && rows().length === 0) {
      <nz-empty [nzNotFoundContent]="'QUALITY_NCR.NO_CAPA' | translate"></nz-empty>
    }

    <nz-modal
      [nzVisible]="dialog() !== null"
      [nzWidth]="640"
      [nzTitle]="dialogTitle() | translate"
      [nzFooter]="dialog()?.kind === 'evidence' ? null : footer"
      (nzOnCancel)="dialog.set(null)"
    >
      <ng-container *nzModalContent>
        @switch (dialog()?.kind) {
          @case ('create') {
            <div class="form-row">
              <nz-select [(ngModel)]="draft.type" style="width: 100%">
                <nz-option
                  nzValue="corrective"
                  [nzLabel]="'QUALITY_NCR.TYPE_CORRECTIVE' | translate"
                ></nz-option>
                <nz-option
                  nzValue="preventive"
                  [nzLabel]="'QUALITY_NCR.TYPE_PREVENTIVE' | translate"
                ></nz-option>
              </nz-select>
              <nz-select
                nzShowSearch
                [(ngModel)]="draft.owner_id"
                style="width: 100%"
                [nzPlaceHolder]="'QUALITY_NCR.OWNER' | translate"
              >
                @for (user of users(); track user.id) {
                  <nz-option [nzValue]="user.id" [nzLabel]="user.name"></nz-option>
                }
              </nz-select>
            </div>
            <input
              nz-input
              [(ngModel)]="draft.title"
              [placeholder]="'QUALITY_NCR.TITLE' | translate"
              maxlength="190"
            />
            <textarea
              nz-input
              rows="3"
              [(ngModel)]="draft.description"
              [placeholder]="'QUALITY_NCR.ACTION_PLAN' | translate"
              maxlength="4000"
            ></textarea>
            <div class="form-row">
              <input
                nz-input
                type="date"
                [(ngModel)]="draft.due_date"
                [attr.aria-label]="'QUALITY_NCR.DUE_DATE' | translate"
              />
              @if (analyses().length > 0) {
                <nz-select
                  nzAllowClear
                  [(ngModel)]="draft.root_cause_analysis_id"
                  style="width: 100%"
                  [nzPlaceHolder]="'QUALITY_NCR.ROOT_CAUSE_REF' | translate"
                >
                  @for (analysis of analyses(); track analysis.id) {
                    <nz-option
                      [nzValue]="analysis.id"
                      [nzLabel]="
                        ('QUALITY_NCR.METHOD_' + analysis.method.toUpperCase() | translate) +
                        ' · ' +
                        analysis.problem_statement
                      "
                    ></nz-option>
                  }
                </nz-select>
              }
            </div>
            <div class="form-row">
              <nz-select
                nzAllowClear
                [(ngModel)]="draft.delay"
                style="width: 100%"
                [nzPlaceHolder]="'QUALITY_NCR.VERIFICATION_DELAY' | translate"
              >
                @for (days of delays; track days) {
                  <nz-option
                    [nzValue]="days"
                    [nzLabel]="days + ' ' + ('QUALITY_NCR.DAYS' | translate)"
                  ></nz-option>
                }
              </nz-select>
              <input
                nz-input
                type="date"
                [(ngModel)]="draft.check_date"
                [attr.aria-label]="'QUALITY_NCR.CHECK_DUE' | translate"
              />
            </div>
            <textarea
              nz-input
              rows="2"
              [(ngModel)]="draft.criteria"
              [placeholder]="'QUALITY_NCR.VERIFICATION_CRITERIA' | translate"
              maxlength="4000"
            ></textarea>
          }
          @case ('complete') {
            <textarea
              nz-input
              rows="3"
              [(ngModel)]="draft.notes"
              [placeholder]="'QUALITY_NCR.IMPLEMENTATION_NOTES' | translate"
              maxlength="4000"
            ></textarea>
            <input
              nz-input
              type="date"
              [(ngModel)]="draft.check_date"
              [attr.aria-label]="'QUALITY_NCR.CHECK_DUE' | translate"
            />
          }
          @case ('schedule') {
            <div class="form-row">
              <nz-select
                nzAllowClear
                [(ngModel)]="draft.delay"
                style="width: 100%"
                [nzPlaceHolder]="'QUALITY_NCR.VERIFICATION_DELAY' | translate"
              >
                @for (days of delays; track days) {
                  <nz-option
                    [nzValue]="days"
                    [nzLabel]="days + ' ' + ('QUALITY_NCR.DAYS' | translate)"
                  ></nz-option>
                }
              </nz-select>
              <input
                nz-input
                type="date"
                [(ngModel)]="draft.check_date"
                [attr.aria-label]="'QUALITY_NCR.CHECK_DUE' | translate"
              />
            </div>
            <textarea
              nz-input
              rows="3"
              [(ngModel)]="draft.criteria"
              [placeholder]="'QUALITY_NCR.VERIFICATION_CRITERIA' | translate"
              maxlength="4000"
            ></textarea>
          }
          @case ('verify') {
            @if (verifyTarget(); as target) {
              @if (target.verification_criteria) {
                <p class="muted">
                  {{ 'QUALITY_NCR.VERIFICATION_CRITERIA' | translate }}:
                  {{ target.verification_criteria }}
                </p>
              }
            }
            <nz-select [(ngModel)]="draft.result" style="width: 100%">
              <nz-option
                nzValue="effective"
                [nzLabel]="'QUALITY_NCR.RESULT_EFFECTIVE' | translate"
              ></nz-option>
              <nz-option
                nzValue="not_effective"
                [nzLabel]="'QUALITY_NCR.RESULT_NOT_EFFECTIVE' | translate"
              ></nz-option>
            </nz-select>
            <textarea
              nz-input
              rows="3"
              [(ngModel)]="draft.notes"
              [placeholder]="'QUALITY_NCR.VERIFICATION_EVIDENCE' | translate"
              maxlength="4000"
            ></textarea>
            @if (draft.result === 'not_effective') {
              <label>
                <input type="checkbox" [(ngModel)]="draft.raise_follow_up" />
                {{ 'QUALITY_NCR.RAISE_FOLLOW_UP' | translate }}
              </label>
            }
          }
          @case ('evidence') {
            @if (evidenceTarget(); as target) {
              <app-ncr-evidence
                [nonconformityId]="target.nonconformity_id ?? ''"
                [capaId]="target.id"
                [evidence]="target.evidence ?? []"
                [editable]="editable()"
                (changed)="reload()"
              />
            }
          }
        }
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      <button nz-button (click)="dialog.set(null)">{{ 'QUALITY_NCR.CANCEL' | translate }}</button>
      <button nz-button nzType="primary" [disabled]="!canSubmit()" (click)="submit()">
        {{ 'QUALITY_NCR.SAVE' | translate }}
      </button>
    </ng-template>
  `,
})
export class NcrCapaPanelComponent implements OnInit {
  private readonly api = inject(QualityNcrApiService);
  private readonly settings = inject(SettingsApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  /** Restricts the list to one non-conformity; without it the panel is the company register. */
  readonly nonconformityId = input<string | null>(null);
  readonly analyses = input<NcrAnalysis[]>([]);
  readonly editable = input(true);
  readonly standalone = input(false);
  readonly changed = output<void>();

  readonly statuses = NCR_CAPA_STATUSES;
  readonly delays = DELAYS;
  readonly rows = signal<NcrCapa[]>([]);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly users = signal<UserResource[]>([]);
  readonly dialog = signal<Dialog | null>(null);
  readonly filters = signal<CapaListFilters>({ page: 1, per_page: 25 });
  readonly verifyTarget = computed(() => this.targetOf('verify'));
  readonly evidenceTarget = computed(() => {
    const target = this.targetOf('evidence');

    return target ? (this.rows().find((row) => row.id === target.id) ?? target) : null;
  });

  draft = this.blankDraft();

  constructor() {
    effect(() => {
      this.nonconformityId();
      untracked(() => this.reload());
    });
  }

  ngOnInit(): void {
    this.settings.getTenantUsers().subscribe({
      next: (response) => this.users.set(response.data),
      error: () => this.users.set([]),
    });
  }

  statusColor(status: NcrCapa['status']): string {
    return CAPA_STATUS_COLORS[status];
  }

  ownerName(id: string): string {
    return this.users().find((user) => user.id === id)?.name ?? '-';
  }

  dialogTitle(): string {
    const kind = this.dialog()?.kind ?? 'create';

    return `QUALITY_NCR.DIALOG_${kind.toUpperCase()}`;
  }

  patch(change: Partial<CapaListFilters>): void {
    this.filters.update((current) => ({ ...current, ...change, page: 1 }));
    this.reload();
  }

  onQueryParams(params: NzTableQueryParams): void {
    const current = this.filters();
    if (
      !this.standalone() ||
      (params.pageIndex === current.page && params.pageSize === current.per_page)
    ) {
      return;
    }

    this.filters.set({ ...current, page: params.pageIndex, per_page: params.pageSize });
    this.reload();
  }

  reload(): void {
    this.loading.set(true);
    const nonconformityId = this.nonconformityId();
    const filters = nonconformityId
      ? { ...this.filters(), nonconformity_id: nonconformityId, per_page: 100 }
      : this.filters();
    this.api.listCapa(filters).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.total.set(response.meta?.total ?? response.data.length);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.message.error(this.translate.instant('QUALITY_NCR.ACTION_ERROR'));
      },
    });
  }

  openCreate(): void {
    this.draft = this.blankDraft();
    this.dialog.set({ kind: 'create' });
  }

  openDialog(dialog: Dialog): void {
    this.draft = this.blankDraft();
    if (dialog.kind === 'schedule' || dialog.kind === 'complete') {
      this.draft.criteria = dialog.capa.verification_criteria ?? '';
      this.draft.check_date = dialog.capa.effectiveness_check_due_date ?? '';
      this.draft.delay = dialog.capa.verification_delay_days;
    }

    if (dialog.kind === 'verify') {
      this.draft.raise_follow_up = true;
    }

    this.dialog.set(dialog);
  }

  canSubmit(): boolean {
    const dialog = this.dialog();
    switch (dialog?.kind) {
      case 'create':
        return (
          this.draft.title.trim() !== '' &&
          this.draft.owner_id !== null &&
          this.draft.due_date !== ''
        );
      case 'schedule':
        return this.draft.check_date !== '' || this.draft.delay !== null;
      default:
        return dialog !== null;
    }
  }

  run(row: NcrCapa, action: 'start' | 'cancel'): void {
    const request$ = action === 'start' ? this.api.startCapa(row.id) : this.api.cancelCapa(row.id);
    request$.subscribe({ next: () => this.done(), error: (error: unknown) => this.fail(error) });
  }

  submit(): void {
    const dialog = this.dialog();
    if (!dialog) {
      return;
    }

    const draft = this.draft;
    switch (dialog.kind) {
      case 'create':
        this.api
          .createCapa(this.createPayload())
          .subscribe({ next: () => this.done(), error: (error: unknown) => this.fail(error) });
        break;
      case 'complete':
        this.api
          .completeCapa(dialog.capa.id, blankToNull(draft.notes), blankToNull(draft.check_date))
          .subscribe({ next: () => this.done(), error: (error: unknown) => this.fail(error) });
        break;
      case 'schedule':
        this.api
          .scheduleVerification(dialog.capa.id, {
            effectiveness_check_due_date: blankToNull(draft.check_date),
            verification_delay_days: draft.delay,
            verification_criteria: blankToNull(draft.criteria),
          })
          .subscribe({ next: () => this.done(), error: (error: unknown) => this.fail(error) });
        break;
      case 'verify':
        this.api
          .verifyEffectiveness(dialog.capa.id, {
            result: draft.result,
            notes: blankToNull(draft.notes),
            raise_follow_up: draft.result === 'not_effective' && draft.raise_follow_up,
          })
          .subscribe({ next: () => this.done(), error: (error: unknown) => this.fail(error) });
        break;
      case 'evidence':
        this.dialog.set(null);
        break;
    }
  }

  private createPayload(): NcrCapaPayload {
    const draft = this.draft;

    return {
      nonconformity_id: this.nonconformityId(),
      type: draft.type,
      title: draft.title.trim(),
      description: blankToNull(draft.description),
      owner_id: draft.owner_id ?? '',
      due_date: draft.due_date,
      root_cause_analysis_id: draft.root_cause_analysis_id,
      verification_criteria: blankToNull(draft.criteria),
      verification_delay_days: draft.delay,
      effectiveness_check_due_date: blankToNull(draft.check_date),
    };
  }

  private targetOf(kind: 'verify' | 'evidence'): NcrCapa | null {
    const dialog = this.dialog();

    return dialog && dialog.kind === kind ? dialog.capa : null;
  }

  private done(): void {
    this.dialog.set(null);
    this.message.success(this.translate.instant('QUALITY_NCR.SAVED'));
    this.reload();
    this.changed.emit();
  }

  private fail(error: unknown): void {
    this.message.error(apiErrorText(error) ?? this.translate.instant('QUALITY_NCR.ACTION_ERROR'));
  }

  private blankDraft(): {
    type: NcrCapaType;
    owner_id: string | null;
    title: string;
    description: string;
    due_date: string;
    root_cause_analysis_id: string | null;
    delay: number | null;
    check_date: string;
    criteria: string;
    notes: string;
    result: 'effective' | 'not_effective';
    raise_follow_up: boolean;
  } {
    return {
      type: 'corrective',
      owner_id: null,
      title: '',
      description: '',
      due_date: todayIso(),
      root_cause_analysis_id: null,
      delay: null,
      check_date: '',
      criteria: '',
      notes: '',
      result: 'effective',
      raise_follow_up: true,
    };
  }
}
