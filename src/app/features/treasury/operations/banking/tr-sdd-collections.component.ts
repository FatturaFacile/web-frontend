import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TreasuryApiService } from '@core/api/treasury-api.service';
import { TreasurySddApiService } from '@core/api/treasury-sdd-api.service';
import { ApiResponse } from '@core/models/api.models';
import { BankAccountResource } from '@core/models/banking.model';
import {
  SddBatch,
  SddBatchItem,
  SddBatchStatus,
  SddCandidate,
  SddReturn,
  SddReturnImportResult,
  SddScheme,
} from '@core/models/treasury-sdd.model';
import { TranslatePipe, downloadBlob } from '@shared';
import { apiErrorMessages, toIsoDate } from './treasury-banking.util';

const BATCH_COLORS: Record<SddBatchStatus, string> = {
  draft: 'default',
  exported: 'blue',
  submitted: 'cyan',
  settled: 'green',
  partially_returned: 'orange',
  returned: 'red',
  cancelled: 'default',
};

/**
 * SEPA Direct Debit collections: the receivables to collect under active mandates with the state of their advance notice,
 * the collection batches (pain.008 file, FRST to RCUR handled by the API, settlement) and the returns (pain.002 import and
 * unpaid notices) that reopen the receivable and reverse the ledger.
 */
@Component({
  selector: 'app-tr-sdd-collections',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    <nz-card [nzTitle]="'tsdd.collections.title' | translate">
      @if (errors().length > 0) {
        <nz-alert
          class="gap"
          nzType="error"
          nzShowIcon
          [nzMessage]="errors().join(' ')"
          nzCloseable
          data-testid="sdd-errors"
        />
      }
      @if (info(); as message) {
        <nz-alert class="gap" nzType="success" nzShowIcon [nzMessage]="message" nzCloseable />
      }

      <nz-tabset>
        <nz-tab [nzTitle]="'tsdd.tab.prepare' | translate">
          <div class="toolbar">
            <nz-select
              class="filter"
              [ngModel]="scheme()"
              (ngModelChange)="scheme.set($event)"
              data-testid="sdd-scheme"
            >
              <nz-option nzValue="CORE" nzLabel="CORE" />
              <nz-option nzValue="B2B" nzLabel="B2B" />
            </nz-select>
            <nz-date-picker
              [ngModel]="collectionDate()"
              (ngModelChange)="collectionDate.set($event)"
              data-testid="sdd-date"
            />
            <button
              nz-button
              type="button"
              [disabled]="!collectionDate()"
              [nzLoading]="busy()"
              (click)="loadCandidates()"
              data-testid="sdd-load"
            >
              {{ 'tsdd.prepare.load' | translate }}
            </button>
            <button
              nz-button
              type="button"
              [disabled]="candidates().length === 0"
              [nzLoading]="busy()"
              (click)="generateNotices()"
              data-testid="sdd-notify-all"
            >
              {{ 'tsdd.prepare.notifyAll' | translate }}
            </button>
          </div>

          <nz-table
            #cand
            [nzData]="candidates()"
            nzSize="small"
            class="gap"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th></th>
                <th>{{ 'tsdd.prepare.document' | translate }}</th>
                <th>{{ 'tsdd.mandate.debtor' | translate }}</th>
                <th>{{ 'tsdd.mandate.reference' | translate }}</th>
                <th>{{ 'tsdd.prepare.dueDate' | translate }}</th>
                <th>{{ 'tsdd.prepare.amount' | translate }}</th>
                <th>{{ 'tsdd.prepare.notice' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of cand.data; track row.receivable_item_id) {
                <tr>
                  <td>
                    <input
                      type="checkbox"
                      [checked]="selected().has(row.receivable_item_id)"
                      (change)="toggle(row.receivable_item_id)"
                      [attr.data-testid]="'pick-' + row.receivable_item_id"
                    />
                  </td>
                  <td>{{ row.document_number }}</td>
                  <td>{{ row.debtor_name }}</td>
                  <td>{{ row.mandate_reference }}</td>
                  <td>{{ row.due_date }}</td>
                  <td>{{ row.amount }} {{ row.currency }}</td>
                  <td>
                    @if (row.notice_valid) {
                      <nz-tag nzColor="green">{{ 'tsdd.prepare.noticeOk' | translate }}</nz-tag>
                    } @else {
                      <nz-tag nzColor="orange">{{
                        'tsdd.prepare.noticeMissing' | translate
                      }}</nz-tag>
                    }
                  </td>
                  <td>
                    @if (!row.notice_valid) {
                      <button nz-button nzType="link" type="button" (click)="notify(row)">
                        {{ 'tsdd.prepare.sendNotice' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>

          @if (candidates().length > 0) {
            <div class="toolbar gap">
              <nz-select
                class="filter"
                [nzPlaceHolder]="'tsdd.batch.bankAccount' | translate"
                [ngModel]="bankAccountId()"
                (ngModelChange)="bankAccountId.set($event)"
                data-testid="sdd-account"
              >
                @for (account of accounts(); track account.id) {
                  <nz-option [nzValue]="account.id" [nzLabel]="account.iban" />
                }
              </nz-select>
              <input
                nz-input
                class="cid"
                maxlength="35"
                [placeholder]="'tsdd.batch.creditorId' | translate"
                [ngModel]="creditorId()"
                (ngModelChange)="creditorId.set(($event ?? '').toUpperCase())"
              />
              <input
                nz-input
                class="cuc"
                maxlength="8"
                [placeholder]="'tsdd.batch.cuc' | translate"
                [ngModel]="cuc()"
                (ngModelChange)="cuc.set(($event ?? '').toUpperCase())"
              />
              <label nz-checkbox for="tr-sdd-batch-waive" nzId="tr-sdd-batch-waive" [ngModel]="waive()" (ngModelChange)="waive.set($event)">{{
                'tsdd.batch.waive' | translate
              }}</label>
              <button
                nz-button
                nzType="primary"
                type="button"
                [nzLoading]="busy()"
                [disabled]="selected().size === 0 || !bankAccountId()"
                (click)="createBatch()"
                data-testid="sdd-create-batch"
              >
                {{ 'tsdd.batch.create' | translate }} ({{ selected().size }})
              </button>
            </div>
            @if (waive()) {
              <nz-alert
                class="gap"
                nzType="warning"
                nzShowIcon
                [nzMessage]="'tsdd.batch.waiveWarning' | translate"
              />
            }
          }
        </nz-tab>

        <nz-tab [nzTitle]="'tsdd.tab.batches' | translate" (nzClick)="loadBatches()">
          <nz-table #batchList [nzData]="batches()" nzSize="small" [nzLoading]="loading()">
            <thead>
              <tr>
                <th>{{ 'tsdd.batch.reference' | translate }}</th>
                <th>{{ 'tsdd.mandate.scheme' | translate }}</th>
                <th>{{ 'tsdd.batch.collectionDate' | translate }}</th>
                <th>{{ 'tsdd.batch.items' | translate }}</th>
                <th>{{ 'tsdd.prepare.amount' | translate }}</th>
                <th>{{ 'tbk.common.status' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of batchList.data; track row.id) {
                <tr>
                  <td>{{ row.batch_reference }}</td>
                  <td>{{ row.scheme }}</td>
                  <td>{{ row.collection_date }}</td>
                  <td>{{ row.items_count }}</td>
                  <td>{{ row.total_amount }} {{ row.currency }}</td>
                  <td>
                    <nz-tag [nzColor]="batchColor(row.status)">{{
                      'tsdd.batch.status.' + row.status | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    <button nz-button nzType="link" type="button" (click)="openBatch(row.id)">
                      {{ 'tbk.common.open' | translate }}
                    </button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'tsdd.tab.returns' | translate" (nzClick)="loadReturns()">
          <div class="toolbar">
            <input
              type="file"
              accept=".xml"
              (change)="pickReturnFile($event)"
              data-testid="return-file"
            />
            <input
              nz-input
              class="fee"
              [placeholder]="'tsdd.returns.fee' | translate"
              [ngModel]="returnFee()"
              (ngModelChange)="returnFee.set($event)"
            />
            <button
              nz-button
              nzType="primary"
              type="button"
              [nzLoading]="busy()"
              [disabled]="!returnFile()"
              (click)="importReturns()"
              data-testid="return-import"
            >
              {{ 'tsdd.returns.import' | translate }}
            </button>
          </div>

          @if (importResult(); as result) {
            <nz-alert
              class="gap"
              nzType="info"
              nzShowIcon
              [nzMessage]="
                ('tsdd.returns.processed' | translate) +
                ': ' +
                result.processed +
                ' · ' +
                ('tsdd.returns.alreadyProcessed' | translate) +
                ': ' +
                result.already_processed +
                ' · ' +
                ('tsdd.returns.unmatched' | translate) +
                ': ' +
                result.unmatched.length
              "
              data-testid="return-result"
            />
          }

          <nz-table #retList [nzData]="returns()" nzSize="small" class="gap">
            <thead>
              <tr>
                <th>{{ 'tsdd.returns.when' | translate }}</th>
                <th>{{ 'tsdd.returns.code' | translate }}</th>
                <th>{{ 'tsdd.returns.reason' | translate }}</th>
                <th>{{ 'tsdd.prepare.amount' | translate }}</th>
                <th>{{ 'tsdd.returns.fee' | translate }}</th>
                <th>{{ 'tsdd.returns.mandateAction' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of retList.data; track row.id) {
                <tr>
                  <td>{{ row.processed_at }}</td>
                  <td>{{ row.reason_code }}</td>
                  <td>{{ row.reason_description }}</td>
                  <td>{{ row.amount }}</td>
                  <td>{{ row.bank_fee }}</td>
                  <td>
                    @if (row.mandate_action) {
                      {{ 'tsdd.returns.action.' + row.mandate_action | translate }}
                    } @else {
                      —
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>
      </nz-tabset>
    </nz-card>

    <nz-drawer
      [nzVisible]="batch() !== null"
      nzWidth="960"
      [nzTitle]="'tsdd.batch.detail' | translate"
      (nzOnClose)="batch.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (batch(); as current) {
          <p>
            <nz-tag [nzColor]="batchColor(current.status)">{{
              'tsdd.batch.status.' + current.status | translate
            }}</nz-tag>
            {{ current.batch_reference }} · {{ current.scheme }} · {{ current.collection_date }}
          </p>
          @if (current.prenotification_waived) {
            <nz-alert
              nzType="warning"
              nzShowIcon
              [nzMessage]="'tsdd.batch.waiveWarning' | translate"
            />
          }
          <div class="toolbar">
            @if (current.status === 'draft') {
              <button
                nz-button
                nzType="primary"
                type="button"
                [nzLoading]="busy()"
                (click)="act('export', current)"
                data-testid="sdd-export"
              >
                {{ 'tsdd.batch.export' | translate }}
              </button>
            }
            @if (current.xml_sha256) {
              <button nz-button type="button" (click)="download(current)">
                {{ 'tsdd.batch.download' | translate }}
              </button>
            }
            @if (current.status === 'exported') {
              <button nz-button type="button" [nzLoading]="busy()" (click)="act('submit', current)">
                {{ 'tsdd.batch.submit' | translate }}
              </button>
            }
            @if (current.status === 'submitted') {
              <button
                nz-button
                nzType="primary"
                type="button"
                [nzLoading]="busy()"
                (click)="act('settle', current)"
                data-testid="sdd-settle"
              >
                {{ 'tsdd.batch.settle' | translate }}
              </button>
            }
            @if (current.status === 'draft' || current.status === 'exported') {
              <button
                nz-button
                nzDanger
                type="button"
                [nzLoading]="busy()"
                (click)="act('cancel', current)"
              >
                {{ 'tsdd.batch.cancel' | translate }}
              </button>
            }
          </div>

          <nz-table
            #items
            [nzData]="current.items ?? []"
            nzSize="small"
            class="gap"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th>End-to-end</th>
                <th>{{ 'tsdd.batch.sequence' | translate }}</th>
                <th>{{ 'tsdd.prepare.amount' | translate }}</th>
                <th>{{ 'tbk.common.status' | translate }}</th>
                <th>{{ 'tsdd.returns.code' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (item of items.data; track item.id) {
                <tr>
                  <td>{{ item.end_to_end_id }}</td>
                  <td>{{ item.sequence_type }}</td>
                  <td>{{ item.amount }}</td>
                  <td>{{ 'tsdd.item.status.' + item.status | translate }}</td>
                  <td>{{ item.return_reason_code }}</td>
                  <td>
                    @if (
                      item.status !== 'returned' &&
                      (current.status === 'submitted' ||
                        current.status === 'settled' ||
                        current.status === 'partially_returned')
                    ) {
                      <button
                        nz-button
                        nzType="link"
                        nzDanger
                        type="button"
                        (click)="openReturn(item)"
                      >
                        {{ 'tsdd.returns.record' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="returnItem() !== null"
      [nzTitle]="'tsdd.returns.record' | translate"
      [nzOkLoading]="busy()"
      [nzOkDisabled]="!returnCodeValid()"
      [nzCancelText]="'tbk.common.cancel' | translate"
      (nzOnCancel)="returnItem.set(null)"
      (nzOnOk)="recordReturn()"
    >
      <ng-container *nzModalContent>
        <label class="field" for="sdd-return-code"
          ><span>{{ 'tsdd.returns.code' | translate }}</span>
          <nz-select
            id="sdd-return-code"
            nzShowSearch
            nzAllowClear
            [ngModel]="returnCode()"
            (ngModelChange)="returnCode.set($event ?? '')"
          >
            @for (code of reasonCodes; track code) {
              <nz-option
                [nzValue]="code"
                [nzLabel]="code + ' — ' + ('tsdd.reason.' + code | translate)"
              />
            }
          </nz-select>
        </label>
        <label class="field" for="sdd-return-fee"
          ><span>{{ 'tsdd.returns.fee' | translate }}</span>
          <input
            nz-input
            id="sdd-return-fee"
            [ngModel]="returnFee()"
            (ngModelChange)="returnFee.set($event)"
        /></label>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    :host {
      display: block;
    }
    .toolbar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }
    .filter {
      min-width: 180px;
    }
    .cid {
      width: 220px;
    }
    .cuc {
      width: 120px;
    }
    .fee {
      width: 140px;
    }
    .gap {
      display: block;
      margin-top: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
  `,
})
export class TrSddCollectionsComponent implements OnInit {
  private readonly api = inject(TreasurySddApiService);
  private readonly treasury = inject(TreasuryApiService);
  private readonly destroyRef = inject(DestroyRef);

  /** ISO 20022 reason codes of the R-transactions a bank commonly reports for a direct debit. */
  protected readonly reasonCodes = [
    'AC01',
    'AC04',
    'AC06',
    'AG01',
    'AM04',
    'AM05',
    'BE05',
    'FF01',
    'MD01',
    'MD02',
    'MD06',
    'MD07',
    'MS02',
    'MS03',
    'RC01',
    'RR01',
    'SL01',
  ];

  protected readonly scheme = signal<SddScheme>('CORE');
  protected readonly collectionDate = signal<Date | null>(null);
  protected readonly candidates = signal<SddCandidate[]>([]);
  protected readonly selected = signal<ReadonlySet<string>>(new Set());
  protected readonly accounts = signal<BankAccountResource[]>([]);
  protected readonly bankAccountId = signal<string | null>(null);
  protected readonly creditorId = signal('');
  protected readonly cuc = signal('');
  protected readonly waive = signal(false);
  protected readonly batches = signal<SddBatch[]>([]);
  protected readonly batch = signal<SddBatch | null>(null);
  protected readonly returns = signal<SddReturn[]>([]);
  protected readonly returnFile = signal<File | null>(null);
  protected readonly returnFee = signal('');
  protected readonly returnItem = signal<SddBatchItem | null>(null);
  protected readonly returnCode = signal('');
  protected readonly importResult = signal<SddReturnImportResult | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly errors = signal<string[]>([]);
  protected readonly info = signal<string | null>(null);

  protected readonly returnCodeValid = computed(() => /^[A-Z]{2}[0-9]{2}$/.test(this.returnCode()));

  ngOnInit(): void {
    this.treasury
      .getBankAccounts()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.accounts.set(res.data.filter((account) => account.is_active)));
  }

  protected batchColor(status: SddBatchStatus): string {
    return BATCH_COLORS[status];
  }

  protected toggle(id: string): void {
    this.selected.update((current) => {
      const next = new Set(current);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  protected loadCandidates(): void {
    const date = this.collectionDate();

    if (!date) {
      return;
    }

    this.run(this.api.getCandidates(toIsoDate(date), this.scheme()), (res) => {
      this.candidates.set(res.data);
      this.selected.set(
        new Set(res.data.filter((row) => row.notice_valid).map((row) => row.receivable_item_id)),
      );
    });
  }

  protected notify(row: SddCandidate): void {
    const date = this.collectionDate();

    if (!date) {
      return;
    }

    this.run(
      this.api.sendPreNotification(row.receivable_item_id, toIsoDate(date), 'email'),
      (res) => {
        this.info.set(res.message);
        this.loadCandidates();
      },
    );
  }

  protected generateNotices(): void {
    const date = this.collectionDate();

    if (!date) {
      return;
    }

    this.run(this.api.generatePreNotifications(toIsoDate(date), this.scheme(), 'email'), (res) => {
      this.info.set(`${res.message}: ${res.data.sent}/${res.data.failed}/${res.data.too_late}`);
      this.loadCandidates();
    });
  }

  protected createBatch(): void {
    const date = this.collectionDate();
    const account = this.bankAccountId();

    if (!date || !account) {
      return;
    }

    this.run(
      this.api.createBatch({
        bank_account_id: account,
        scheme: this.scheme(),
        collection_date: toIsoDate(date),
        receivable_item_ids: [...this.selected()],
        creditor_identifier: this.creditorId() || null,
        cbi_cuc: this.cuc() || null,
        waive_prenotification: this.waive(),
      }),
      (res) => {
        this.info.set(res.message);
        this.candidates.set([]);
        this.selected.set(new Set());
        this.batch.set(res.data);
        this.loadBatches();
      },
    );
  }

  protected loadBatches(): void {
    this.loading.set(true);
    this.api
      .getBatches()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.batches.set(res.data);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected openBatch(id: string): void {
    this.api
      .getBatch(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.batch.set(res.data));
  }

  protected act(action: 'export' | 'submit' | 'settle' | 'cancel', batch: SddBatch): void {
    const call: Observable<ApiResponse<SddBatch>> = {
      export: () => this.api.exportBatch(batch.id),
      submit: () => this.api.submitBatch(batch.id),
      settle: () => this.api.settleBatch(batch.id),
      cancel: () => this.api.cancelBatch(batch.id),
    }[action]();

    this.run(call, (res) => {
      this.info.set(res.message);
      this.openBatch(res.data.id);
      this.loadBatches();
    });
  }

  protected download(batch: SddBatch): void {
    this.api
      .downloadBatch(batch.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((blob) => downloadBlob(blob, `${batch.batch_reference}.xml`));
  }

  protected openReturn(item: SddBatchItem): void {
    this.returnCode.set('');
    this.returnFee.set('');
    this.returnItem.set(item);
  }

  protected recordReturn(): void {
    const item = this.returnItem();

    if (!item) {
      return;
    }

    this.run(
      this.api.recordReturn({
        collection_item_id: item.id,
        reason_code: this.returnCode(),
        bank_fee: this.returnFee() || null,
      }),
      (res) => {
        this.info.set(res.message);
        this.returnItem.set(null);
        const current = this.batch();

        if (current) {
          this.openBatch(current.id);
        }

        this.loadReturns();
      },
    );
  }

  protected loadReturns(): void {
    this.api
      .getReturns()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.returns.set(res.data));
  }

  protected pickReturnFile(event: Event): void {
    this.returnFile.set((event.target as HTMLInputElement).files?.item(0) ?? null);
  }

  protected importReturns(): void {
    const file = this.returnFile();

    if (!file) {
      return;
    }

    this.run(this.api.importReturns(file, { bankFee: this.returnFee() || null }), (res) => {
      this.importResult.set(res.data);
      this.info.set(res.message);
      this.loadReturns();
    });
  }

  private run<T>(call: Observable<T>, done: (value: T) => void): void {
    this.busy.set(true);
    this.errors.set([]);
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (value) => {
        this.busy.set(false);
        done(value);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errors.set(apiErrorMessages(error));
      },
    });
  }
}
