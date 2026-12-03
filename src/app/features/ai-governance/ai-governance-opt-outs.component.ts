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
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceNavComponent } from './ai-governance-nav.component';
import { AiOptOutToggleComponent } from './ai-opt-out-toggle.component';
import { OptOut, OptOutSubjectType } from './ai-governance.models';
import { firstError, subjectKey } from './ai-governance.utils';

const SUBJECTS: OptOutSubjectType[] = ['user', 'customer', 'supplier', 'employee'];

/**
 * Opt-out registry of the DPO (right to object, nLPD / GDPR) with the self service switch of the signed-in user. An opt-out is effective at once and a
 * revoked one stays in the list as evidence.
 */
@Component({
  selector: 'app-ai-governance-opt-outs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    AiGovernanceNavComponent,
    AiOptOutToggleComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'AI_GOV.OPT_OUTS_TITLE' | translate"
      [subtitle]="'AI_GOV.OPT_OUTS_HINT' | translate"
    ></app-page-header>
    <app-ai-governance-nav></app-ai-governance-nav>

    <nz-card [nzTitle]="'AI_GOV.SELF_TITLE' | translate" data-testid="self">
      <p>{{ 'AI_GOV.SELF_HINT' | translate }}</p>
      <ff-ai-opt-out-toggle subjectType="self"></ff-ai-opt-out-toggle>
    </nz-card>

    <nz-card>
      <div class="filters">
        <nz-select
          data-testid="f-type"
          nzAllowClear
          [ngModel]="type()"
          (ngModelChange)="type.set($event); reload()"
          [nzPlaceHolder]="'AI_GOV.SUBJECT_TYPE' | translate"
        >
          @for (value of subjects; track value) {
            <nz-option [nzValue]="value" [nzLabel]="subjectKey(value) | translate"></nz-option>
          }
        </nz-select>
        <span
          ><nz-switch
            data-testid="f-active"
            [ngModel]="activeOnly()"
            (ngModelChange)="activeOnly.set($event); reload()"
          ></nz-switch>
          {{ 'AI_GOV.ACTIVE_ONLY' | translate }}</span
        >
        <button nz-button nzType="primary" data-testid="add" (click)="openForm()">
          {{ 'AI_GOV.ADD_OPT_OUT' | translate }}
        </button>
      </div>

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
                <th>{{ 'AI_GOV.SUBJECT_TYPE' | translate }}</th>
                <th>{{ 'AI_GOV.SUBJECT_ID' | translate }}</th>
                <th>{{ 'AI_GOV.REASON' | translate }}</th>
                <th>{{ 'AI_GOV.OPTED_OUT_AT' | translate }}</th>
                <th>{{ 'AI_GOV.REVOKED_AT' | translate }}</th>
                <th>{{ 'AI_GOV.ACTIONS' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of table.data; track row.id) {
                <tr [attr.data-testid]="'optout-' + row.id">
                  <td>{{ subjectKey(row.subject_type) | translate }}</td>
                  <td>
                    <code>{{ row.subject_id }}</code>
                  </td>
                  <td>{{ row.reason }}</td>
                  <td>{{ row.opted_out_at | date: 'short' }}</td>
                  <td>{{ row.revoked_at ? (row.revoked_at | date: 'short') : '' }}</td>
                  <td>
                    @if (row.is_active) {
                      <button
                        nz-button
                        nzSize="small"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'AI_GOV.REVOKE' | translate"
                        (nzOnConfirm)="revoke(row)"
                        [attr.data-testid]="'revoke-' + row.id"
                      >
                        {{ 'AI_GOV.REVOKE' | translate }}
                      </button>
                    } @else {
                      <nz-tag>{{ 'AI_GOV.INACTIVE' | translate }}</nz-tag>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </nz-spin>
    </nz-card>

    <nz-modal
      [(nzVisible)]="visible"
      [nzTitle]="'AI_GOV.ADD_OPT_OUT' | translate"
      [nzFooter]="footer"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="form" data-testid="optout-form">
          <span class="field-label">{{ 'AI_GOV.SUBJECT_TYPE' | translate }}</span>
          <nz-select
            data-testid="n-type"
            [ngModel]="newType()"
            (ngModelChange)="newType.set($event)"
          >
            @for (value of subjects; track value) {
              <nz-option [nzValue]="value" [nzLabel]="subjectKey(value) | translate"></nz-option>
            }
          </nz-select>
          <span class="field-label">{{ 'AI_GOV.SUBJECT_ID' | translate }}</span>
          <input
            nz-input
            data-testid="n-id"
            [ngModel]="newId()"
            (ngModelChange)="newId.set($event)"
          />
          <span class="field-label">{{ 'AI_GOV.REASON' | translate }}</span>
          <textarea
            nz-input
            rows="2"
            data-testid="n-reason"
            [ngModel]="newReason()"
            (ngModelChange)="newReason.set($event)"
          ></textarea>
          @if (formError(); as message) {
            <nz-alert nzType="error" data-testid="form-error" [nzMessage]="message"></nz-alert>
          }
        </div>
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      <button nz-button (click)="visible.set(false)">{{ 'AI_GOV.CANCEL' | translate }}</button>
      <button
        nz-button
        nzType="primary"
        data-testid="save"
        [nzLoading]="saving()"
        [disabled]="newId().trim() === ''"
        (click)="save()"
      >
        {{ 'AI_GOV.SAVE' | translate }}
      </button>
    </ng-template>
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
      margin-bottom: 12px;
    }
    .filters nz-select {
      min-width: 200px;
    }
    .form {
      display: grid;
      grid-template-columns: 160px 1fr;
      gap: 10px 12px;
      align-items: center;
    }
    nz-alert {
      grid-column: 1 / -1;
    }
  `,
})
export class AiGovernanceOptOutsComponent implements OnInit {
  private readonly api = inject(AiGovernanceApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly subjects = SUBJECTS;
  protected readonly subjectKey = subjectKey;

  protected readonly rows = signal<OptOut[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly type = signal<OptOutSubjectType | null>(null);
  protected readonly activeOnly = signal(true);
  protected readonly visible = signal(false);
  protected readonly saving = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly newType = signal<OptOutSubjectType>('customer');
  protected readonly newId = signal('');
  protected readonly newReason = signal('');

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

  protected openForm(): void {
    this.newId.set('');
    this.newReason.set('');
    this.formError.set(null);
    this.visible.set(true);
  }

  protected save(): void {
    this.saving.set(true);
    this.formError.set(null);
    this.api
      .createOptOut(this.newType(), this.newId().trim(), this.newReason().trim() || null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.visible.set(false);
          this.message.success(this.i18n.translate('AI_GOV.SAVED'));
          this.reload();
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.formError.set(firstError(error) ?? this.i18n.translate('AI_GOV.ERROR_GENERIC'));
        },
      });
  }

  protected revoke(row: OptOut): void {
    this.api
      .revokeOptOut(row.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.success(this.i18n.translate('AI_GOV.SAVED'));
          this.load();
        },
        error: () => this.message.error(this.i18n.translate('AI_GOV.ERROR_GENERIC')),
      });
  }

  private load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.api
      .optOuts({
        subject_type: this.type(),
        active: this.activeOnly() ? true : null,
        page: this.page(),
      })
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
