import { CurrencyPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NtArchiveReturn, NtRepertoryEntry, NtRepertoryFilters, NtRepertorySeries } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NotaryLookupStore, NotaryRepertoryStore } from './notary.stores';
import { blankToNull, feedbackOf, NtFeedback, repertoryLabel, toNumber } from './notary.util';

export const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

/** Totals of the entries shown (repertory fees, Tassa di Archivio and Cassa) in euro cents. */
export function repertoryTotals(entries: readonly NtRepertoryEntry[]): {
  value: number;
  fees: number;
  archive: number;
  cassa: number;
} {
  const sum = (pick: (entry: NtRepertoryEntry) => string): number =>
    entries.reduce((total, entry) => total + Math.round(toNumber(pick(entry)) * 100), 0) / 100;

  return {
    value: sum((entry) => entry.declared_value),
    fees: sum((entry) => entry.repertory_fee),
    archive: sum((entry) => entry.archive_tax),
    cassa: sum((entry) => entry.cassa_contribution),
  };
}

/** Whether the year of a filter is a plausible year (the API compares it with the entry year). */
export function isYear(value: number | null): value is number {
  return value !== null && Number.isInteger(value) && value >= 2000 && value <= 2100;
}

/**
 * Repertory register (Repertorio Atti) and archive: the immutable ledger of the deeds, one tab per series (acts inter vivos, last wills, protests) with
 * repertory and collection number, parties, value, repertory fee, Cassa and 10 % Tassa di Archivio, and the generator of the monthly return to the
 * district notarial archive (prospetto mensile) with its CSV export.
 */
@Component({
  selector: 'app-notary-repertory',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [NotaryRepertoryStore],
  styleUrl: './notary.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.NOTARY_REPERTORY' | translate"
      [subtitle]="'NOTARY.UI.repertory.subtitle' | translate"
    ></app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="message.type"
        nzShowIcon
        [nzMessage]="message.text ?? (message.key | translate)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('NOTARY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="nt-rep-year">
        <span>{{ 'NOTARY.UI.column.year' | translate }}</span>
        <nz-input-number
          nzId="nt-rep-year"
          [nzMin]="2000"
          [nzMax]="2100"
          [ngModel]="year()"
          (ngModelChange)="year.set($event)"
        ></nz-input-number>
      </label>
      <label class="field" for="nt-rep-notary">
        <span>{{ 'NOTARY.UI.field.notaryCode' | translate }}</span>
        <input
          nz-input
          id="nt-rep-notary"
          maxlength="40"
          [ngModel]="notaryCode()"
          (ngModelChange)="notaryCode.set($event)"
        />
      </label>
      <label class="field grow" for="nt-rep-q">
        <span>{{ 'NOTARY.UI.action.search' | translate }}</span>
        <input
          nz-input
          id="nt-rep-q"
          [ngModel]="query()"
          (ngModelChange)="query.set($event)"
          (keyup.enter)="load()"
        />
      </label>
      <button nz-button (click)="load()">{{ 'NOTARY.UI.action.search' | translate }}</button>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="open-return" (click)="openReturn()">
        {{ 'NOTARY.UI.repertory.monthlyReturn' | translate }}
      </button>
    </div>

    <nz-tabs [nzSelectedIndex]="seriesIndex()" (nzSelectedIndexChange)="selectSeries($event)">
      @for (item of series(); track item) {
        <nz-tab [nzTitle]="'NOTARY.V.' + item | translate"></nz-tab>
      }
    </nz-tabs>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        nzSize="small"
        nzFrontPagination="false"
        [nzData]="store.entries()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        (nzPageIndexChange)="page($event)"
        [nzNoResult]="'NOTARY.UI.empty.repertory' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'NOTARY.UI.column.repertoryNumber' | translate }}</th>
            <th>{{ 'NOTARY.UI.column.collection' | translate }}</th>
            <th>{{ 'NOTARY.UI.column.date' | translate }}</th>
            <th>{{ 'NOTARY.UI.column.category' | translate }}</th>
            <th>{{ 'NOTARY.UI.column.parties' | translate }}</th>
            <th class="amount">{{ 'NOTARY.UI.column.declaredValue' | translate }}</th>
            <th class="amount">{{ 'NOTARY.UI.column.repertoryFee' | translate }}</th>
            <th class="amount">{{ 'NOTARY.UI.column.cassa' | translate }}</th>
            <th class="amount">{{ 'NOTARY.UI.column.archiveTax' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (entry of table.data; track entry.id) {
            <tr data-test="repertory-row">
              <td>
                <a [routerLink]="['/notary/dossiers', entry.dossier_id]">{{ label(entry) }}</a>
              </td>
              <td>{{ entry.collection_number ?? '—' }}</td>
              <td>{{ entry.entry_date }}</td>
              <td>{{ 'NOTARY.V.' + entry.legal_nature | translate }}</td>
              <td>{{ entry.parties_summary }}</td>
              <td class="amount">{{ amount(entry.declared_value) | currency: currency(entry) }}</td>
              <td class="amount">{{ amount(entry.repertory_fee) | currency: currency(entry) }}</td>
              <td class="amount">{{ amount(entry.cassa_contribution) | currency: currency(entry) }}</td>
              <td class="amount">{{ amount(entry.archive_tax) | currency: currency(entry) }}</td>
            </tr>
          }
          @if (store.entries().length > 0) {
            <tr class="total-row" data-test="repertory-totals">
              <td colspan="5">{{ 'NOTARY.UI.repertory.totals' | translate }}</td>
              <td class="amount">{{ totals().value | currency: 'EUR' }}</td>
              <td class="amount">{{ totals().fees | currency: 'EUR' }}</td>
              <td class="amount">{{ totals().cassa | currency: 'EUR' }}</td>
              <td class="amount">{{ totals().archive | currency: 'EUR' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      nzWidth="760px"
      [nzVisible]="returnVisible()"
      [nzTitle]="'NOTARY.UI.repertory.monthlyReturn' | translate"
      [nzFooter]="null"
      (nzOnCancel)="returnVisible.set(false)"
    >
      <ng-container *nzModalContent>
        @if (returnFeedback(); as message) {
          <nz-alert
            class="feedback"
            data-test="return-feedback"
            [nzType]="message.type"
            nzShowIcon
            [nzMessage]="message.text ?? (message.key | translate)"
          ></nz-alert>
        }
        <div class="toolbar">
          <label class="field" for="nt-ret-notary">
            <span>{{ 'NOTARY.UI.field.notaryCode' | translate }}</span>
            <input
              nz-input
              id="nt-ret-notary"
              maxlength="40"
              [ngModel]="returnNotary()"
              (ngModelChange)="returnNotary.set($event)"
            />
          </label>
          <label class="field" for="nt-ret-year">
            <span>{{ 'NOTARY.UI.column.year' | translate }}</span>
            <nz-input-number
              nzId="nt-ret-year"
              [nzMin]="2000"
              [nzMax]="2100"
              [ngModel]="returnYear()"
              (ngModelChange)="returnYear.set($event)"
            ></nz-input-number>
          </label>
          <label class="field" for="nt-ret-month">
            <span>{{ 'NOTARY.UI.column.month' | translate }}</span>
            <nz-select nzId="nt-ret-month" [ngModel]="returnMonth()" (ngModelChange)="returnMonth.set($event)">
              @for (month of months; track month) {
                <nz-option [nzValue]="month" [nzLabel]="'' + month"></nz-option>
              }
            </nz-select>
          </label>
          <button
            nz-button
            nzType="primary"
            data-test="generate-return"
            [disabled]="!canGenerate()"
            (click)="generateReturn()"
          >
            {{ 'NOTARY.UI.repertory.generateReturn' | translate }}
          </button>
        </div>

        <nz-table nzSize="small" [nzData]="store.returns()" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'NOTARY.UI.column.year' | translate }}/{{ 'NOTARY.UI.column.month' | translate }}</th>
              <th>{{ 'NOTARY.UI.field.notaryCode' | translate }}</th>
              <th>{{ 'NOTARY.UI.column.entries' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.column.repertoryFee' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.column.archiveTax' | translate }}</th>
              <th class="amount">{{ 'NOTARY.UI.column.cassa' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (item of store.returns(); track item.id) {
              <tr data-test="return-row">
                <td>{{ item.year }}-{{ pad(item.month) }}</td>
                <td>{{ item.notary_code }}</td>
                <td>{{ item.entries_count }}</td>
                <td class="amount">{{ amount(item.total_repertory_fees) | currency: 'EUR' }}</td>
                <td class="amount">{{ amount(item.total_archive_tax) | currency: 'EUR' }}</td>
                <td class="amount">{{ amount(item.total_cassa) | currency: 'EUR' }}</td>
                <td>
                  <button nz-button nzSize="small" data-test="export-return" (click)="exportReturn(item)">
                    {{ 'NOTARY.UI.repertory.export' | translate }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </ng-container>
    </nz-modal>
  `,
})
export class NotaryRepertoryComponent implements OnInit {
  protected readonly store = inject(NotaryRepertoryStore);
  private readonly lookup = inject(NotaryLookupStore);

  protected readonly months = MONTHS;
  protected readonly year = signal<number | null>(new Date().getFullYear());
  protected readonly notaryCode = signal('');
  protected readonly query = signal('');
  protected readonly selected = signal<NtRepertorySeries>('atti_tra_vivi');
  protected readonly feedback = signal<NtFeedback | null>(null);

  protected readonly returnVisible = signal(false);
  protected readonly returnNotary = signal('');
  protected readonly returnYear = signal<number | null>(new Date().getFullYear());
  protected readonly returnMonth = signal(new Date().getMonth() + 1);
  protected readonly returnFeedback = signal<NtFeedback | null>(null);

  protected readonly series = computed<NtRepertorySeries[]>(
    () => this.lookup.catalogs()?.repertory_series ?? ['atti_tra_vivi', 'ultima_volonta', 'protesti'],
  );
  protected readonly seriesIndex = computed(() => Math.max(0, this.series().indexOf(this.selected())));
  protected readonly totals = computed(() => repertoryTotals(this.store.entries()));
  protected readonly canGenerate = computed(
    () => this.returnNotary().trim() !== '' && isYear(this.returnYear()),
  );

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.load()]);
  }

  protected load(page = 1): Promise<void> {
    const filters: NtRepertoryFilters = { series: this.selected(), page };
    const year = this.year();

    if (isYear(year)) {
      filters.year = year;
    }
    const notary = blankToNull(this.notaryCode());
    if (notary) {
      filters.notary_code = notary;
    }
    const query = blankToNull(this.query());
    if (query) {
      filters.q = query;
    }

    return this.store.load(filters);
  }

  protected page(page: number): Promise<void> {
    return this.load(page);
  }

  protected selectSeries(index: number): Promise<void> {
    this.selected.set(this.series()[index] ?? 'atti_tra_vivi');
    return this.load();
  }

  protected label(entry: NtRepertoryEntry): string {
    return repertoryLabel(entry);
  }

  protected currency(entry: NtRepertoryEntry): string {
    return entry.jurisdiction === 'CH' ? 'CHF' : 'EUR';
  }

  protected amount(value: string): number {
    return toNumber(value);
  }

  protected pad(month: number): string {
    return `${month}`.padStart(2, '0');
  }

  protected async openReturn(): Promise<void> {
    this.returnNotary.set(this.notaryCode() || this.store.entries()[0]?.notary_code || '');
    this.returnFeedback.set(null);
    this.returnVisible.set(true);
    await this.store.loadReturns();
  }

  protected async generateReturn(): Promise<void> {
    const year = this.returnYear();
    if (!isYear(year)) {
      return;
    }
    const outcome = await this.store.generateReturn({
      notary_code: this.returnNotary().trim(),
      year,
      month: this.returnMonth(),
    });
    this.returnFeedback.set(feedbackOf(outcome, 'NOTARY.UI.msg.returnGenerated'));
  }

  protected async exportReturn(item: NtArchiveReturn): Promise<void> {
    const outcome = await this.store.exportReturn(item);
    if (!outcome.ok) {
      this.returnFeedback.set(feedbackOf(outcome, 'NOTARY.UI.error.unknown'));
    }
  }
}
