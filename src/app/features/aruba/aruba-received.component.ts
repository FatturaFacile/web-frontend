import { CurrencyPipe, DatePipe } from '@angular/common';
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
  ArubaApiService,
  ArubaEsito,
  ArubaEsitoCode,
  ArubaSummary,
  ArubaTransmission,
  I18nService,
  PermissionsService,
} from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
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
import { NzTagModule } from 'ng-zorro-antd/tag';
import { reportHttpError } from '../hr/shared/hr-http.util';
import { SdiHtmlPreviewComponent } from '../sdi-transmissions/sdi-html-preview.component';
import { ArubaStatusComponent, ArubaTimelineComponent } from './aruba-shared.components';
import { ARUBA_MODULE, arubaCanSendEsito, arubaDownloadName } from './aruba.util';

const ESITO_COLORS: Record<string, string> = {
  submitted: 'default',
  processing: 'processing',
  ok: 'success',
  failed: 'error',
};

/**
 * Passive cycle: the invoices received from the SDI (synchronised from Aruba and by callback), the readable FatturaPA, the raw XML / ZIP / PDD, the import into
 * the supplier invoices and the buyer outcome (EC01 accepts, EC02 refuses) with its processing state.
 */
@Component({
  selector: 'app-aruba-received',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzRadioModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    SdiHtmlPreviewComponent,
    TranslatePipe,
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
      [title]="'ARUBA.RECEIVED.title' | translate"
      [subtitle]="'ARUBA.RECEIVED.subtitle' | translate"
    />

    @if (summary(); as totals) {
      <div class="summary" data-test="aruba-summary">
        <nz-statistic [nzValue]="totals.in_total" [nzTitle]="'ARUBA.SUMMARY.total' | translate" />
        <nz-statistic
          [nzValue]="totals.in_to_import"
          [nzTitle]="'ARUBA.SUMMARY.toImport' | translate"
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
          [placeholder]="'ARUBA.FILTER.searchReceived' | translate"
          [attr.aria-label]="'ARUBA.FILTER.searchReceived' | translate"
        />
        <nz-select
          style="width: 200px"
          nzAllowClear
          [ngModel]="imported()"
          (ngModelChange)="imported.set($event); reload()"
          [nzPlaceHolder]="'ARUBA.FILTER.allImports' | translate"
          [attr.aria-label]="'ARUBA.FILTER.imported' | translate"
        >
          <nz-option [nzValue]="true" [nzLabel]="'ARUBA.FILTER.importedYes' | translate" />
          <nz-option [nzValue]="false" [nzLabel]="'ARUBA.FILTER.importedNo' | translate" />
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
            <th>{{ 'ARUBA.COLUMN.invoice' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.supplier' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.total' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.date' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.import' | translate }}</th>
            <th>{{ 'ARUBA.COLUMN.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>
                {{ row.invoice_number || row.filename }}
                <span class="muted">{{ row.filename }}</span>
              </td>
              <td>{{ row.sender.description || row.sender.vat_code || '-' }}</td>
              <td>{{ row.total_document ? (row.total_document | currency: 'EUR') : '-' }}</td>
              <td>{{ row.invoice_date ? (row.invoice_date | date: 'shortDate') : '-' }}</td>
              <td>
                @if (row.imported_at) {
                  <nz-tag nzColor="success">{{ 'ARUBA.IMPORT.done' | translate }}</nz-tag>
                } @else if (row.import_error) {
                  <nz-tag nzColor="error">{{ 'ARUBA.IMPORT.failed' | translate }}</nz-tag>
                } @else {
                  <nz-tag>{{ 'ARUBA.IMPORT.pending' | translate }}</nz-tag>
                }
              </td>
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
                @if (canWrite() && !row.imported_at) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    (click)="importRow(row)"
                    data-test="aruba-import"
                  >
                    {{ 'ARUBA.ACTION.import' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && rows().length === 0) {
        <nz-empty [nzNotFoundContent]="'ARUBA.RECEIVED.empty' | translate" />
      }
    </nz-card>

    <nz-drawer
      [nzVisible]="detail() !== null"
      nzWidth="720px"
      [nzTitle]="detail()?.filename ?? ''"
      (nzOnClose)="closeDetail()"
    >
      <ng-container *nzDrawerContent>
        @if (detail(); as row) {
          <div data-test="aruba-detail-drawer">
            @if (row.import_error) {
              <nz-alert
                nzType="error"
                nzShowIcon
                [nzMessage]="'ARUBA.IMPORT.failed' | translate"
                [nzDescription]="row.import_error"
              />
            }
            <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
              <nz-descriptions-item [nzTitle]="'ARUBA.COLUMN.supplier' | translate">
                {{ row.sender.description || '-' }} {{ row.sender.vat_code }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ARUBA.COLUMN.sdiId' | translate">{{
                row.sdi_id || '-'
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ARUBA.COLUMN.status' | translate"
                ><app-aruba-status [status]="row.status"
              /></nz-descriptions-item>
            </nz-descriptions>

            <div class="downloads">
              <button nz-button nzSize="small" type="button" (click)="file(row, 'xml')">XML</button>
              <button nz-button nzSize="small" type="button" (click)="file(row, 'zip')">ZIP</button>
              <button nz-button nzSize="small" type="button" (click)="file(row, 'pdd')">
                {{ 'ARUBA.ACTION.pdd' | translate }}
              </button>
              <button
                nz-button
                nzSize="small"
                type="button"
                (click)="loadPreview(row)"
                data-test="aruba-preview"
              >
                {{ 'ARUBA.ACTION.preview' | translate }}
              </button>
              @if (canSendEsito(row) && canWrite()) {
                <button
                  nz-button
                  nzSize="small"
                  nzType="primary"
                  type="button"
                  (click)="openEsito(row)"
                  data-test="aruba-open-esito"
                >
                  {{ 'ARUBA.ACTION.sendEsito' | translate }}
                </button>
              }
            </div>

            @if (row.esiti?.length) {
              <h4>{{ 'ARUBA.ESITO.title' | translate }}</h4>
              @for (esito of row.esiti; track esito.id) {
                <p data-test="aruba-esito-row">
                  <nz-tag [nzColor]="esitoColor(esito)">{{
                    'ARUBA.ESITO_STATUS.' + esito.status | translate
                  }}</nz-tag>
                  <strong>{{ 'ARUBA.ESITO.' + esito.esito | translate }}</strong>
                  @if (esito.error_description) {
                    <span class="muted">{{ esito.error_description }}</span>
                  }
                  @if (esito.status === 'processing') {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      (click)="refreshEsito(esito, row)"
                    >
                      {{ 'ARUBA.ACTION.refresh' | translate }}
                    </button>
                  }
                </p>
              }
            }

            @if (preview(); as html) {
              <app-sdi-html-preview [content]="html" />
            }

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
      [nzVisible]="esitoTarget() !== null"
      [nzTitle]="'ARUBA.ESITO.modalTitle' | translate"
      [nzOkText]="'ARUBA.ACTION.send' | translate"
      [nzOkLoading]="sendingEsito()"
      [nzOkDisabled]="esito() === 'EC02' && !reason().trim()"
      (nzOnOk)="sendEsito()"
      (nzOnCancel)="esitoTarget.set(null)"
    >
      <ng-container *nzModalContent>
        <p>{{ 'ARUBA.ESITO.intro' | translate }}</p>
        <nz-radio-group
          [ngModel]="esito()"
          (ngModelChange)="esito.set($event)"
          data-test="aruba-esito-choice"
        >
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-radio nzValue="EC01">{{ 'ARUBA.ESITO.EC01' | translate }}</label>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-radio nzValue="EC02">{{ 'ARUBA.ESITO.EC02' | translate }}</label>
        </nz-radio-group>
        @if (esito() === 'EC02') {
          <textarea
            nz-input
            rows="3"
            maxlength="255"
            style="margin-top: var(--space-3)"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event)"
            [placeholder]="'ARUBA.ESITO.reason' | translate"
            [attr.aria-label]="'ARUBA.ESITO.reason' | translate"
            data-test="aruba-esito-reason"
          ></textarea>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class ArubaReceivedComponent implements OnInit {
  private readonly api = inject(ArubaApiService);
  private readonly permissions = inject(PermissionsService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly rows = signal<ArubaTransmission[]>([]);
  protected readonly summary = signal<ArubaSummary | null>(null);
  protected readonly loading = signal(false);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly search = signal('');
  protected readonly imported = signal<boolean | null>(null);
  protected readonly syncing = signal(false);
  protected readonly detail = signal<ArubaTransmission | null>(null);
  protected readonly preview = signal<string | null>(null);

  protected readonly esitoTarget = signal<ArubaTransmission | null>(null);
  protected readonly esito = signal<ArubaEsitoCode>('EC01');
  protected readonly reason = signal('');
  protected readonly sendingEsito = signal(false);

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
      .listInvoices('in', {
        search: this.search() || undefined,
        imported: this.imported() ?? undefined,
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

  protected canSendEsito(row: ArubaTransmission): boolean {
    return arubaCanSendEsito(row);
  }

  protected esitoColor(esito: ArubaEsito): string {
    return ESITO_COLORS[esito.status] ?? 'default';
  }

  // ---- detail

  protected open(row: ArubaTransmission): void {
    this.preview.set(null);
    this.api.getInvoice('in', row.id).subscribe({
      next: (response) => this.detail.set(response.data),
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  protected closeDetail(): void {
    this.detail.set(null);
    this.preview.set(null);
  }

  /** Reads the notifications already stored for the invoice, without asking Aruba for new ones. */
  protected reloadTimeline(row: ArubaTransmission): void {
    this.api.invoiceNotifications('in', row.id).subscribe({
      next: (response) => this.detail.set({ ...row, notifications: response.data }),
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  protected loadPreview(row: ArubaTransmission): void {
    this.api.preview('in', row.id).subscribe({
      next: (response) => this.preview.set(response.data.html),
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  protected file(row: ArubaTransmission, kind: 'xml' | 'zip' | 'pdd'): void {
    this.api[kind]('in', row.id).subscribe({
      next: (blob) => downloadBlob(blob, arubaDownloadName(row, kind)),
      error: (error: unknown) => {
        if ((error as { status?: number }).status === 404) {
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

  // ---- import

  protected importRow(row: ArubaTransmission): void {
    this.api.importReceived(row.id).subscribe({
      next: (response) => {
        const key = {
          imported: 'ARUBA.MSG.imported',
          duplicate: 'ARUBA.MSG.alreadyImported',
          failed: 'ARUBA.MSG.importFailed',
        }[response.data.outcome];
        if (response.data.outcome === 'failed') {
          this.message.error(this.i18n.translate(key));
        } else {
          this.message.success(this.i18n.translate(key));
        }
        this.goTo(this.page());
        this.api
          .summary()
          .subscribe({ next: (summary) => this.summary.set(summary.data), error: () => undefined });
      },
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }

  // ---- buyer outcome

  protected openEsito(row: ArubaTransmission): void {
    this.esito.set('EC01');
    this.reason.set('');
    this.esitoTarget.set(row);
  }

  protected sendEsito(): void {
    const target = this.esitoTarget();
    if (!target) {
      return;
    }

    this.sendingEsito.set(true);
    this.api
      .sendEsito(
        target.id,
        this.esito(),
        this.esito() === 'EC02' ? this.reason().trim() : undefined,
      )
      .subscribe({
        next: () => {
          this.sendingEsito.set(false);
          this.esitoTarget.set(null);
          this.message.success(this.i18n.translate('ARUBA.MSG.esitoSent'));
          this.open(target);
        },
        error: (error: unknown) => {
          this.sendingEsito.set(false);
          reportHttpError(error, this.message, this.i18n);
        },
      });
  }

  protected refreshEsito(esito: ArubaEsito, row: ArubaTransmission): void {
    this.api.refreshEsito(esito.id).subscribe({
      next: () => this.open(row),
      error: (error: unknown) => reportHttpError(error, this.message, this.i18n),
    });
  }
}
