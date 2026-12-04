import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  AuthStore,
  PermissionsService,
  TP_COST_CLASSIFICATIONS,
  TpCostClassification,
  TpRunLine,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RunDetailStore } from './run-detail.store';
import {
  canApproveRuns,
  classificationColor,
  runStatusColor,
  TRANSFER_PRICING_MODULE,
} from './transfer-pricing.util';
import { WaterfallComponent } from './waterfall.component';

/**
 * One allocation run (Mod 226): the cost base waterfall, the distribution per recipient, the audit lines with the reclassification of a cost (audit note
 * required), the mirrored active / passive invoices and the benefit test dossier; recalculate, approve and reverse.
 */
@Component({
  selector: 'app-tp-run-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    WaterfallComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [RunDetailStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.TP_RUN_DETAIL' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="key | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading() || store.saving()">
      @if (store.run(); as run) {
        <nz-card [nzTitle]="run.run_code" [nzExtra]="actions">
          <nz-descriptions nzSize="small" [nzColumn]="3">
            <nz-descriptions-item [nzTitle]="'tp.field.runType' | translate">{{
              'tp.enum.RunType.' + run.run_type | translate
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'tp.field.status' | translate">
              <nz-tag [nzColor]="statusColor(run.status)">{{
                'tp.enum.RunStatus.' + run.status | translate
              }}</nz-tag>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'tp.field.period' | translate"
              >{{ run.period_start }} → {{ run.period_end }}</nz-descriptions-item
            >
            <nz-descriptions-item [nzTitle]="'tp.field.periodKind' | translate">{{
              'tp.enum.PeriodKind.' + run.period_kind | translate
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'tp.field.exchangeRate' | translate">{{
              run.exchange_rate
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'tp.field.currency' | translate">{{
              run.currency
            }}</nz-descriptions-item>
            @if (run.approved_at) {
              <nz-descriptions-item [nzTitle]="'tp.field.approvedAt' | translate">{{
                run.approved_at
              }}</nz-descriptions-item>
            }
            @if (run.reversal_reason) {
              <nz-descriptions-item [nzTitle]="'tp.field.reversalReason' | translate">{{
                run.reversal_reason
              }}</nz-descriptions-item>
            }
          </nz-descriptions>
          <app-tp-waterfall [steps]="run.waterfall" [currency]="run.currency"></app-tp-waterfall>
        </nz-card>
        <ng-template #actions>
          @if (canWrite() && run.status === 'SIMULATED') {
            <button nz-button nzSize="small" (click)="recalculate()">
              {{ 'tp.action.recalculate' | translate }}
            </button>
            @if (canApprove()) {
              <button
                nz-button
                nzSize="small"
                nzType="primary"
                nz-popconfirm
                [nzPopconfirmTitle]="'tp.confirm.approve' | translate"
                (nzOnConfirm)="approve()"
              >
                {{ 'tp.action.approveAndInvoice' | translate }}
              </button>
            }
          }
          @if (canWrite() && run.status !== 'REVERSED') {
            <button nz-button nzSize="small" nzDanger (click)="reversing.set(true)">
              {{ 'tp.action.reverse' | translate }}
            </button>
          }
          <a nz-button nzSize="small" routerLink="/transfer-pricing/dossiers">{{
            'tp.action.dossiers' | translate
          }}</a>
        </ng-template>

        <nz-card [nzTitle]="'tp.wizard.distribution' | translate">
          <nz-table nzSize="small" [nzData]="run.by_agreement" [nzShowPagination]="false">
            <thead>
              <tr>
                <th scope="col">{{ 'tp.field.recipient' | translate }}</th>
                <th scope="col">{{ 'tp.field.share' | translate }}</th>
                <th scope="col">{{ 'tp.waterfall.passthrough_costs' | translate }}</th>
                <th scope="col">{{ 'tp.waterfall.eligible_cost_base' | translate }}</th>
                <th scope="col">{{ 'tp.waterfall.applied_markup_amount' | translate }}</th>
                <th scope="col">{{ 'tp.waterfall.total_recharge_amount' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of run.by_agreement; track row.agreement_id) {
                <tr>
                  <td>
                    {{ row.recipient_name }} <small>({{ row.contract_code }})</small>
                  </td>
                  <td>{{ row.share_pct }} %</td>
                  <td>{{ row.passthrough }}</td>
                  <td>{{ row.eligible }}</td>
                  <td>{{ row.markup }}</td>
                  <td>
                    <strong>{{ row.recharge }}</strong>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>

        <nz-card [nzTitle]="'tp.run.invoices' | translate">
          @if (run.invoices.length === 0) {
            <nz-empty [nzNotFoundContent]="'tp.run.noInvoices' | translate"></nz-empty>
          } @else {
            <nz-table nzSize="small" [nzData]="run.invoices" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th scope="col">{{ 'tp.field.recipient' | translate }}</th>
                  <th scope="col">{{ 'tp.run.activeInvoice' | translate }}</th>
                  <th scope="col">{{ 'tp.run.passiveInvoice' | translate }}</th>
                  <th scope="col">{{ 'tp.field.amount' | translate }}</th>
                  <th scope="col">{{ 'tp.field.status' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (invoice of run.invoices; track invoice.id) {
                  <tr>
                    <td>{{ invoice.recipient_name }}</td>
                    <td>{{ invoice.active_invoice_number ?? '—' }}</td>
                    <td>
                      {{ invoice.passive_invoice_id ? ('tp.run.mirrored' | translate) : '—' }}
                    </td>
                    <td>{{ invoice.net_amount }} {{ invoice.currency }}</td>
                    <td>
                      <nz-tag
                        [nzColor]="
                          invoice.status === 'FAILED'
                            ? 'red'
                            : invoice.status === 'CREDITED'
                              ? 'orange'
                              : 'green'
                        "
                      >
                        {{ 'tp.enum.InvoiceStatus.' + invoice.status | translate }}
                      </nz-tag>
                      @if (invoice.error_message) {
                        <small>{{ invoice.error_message }}</small>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          }
        </nz-card>

        <nz-card [nzTitle]="'tp.run.dossier' | translate">
          @if (run.dossier; as dossier) {
            <p>
              <nz-tag>{{ 'tp.enum.DossierStatus.' + dossier.status | translate }}</nz-tag>
              <code>{{ dossier.checksum }}</code>
            </p>
            <a
              nz-button
              routerLink="/transfer-pricing/dossiers"
              [queryParams]="{ id: dossier.id }"
              >{{ 'tp.action.openDossier' | translate }}</a
            >
          } @else if (canWrite()) {
            <button nz-button (click)="generateDossier()">
              {{ 'tp.action.generateDossier' | translate }}
            </button>
          }
        </nz-card>

        <nz-card [nzTitle]="'tp.run.lines' | translate">
          <div class="toolbar">
            <nz-select
              nzAllowClear
              [nzPlaceHolder]="'tp.field.recipient' | translate"
              [ngModel]="store.filters().agreement_id ?? null"
              (ngModelChange)="store.setFilters({ agreement_id: $event ?? null })"
            >
              @for (row of run.by_agreement; track row.agreement_id) {
                <nz-option
                  [nzValue]="row.agreement_id"
                  [nzLabel]="row.recipient_name ?? row.contract_code"
                ></nz-option>
              }
            </nz-select>
            <nz-select
              nzAllowClear
              [nzPlaceHolder]="'tp.field.classification' | translate"
              [ngModel]="store.filters().cost_classification ?? null"
              (ngModelChange)="store.setFilters({ cost_classification: $event ?? null })"
            >
              @for (classification of classifications; track classification) {
                <nz-option
                  [nzValue]="classification"
                  [nzLabel]="'tp.enum.CostClassification.' + classification | translate"
                ></nz-option>
              }
            </nz-select>
            <input
              nz-input
              type="search"
              [placeholder]="'tp.run.searchLines' | translate"
              [ngModel]="store.filters().q ?? ''"
              (ngModelChange)="store.setFilters({ q: $event })"
            />
          </div>
          <nz-table
            #table
            nzSize="small"
            [nzData]="store.lines()"
            [nzFrontPagination]="false"
            [nzTotal]="store.meta()?.total ?? 0"
            [nzPageIndex]="store.meta()?.current_page ?? 1"
            [nzPageSize]="store.meta()?.per_page ?? 25"
            (nzPageIndexChange)="store.setPage($event)"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'tp.field.date' | translate }}</th>
                <th scope="col">{{ 'tp.field.description' | translate }}</th>
                <th scope="col">{{ 'tp.field.classification' | translate }}</th>
                <th scope="col">{{ 'tp.field.rawAmount' | translate }}</th>
                <th scope="col">{{ 'tp.field.share' | translate }}</th>
                <th scope="col">{{ 'tp.field.allocatedBase' | translate }}</th>
                <th scope="col">{{ 'tp.field.markupAmount' | translate }}</th>
                <th scope="col">{{ 'tp.field.lineTotal' | translate }}</th>
                <th scope="col"></th>
              </tr>
            </thead>
            <tbody>
              @for (line of table.data; track line.id) {
                <tr>
                  <td>{{ line.posting_date }}</td>
                  <td>{{ line.source_description }}</td>
                  <td>
                    <nz-tag [nzColor]="classColor(line.cost_classification)">{{
                      'tp.enum.CostClassification.' + line.cost_classification | translate
                    }}</nz-tag>
                    @if (line.override_note) {
                      <small class="note" [title]="line.override_note">{{
                        line.override_note
                      }}</small>
                    }
                  </td>
                  <td>{{ line.raw_amount }}</td>
                  <td>{{ line.driver_share_pct }} %</td>
                  <td>{{ line.allocated_base_amount }}</td>
                  <td>{{ line.markup_amount }}</td>
                  <td>{{ line.total_line_amount }}</td>
                  <td>
                    @if (canWrite() && run.status === 'SIMULATED' && line.source_reference_id) {
                      <button nz-button nzSize="small" (click)="openReclassify(line)">
                        {{ 'tp.action.reclassify' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="reclassifying() !== null"
      nzPlacement="right"
      [nzWidth]="440"
      [nzTitle]="'tp.action.reclassify' | translate"
      (nzOnClose)="reclassifying.set(null)"
    >
      <ng-container *nzDrawerContent>
        <label class="field" for="r-class">
          <span>{{ 'tp.field.classification' | translate }}</span>
          <nz-select
            nzId="r-class"
            [ngModel]="classification()"
            (ngModelChange)="classification.set($event)"
          >
            @for (item of classifications; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'tp.enum.CostClassification.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="r-note">
          <span>{{ 'tp.field.auditNote' | translate }}</span>
          <textarea
            id="r-note"
            nz-input
            rows="3"
            [ngModel]="note()"
            (ngModelChange)="note.set($event)"
          ></textarea>
        </label>
        <div class="actions">
          <button
            nz-button
            nzType="primary"
            [disabled]="note().trim() === ''"
            (click)="confirmReclassify()"
          >
            {{ 'tp.action.reclassify' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>

    <nz-drawer
      [nzVisible]="reversing()"
      nzPlacement="right"
      [nzWidth]="440"
      [nzTitle]="'tp.action.reverse' | translate"
      (nzOnClose)="reversing.set(false)"
    >
      <ng-container *nzDrawerContent>
        <nz-alert
          nzType="warning"
          nzShowIcon
          [nzMessage]="'tp.run.reverseWarning' | translate"
        ></nz-alert>
        <label class="field" for="v-reason">
          <span>{{ 'tp.field.reversalReason' | translate }}</span>
          <textarea
            id="v-reason"
            nz-input
            rows="3"
            [ngModel]="reason()"
            (ngModelChange)="reason.set($event)"
          ></textarea>
        </label>
        <div class="actions">
          <button nz-button nzDanger [disabled]="reason().trim() === ''" (click)="confirmReverse()">
            {{ 'tp.action.reverse' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    nz-card {
      margin-bottom: 16px;
    }
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 12px;
    }
    .toolbar nz-select,
    .toolbar input {
      min-width: 180px;
      width: auto;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-top: 12px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .note {
      display: block;
      color: #8c8c8c;
      max-width: 220px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class RunDetailComponent implements OnInit {
  protected readonly store = inject(RunDetailStore);
  private readonly route = inject(ActivatedRoute);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly permissions = inject(PermissionsService);
  private readonly authStore = inject(AuthStore);

  protected readonly classifications = TP_COST_CLASSIFICATIONS;
  protected readonly statusColor = runStatusColor;
  protected readonly classColor = classificationColor;

  protected readonly reclassifying = signal<TpRunLine | null>(null);
  protected readonly classification = signal<TpCostClassification>('ELIGIBLE_INDIRECT');
  protected readonly note = signal('');
  protected readonly reversing = signal(false);
  protected readonly reason = signal('');

  protected readonly canWrite = computed(() => this.permissions.canWrite(TRANSFER_PRICING_MODULE));
  protected readonly canApprove = computed(() =>
    canApproveRuns(this.authStore.activeRoles(), this.authStore.userPermissions()),
  );

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      void this.store.load(id);
    }
  }

  private async report(
    action: Promise<{ ok: boolean; errorKey: string | null }>,
    successKey: string,
  ): Promise<boolean> {
    const outcome = await action;
    if (outcome.ok) {
      this.message.success(this.translate.instant(successKey));
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
    return outcome.ok;
  }

  protected recalculate(): Promise<boolean> {
    return this.report(this.store.recalculate(), 'tp.message.runRecalculated');
  }

  protected approve(): Promise<boolean> {
    return this.report(this.store.approve(), 'tp.message.runApproved');
  }

  protected generateDossier(): Promise<boolean> {
    return this.report(this.store.generateDossier(), 'tp.message.dossierGenerated');
  }

  protected openReclassify(line: TpRunLine): void {
    this.classification.set(line.cost_classification);
    this.note.set(line.override_note ?? '');
    this.reclassifying.set(line);
  }

  protected async confirmReclassify(): Promise<void> {
    const line = this.reclassifying();
    if (line?.source_reference_id == null || this.note().trim() === '') {
      return;
    }
    if (
      await this.report(
        this.store.reclassify(line.source_reference_id, this.classification(), this.note().trim()),
        'tp.message.reclassified',
      )
    ) {
      this.reclassifying.set(null);
    }
  }

  protected async confirmReverse(): Promise<void> {
    if (this.reason().trim() === '') {
      return;
    }
    if (await this.report(this.store.reverse(this.reason().trim()), 'tp.message.runReversed')) {
      this.reversing.set(false);
      this.reason.set('');
    }
  }
}
