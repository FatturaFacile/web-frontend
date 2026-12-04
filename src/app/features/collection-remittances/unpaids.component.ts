import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CR_REASON_CODES, CrReturnFormat, TranslateService } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { blankToNull, riskColor, todayParam } from './collection-remittances.util';
import { UnpaidsStore } from './unpaids.store';

/**
 * Unpaid returns dashboard (Mod 146): the KPIs (unpaid amount and count, bank charges, recovered penalties, high risk customers), the ISO 20022 / CBI
 * reason breakdown, the returns with the reopened receivable, the journal entry, the customer rating and the debit note actions, the upload of a bank
 * return file (CBI unpaids, camt.054, pain.002, LSV+) with the preview of the matches before the confirmation, and the manual unpaid entry.
 */
@Component({
  selector: 'app-cr-unpaids',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [UnpaidsStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.COLLECTION_REMITTANCES_UNPAIDS' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert nzType="error" nzShowIcon nzCloseable [nzMessage]="key | translate" (nzOnClose)="store.clearError()"></nz-alert>
    }

    @if (store.kpis(); as kpis) {
      <div class="kpis">
        <nz-card nzSize="small">
          <span>{{ 'collections.kpi.totalUnpaid' | translate }}</span>
          <strong>{{ kpis.total_unpaid_amount | money: 'EUR' }}</strong>
        </nz-card>
        <nz-card nzSize="small">
          <span>{{ 'collections.kpi.unpaidCount' | translate }}</span>
          <strong>{{ kpis.unpaid_count }}</strong>
        </nz-card>
        <nz-card nzSize="small">
          <span>{{ 'collections.kpi.bankCharges' | translate }}</span>
          <strong>{{ kpis.bank_charges_incurred | money: 'EUR' }}</strong>
        </nz-card>
        <nz-card nzSize="small">
          <span>{{ 'collections.kpi.penaltiesRecovered' | translate }}</span>
          <strong>{{ kpis.penalties_recovered | money: 'EUR' }}</strong>
        </nz-card>
        <nz-card nzSize="small" [class.warn]="kpis.high_risk_customers > 0">
          <span>{{ 'collections.kpi.highRisk' | translate }}</span>
          <strong>{{ kpis.high_risk_customers }}</strong>
        </nz-card>
      </div>
    }

    <div class="toolbar">
      <input nz-input type="date" [ngModel]="store.filters().from ?? ''" (ngModelChange)="store.setFilters({ from: $event || null })" [attr.aria-label]="'collections.field.dueFrom' | translate" />
      <input nz-input type="date" [ngModel]="store.filters().to ?? ''" (ngModelChange)="store.setFilters({ to: $event || null })" [attr.aria-label]="'collections.field.dueTo' | translate" />
      <nz-select nzAllowClear [nzPlaceHolder]="'collections.field.reason' | translate" [ngModel]="store.filters().reason_code ?? null" (ngModelChange)="store.setFilters({ reason_code: $event ?? null })">
        @for (code of reasonCodes; track code) {
          <nz-option [nzValue]="code" [nzLabel]="code + ' · ' + ('collections.reason.' + code | translate)"></nz-option>
        }
      </nz-select>
      <button nz-button nzType="primary" (click)="openUpload()">{{ 'collections.action.uploadReturnFile' | translate }}</button>
      <button nz-button (click)="openManual()">{{ 'collections.action.manualUnpaid' | translate }}</button>
    </div>

    @if (store.reasons().length > 0) {
      <div class="reasons">
        @for (reason of store.reasons(); track reason.reason_code) {
          <nz-tag>{{ reason.reason_code }} · {{ 'collections.reason.' + reason.reason_code | translate }} — {{ reason.count }} / {{ reason.amount | money: 'EUR' }}</nz-tag>
        }
      </div>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'collections.unpaids.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 20"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'collections.field.returnDate' | translate }}</th>
              <th scope="col">{{ 'collections.field.customer' | translate }}</th>
              <th scope="col">{{ 'collections.field.reason' | translate }}</th>
              <th scope="col">{{ 'collections.field.amount' | translate }}</th>
              <th scope="col">{{ 'collections.field.bankCharges' | translate }}</th>
              <th scope="col">{{ 'collections.field.reopened' | translate }}</th>
              <th scope="col">{{ 'collections.field.primaNota' | translate }}</th>
              <th scope="col">{{ 'collections.field.debitNote' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>{{ row.return_date }}<br /><small>#{{ row.batch_number }}</small></td>
                <td>
                  {{ row.customer_name ?? row.customer_id }}
                  @if (row.rating; as rating) {
                    <nz-tag [nzColor]="risk(rating.risk_status)">{{ 'collections.risk.' + rating.risk_status | translate }} · {{ rating.score }}</nz-tag>
                  }
                </td>
                <td>
                  <nz-tag>{{ row.return_reason_code_iso }}</nz-tag>
                  {{ 'collections.reason.' + row.return_reason_code_iso | translate }}
                  @if (row.r_transaction) {
                    <br /><small>{{ 'collections.rTransaction.' + row.r_transaction | translate }}</small>
                  }
                </td>
                <td>{{ row.original_amount | money: 'EUR' }}</td>
                <td>{{ row.bank_unpaid_charges_amount | money: 'EUR' }}</td>
                <td>
                  @if (row.reopened_installment_id) {
                    <nz-tag nzColor="volcano">{{ 'collections.field.reopenedStatus' | translate }}</nz-tag>
                    <small>{{ row.reopened_due_date }}</small>
                  }
                </td>
                <td>
                  @if (row.journal_entry_id) {
                    <code>{{ row.journal_entry_id.slice(0, 8) }}</code>
                  }
                </td>
                <td>
                  @if (row.penalty_debit_note_id) {
                    <nz-tag>{{ row.penalty_debit_note_number }} · {{ 'collections.noteStatus.' + row.penalty_debit_note_status | translate }}</nz-tag>
                    @if (row.penalty_debit_note_status === 'DRAFT') {
                      <button nz-button nzSize="small" (click)="act(store.issueNote(row.penalty_debit_note_id))">{{ 'collections.action.issueNote' | translate }}</button>
                    } @else if (row.penalty_debit_note_status === 'ISSUED') {
                      <button nz-button nzSize="small" (click)="act(store.markNotePaid(row.penalty_debit_note_id))">{{ 'collections.action.markPaid' | translate }}</button>
                    }
                  } @else {
                    —
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-drawer [nzVisible]="mode() === 'upload'" nzPlacement="right" [nzWidth]="720" [nzTitle]="'collections.unpaids.upload' | translate" (nzOnClose)="close()">
      <ng-container *nzDrawerContent>
        <div class="form">
          <label class="field" for="u-format">
            <span>{{ 'collections.field.returnFormat' | translate }}</span>
            <nz-select nzId="u-format" [ngModel]="format()" (ngModelChange)="format.set($event)">
              @for (value of formats(); track value) {
                <nz-option [nzValue]="value" [nzLabel]="'collections.returnFormat.' + value | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="u-file">
            <span>{{ 'collections.field.returnFile' | translate }}</span>
            <input id="u-file" type="file" (change)="onFile($event)" />
          </label>
          <label class="field" for="u-charges">
            <span>{{ 'collections.field.defaultBankCharges' | translate }}</span>
            <nz-input-number nzId="u-charges" [nzMin]="0" [ngModel]="charges()" (ngModelChange)="charges.set($event ?? 0)"></nz-input-number>
          </label>
          <label class="field" for="u-penalty">
            <span>{{ 'collections.field.defaultPenalty' | translate }}</span>
            <nz-input-number nzId="u-penalty" [nzMin]="0" [ngModel]="penalty()" (ngModelChange)="penalty.set($event ?? 0)"></nz-input-number>
          </label>
          <div class="actions">
            <button nz-button [disabled]="file() === null" [nzLoading]="store.processing()" (click)="previewFile()">{{ 'collections.action.preview' | translate }}</button>
            <button nz-button nzType="primary" [disabled]="store.preview() === null || store.preview()?.matched?.length === 0" [nzLoading]="store.processing()" (click)="confirmFile()">
              {{ 'collections.action.confirmProcess' | translate }}
            </button>
          </div>
        </div>

        @if (store.preview(); as preview) {
          <h4>{{ 'collections.unpaids.matched' | translate: { count: preview.matched.length } }}</h4>
          <nz-table nzSize="small" [nzData]="preview.matched" [nzShowPagination]="false">
            <thead>
              <tr>
                <th scope="col">{{ 'collections.field.batch' | translate }}</th>
                <th scope="col">{{ 'collections.field.amount' | translate }}</th>
                <th scope="col">{{ 'collections.field.reason' | translate }}</th>
                <th scope="col">{{ 'collections.field.bankCharges' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (match of preview.matched; track match.remittance_item_id) {
                <tr>
                  <td>#{{ match.batch_number }} · {{ match.end_to_end_id }}</td>
                  <td>{{ match.amount | money: 'EUR' }}</td>
                  <td>{{ match.reason_code }} · {{ 'collections.reason.' + match.reason_code | translate }}</td>
                  <td>{{ match.bank_charges | money: 'EUR' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (preview.unmatched.length > 0) {
            <h4>{{ 'collections.unpaids.unmatched' | translate: { count: preview.unmatched.length } }}</h4>
            @for (miss of preview.unmatched; track miss.end_to_end_id) {
              <nz-tag nzColor="red">{{ miss.end_to_end_id }} · {{ 'collections.unmatched.' + miss.reason | translate }}</nz-tag>
            }
          }
        }
      </ng-container>
    </nz-drawer>

    <nz-drawer [nzVisible]="mode() === 'manual'" nzPlacement="right" [nzWidth]="520" [nzTitle]="'collections.unpaids.manual' | translate" (nzOnClose)="close()">
      <ng-container *nzDrawerContent>
        <div class="form">
          <label class="field" for="m-e2e">
            <span>{{ 'collections.field.endToEndId' | translate }}</span>
            <input id="m-e2e" nz-input [ngModel]="e2e()" (ngModelChange)="e2e.set($event)" />
          </label>
          <label class="field" for="m-reason">
            <span>{{ 'collections.field.reason' | translate }}</span>
            <nz-select nzId="m-reason" [ngModel]="reason()" (ngModelChange)="reason.set($event)">
              @for (code of reasonCodes; track code) {
                <nz-option [nzValue]="code" [nzLabel]="code + ' · ' + ('collections.reason.' + code | translate)"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="m-date">
            <span>{{ 'collections.field.returnDate' | translate }}</span>
            <input id="m-date" nz-input type="date" [ngModel]="returnDate()" (ngModelChange)="returnDate.set($event)" />
          </label>
          <label class="field" for="m-charges">
            <span>{{ 'collections.field.bankCharges' | translate }}</span>
            <nz-input-number nzId="m-charges" [nzMin]="0" [ngModel]="charges()" (ngModelChange)="charges.set($event ?? 0)"></nz-input-number>
          </label>
          <label class="field" for="m-penalty">
            <span>{{ 'collections.field.penaltyRebill' | translate }}</span>
            <nz-input-number nzId="m-penalty" [nzMin]="0" [ngModel]="penalty()" (ngModelChange)="penalty.set($event ?? 0)"></nz-input-number>
          </label>
          <div class="actions">
            <button nz-button nzType="primary" [disabled]="e2e().trim() === ''" [nzLoading]="store.processing()" (click)="saveManual()">{{ 'collections.action.registerUnpaid' | translate }}</button>
          </div>
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .kpis nz-card span {
      display: block;
      font-size: 12px;
      opacity: 0.7;
    }
    .kpis nz-card strong {
      font-size: 20px;
    }
    .kpis .warn strong {
      color: #cf1322;
    }
    .toolbar,
    .reasons {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar nz-select,
    .toolbar input {
      min-width: 180px;
      width: auto;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .actions {
      display: flex;
      gap: 8px;
    }
  `,
})
export class UnpaidsComponent implements OnInit {
  protected readonly store = inject(UnpaidsStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  protected readonly reasonCodes = CR_REASON_CODES;
  protected readonly risk = riskColor;

  protected readonly mode = signal<'upload' | 'manual' | null>(null);
  protected readonly format = signal<CrReturnFormat>('camt054');
  protected readonly file = signal<File | null>(null);
  protected readonly charges = signal(0);
  protected readonly penalty = signal(0);
  protected readonly e2e = signal('');
  protected readonly reason = signal<string>('AM04');
  protected readonly returnDate = signal(todayParam());
  protected readonly formats = computed<readonly CrReturnFormat[]>(() => this.store.dictionary()?.return_formats ?? ['cbi', 'camt054', 'pain002']);

  ngOnInit(): void {
    void this.store.init();
  }

  protected openUpload(): void {
    this.store.clearPreview();
    this.file.set(null);
    this.mode.set('upload');
  }

  protected openManual(): void {
    this.e2e.set('');
    this.mode.set('manual');
  }

  protected close(): void {
    this.store.clearPreview();
    this.mode.set(null);
  }

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.file.set(input.files?.item(0) ?? null);
    this.store.clearPreview();
  }

  private filePayload(preview: boolean) {
    return {
      preview,
      format: this.format(),
      file: this.file(),
      default_bank_charges: this.charges(),
      default_penalty_rebill: this.penalty(),
    };
  }

  protected async previewFile(): Promise<void> {
    await this.report(await this.store.process(this.filePayload(true)));
  }

  protected async confirmFile(): Promise<void> {
    const outcome = await this.store.process(this.filePayload(false));
    await this.report(outcome);
    if (outcome.ok) {
      this.message.success(this.translate.instant('collections.message.returnsProcessed'));
      this.close();
    }
  }

  protected async saveManual(): Promise<void> {
    const outcome = await this.store.process({
      preview: false,
      entries: [
        {
          end_to_end_id: blankToNull(this.e2e()) ?? '',
          reason_code: this.reason(),
          reason_source: 'ISO',
          return_date: this.returnDate(),
          bank_charges: this.charges(),
          penalty_rebill: this.penalty(),
        },
      ],
    });
    await this.report(outcome);
    if (outcome.ok) {
      this.message.success(this.translate.instant('collections.message.returnsProcessed'));
      this.close();
    }
  }

  protected async act(action: Promise<{ ok: boolean; errorKey: string | null }>): Promise<void> {
    await this.report(await action);
  }

  private async report(outcome: { ok: boolean; errorKey: string | null }): Promise<void> {
    if (!outcome.ok) {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'collections.error.generic'));
    }
  }
}
