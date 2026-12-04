import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceNavComponent } from './ai-governance-nav.component';
import {
  AuditLog,
  AuditStatus,
  ChainVerification,
  FeatureCode,
  HitlStatus,
} from './ai-governance.models';
import {
  actionKey,
  downloadBlob,
  featureKey,
  firstError,
  hitlColor,
  hitlKey,
  piiKey,
  providerKey,
  sensitivityKey,
  statusColor,
  statusKey,
} from './ai-governance.utils';

const STATUSES: AuditStatus[] = [
  'completed',
  'blocked_budget',
  'blocked_opt_out',
  'blocked_sovereignty_policy',
  'pending_hitl_approval',
  'hitl_approved',
  'hitl_rejected',
  'error',
];
const HITL: HitlStatus[] = ['not_required', 'pending', 'approved', 'rejected'];
const FEATURES: FeatureCode[] = ['ocr', 'copilot', 'email_drafting', 'rag', 'accounting_assistant'];

/**
 * EU AI Act and nLPD transparency register: searchable and filterable records with the hash chain integrity badge, the detail drawer (redacted prompt
 * and response, personal data counts, sovereignty proof, latency) and the human in the loop queue with approve and reject.
 */
@Component({
  selector: 'app-ai-governance-audit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    AiGovernanceNavComponent,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'AI_GOV.AUDIT_TITLE' | translate"
      [subtitle]="'AI_GOV.AUDIT_HINT' | translate"
    ></app-page-header>
    <app-ai-governance-nav></app-ai-governance-nav>

    <nz-card>
      <div class="filters">
        <nz-select
          data-testid="f-status"
          nzAllowClear
          [ngModel]="status()"
          (ngModelChange)="status.set($event); reload()"
          [nzPlaceHolder]="'AI_GOV.FILTER_STATUS' | translate"
        >
          @for (value of statuses; track value) {
            <nz-option [nzValue]="value" [nzLabel]="statusKey(value) | translate"></nz-option>
          }
        </nz-select>
        <nz-select
          data-testid="f-hitl"
          nzAllowClear
          [ngModel]="hitl()"
          (ngModelChange)="hitl.set($event); reload()"
          [nzPlaceHolder]="'AI_GOV.FILTER_HITL' | translate"
        >
          @for (value of hitls; track value) {
            <nz-option [nzValue]="value" [nzLabel]="hitlKey(value) | translate"></nz-option>
          }
        </nz-select>
        <nz-select
          data-testid="f-feature"
          nzAllowClear
          [ngModel]="feature()"
          (ngModelChange)="feature.set($event); reload()"
          [nzPlaceHolder]="'AI_GOV.FILTER_FEATURE' | translate"
        >
          @for (value of features; track value) {
            <nz-option [nzValue]="value" [nzLabel]="featureKey(value) | translate"></nz-option>
          }
        </nz-select>
        <input
          nz-input
          data-testid="f-search"
          [placeholder]="'AI_GOV.SEARCH' | translate"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keyup.enter)="reload()"
        />
        <span class="switch"
          ><nz-switch
            data-testid="f-pending"
            [ngModel]="pendingOnly()"
            (ngModelChange)="togglePending($event)"
          ></nz-switch>
          {{ 'AI_GOV.HITL_QUEUE' | translate }}</span
        >
        <button nz-button data-testid="verify" [nzLoading]="verifying()" (click)="verify()">
          {{ 'AI_GOV.VERIFY_CHAIN' | translate }}
        </button>
        <button nz-button data-testid="export" (click)="exportCsv()">
          {{ 'AI_GOV.EXPORT' | translate }}
        </button>
      </div>
      @if (chain(); as result) {
        <nz-alert
          data-testid="chain"
          [nzType]="result.valid ? 'success' : 'error'"
          nzShowIcon
          [nzMessage]="
            (result.valid ? 'AI_GOV.CHAIN_OK' : 'AI_GOV.CHAIN_BROKEN')
              | translate: { count: result.checked, sequence: result.broken_at ?? 0 }
          "
        ></nz-alert>
      }
    </nz-card>

    <nz-spin [nzSpinning]="loading()">
      @if (failed()) {
        <nz-alert
          nzType="error"
          data-testid="load-error"
          [nzMessage]="'AI_GOV.LOAD_ERROR' | translate"
        ></nz-alert>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzFrontPagination]="false"
          [nzData]="rows()"
          [nzTotal]="total()"
          [nzPageIndex]="page()"
          [nzPageSize]="25"
          (nzPageIndexChange)="goTo($event)"
        >
          <thead>
            <tr>
              <th>#</th>
              <th>{{ 'AI_GOV.COL_WHEN' | translate }}</th>
              <th>{{ 'AI_GOV.COL_FEATURE' | translate }}</th>
              <th>{{ 'AI_GOV.COL_CLASS' | translate }}</th>
              <th>{{ 'AI_GOV.COL_ROUTE' | translate }}</th>
              <th>{{ 'AI_GOV.COL_PII' | translate }}</th>
              <th>{{ 'AI_GOV.COL_STATUS' | translate }}</th>
              <th>{{ 'AI_GOV.COL_HITL' | translate }}</th>
              <th>{{ 'AI_GOV.INTEGRITY_OK' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (log of table.data; track log.id) {
              <tr class="clickable" [attr.data-testid]="'log-' + log.id" (click)="open(log)">
                <td>{{ log.chain_sequence }}</td>
                <td>{{ log.created_at | date: 'short' }}</td>
                <td>{{ featureKey(log.feature_code) | translate }}</td>
                <td>{{ sensitivityKey(log.data_sensitivity_class) | translate }}</td>
                <td>{{ log.provider_used ?? '-' }}</td>
                <td>{{ log.pii_entities_detected_count }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(log.status)">{{
                    statusKey(log.status) | translate
                  }}</nz-tag>
                </td>
                <td>
                  <nz-tag [nzColor]="hitlColor(log.hitl_status)">{{
                    hitlKey(log.hitl_status) | translate
                  }}</nz-tag>
                </td>
                <td>
                  <nz-badge
                    [nzStatus]="log.content_intact ? 'success' : 'error'"
                    [nzText]="
                      (log.content_intact ? 'AI_GOV.INTEGRITY_OK' : 'AI_GOV.INTEGRITY_BAD')
                        | translate
                    "
                  ></nz-badge>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzWidth="640"
      [nzTitle]="'AI_GOV.DETAIL_TITLE' | translate"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (selected(); as log) {
          <div data-testid="detail">
            <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
              <nz-descriptions-item [nzTitle]="'AI_GOV.SEQUENCE' | translate">{{
                log.chain_sequence
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'AI_GOV.CORRELATION' | translate">{{
                log.correlation_id
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'AI_GOV.COL_STATUS' | translate"
                ><nz-tag [nzColor]="statusColor(log.status)">{{
                  statusKey(log.status) | translate
                }}</nz-tag></nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="'AI_GOV.ACTION_CATEGORY' | translate">{{
                actionKey(log.action_category) | translate
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'AI_GOV.SOVEREIGN_PROOF' | translate">
                <span data-testid="sovereign-proof">
                  <nz-tag [nzColor]="log.is_sovereign_route ? 'green' : 'orange'">{{
                    (log.is_sovereign_route ? 'AI_GOV.SOVEREIGN' : 'AI_GOV.NOT_SOVEREIGN')
                      | translate
                  }}</nz-tag>
                  {{ log.provider_used ? (providerKey(log.provider_used) | translate) : '-' }} ·
                  {{ log.model_used ?? '-' }} · {{ log.region_code ?? '-' }}
                </span>
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'AI_GOV.LATENCY' | translate">{{
                log.latency_ms
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'AI_GOV.HASH' | translate"
                ><code data-testid="hash">{{ log.payload_hash }}</code></nz-descriptions-item
              >
              <nz-descriptions-item [nzTitle]="'AI_GOV.PREVIOUS_HASH' | translate"
                ><code>{{ log.previous_hash }}</code></nz-descriptions-item
              >
            </nz-descriptions>

            <h4>{{ 'AI_GOV.PII_SUMMARY' | translate }}</h4>
            <div data-testid="pii-summary">
              @for (entry of summary(log); track entry[0]) {
                <nz-tag nzColor="blue">{{ piiKey(entry[0]) | translate }}: {{ entry[1] }}</nz-tag>
              } @empty {
                {{ 'AI_GOV.NO_ENTITIES' | translate }}
              }
            </div>

            <h4>{{ 'AI_GOV.PROMPT_PREVIEW' | translate }}</h4>
            <pre data-testid="prompt-preview">{{ log.prompt_sanitized_preview }}</pre>
            <h4>{{ 'AI_GOV.RESPONSE_PREVIEW' | translate }}</h4>
            <pre data-testid="response-preview">{{ log.response_sanitized_preview }}</pre>

            @if (log.hitl_status === 'pending') {
              <h4>{{ 'AI_GOV.REVIEW_NOTES' | translate }}</h4>
              <textarea
                nz-input
                rows="3"
                data-testid="notes"
                [ngModel]="notes()"
                (ngModelChange)="notes.set($event)"
              ></textarea>
              @if (reviewError(); as message) {
                <nz-alert
                  nzType="error"
                  data-testid="review-error"
                  [nzMessage]="message"
                ></nz-alert>
              }
              <div class="review">
                <button
                  nz-button
                  nzType="primary"
                  data-testid="approve"
                  [nzLoading]="reviewing()"
                  (click)="approve(log)"
                >
                  {{ 'AI_GOV.APPROVE' | translate }}
                </button>
                <button
                  nz-button
                  nzDanger
                  data-testid="reject"
                  [nzLoading]="reviewing()"
                  (click)="reject(log)"
                >
                  {{ 'AI_GOV.REJECT' | translate }}
                </button>
              </div>
            } @else if (log.hitl_status !== 'not_required') {
              <h4>{{ 'AI_GOV.COL_HITL' | translate }}</h4>
              <p data-testid="decision">
                <nz-tag [nzColor]="hitlColor(log.hitl_status)">{{
                  hitlKey(log.hitl_status) | translate
                }}</nz-tag>
                {{ 'AI_GOV.REVIEWED_BY' | translate }}: {{ log.hitl_reviewed_by }} ·
                {{ log.hitl_reviewed_at | date: 'short' }}
              </p>
              @if (log.hitl_notes) {
                <p>{{ log.hitl_notes }}</p>
              }
            }
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    nz-card {
      margin-bottom: 16px;
    }
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
      margin-bottom: 8px;
    }
    .filters nz-select {
      min-width: 200px;
    }
    .filters input {
      width: 240px;
    }
    .clickable {
      cursor: pointer;
    }
    pre {
      white-space: pre-wrap;
      word-break: break-word;
    }
    code {
      word-break: break-all;
    }
    .review {
      display: flex;
      gap: 8px;
      margin-top: 12px;
    }
  `,
})
export class AiGovernanceAuditComponent implements OnInit {
  private readonly api = inject(AiGovernanceApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = STATUSES;
  protected readonly hitls = HITL;
  protected readonly features = FEATURES;
  protected readonly statusKey = statusKey;
  protected readonly statusColor = statusColor;
  protected readonly hitlKey = hitlKey;
  protected readonly hitlColor = hitlColor;
  protected readonly featureKey = featureKey;
  protected readonly sensitivityKey = sensitivityKey;
  protected readonly providerKey = providerKey;
  protected readonly actionKey = actionKey;
  protected readonly piiKey = piiKey;

  protected readonly rows = signal<AuditLog[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly status = signal<AuditStatus | null>(null);
  protected readonly hitl = signal<HitlStatus | null>(null);
  protected readonly feature = signal<FeatureCode | null>(null);
  protected readonly search = signal('');
  protected readonly pendingOnly = signal(false);
  protected readonly chain = signal<ChainVerification | null>(null);
  protected readonly verifying = signal(false);
  protected readonly selected = signal<AuditLog | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly notes = signal('');
  protected readonly reviewing = signal(false);
  protected readonly reviewError = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected reload(): void {
    this.page.set(1);
    this.load();
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.load();
  }

  protected togglePending(on: boolean): void {
    this.pendingOnly.set(on);
    this.hitl.set(on ? 'pending' : null);
    this.reload();
  }

  protected open(log: AuditLog): void {
    this.selected.set(log);
    this.notes.set('');
    this.reviewError.set(null);
    this.drawerOpen.set(true);
  }

  protected close(): void {
    this.drawerOpen.set(false);
  }

  protected summary(log: AuditLog): [string, number][] {
    return Object.entries(log.pii_entity_types_summary ?? {});
  }

  protected verify(): void {
    this.verifying.set(true);
    this.api
      .verifyChain()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.chain.set(response.data);
          this.verifying.set(false);
        },
        error: () => {
          this.verifying.set(false);
          this.message.error(this.i18n.translate('AI_GOV.ERROR_GENERIC'));
        },
      });
  }

  protected exportCsv(): void {
    this.api
      .exportAuditCsv(this.filters())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => downloadBlob(blob, 'ai-audit-register.csv'),
        error: () => this.message.error(this.i18n.translate('AI_GOV.ERROR_GENERIC')),
      });
  }

  protected approve(log: AuditLog): void {
    this.review(this.api.approve(log.id, this.notes().trim() || null), 'AI_GOV.APPROVED_DONE');
  }

  protected reject(log: AuditLog): void {
    if (this.notes().trim() === '') {
      this.reviewError.set(this.i18n.translate('AI_GOV.NOTES_REQUIRED'));

      return;
    }

    this.review(this.api.reject(log.id, this.notes().trim()), 'AI_GOV.REJECTED_DONE');
  }

  private review(request: ReturnType<AiGovernanceApiService['approve']>, doneKey: string): void {
    this.reviewing.set(true);
    this.reviewError.set(null);
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (response) => {
        this.reviewing.set(false);
        this.selected.set(response.data);
        this.message.success(this.i18n.translate(doneKey));
        this.load();
      },
      error: (error: unknown) => {
        this.reviewing.set(false);
        this.reviewError.set(firstError(error) ?? this.i18n.translate('AI_GOV.ERROR_GENERIC'));
      },
    });
  }

  private filters() {
    return {
      status: this.status(),
      hitl_status: this.hitl(),
      feature_code: this.feature(),
      q: this.search().trim() || null,
    };
  }

  private load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api
      .auditLogs({ ...this.filters(), page: this.page(), per_page: 25 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (response) => {
          this.rows.set(response.data);
          this.total.set(response.meta?.total ?? response.data.length);
          this.loading.set(false);
        },
        error: () => {
          this.failed.set(true);
          this.loading.set(false);
        },
      });
  }
}
