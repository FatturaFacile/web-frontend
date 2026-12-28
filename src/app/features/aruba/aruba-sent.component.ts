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
  ARUBA_DOWNLOAD_TYPES,
  ARUBA_INVOICE_STATUSES,
  ArubaApiService,
  ArubaDownloadType,
  ArubaInvoiceStatus,
  ArubaPreflightProblem,
  ArubaSummary,
  ArubaTransmission,
  ArubaUploadKind,
  I18nService,
  PermissionsService,
} from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzRadioModule } from 'ng-zorro-antd/radio';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { reportHttpError } from '../hr/shared/hr-http.util';
import {
  ArubaErrorsComponent,
  ArubaStatusComponent,
  ArubaTimelineComponent,
} from './aruba-shared.components';
import { ARUBA_MODULE, arubaDownloadName, arubaIsPending, arubaPreflightKey } from './aruba.util';

/**
 * Active cycle: the invoices sent to the SDI through Aruba with their state, the SDI timeline (RC, NS, MC, NE, DT, AT), the validation errors, the
 * downloads (XML, ZIP, PDD for the legal preservation), the upload of a file (to be signed by Aruba, or already signed) and the bulk archives.
 */
@Component({
  selector: 'app-aruba-sent',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzRadioModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    PageHeaderComponent,
    TranslatePipe,
    ArubaErrorsComponent,
    ArubaStatusComponent,
    ArubaTimelineComponent,
  ],
  styles: [
    `
      .toolbar {
        display: flex;
        gap: var(--space-2);
        margin-bottom: var(--space-3);
        flex-wrap: wrap;
        align-items: center;
      }
      .summary {
        display: flex;
        gap: var(--space-4);
        margin-bottom: var(--space-3);
        flex-wrap: wrap;
      }
      .muted {
        display: block;
        color: var(--text-secondary);
      }
      .downloads {
        display: flex;
        gap: var(--space-2);
        flex-wrap: wrap;
        margin: var(--space-3) 0;
      }
      nz-card {
        margin-bottom: var(--space-3);
      }
    `,
  ],
  template: `
    <app-page-header
      [title]="'ARUBA.SENT.title' | translate"
      [subtitle]="'ARUBA.SENT.subtitle' | translate"
    />

    @if (summary(); as totals) {
      <div class="summary" data-test="aruba-summary">
        <nz-statistic [nzValue]="totals.out_total" [nzTitle]="'ARUBA.SUMMARY.total' | translate" />
        <nz-statistic
          [nzValue]="totals.out_pending"
          [nzTitle]="'ARUBA.SUMMARY.pending' | translate"
        />
        <nz-statistic
          [nzValue]="totals.out_failed"
          [nzTitle]="'ARUBA.SUMMARY.failed' | translate"
        />
      </div>
    }

    <nz-card>
      <div class="toolbar">
        <input
          nz-input
          style="width: 240px"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keyup.enter)="reload()"
          [placeholder]="'ARUBA.FILTER.search' | translate"
          [attr.aria-label]="'ARUBA.FILTER.search' | translate"
        />
        <nz-select
          style="width: 220px"
          nzAllowClear
          [ngModel]="status()"
          (ngModelChange)="status.set($event); reload()"
          [nzPlaceHolder]="'ARUBA.FILTER.allStatuses' | translate"
          [attr.aria-label]="'ARUBA.COLUMN.status' | translate"
        >
          @for (value of statuses; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'ARUBA.STATUS.' + value | translate" />
          }
        </nz-select>
        <button nz-button type="button" (click)="reload()">
          {{ 'ARUBA.ACTION.refresh' | translate }}
        </button>
        @if (canWrite()) {
          <button
            nz-button
            type="button"
            [nzLoading]="syncing()"
            (click)="sync()"
            data-test="aruba-sync"
          >
            {{ 'ARUBA.ACTION.sync' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            (click)="openUpload()"
            data-test="aruba-open-upload"
          >
            {{ 'ARUBA.SENT.upload' | translate }}
          </button>
        }
        <button
          nz-button
          type="button"
          [disabled]="selected().length === 0"
          (click)="downloadVisible.set(true)"
          data-test="aruba-bulk-download"
        >
          {{ 'ARUBA.SENT.bulkDownload' | translate: { count: selected().length } }}
        </button>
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
            <th nzWidth="40px" [attr.aria-label]="'ARUBA.ACTION.select' | translate"></th>
            <th>{{ 'ARUBA.COLUMN.invoice' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.receiver' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.status' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.sdiId' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.date' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>
                <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                <label
                  nz-checkbox
                  [ngModel]="isSelected(row)"
                  (ngModelChange)="toggle(row, $event)"
                  [attr.aria-label]="row.filename"
                ></label>
              </td>
              <td>
                {{ row.invoice_number || row.filename }}
                <span class="muted">{{ row.filename }}</span>
              </td>
              <td>{{ row.receiver.description || row.receiver.vat_code || '-' }}</td>
              <td><app-aruba-status [status]="row.status" /></td>
              <td>{{ row.sdi_id || '-' }}</td>
              <td>{{ row.aruba_created_at ? (row.aruba_created_at | date: 'short') : '-' }}</td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  (click)="open(row)"
                  data-test="aruba-detail"
                >
                  {{ 'ARUBA.ACTION.details' | translate }}
                </button>
                <button nz-button nzSize="small" type="button" (click)="file(row, 'xml')">
                  XML
                </button>
                <button nz-button nzSize="small" type="button" (click)="file(row, 'zip')">
                  ZIP
                </button>
                <button nz-button nzSize="small" type="button" (click)="file(row, 'pdd')">
                  PDD
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && rows().length === 0) {
        <nz-empty [nzNotFoundContent]="'ARUBA.SENT.empty' | translate" />
      }
    </nz-card>

    <nz-drawer
      [nzVisible]="detail() !== null"
      nzWidth="560px"
      [nzTitle]="detail()?.filename ?? ''"
      (nzOnClose)="closeDetail()"
    >
      <ng-container *nzDrawerContent>
        @if (detail(); as row) {
          <div data-test="aruba-detail-drawer">
            <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
              <nz-descriptions-item [nzTitle]="'ARUBA.COLUMN.status' | translate">
                <app-aruba-status [status]="row.status" />
                @if (row.status_description) {
                  <span class="muted">{{ row.status_description }}</span>
                }
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ARUBA.COLUMN.receiver' | translate">
                {{ row.receiver.description || '-' }} {{ row.receiver.vat_code }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ARUBA.COLUMN.sdiId' | translate">{{
                row.sdi_id || '-'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ARUBA.COLUMN.signed' | translate">
                {{ (row.signed ? 'ARUBA.COMMON.yes' : 'ARUBA.COMMON.no') | translate }}
              </nz-descriptions-item>
            </nz-descriptions>

            <div class="downloads">
              <button nz-button nzSize="small" type="button" (click)="file(row, 'xml')">XML</button>
              <button nz-button nzSize="small" type="button" (click)="file(row, 'zip')">ZIP</button>
              <button
                nz-button
                nzSize="small"
                type="button"
                (click)="file(row, 'pdd')"
                data-test="aruba-pdd"
              >
                {{ 'ARUBA.ACTION.pdd' | translate }}
              </button>
              <button nz-button nzSize="small" type="button" (click)="refreshDetail(row)">
                {{ 'ARUBA.ACTION.refresh' | translate }}
              </button>
              @if (pending(row)) {
                <button nz-button nzSize="small" type="button" (click)="syncNotifications(row)">
                  {{ 'ARUBA.ACTION.syncNotifications' | translate }}
                </button>
              }
            </div>

            <app-aruba-errors [transmission]="row" />
            <h4>{{ 'ARUBA.SENT.timeline' | translate }}</h4>
            <button
              nz-button
              nzSize="small"
              type="button"
              (click)="reloadTimeline(row)"
              data-test="aruba-reload-timeline"
            >
              {{ 'RES.ACTION.REFRESH' | translate }}
            </button>
            <app-aruba-timeline [transmission]="row" />
          </div>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="uploadVisible()"
      [nzTitle]="'ARUBA.SENT.upload' | translate"
      nzWidth="640px"
      [nzOkText]="'ARUBA.ACTION.send' | translate"
      [nzOkDisabled]="!chosen() || uploading()"
      [nzOkLoading]="uploading()"
      (nzOnOk)="upload()"
      (nzOnCancel)="uploadVisible.set(false)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'ARUBA.SENT.uploadIntro' | translate }}</p>
        <nz-radio-group
          [ngModel]="kind()"
          (ngModelChange)="kind.set($event); problems.set([])"
          data-test="aruba-upload-kind"
        >
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-radio nzValue="unsigned">{{ 'ARUBA.UPLOAD.unsigned' | translate }}</label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-radio nzValue="signed">{{ 'ARUBA.UPLOAD.signed' | translate }}</label>
        </nz-radio-group>
        <p style="margin-top: var(--space-3)">
          <input
            type="file"
            accept=".xml,.p7m"
            (change)="pick($event)"
            [attr.aria-label]="'ARUBA.UPLOAD.file' | translate"
            data-test="aruba-upload-file"
          />
          <span class="muted">{{ 'ARUBA.UPLOAD.fileHint' | translate }}</span>
        </p>
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label nz-checkbox [ngModel]="dryRun()" (ngModelChange)="dryRun.set($event)">{{
          'ARUBA.UPLOAD.dryRun' | translate
        }}</label>
        <br />
        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
        <label
          nz-checkbox
          [ngModel]="skipExtraSchema()"
          (ngModelChange)="skipExtraSchema.set($event)"
          >{{ 'ARUBA.UPLOAD.skipExtraSchema' | translate }}</label
        >
        <div class="toolbar" style="margin-top: var(--space-3)">
          <button
            nz-button
            type="button"
            [disabled]="!chosen()"
            [nzLoading]="checking()"
            (click)="check()"
            data-test="aruba-preflight"
          >
            {{ 'ARUBA.UPLOAD.check' | translate }}
          </button>
        </div>
        @if (checked() && problems().length === 0) {
          <nz-alert
            nzType="success"
            nzShowIcon
            [nzMessage]="'ARUBA.UPLOAD.checkOk' | translate"
            data-test="aruba-preflight-ok"
          />
        }
        @for (problem of problems(); track $index) {
          <nz-alert
            nzType="error"
            nzShowIcon
            style="margin-bottom: var(--space-2)"
            [nzMessage]="problemKey(problem) | translate"
            [nzDescription]="problem.detail"
            data-test="aruba-preflight-problem"
          />
        }
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="downloadVisible()"
      [nzTitle]="'ARUBA.SENT.bulkTitle' | translate"
      [nzOkText]="'ARUBA.ACTION.requestArchive' | translate"
      [nzOkDisabled]="downloadTypes().length === 0"
      (nzOnOk)="requestArchive()"
      (nzOnCancel)="downloadVisible.set(false)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'ARUBA.SENT.bulkHint' | translate }}</p>
        @for (type of allTypes; track type) {
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label
            nz-checkbox
            [ngModel]="downloadTypes().includes(type)"
            (ngModelChange)="toggleType(type, $event)"
            style="display: block"
          >
            {{ 'ARUBA.DL_TYPE.' + type | translate }}
          </label>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class ArubaSentComponent implements OnInit {
  private readonly api = inject(ArubaApiService);
  private readonly permissions = inject(PermissionsService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly statuses: readonly ArubaInvoiceStatus[] = ARUBA_INVOICE_STATUSES.filter(
    (status) => status !== 'received',
  );
  protected readonly allTypes = ARUBA_DOWNLOAD_TYPES;

  protected readonly rows = signal<ArubaTransmission[]>([]);
  protected readonly summary = signal<ArubaSummary | null>(null);
  protected readonly loading = signal(false);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly status = signal<ArubaInvoiceStatus | null>(null);
  protected readonly search = signal('');
  protected readonly syncing = signal(false);
  protected readonly detail = signal<ArubaTransmission | null>(null);

  protected readonly selected = signal<ArubaTransmission[]>([]);
  protected readonly downloadVisible = signal(false);
  protected readonly downloadTypes = signal<ArubaDownloadType[]>([
    'DownloadXml',
    'DownloadNotifications',
  ]);

  protected readonly uploadVisible = signal(false);
  protected readonly kind = signal<ArubaUploadKind>('unsigned');
  protected readonly chosen = signal<File | null>(null);
  protected readonly dryRun = signal(false);
  protected readonly skipExtraSchema = signal(false);
  protected readonly uploading = signal(false);
  protected readonly checking = signal(false);
  protected readonly checked = signal(false);
  protected readonly problems = signal<ArubaPreflightProblem[]>([]);

  protected readonly canWrite = computed(() => this.permissions.canWrite(ARUBA_MODULE));

  ngOnInit(): void {
    this.reload();
  }

  protected reload(): void {
    this.goTo(1);
    this.api
      .summary()
      .subscribe({ next: (response) => this.summary.set(response.data), error: () => undefined });
  }

  protected goTo(page: number): void {
    this.page.set(page);
    this.loading.set(true);
    this.api
      .listInvoices('out', {
        status: this.status() ?? undefined,
        search: this.search() || undefined,
        page,
        per_page: 25,
      })
      .subscribe({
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

  protected sync(): void {
    this.syncing.set(true);
    this.api.sync().subscribe({
      next: () => {
        this.syncing.set(false);
        this.message.success(this.i18n.translate('ARUBA.MSG.syncQueued'));
      },
      error: (error: unknown) => {
        this.syncing.set(false);
        reportHttpError(error, this.message, this.i18n);
      },
    });
  }

  protected pending(row: ArubaTransmission): boolean {
    return arubaIsPending(row);
  }

  protected problemKey(problem: ArubaPreflightProblem): string {
    return arubaPreflightKey(problem);
  }

  // ---- detail drawer

  protected open(row: ArubaTransmission): void {
    this.api.getInvoice('out', row.id).subscribe({
      next: (response) => this.detail.set(response.data),
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  protected closeDetail(): void {
    this.detail.set(null);
  }

  protected refreshDetail(row: ArubaTransmission): void {
    this.api.refreshInvoice('out', row.id).subscribe({
      next: () => {
        this.open(row);
        this.goTo(this.page());
      },
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  protected syncNotifications(row: ArubaTransmission): void {
    this.api.syncNotifications('out', row.id).subscribe({
      next: (response) => {
        this.detail.set(response.data.transmission);
        this.message.success(
          this.i18n.translate('ARUBA.MSG.notificationsSynced', { count: response.data.stored }),
        );
        this.goTo(this.page());
      },
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  /** Reads the notifications already stored for the invoice, without asking Aruba for new ones. */
  protected reloadTimeline(row: ArubaTransmission): void {
    this.api.invoiceNotifications('out', row.id).subscribe({
      next: (response) => this.detail.set({ ...row, notifications: response.data }),
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  // ---- files

  protected file(row: ArubaTransmission, kind: 'xml' | 'zip' | 'pdd'): void {
    this.api[kind]('out', row.id).subscribe({
      next: (blob) => downloadBlob(blob, arubaDownloadName(row, kind)),
      error: (error: unknown) => {
        // 404: Aruba does not have the file (the PDD is prepared some time after the delivery).
        const notFound = (error as { status?: number }).status === 404;
        if (notFound) {
          this.message.warning(
            this.i18n.translate(
              kind === 'pdd' ? 'ARUBA.MSG.pddNotReady' : 'ARUBA.MSG.fileNotReady',
            ),
          );
        } else {
          reportHttpError(error, this.message, this.i18n);
        }
      },
    });
  }

  // ---- bulk archives

  protected isSelected(row: ArubaTransmission): boolean {
    return this.selected().some((item) => item.id === row.id);
  }

  protected toggle(row: ArubaTransmission, checked: boolean): void {
    this.selected.update((items) =>
      checked
        ? [...items.filter((item) => item.id !== row.id), row]
        : items.filter((item) => item.id !== row.id),
    );
  }

  protected toggleType(type: ArubaDownloadType, checked: boolean): void {
    this.downloadTypes.update((types) =>
      checked
        ? [...types.filter((value) => value !== type), type]
        : types.filter((value) => value !== type),
    );
  }

  protected requestArchive(): void {
    this.api
      .requestDownload(
        'out',
        this.selected().map((row) => row.id),
        this.downloadTypes(),
      )
      .subscribe({
        next: (response) => {
          this.downloadVisible.set(false);
          this.selected.set([]);
          this.message.success(this.i18n.translate('ARUBA.MSG.archiveRequested'));
          this.pollArchive(response.data.id);
        },
        error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
      });
  }

  /** Aruba prepares the archive in the background and asks to wait ten seconds between the calls. */
  private pollArchive(id: string, attempt = 1): void {
    setTimeout(() => {
      this.api.getDownload(id).subscribe({
        next: (response) => {
          if (response.data.ready) {
            this.api
              .downloadFile(id)
              .subscribe({ next: (blob) => downloadBlob(blob, `aruba-${id}.zip`) });
          } else if (response.data.status === 'requested' && attempt < 30) {
            this.pollArchive(id, attempt + 1);
          } else {
            this.message.error(
              response.data.error ?? this.i18n.translate('ARUBA.MSG.archiveFailed'),
            );
          }
        },
        error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
      });
    }, 10_000);
  }

  // ---- upload

  protected openUpload(): void {
    this.chosen.set(null);
    this.problems.set([]);
    this.checked.set(false);
    this.uploadVisible.set(true);
  }

  protected pick(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.chosen.set(input.files?.item(0) ?? null);
    this.problems.set([]);
    this.checked.set(false);
  }

  protected check(): void {
    const file = this.chosen();
    if (!file) {
      return;
    }

    this.checking.set(true);
    this.api.preflight(this.kind(), file).subscribe({
      next: (response) => {
        this.checking.set(false);
        this.checked.set(true);
        this.problems.set(response.data.problems);
      },
      error: (error: unknown) => {
        this.checking.set(false);
        reportHttpError(error, this.message, this.i18n);
      },
    });
  }

  protected upload(): void {
    const file = this.chosen();
    if (!file) {
      return;
    }

    this.uploading.set(true);
    this.api
      .upload(this.kind(), file, {
        dry_run: this.dryRun(),
        skip_extra_schema: this.skipExtraSchema(),
      })
      .subscribe({
        next: () => {
          this.uploading.set(false);
          this.uploadVisible.set(false);
          this.message.success(
            this.i18n.translate(this.dryRun() ? 'ARUBA.MSG.dryRunOk' : 'ARUBA.MSG.uploaded'),
          );
          this.reload();
        },
        error: (error: unknown) => {
          this.uploading.set(false);
          reportHttpError(error, this.message, this.i18n);
        },
      });
  }
}
