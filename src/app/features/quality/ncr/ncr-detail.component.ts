import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import {
  NCR_STEP_STATUSES,
  NcrRecord,
  NcrStatus,
  QualityNcrApiService,
  SettingsApiService,
  TranslateService,
  UserResource,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { apiErrorText, blankToNull } from '../../fleet/fleet.util';
import { NcrCapaPanelComponent } from './ncr-capa-panel.component';
import { NcrEvidenceComponent } from './ncr-evidence.component';
import { NcrFormDrawerComponent } from './ncr-form-drawer.component';
import { NcrRcaComponent } from './ncr-rca.component';
import {
  NCR_SEVERITY_COLORS,
  NCR_STATUS_COLORS,
  nextStatuses,
  openBlob,
  stepIndex,
} from './ncr.util';

/**
 * Workspace of one non-conformity: workflow stepper, overview and containment, evidence gallery, root cause analyses
 * (5 Whys, Ishikawa, 8D), CAPA with the delayed effectiveness check and the audit timeline.
 */
@Component({
  selector: 'app-ncr-detail',
  styleUrl: './ncr.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NcrCapaPanelComponent,
    NcrEvidenceComponent,
    NcrFormDrawerComponent,
    NcrRcaComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzSkeletonModule,
    NzStepsModule,
    NzTabsModule,
    NzTagModule,
    NzTimelineModule,
  ],
  template: `
    @if (record(); as nc) {
      <app-page-header
        [title]="nc.number + ' · ' + nc.title"
        [subtitle]="'QUALITY_NCR.DETAIL_SUBTITLE' | translate"
      >
        <button nz-button (click)="back()">{{ 'QUALITY_NCR.BACK' | translate }}</button>
        <button nz-button (click)="printReport()">
          {{ 'QUALITY_NCR.PRINT_REPORT' | translate }}
        </button>
        @if (open()) {
          <button nz-button (click)="editOpen.set(true)">
            {{ 'QUALITY_NCR.EDIT_NCR' | translate }}
          </button>
        }
      </app-page-header>

      <div class="header-meta">
        <nz-tag [nzColor]="statusColor(nc.status)">{{
          'QUALITY_NCR.STATUS_' + nc.status.toUpperCase() | translate
        }}</nz-tag>
        <nz-tag [nzColor]="severityColor(nc.severity)">{{
          'QUALITY_NCR.SEVERITY_' + nc.severity.toUpperCase() | translate
        }}</nz-tag>
        <nz-tag>{{ 'QUALITY_NCR.SOURCE_' + nc.source.toUpperCase() | translate }}</nz-tag>
        <nz-tag>{{ 'QUALITY_NCR.PRIORITY_' + nc.priority.toUpperCase() | translate }}</nz-tag>
        @if (nc.is_overdue) {
          <nz-tag nzColor="red">{{ 'QUALITY_NCR.OVERDUE' | translate }}</nz-tag>
        }
      </div>

      @if (nc.status !== 'cancelled') {
        <nz-steps [nzCurrent]="step()" nzSize="small">
          @for (status of steps; track status) {
            <nz-step [nzTitle]="'QUALITY_NCR.STATUS_' + status.toUpperCase() | translate"></nz-step>
          }
        </nz-steps>
      }

      @if (open()) {
        <div class="workflow-actions">
          @if (nc.status === 'open') {
            <button nz-button (click)="investigate()">
              {{ 'QUALITY_NCR.ACTION_INVESTIGATE' | translate }}
            </button>
          }
          @for (next of nexts(); track next) {
            <button nz-button (click)="move(next)">
              {{ 'QUALITY_NCR.MOVE_TO' | translate }}
              {{ 'QUALITY_NCR.STATUS_' + next.toUpperCase() | translate }}
            </button>
          }
          @if (!nc.containment_completed_at && (nc.containment_type || nc.containment_action)) {
            <button nz-button (click)="completeContainment()">
              {{ 'QUALITY_NCR.COMPLETE_CONTAINMENT' | translate }}
            </button>
          }
          <button nz-button nzType="primary" (click)="textDialog.set('close')">
            {{ 'QUALITY_NCR.ACTION_CLOSE' | translate }}
          </button>
          <button nz-button nzDanger (click)="textDialog.set('cancel')">
            {{ 'QUALITY_NCR.ACTION_CANCEL_NCR' | translate }}
          </button>
        </div>
      }

      <nz-tabs>
        <nz-tab [nzTitle]="'QUALITY_NCR.TAB_OVERVIEW' | translate">
          <nz-card class="main-card">
            <dl class="detail-grid">
              <div>
                <dt>{{ 'QUALITY_NCR.DETECTED_AT' | translate }}</dt>
                <dd>{{ nc.detected_at }}</dd>
              </div>
              <div>
                <dt>{{ 'QUALITY_NCR.DUE_DATE' | translate }}</dt>
                <dd>{{ nc.due_date ?? '-' }}</dd>
              </div>
              <div>
                <dt>{{ 'QUALITY_NCR.OWNER' | translate }}</dt>
                <dd>{{ ownerName(nc.owner_id) }}</dd>
              </div>
              <div>
                <dt>{{ 'QUALITY_NCR.DEPARTMENT' | translate }}</dt>
                <dd>{{ nc.department ?? '-' }}</dd>
              </div>
              <div>
                <dt>{{ 'QUALITY_NCR.LOT_NUMBER' | translate }}</dt>
                <dd>{{ nc.lot_number ?? '-' }}</dd>
              </div>
              <div>
                <dt>{{ 'QUALITY_NCR.AFFECTED_QUANTITY' | translate }}</dt>
                <dd>{{ nc.affected_quantity ?? '-' }}</dd>
              </div>
              <div>
                <dt>{{ 'QUALITY_NCR.NON_QUALITY_COST' | translate }}</dt>
                <dd>
                  {{
                    nc.non_quality_cost ? nc.non_quality_cost + ' ' + (nc.cost_currency ?? '') : '-'
                  }}
                </dd>
              </div>
              <div>
                <dt>{{ 'QUALITY_NCR.ROOT_CAUSE' | translate }}</dt>
                <dd>{{ nc.root_cause ?? '-' }}</dd>
              </div>
            </dl>
            <p>{{ nc.description }}</p>
          </nz-card>
          <nz-card class="main-card" [nzTitle]="'QUALITY_NCR.SECTION_CONTAINMENT' | translate">
            <dl class="detail-grid">
              <div>
                <dt>{{ 'QUALITY_NCR.CONTAINMENT_TYPE' | translate }}</dt>
                <dd>
                  {{
                    nc.containment_type
                      ? ('QUALITY_NCR.CONTAINMENT_' + nc.containment_type.toUpperCase() | translate)
                      : '-'
                  }}
                </dd>
              </div>
              <div>
                <dt>{{ 'QUALITY_NCR.BLOCKED_QUANTITY' | translate }}</dt>
                <dd>{{ nc.blocked_quantity ?? '-' }}</dd>
              </div>
              <div>
                <dt>{{ 'QUALITY_NCR.CONTAINMENT_COMPLETED' | translate }}</dt>
                <dd>{{ nc.containment_completed_at?.slice(0, 10) ?? '-' }}</dd>
              </div>
            </dl>
            <p>{{ nc.containment_action ?? '' }}</p>
          </nz-card>
          @if (nc.closure_notes) {
            <nz-card class="main-card" [nzTitle]="'QUALITY_NCR.CLOSURE_NOTES' | translate">{{
              nc.closure_notes
            }}</nz-card>
          }
        </nz-tab>

        <nz-tab
          [nzTitle]="
            ('QUALITY_NCR.TAB_EVIDENCE' | translate) + ' (' + (nc.evidence?.length ?? 0) + ')'
          "
        >
          <app-ncr-evidence
            [nonconformityId]="nc.id"
            [evidence]="nc.evidence ?? []"
            [editable]="open()"
            (changed)="refresh()"
          />
        </nz-tab>

        <nz-tab
          [nzTitle]="
            ('QUALITY_NCR.TAB_RCA' | translate) + ' (' + (nc.rca_analyses?.length ?? 0) + ')'
          "
        >
          <app-ncr-rca
            [nonconformityId]="nc.id"
            [analyses]="nc.rca_analyses ?? []"
            [editable]="open()"
            (changed)="refresh()"
          />
        </nz-tab>

        <nz-tab
          [nzTitle]="
            ('QUALITY_NCR.TAB_CAPA' | translate) + ' (' + (nc.capa_actions?.length ?? 0) + ')'
          "
        >
          <app-ncr-capa-panel
            [nonconformityId]="nc.id"
            [analyses]="nc.rca_analyses ?? []"
            [editable]="open()"
            (changed)="refresh()"
          />
        </nz-tab>

        <nz-tab [nzTitle]="'QUALITY_NCR.TAB_TIMELINE' | translate">
          <nz-timeline>
            @for (event of nc.events ?? []; track event.id) {
              <nz-timeline-item>
                <strong>{{ 'QUALITY_NCR.EVENT_' + event.event.toUpperCase() | translate }}</strong>
                @if (event.to_status) {
                  · {{ 'QUALITY_NCR.STATUS_' + event.to_status.toUpperCase() | translate }}
                }
                <div class="muted">
                  {{ event.created_at.replace('T', ' ').slice(0, 16) }} ·
                  {{ ownerName(event.actor_id) }}
                </div>
              </nz-timeline-item>
            }
          </nz-timeline>
        </nz-tab>
      </nz-tabs>

      <app-ncr-form-drawer
        [visible]="editOpen()"
        [record]="nc"
        (closed)="editOpen.set(false)"
        (saved)="saved()"
      />

      <nz-modal
        [nzVisible]="textDialog() !== null"
        [nzTitle]="
          (textDialog() === 'close' ? 'QUALITY_NCR.ACTION_CLOSE' : 'QUALITY_NCR.ACTION_CANCEL_NCR')
            | translate
        "
        [nzOkDisabled]="textDialog() === 'cancel' && text.trim() === ''"
        (nzOnCancel)="textDialog.set(null)"
        (nzOnOk)="submitText()"
      >
        <ng-container *nzModalContent>
          <textarea
            nz-input
            rows="4"
            [(ngModel)]="text"
            [placeholder]="
              (textDialog() === 'close' ? 'QUALITY_NCR.CLOSURE_NOTES' : 'QUALITY_NCR.CANCEL_REASON')
                | translate
            "
            maxlength="4000"
          ></textarea>
        </ng-container>
      </nz-modal>
    } @else if (loading()) {
      <nz-skeleton [nzActive]="true" />
    } @else {
      <nz-empty [nzNotFoundContent]="'QUALITY_NCR.NOT_FOUND' | translate"></nz-empty>
    }
  `,
})
export class NcrDetailComponent implements OnInit {
  private readonly api = inject(QualityNcrApiService);
  private readonly settings = inject(SettingsApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly steps = NCR_STEP_STATUSES;
  readonly record = signal<NcrRecord | null>(null);
  readonly loading = signal(true);
  readonly users = signal<UserResource[]>([]);
  readonly editOpen = signal(false);
  readonly textDialog = signal<'close' | 'cancel' | null>(null);
  text = '';

  readonly open = computed(() => {
    const status = this.record()?.status;

    return status !== undefined && status !== 'closed' && status !== 'cancelled';
  });
  readonly step = computed(() => stepIndex(this.record()?.status ?? 'open'));
  readonly nexts = computed<readonly NcrStatus[]>(() =>
    nextStatuses(this.record()?.status ?? 'closed'),
  );

  private id = '';

  ngOnInit(): void {
    this.id = this.route.snapshot.paramMap.get('id') ?? '';
    this.settings.getTenantUsers().subscribe({
      next: (response) => this.users.set(response.data),
      error: () => this.users.set([]),
    });
    this.refresh();
  }

  statusColor(status: NcrStatus): string {
    return NCR_STATUS_COLORS[status];
  }

  severityColor(severity: NcrRecord['severity']): string {
    return NCR_SEVERITY_COLORS[severity];
  }

  ownerName(id: string | null): string {
    return id ? (this.users().find((user) => user.id === id)?.name ?? '-') : '-';
  }

  refresh(): void {
    this.api.get(this.id).subscribe({
      next: (response) => {
        this.record.set(response.data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  saved(): void {
    this.editOpen.set(false);
    this.refresh();
  }

  back(): void {
    void this.router.navigate(['/quality/nonconformities']);
  }

  investigate(): void {
    this.apply(this.api.transition(this.id, 'investigating'));
  }

  move(to: NcrStatus): void {
    this.apply(this.api.transition(this.id, to));
  }

  completeContainment(): void {
    this.apply(this.api.completeContainment(this.id));
  }

  submitText(): void {
    const kind = this.textDialog();
    const text = blankToNull(this.text);
    if (kind === 'close') {
      this.apply(this.api.close(this.id, text));
    } else if (kind === 'cancel' && text) {
      this.apply(this.api.cancel(this.id, text));
    }

    this.textDialog.set(null);
    this.text = '';
  }

  printReport(): void {
    this.api.report(this.id).subscribe({
      next: (blob) => openBlob(blob, null),
      error: () => this.message.error(this.translate.instant('QUALITY_NCR.ACTION_ERROR')),
    });
  }

  private apply(request$: ReturnType<QualityNcrApiService['get']>): void {
    request$.subscribe({
      next: (response) => {
        this.record.set(response.data);
        this.message.success(this.translate.instant('QUALITY_NCR.SAVED'));
        this.refresh();
      },
      error: (error: unknown) =>
        this.message.error(
          apiErrorText(error) ?? this.translate.instant('QUALITY_NCR.ACTION_ERROR'),
        ),
    });
  }
}
