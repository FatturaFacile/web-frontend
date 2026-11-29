import { DecimalPipe } from '@angular/common';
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
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SsPayoutStatement, SsPayoutSummaryRow } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SkiPayoutsStore } from './ski-school.stores';
import { feedbackOf, payoutStatusColor, round, SsFeedback, toNumber } from './ski-school.util';

/**
 * Monthly payout of the instructors: hours, gross fees, school secretariat retention, the withholding of the collaboration regime and the net
 * payable per instructor, the generation of the statements (estratto conto compensi), their life cycle (draft, issued, paid) and the PDF.
 * The commission rules (retention mode and value, regime) are set on the instructor.
 */
@Component({
  selector: 'app-ski-school-payouts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [SkiPayoutsStore],
  styleUrl: './ski-school.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SKI_SCHOOL_PAYOUTS' | translate"
      [subtitle]="'skiSchool.section.payoutsSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.key | translate: f.params"
      ></nz-alert>
    }
    @if (store.skipped().length > 0) {
      <nz-alert
        class="feedback"
        nzType="warning"
        nzShowIcon
        [nzMessage]="
          'skiSchool.alert.skippedStatements' | translate: { count: store.skipped().length }
        "
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="sy-month">
        <span>{{ 'skiSchool.filter.month' | translate }}</span>
        <input
          nz-input
          id="sy-month"
          type="month"
          [ngModel]="store.month()"
          (ngModelChange)="changeMonth($event)"
        />
      </label>
      <span class="spacer"></span>
      <a nz-button routerLink="../instructors">{{
        'skiSchool.action.commissionRules' | translate
      }}</a>
      <button nz-button nzType="primary" data-test="generate" (click)="generate()">
        {{ 'skiSchool.action.generateStatements' | translate }}
      </button>
    </div>

    <div class="kpi-grid">
      <nz-statistic
        data-test="total-gross"
        [nzTitle]="'skiSchool.kpi.gross' | translate"
        [nzValue]="(totals().gross | number: '1.2-2')!"
      ></nz-statistic>
      <nz-statistic
        data-test="total-retention"
        [nzTitle]="'skiSchool.kpi.retention' | translate"
        [nzValue]="(totals().retention | number: '1.2-2')!"
      ></nz-statistic>
      <nz-statistic
        data-test="total-net"
        [nzTitle]="'skiSchool.kpi.netPayable' | translate"
        [nzValue]="(totals().net | number: '1.2-2')!"
      ></nz-statistic>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table #table [nzData]="store.summary()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'skiSchool.column.instructor' | translate }}</th>
            <th>{{ 'skiSchool.column.regime' | translate }}</th>
            <th>{{ 'skiSchool.column.hours' | translate }}</th>
            <th>{{ 'skiSchool.column.gross' | translate }}</th>
            <th>{{ 'skiSchool.column.retention' | translate }}</th>
            <th>{{ 'skiSchool.column.withholding' | translate }}</th>
            <th>{{ 'skiSchool.column.net' | translate }}</th>
            <th>{{ 'skiSchool.column.status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.instructor_id) {
            <tr data-test="payout-row">
              <td>{{ row.instructor_name }}</td>
              <td>{{ 'skiSchool.regime.' + row.regime | translate }}</td>
              <td>
                {{ row.hours_total | number: '1.0-2' }}
                <small class="hint"
                  >({{ row.private_hours | number: '1.0-2' }} /
                  {{ row.group_hours | number: '1.0-2' }})</small
                >
              </td>
              <td>{{ row.gross_total | number: '1.2-2' }}</td>
              <td>- {{ row.retention_total | number: '1.2-2' }}</td>
              <td>
                - {{ row.withholding_amount | number: '1.2-2' }}
                <small class="hint">({{ row.withholding_percent | number: '1.0-2' }}%)</small>
              </td>
              <td>
                <strong>{{ row.net_payable | number: '1.2-2' }}</strong>
              </td>
              <td>
                @if (row.statement_status; as status) {
                  <nz-tag [nzColor]="color(status)">{{
                    'skiSchool.payoutStatus.' + status | translate
                  }}</nz-tag>
                } @else {
                  <span class="muted">—</span>
                }
              </td>
              <td>
                @if (row.statement_id; as id) {
                  <button nz-button nzSize="small" (click)="open(id)">
                    {{ 'skiSchool.action.open' | translate }}
                  </button>
                } @else {
                  <button nz-button nzSize="small" (click)="generateFor(row)">
                    {{ 'skiSchool.action.generate' | translate }}
                  </button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="9" class="hint">{{ 'skiSchool.label.noPayouts' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="store.detail() !== null"
      [nzTitle]="'skiSchool.section.statement' | translate"
      [nzFooter]="null"
      nzWidth="820px"
      (nzOnCancel)="store.close()"
    >
      <ng-container *nzModalContent>
        @if (store.detail(); as statement) {
          <p>
            <strong>{{ statement.reference }}</strong> · {{ statement.instructor_name }} ·
            {{ statement.period_month }}
            <nz-tag [nzColor]="color(statement.status)">{{
              'skiSchool.payoutStatus.' + statement.status | translate
            }}</nz-tag>
          </p>
          <p class="hint" data-test="regime-note">
            {{ 'skiSchool.regimeNote.' + statement.regime | translate }}
          </p>
          <nz-table
            #lines
            [nzData]="statement.commissions"
            [nzShowPagination]="false"
            nzSize="small"
          >
            <thead>
              <tr>
                <th>{{ 'skiSchool.column.date' | translate }}</th>
                <th>{{ 'skiSchool.column.source' | translate }}</th>
                <th>{{ 'skiSchool.column.hours' | translate }}</th>
                <th>{{ 'skiSchool.column.gross' | translate }}</th>
                <th>{{ 'skiSchool.column.retention' | translate }}</th>
                <th>{{ 'skiSchool.column.net' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of lines.data; track line.id) {
                <tr>
                  <td>{{ line.work_date }}</td>
                  <td>{{ 'skiSchool.commissionSource.' + line.source_type | translate }}</td>
                  <td>{{ toNumber(line.hours) | number: '1.0-2' }}</td>
                  <td>{{ toNumber(line.gross_fee) | number: '1.2-2' }}</td>
                  <td>{{ toNumber(line.retention_amount) | number: '1.2-2' }}</td>
                  <td>{{ toNumber(line.net_fee) | number: '1.2-2' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <p class="section-title">
            {{ 'skiSchool.kpi.gross' | translate }}:
            {{ toNumber(statement.gross_total) | number: '1.2-2' }} ·
            {{ 'skiSchool.kpi.retention' | translate }}:
            {{ toNumber(statement.retention_total) | number: '1.2-2' }} ·
            {{ 'skiSchool.column.withholding' | translate }}:
            {{ toNumber(statement.withholding_amount) | number: '1.2-2' }} ·
            <strong
              >{{ 'skiSchool.kpi.netPayable' | translate }}:
              {{ toNumber(statement.net_payable) | number: '1.2-2' }}</strong
            >
          </p>
          <p>
            <button nz-button data-test="statement-pdf" (click)="pdf(statement)">
              {{ 'skiSchool.action.pdf' | translate }}
            </button>
            @if (statement.status === 'DRAFT') {
              <button nz-button nzType="primary" data-test="issue" (click)="issue(statement)">
                {{ 'skiSchool.action.issue' | translate }}
              </button>
              <button nz-button nzDanger data-test="discard" (click)="discard(statement)">
                {{ 'skiSchool.action.discard' | translate }}
              </button>
            }
            @if (statement.status === 'ISSUED') {
              <button nz-button nzType="primary" data-test="pay" (click)="pay(statement)">
                {{ 'skiSchool.action.markPaid' | translate }}
              </button>
            }
          </p>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class SkiSchoolPayoutsComponent implements OnInit {
  protected readonly store = inject(SkiPayoutsStore);
  protected readonly feedback = signal<SsFeedback | null>(null);
  protected readonly toNumber = toNumber;

  protected readonly totals = computed(() => {
    const rows = this.store.summary();
    return {
      gross: round(
        rows.reduce((sum, row) => sum + row.gross_total, 0),
        2,
      ),
      retention: round(
        rows.reduce((sum, row) => sum + row.retention_total, 0),
        2,
      ),
      net: round(
        rows.reduce((sum, row) => sum + row.net_payable, 0),
        2,
      ),
    };
  });

  ngOnInit(): Promise<void> {
    return this.store.load();
  }

  protected color(status: Parameters<typeof payoutStatusColor>[0]): string {
    return payoutStatusColor(status);
  }

  protected changeMonth(month: string): Promise<void> {
    return month === '' ? Promise.resolve() : this.store.load(month);
  }

  protected async generate(): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.generate(), 'skiSchool.message.statementsGenerated'),
    );
  }

  protected async generateFor(row: SsPayoutSummaryRow): Promise<void> {
    this.feedback.set(
      feedbackOf(
        await this.store.generate(row.instructor_id),
        'skiSchool.message.statementsGenerated',
      ),
    );
  }

  protected open(id: string): Promise<void> {
    return this.store.open(id);
  }

  protected async issue(statement: SsPayoutStatement): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.issue(statement.id), 'skiSchool.message.statementIssued'),
    );
    await this.store.open(statement.id);
  }

  protected async pay(statement: SsPayoutStatement): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.pay(statement.id), 'skiSchool.message.statementPaid'),
    );
    await this.store.open(statement.id);
  }

  protected async discard(statement: SsPayoutStatement): Promise<void> {
    this.feedback.set(
      feedbackOf(await this.store.discard(statement.id), 'skiSchool.message.statementDiscarded'),
    );
  }

  protected async pdf(statement: SsPayoutStatement): Promise<void> {
    const outcome = await this.store.pdf(statement);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }
}
