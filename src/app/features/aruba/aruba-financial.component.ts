import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ARUBA_COMUNICATION_TYPES,
  ArubaApiService,
  ArubaComunicationType,
  ArubaFinancialCommunication,
  I18nService,
  PermissionsService,
} from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { reportHttpError } from '../hr/shared/hr-http.util';
import { ARUBA_MODULE } from './aruba.util';

const STATUS_COLORS: Record<string, string> = {
  submitted: 'processing',
  completed: 'success',
  failed: 'error',
};

/**
 * Financial communications through Aruba: LI (periodic VAT settlements, LIPE) and DF (invoice data). The signed XML is sent, the request is followed until
 * Aruba has the outcome (result, notification and elaboration codes) and the PDD receipt can be downloaded.
 */
@Component({
  selector: 'app-aruba-financial',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styles: [
    `
      .toolbar {
        display: flex;
        gap: var(--space-2);
        margin-bottom: var(--space-3);
        flex-wrap: wrap;
      }
      .muted {
        display: block;
        color: var(--text-secondary);
      }
      .field {
        margin-bottom: var(--space-3);
      }
      .field label {
        display: block;
        font-weight: 600;
        margin-bottom: var(--space-1);
      }
    `,
  ],
  template: `
    <app-page-header
      [title]="'ARUBA.COMFIN.title' | translate"
      [subtitle]="'ARUBA.COMFIN.subtitle' | translate"
    />

    <nz-card>
      <div class="toolbar">
        <button nz-button type="button" (click)="reload()">
          {{ 'ARUBA.ACTION.refresh' | translate }}
        </button>
        @if (canWrite()) {
          <button
            nz-button
            nzType="primary"
            type="button"
            (click)="openSubmit()"
            data-test="aruba-open-comfin"
          >
            {{ 'ARUBA.COMFIN.submit' | translate }}
          </button>
        }
      </div>

      <nz-table
        #table
        nzSize="small"
        [nzFrontPagination]="false"
        [nzData]="rows()"
        [nzLoading]="loading()"
        [nzTotal]="total()"
        [nzPageIndex]="page()"
        [nzPageSize]="25"
        (nzPageIndexChange)="goTo($event)"
      >
        <thead>
          <tr>
            <th>{{ 'ARUBA.COLUMN.type' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.file' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.status' | translate }}</th>
            <th>{{ 'ARUBA.COMFIN.codes' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.submittedAt' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>{{ 'ARUBA.COMFIN.TYPE.' + row.comunication_type | translate }}</td>
              <td>
                {{ row.file_name || '-' }}
                <span class="muted">{{ row.request_id }}</span>
              </td>
              <td>
                <nz-tag [nzColor]="color(row)">{{
                  'ARUBA.COMFIN.STATUS.' + row.status | translate
                }}</nz-tag>
              </td>
              <td data-test="aruba-comfin-codes">
                @if (row.result) {
                  <span class="muted"
                    >{{ 'ARUBA.COMFIN.result' | translate }}: {{ row.result }}</span
                  >
                }
                @if (row.notify_result) {
                  <span class="muted"
                    >{{ 'ARUBA.COMFIN.notifyResult' | translate }}: {{ row.notify_result }}</span
                  >
                }
                @if (row.elaborated_result) {
                  <span class="muted"
                    >{{ 'ARUBA.COMFIN.elaboratedResult' | translate }}:
                    {{ row.elaborated_result }}</span
                  >
                }
                @if (!row.result && !row.notify_result && !row.elaborated_result) {
                  <span class="muted">-</span>
                }
              </td>
              <td>{{ row.submitted_at ? (row.submitted_at | date: 'short') : '-' }}</td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  (click)="refresh(row)"
                  data-test="aruba-comfin-refresh"
                >
                  {{ 'ARUBA.ACTION.refresh' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  [disabled]="!row.pdd_available && !row.has_pdd"
                  (click)="pdd(row)"
                >
                  {{ 'ARUBA.ACTION.pdd' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && rows().length === 0) {
        <nz-empty [nzNotFoundContent]="'ARUBA.COMFIN.empty' | translate" />
      }
    </nz-card>

    <nz-modal
      [nzVisible]="submitVisible()"
      [nzTitle]="'ARUBA.COMFIN.submit' | translate"
      [nzOkText]="'ARUBA.ACTION.send' | translate"
      [nzOkDisabled]="!chosen() || submitting()"
      [nzOkLoading]="submitting()"
      (nzOnOk)="submit()"
      (nzOnCancel)="submitVisible.set(false)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'ARUBA.COMFIN.intro' | translate }}</p>
        <div class="field">
          <label for="aruba-comfin-type">{{ 'ARUBA.COLUMN.type' | translate }}</label>
          <nz-select
            id="aruba-comfin-type"
            style="width: 100%"
            [ngModel]="type()"
            (ngModelChange)="type.set($event)"
          >
            @for (value of types; track value) {
              <nz-option [nzValue]="value" [nzLabel]="'ARUBA.COMFIN.TYPE.' + value | translate" />
            }
          </nz-select>
        </div>
        <div class="field">
          <label for="aruba-comfin-file">{{ 'ARUBA.UPLOAD.file' | translate }}</label>
          <input
            id="aruba-comfin-file"
            type="file"
            accept=".p7m,.xml"
            (change)="pick($event)"
            data-test="aruba-comfin-file"
          />
          <span class="muted">{{ 'ARUBA.COMFIN.fileHint' | translate }}</span>
        </div>
        <div class="field">
          <label for="aruba-comfin-user">{{ 'ARUBA.COMFIN.arubaUser' | translate }}</label>
          <input
            id="aruba-comfin-user"
            nz-input
            [ngModel]="arubaUser()"
            (ngModelChange)="arubaUser.set($event)"
          />
          <span class="muted">{{ 'ARUBA.COMFIN.arubaUserHint' | translate }}</span>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class ArubaFinancialComponent implements OnInit {
  private readonly api = inject(ArubaApiService);
  private readonly permissions = inject(PermissionsService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly types = ARUBA_COMUNICATION_TYPES;
  protected readonly rows = signal<ArubaFinancialCommunication[]>([]);
  protected readonly loading = signal(false);
  protected readonly total = signal(0);
  protected readonly page = signal(1);

  protected readonly submitVisible = signal(false);
  protected readonly submitting = signal(false);
  protected readonly type = signal<ArubaComunicationType>('LI');
  protected readonly chosen = signal<File | null>(null);
  protected readonly arubaUser = signal('');

  protected readonly canWrite = computed(() => this.permissions.canWrite(ARUBA_MODULE));

  ngOnInit(): void {
    this.reload();
  }

  protected color(row: ArubaFinancialCommunication): string {
    return STATUS_COLORS[row.status] ?? 'default';
  }

  protected reload(): void {
    this.goTo(1);
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.loading.set(true);
    this.api.listFinancialCommunications(page).subscribe({
      next: (response) => {
        this.rows.set(response.data);
        this.total.set(response.meta?.total ?? response.data.length);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        reportHttpError(error, this.message, this.i18n);
      },
    });
  }

  protected openSubmit(): void {
    this.chosen.set(null);
    this.arubaUser.set('');
    this.submitVisible.set(true);
  }

  protected pick(event: Event): void {
    this.chosen.set((event.target as HTMLInputElement).files?.item(0) ?? null);
  }

  protected submit(): void {
    const file = this.chosen();
    if (!file) {
      return;
    }

    this.submitting.set(true);
    this.api
      .submitFinancialCommunication(this.type(), file, this.arubaUser().trim() || undefined)
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.submitVisible.set(false);
          this.message.success(this.i18n.translate('ARUBA.MSG.comfinSubmitted'));
          this.reload();
        },
        error: (error: unknown) => {
          this.submitting.set(false);
          reportHttpError(error, this.message, this.i18n);
        },
      });
  }

  /** The state of the request is read from Aruba (GetTransmissionInfoRequest). */
  protected refresh(row: ArubaFinancialCommunication): void {
    this.api.refreshFinancialCommunication(row.id).subscribe({
      next: () => this.goTo(this.page()),
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  protected pdd(row: ArubaFinancialCommunication): void {
    this.api.financialCommunicationPdd(row.id).subscribe({
      next: (blob) => downloadBlob(blob, `${row.request_id ?? row.id}-pdd.zip`),
      error: (error: unknown) => {
        if ((error as { status?: number }).status === 404) {
          this.message.warning(this.i18n.translate('ARUBA.MSG.pddNotReady'));
        } else {
          reportHttpError(error, this.message, this.i18n);
        }
      },
    });
  }
}
