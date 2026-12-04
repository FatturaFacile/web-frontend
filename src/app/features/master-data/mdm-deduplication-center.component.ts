import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  I18nService,
  MDM_CANDIDATE_SOURCES,
  MDM_RESOLUTION_ACTIONS,
  MdmCandidate,
  MdmCandidateSource,
  MdmFieldResolution,
  MdmMergeAudit,
  MdmResolutionAction,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MdmMergeWizardComponent } from './mdm-merge-wizard.component';
import { MdmAuditsStore, MdmCandidatesStore } from './master-data.stores';
import { displayValue, referenceRows, scoreLabel } from './master-data.util';

/** Minimum similarity offered by the filter. */
export const MDM_SCORE_FILTERS = [0, 60, 75, 90] as const;

const ALL = 'all';

/** Deduplication Center: the review queue of the duplicates found by the scans (merge, keep both, discard) and the audit log of the merges. */
@Component({
  selector: 'app-mdm-deduplication-center',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MdmCandidatesStore, MdmAuditsStore],
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    MdmMergeWizardComponent,
  ],
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      align-items: end;
      margin-bottom: 16px;
    }
    .filter {
      display: grid;
      gap: 4px;
      min-width: 180px;
    }
    .spacer {
      flex: 1;
    }
    .partner {
      display: grid;
      gap: 2px;
    }
    .muted {
      color: var(--ant-color-text-secondary, #666);
    }
    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .feedback {
      margin-bottom: 12px;
    }
  `,
  template: `
    <app-page-header [title]="'PAGE_TITLE.MDM_DEDUP' | translate" [subtitle]="'MDM.UI.center.subtitle' | translate"></app-page-header>

    <nz-card>
      <nz-tabset [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="onTab($event)">
        <nz-tab [nzTitle]="'MDM.UI.center.tab.candidates' | translate">
          <div class="toolbar">
            <div class="filter">
              <label for="mdm-filter-state">{{ 'MDM.UI.center.filter.state' | translate }}</label>
              <nz-select nzId="mdm-filter-state" [ngModel]="stateFilter()" (ngModelChange)="onState($event)">
                <nz-option [nzValue]="all" [nzLabel]="'MDM.UI.center.filter.all' | translate"></nz-option>
                @for (state of states; track state) {
                  <nz-option [nzValue]="state" [nzLabel]="'MDM.UI.center.state.' + state | translate"></nz-option>
                }
              </nz-select>
            </div>
            <div class="filter">
              <label for="mdm-filter-source">{{ 'MDM.UI.center.filter.source' | translate }}</label>
              <nz-select nzId="mdm-filter-source" [ngModel]="sourceFilter()" (ngModelChange)="onSource($event)">
                <nz-option [nzValue]="all" [nzLabel]="'MDM.UI.center.filter.all' | translate"></nz-option>
                @for (source of sources; track source) {
                  <nz-option [nzValue]="source" [nzLabel]="'MDM.UI.center.source.' + source | translate"></nz-option>
                }
              </nz-select>
            </div>
            <div class="filter">
              <label for="mdm-filter-score">{{ 'MDM.UI.center.filter.minScore' | translate }}</label>
              <nz-select nzId="mdm-filter-score" [ngModel]="minScore()" (ngModelChange)="onScore($event)">
                @for (score of scoreFilters; track score) {
                  <nz-option [nzValue]="score" [nzLabel]="score + '%'"></nz-option>
                }
              </nz-select>
            </div>
            <span class="spacer"></span>
            <button nz-button data-test="refresh" (click)="candidates.load()">{{ 'MDM.UI.center.action.refresh' | translate }}</button>
            <button
              nz-button
              nzType="primary"
              data-test="batch"
              nz-popconfirm
              [nzPopconfirmTitle]="'MDM.UI.center.batch.confirm' | translate"
              [nzLoading]="candidates.batchBusy()"
              (nzOnConfirm)="startBatch()"
            >
              {{ 'MDM.UI.center.batch.start' | translate }}
            </button>
          </div>
          <p class="muted">{{ 'MDM.UI.center.batch.help' | translate }}</p>

          @if (candidates.error(); as failure) {
            <nz-alert
              class="feedback"
              data-test="candidates-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="failure.message ?? ('MDM.UI.center.loadError' | translate)"
            ></nz-alert>
          }

          <nz-table
            [nzData]="candidates.items()"
            [nzLoading]="candidates.loading()"
            [nzFrontPagination]="false"
            [nzTotal]="candidates.meta()?.total ?? 0"
            [nzPageIndex]="candidates.filters().page ?? 1"
            [nzPageSize]="candidates.filters().per_page ?? 25"
            (nzPageIndexChange)="onCandidatePage($event)"
            nzSize="middle"
          >
            <thead>
              <tr>
                <th>{{ 'MDM.UI.center.column.partners' | translate }}</th>
                <th>{{ 'MDM.UI.center.column.score' | translate }}</th>
                <th>{{ 'MDM.UI.center.column.reasons' | translate }}</th>
                <th>{{ 'MDM.UI.center.column.state' | translate }}</th>
                <th>{{ 'MDM.UI.center.column.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (candidate of candidates.items(); track candidate.id) {
                <tr data-test="candidate-row">
                  <td>
                    <div class="partner">
                      <strong>{{ candidate.existing_partner?.display_name ?? '-' }}</strong>
                      <span class="muted">{{ partnerKeys(candidate.existing_partner) }}</span>
                    </div>
                    <div class="partner">
                      <strong>{{ otherName(candidate) }}</strong>
                      <span class="muted">{{ partnerKeys(candidate.other_partner) }}</span>
                    </div>
                  </td>
                  <td>{{ score(candidate) }}%</td>
                  <td>
                    <div class="tags">
                      @for (reason of candidate.match_reasons; track reason) {
                        <nz-tag>{{ 'MDM.UI.duplicates.reason.' + reason | translate }}</nz-tag>
                      }
                    </div>
                  </td>
                  <td>
                    <nz-tag [nzColor]="stateColor(candidate.resolution_action)">{{
                      'MDM.UI.center.state.' + candidate.resolution_action | translate
                    }}</nz-tag>
                    <div class="muted">{{ 'MDM.UI.center.source.' + candidate.source | translate }}</div>
                  </td>
                  <td>
                    @if (candidate.resolution_action === 'Pending') {
                      <div class="actions">
                        @if (candidate.other_partner_id) {
                          <button
                            nz-button
                            nzType="primary"
                            nzSize="small"
                            data-test="merge"
                            [disabled]="candidates.busyId() === candidate.id"
                            (click)="openWizard(candidate)"
                          >
                            {{ 'MDM.UI.center.action.merge' | translate }}
                          </button>
                        }
                        <button
                          nz-button
                          nzSize="small"
                          data-test="keep-both"
                          [nzLoading]="candidates.busyId() === candidate.id"
                          (click)="resolve(candidate, 'KeepBoth')"
                        >
                          {{ 'MDM.UI.center.action.keepBoth' | translate }}
                        </button>
                        <button
                          nz-button
                          nzSize="small"
                          data-test="discard"
                          [nzLoading]="candidates.busyId() === candidate.id"
                          (click)="resolve(candidate, 'Discard')"
                        >
                          {{ 'MDM.UI.center.action.discard' | translate }}
                        </button>
                      </div>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (candidates.isEmpty()) {
            <nz-empty data-test="candidates-empty" [nzNotFoundContent]="'MDM.UI.center.empty.candidates' | translate"></nz-empty>
          }
        </nz-tab>

        <nz-tab [nzTitle]="'MDM.UI.center.tab.audits' | translate">
          @if (audits.error(); as failure) {
            <nz-alert
              class="feedback"
              data-test="audits-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="failure.message ?? ('MDM.UI.center.loadError' | translate)"
            ></nz-alert>
          }
          <nz-table
            [nzData]="audits.items()"
            [nzLoading]="audits.loading()"
            [nzFrontPagination]="false"
            [nzTotal]="audits.meta()?.total ?? 0"
            [nzPageIndex]="audits.page()"
            [nzPageSize]="25"
            (nzPageIndexChange)="audits.load($event)"
            nzSize="middle"
          >
            <thead>
              <tr>
                <th>{{ 'MDM.UI.center.column.date' | translate }}</th>
                <th>{{ 'MDM.UI.center.column.survivor' | translate }}</th>
                <th>{{ 'MDM.UI.center.column.absorbed' | translate }}</th>
                <th>{{ 'MDM.UI.center.column.moved' | translate }}</th>
                <th>{{ 'MDM.UI.center.column.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (audit of audits.items(); track audit.id) {
                <tr data-test="audit-row">
                  <td>{{ audit.created_at | date: 'short' }}</td>
                  <td>{{ audit.survivor_partner?.display_name ?? audit.survivor_partner_id }}</td>
                  <td>{{ audit.absorbed_partner?.display_name ?? audit.absorbed_partner_id }}</td>
                  <td>
                    {{ audit.reassigned_invoices_count }} / {{ audit.reassigned_orders_count }} / {{ audit.reassigned_ledger_entries_count }}
                  </td>
                  <td>
                    <button nz-button nzSize="small" data-test="audit-details" (click)="selectedAudit.set(audit)">
                      {{ 'MDM.UI.center.action.details' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!audits.loading() && audits.items().length === 0) {
            <nz-empty data-test="audits-empty" [nzNotFoundContent]="'MDM.UI.center.empty.audits' | translate"></nz-empty>
          }
        </nz-tab>
      </nz-tabset>
    </nz-card>

    <nz-drawer
      [nzVisible]="selectedAudit() !== null"
      nzPlacement="right"
      nzWidth="640px"
      [nzTitle]="'MDM.UI.center.audit.title' | translate"
      (nzOnClose)="selectedAudit.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (selectedAudit(); as audit) {
          <h4>{{ 'MDM.UI.center.audit.resolutions' | translate }}</h4>
          <nz-table [nzData]="resolutionRows(audit)" [nzShowPagination]="false" nzSize="small">
            <thead>
              <tr>
                <th>{{ 'MDM.UI.wizard.resolve.field' | translate }}</th>
                <th>{{ 'MDM.UI.center.audit.winner.survivor' | translate }}</th>
                <th>{{ 'MDM.UI.center.audit.previous' | translate }}</th>
                <th>{{ 'MDM.UI.center.audit.new' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of resolutionRows(audit); track row.field) {
                <tr data-test="resolution-row">
                  <td>{{ 'MDM.UI.field.' + row.field | translate }}</td>
                  <td>{{ 'MDM.UI.center.audit.winner.' + row.resolution.winner | translate }}</td>
                  <td>{{ text(row.resolution.previous_value) }}</td>
                  <td>{{ text(row.resolution.new_value) }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <h4>{{ 'MDM.UI.wizard.linked.title' | translate }}</h4>
          <nz-table [nzData]="references(audit)" [nzShowPagination]="false" nzSize="small">
            <tbody>
              @for (row of references(audit); track row.reference) {
                <tr>
                  <td>{{ row.reference }}</td>
                  <td>{{ row.count }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>

    <app-mdm-merge-wizard
      [(open)]="wizardOpen"
      [partnerIds]="wizardIds()"
      (merged)="onMerged()"
    />
  `,
})
export class MdmDeduplicationCenterComponent implements OnInit {
  protected readonly candidates = inject(MdmCandidatesStore);
  protected readonly audits = inject(MdmAuditsStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly all = ALL;
  protected readonly states = MDM_RESOLUTION_ACTIONS;
  protected readonly sources = MDM_CANDIDATE_SOURCES;
  protected readonly scoreFilters = MDM_SCORE_FILTERS;

  protected readonly tab = signal(0);
  protected readonly stateFilter = signal<string>('Pending');
  protected readonly sourceFilter = signal<string>(ALL);
  protected readonly minScore = signal<number>(0);
  protected readonly selectedAudit = signal<MdmMergeAudit | null>(null);
  protected readonly wizardOpen = signal(false);
  protected readonly wizardIds = signal<readonly string[]>([]);

  ngOnInit(): void {
    void this.candidates.load();
  }

  protected onTab(index: number): void {
    this.tab.set(index);
    if (index === 1) {
      void this.audits.load(1);
    }
  }

  protected onState(value: string): void {
    this.stateFilter.set(value);
    void this.candidates.setFilters({ resolution_action: value === ALL ? null : (value as MdmResolutionAction) });
  }

  protected onSource(value: string): void {
    this.sourceFilter.set(value);
    void this.candidates.setFilters({ source: value === ALL ? null : (value as MdmCandidateSource) });
  }

  protected onScore(value: number): void {
    this.minScore.set(value);
    void this.candidates.setFilters({ min_score: value === 0 ? null : value });
  }

  protected onCandidatePage(page: number): void {
    void this.candidates.setFilters({ page });
  }

  protected score(candidate: MdmCandidate): number {
    return scoreLabel(candidate);
  }

  protected otherName(candidate: MdmCandidate): string {
    return (
      candidate.other_partner?.display_name ??
      String(candidate.incoming_partner_payload['company_name'] ?? candidate.incoming_partner_payload['last_name'] ?? '-')
    );
  }

  protected partnerKeys(partner: MdmCandidate['existing_partner']): string {
    return partner === null
      ? ''
      : [partner.vat_number ?? partner.uid_number ?? partner.fiscal_code, partner.email, partner.phone].filter((part): part is string => !!part).join(' · ');
  }

  protected stateColor(action: MdmResolutionAction): string {
    return action === 'Pending' ? 'warning' : action === 'Merge' ? 'success' : 'default';
  }

  protected text(value: MdmFieldResolution['new_value']): string {
    return displayValue(value);
  }

  protected resolutionRows(audit: MdmMergeAudit): { field: string; resolution: MdmFieldResolution }[] {
    return Object.entries(audit.field_resolution_map).map(([field, resolution]) => ({ field, resolution }));
  }

  protected references(audit: MdmMergeAudit): { reference: string; count: number }[] {
    return referenceRows(audit.reassigned_relations_summary.repointed);
  }

  protected openWizard(candidate: MdmCandidate): void {
    if (candidate.other_partner_id === null) {
      return;
    }
    this.wizardIds.set([candidate.existing_partner_id, candidate.other_partner_id]);
    this.wizardOpen.set(true);
  }

  protected onMerged(): void {
    this.message.success(this.i18n.translate('MDM.UI.center.resolved'));
    void this.candidates.load();
    void this.audits.load(1);
  }

  protected async resolve(candidate: MdmCandidate, action: 'KeepBoth' | 'Discard'): Promise<void> {
    const outcome = await this.candidates.resolve(candidate.id, { action });
    if (outcome.ok) {
      this.message.success(this.i18n.translate('MDM.UI.center.resolved'));
    } else {
      this.message.error(outcome.message ?? this.i18n.translate('MDM.UI.center.loadError'));
    }
  }

  protected async startBatch(): Promise<void> {
    const outcome = await this.candidates.startBatch({ enrich: true, scan_duplicates: true });
    if (outcome.ok) {
      this.message.success(this.i18n.translate('MDM.UI.center.batch.queued'));
    } else {
      this.message.error(outcome.message ?? this.i18n.translate('MDM.UI.center.loadError'));
    }
  }
}
