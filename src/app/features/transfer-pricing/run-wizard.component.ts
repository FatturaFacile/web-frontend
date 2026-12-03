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
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  AuthStore,
  TP_COST_CLASSIFICATIONS,
  TP_PERIOD_KINDS,
  TpCostClassification,
  TpCostSource,
  TpPeriodKind,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RunWizardStore } from './run-wizard.store';
import {
  canApproveRuns,
  classificationColor,
  runStatusColor,
  toNumber,
} from './transfer-pricing.util';
import { WaterfallComponent } from './waterfall.component';

/**
 * Cost plus run wizard (Mod 226), four steps: (1) period, exchange rate and the active agreements; (2) cost base waterfall (total GL costs, excluded shareholder
 * costs, pass-through at 0% mark-up, eligible base) with line level reclassification that needs an audit note; (3) driver distribution, mark-up simulation and
 * the mirrored active / passive invoice preview; (4) save the simulation and approve it: the invoices are issued in both companies and the benefit test
 * dossier is locked.
 */
@Component({
  selector: 'app-tp-run-wizard',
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
    NzCheckboxModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [RunWizardStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.TP_RUN_WIZARD' | translate"></app-page-header>

    <nz-steps [nzCurrent]="store.step()" nzSize="small" class="steps">
      <nz-step [nzTitle]="'tp.wizard.step1' | translate"></nz-step>
      <nz-step [nzTitle]="'tp.wizard.step2' | translate"></nz-step>
      <nz-step [nzTitle]="'tp.wizard.step3' | translate"></nz-step>
      <nz-step [nzTitle]="'tp.wizard.step4' | translate"></nz-step>
    </nz-steps>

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
      @switch (store.step()) {
        @case (0) {
          <nz-card [nzTitle]="'tp.wizard.scope' | translate">
            <div class="grid">
              <label class="field" for="w-kind">
                <span>{{ 'tp.field.periodKind' | translate }}</span>
                <nz-select
                  nzId="w-kind"
                  [ngModel]="store.form().period_kind"
                  (ngModelChange)="store.setPeriodKind($event)"
                >
                  @for (kind of kinds; track kind) {
                    <nz-option
                      [nzValue]="kind"
                      [nzLabel]="'tp.enum.PeriodKind.' + kind | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="w-start">
                <span>{{ 'tp.field.periodStart' | translate }}</span>
                <input
                  id="w-start"
                  nz-input
                  type="date"
                  [ngModel]="store.form().period_start"
                  (ngModelChange)="store.patchForm({ period_start: $event })"
                />
              </label>
              <label class="field" for="w-end">
                <span>{{ 'tp.field.periodEnd' | translate }}</span>
                <input
                  id="w-end"
                  nz-input
                  type="date"
                  [ngModel]="store.form().period_end"
                  (ngModelChange)="store.patchForm({ period_end: $event })"
                />
              </label>
              <label class="field" for="w-rate">
                <span>{{ 'tp.field.exchangeRate' | translate }}</span>
                <input
                  id="w-rate"
                  nz-input
                  type="number"
                  min="0"
                  step="0.000001"
                  [ngModel]="store.form().exchange_rate"
                  (ngModelChange)="store.patchForm({ exchange_rate: toNum($event) })"
                />
              </label>
            </div>
            <h4>{{ 'tp.wizard.agreements' | translate }}</h4>
            @if (store.agreements().length === 0) {
              <nz-empty [nzNotFoundContent]="'tp.wizard.noActiveAgreements' | translate"></nz-empty>
            } @else {
              <nz-table nzSize="small" [nzData]="store.agreements()" [nzShowPagination]="false">
                <thead>
                  <tr>
                    <th scope="col"></th>
                    <th scope="col">{{ 'tp.field.contractCode' | translate }}</th>
                    <th scope="col">{{ 'tp.field.provider' | translate }}</th>
                    <th scope="col">{{ 'tp.field.recipient' | translate }}</th>
                    <th scope="col">{{ 'tp.field.serviceCategory' | translate }}</th>
                    <th scope="col">{{ 'tp.field.markup' | translate }}</th>
                    <th scope="col">{{ 'tp.field.driver' | translate }}</th>
                    <th scope="col">{{ 'tp.field.currency' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (agreement of store.agreements(); track agreement.id) {
                    <tr>
                      <td>
                        <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                        <label
                          nz-checkbox
                          [ngModel]="selected(agreement.id)"
                          (ngModelChange)="store.toggleAgreement(agreement.id, $event)"
                          [attr.aria-label]="agreement.contract_code"
                        ></label>
                      </td>
                      <td>{{ agreement.contract_code }}</td>
                      <td>{{ agreement.provider_name }}</td>
                      <td>{{ agreement.recipient_name }}</td>
                      <td>
                        {{ 'tp.enum.ServiceCategory.' + agreement.service_category | translate }}
                      </td>
                      <td>{{ agreement.markup_percentage }} %</td>
                      <td>
                        {{ 'tp.enum.AllocationDriver.' + agreement.allocation_driver | translate }}
                      </td>
                      <td>{{ agreement.currency }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
            <div class="actions">
              <button nz-button nzType="primary" [disabled]="!scopeValid()" (click)="toStep2()">
                {{ 'tp.action.next' | translate }}
              </button>
            </div>
          </nz-card>
        }
        @case (1) {
          @if (store.preview(); as preview) {
            <nz-card [nzTitle]="'tp.wizard.waterfall' | translate">
              <app-tp-waterfall
                [steps]="preview.waterfall"
                [currency]="preview.header.currency"
              ></app-tp-waterfall>
            </nz-card>
            <nz-card [nzTitle]="'tp.wizard.costSources' | translate">
              <p class="hint">{{ 'tp.wizard.reclassifyHint' | translate }}</p>
              @if (preview.cost_sources.length === 0) {
                <nz-empty [nzNotFoundContent]="'tp.wizard.noCosts' | translate"></nz-empty>
              } @else {
                <nz-table nzSize="small" [nzData]="preview.cost_sources" [nzPageSize]="10">
                  <thead>
                    <tr>
                      <th scope="col">{{ 'tp.field.date' | translate }}</th>
                      <th scope="col">{{ 'tp.field.description' | translate }}</th>
                      <th scope="col">{{ 'tp.field.account' | translate }}</th>
                      <th scope="col">{{ 'tp.field.amount' | translate }}</th>
                      <th scope="col">{{ 'tp.field.classification' | translate }}</th>
                      <th scope="col">{{ 'tp.field.auditNote' | translate }}</th>
                      <th scope="col"></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (source of preview.cost_sources; track source.source_reference_id) {
                      <tr>
                        <td>{{ source.posting_date }}</td>
                        <td>{{ source.source_description }}</td>
                        <td>{{ source.account_code }}</td>
                        <td>{{ source.raw_amount }}</td>
                        <td>
                          <nz-select
                            class="class-select"
                            [ngModel]="draftClass(source)"
                            (ngModelChange)="setDraftClass(source.source_reference_id, $event)"
                          >
                            @for (classification of classifications; track classification) {
                              <nz-option
                                [nzValue]="classification"
                                [nzLabel]="
                                  'tp.enum.CostClassification.' + classification | translate
                                "
                              ></nz-option>
                            }
                          </nz-select>
                          @if (source.original_classification) {
                            <nz-tag nzColor="purple">{{
                              'tp.wizard.overridden' | translate
                            }}</nz-tag>
                          }
                        </td>
                        <td>
                          <input
                            nz-input
                            [placeholder]="'tp.field.auditNote' | translate"
                            [ngModel]="draftNote(source)"
                            (ngModelChange)="setDraftNote(source.source_reference_id, $event)"
                          />
                        </td>
                        <td>
                          <button
                            nz-button
                            nzSize="small"
                            [disabled]="!canOverride(source)"
                            (click)="applyOverride(source)"
                          >
                            {{ 'tp.action.reclassify' | translate }}
                          </button>
                          @if (source.original_classification) {
                            <button
                              nz-button
                              nzSize="small"
                              (click)="removeOverride(source.source_reference_id)"
                            >
                              {{ 'tp.action.undo' | translate }}
                            </button>
                          }
                        </td>
                      </tr>
                    }
                  </tbody>
                </nz-table>
              }
            </nz-card>
          }
          <div class="actions">
            <button nz-button (click)="store.goTo(0)">{{ 'tp.action.back' | translate }}</button>
            <button
              nz-button
              nzType="primary"
              [disabled]="store.preview() === null"
              (click)="store.goTo(2)"
            >
              {{ 'tp.action.next' | translate }}
            </button>
          </div>
        }
        @case (2) {
          @if (store.preview(); as preview) {
            <nz-card [nzTitle]="'tp.wizard.distribution' | translate">
              <nz-table nzSize="small" [nzData]="preview.by_agreement" [nzShowPagination]="false">
                <thead>
                  <tr>
                    <th scope="col">{{ 'tp.field.recipient' | translate }}</th>
                    <th scope="col">{{ 'tp.field.share' | translate }}</th>
                    <th scope="col">{{ 'tp.waterfall.excluded_shareholder_costs' | translate }}</th>
                    <th scope="col">{{ 'tp.waterfall.passthrough_costs' | translate }}</th>
                    <th scope="col">{{ 'tp.waterfall.eligible_cost_base' | translate }}</th>
                    <th scope="col">{{ 'tp.field.markup' | translate }}</th>
                    <th scope="col">{{ 'tp.waterfall.applied_markup_amount' | translate }}</th>
                    <th scope="col">{{ 'tp.waterfall.total_recharge_amount' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of preview.by_agreement; track row.agreement_id) {
                    <tr>
                      <td>
                        {{ row.recipient_name }} <small>({{ row.contract_code }})</small>
                      </td>
                      <td>{{ row.share_pct }} %</td>
                      <td>{{ row.excluded }}</td>
                      <td>{{ row.passthrough }}</td>
                      <td>{{ row.eligible }}</td>
                      <td>{{ row.markup_pct }} %</td>
                      <td>{{ row.markup }}</td>
                      <td>
                        <strong>{{ row.recharge }}</strong>
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-card>
            <nz-card [nzTitle]="'tp.wizard.invoicePreview' | translate">
              <div class="invoices">
                @for (invoice of preview.invoices_preview; track invoice.agreement_id) {
                  <div class="invoice">
                    <h4>
                      {{ 'tp.wizard.activeInvoice' | translate }} → {{ invoice.recipient_name }}
                    </h4>
                    <ul>
                      @for (item of invoice.items; track $index) {
                        <li>
                          {{ 'tp.invoiceItem.' + item.kind | translate }}: {{ item.amount }}
                          {{ invoice.currency }}
                        </li>
                      }
                    </ul>
                    <strong>{{ invoice.net_amount }} {{ invoice.currency }}</strong>
                    <small class="hint">{{ 'tp.wizard.passiveMirror' | translate }}</small>
                  </div>
                }
              </div>
            </nz-card>
          }
          <div class="actions">
            <button nz-button (click)="store.goTo(1)">{{ 'tp.action.back' | translate }}</button>
            <button
              nz-button
              nzType="primary"
              [disabled]="store.preview() === null"
              (click)="store.goTo(3)"
            >
              {{ 'tp.action.next' | translate }}
            </button>
          </div>
        }
        @default {
          <nz-card [nzTitle]="'tp.wizard.approveTitle' | translate">
            @if (store.run(); as run) {
              <p>
                {{ run.run_code }}
                <nz-tag [nzColor]="statusColor(run.status)">{{
                  'tp.enum.RunStatus.' + run.status | translate
                }}</nz-tag>
              </p>
              @if (run.status === 'INVOICED') {
                <nz-alert
                  nzType="success"
                  nzShowIcon
                  [nzMessage]="'tp.wizard.invoiced' | translate"
                ></nz-alert>
                <ul>
                  @for (invoice of run.invoices; track invoice.id) {
                    <li>
                      {{ invoice.recipient_name }}: {{ invoice.active_invoice_number }} ·
                      {{ invoice.net_amount }} {{ invoice.currency }}
                    </li>
                  }
                </ul>
                <a nz-button nzType="primary" [routerLink]="['/transfer-pricing/runs', run.id]">{{
                  'tp.action.open' | translate
                }}</a>
              } @else {
                <nz-alert
                  nzType="info"
                  nzShowIcon
                  [nzMessage]="'tp.wizard.simulationSaved' | translate"
                ></nz-alert>
                <div class="actions">
                  @if (canApprove()) {
                    <button
                      nz-button
                      nzType="primary"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'tp.confirm.approve' | translate"
                      (nzOnConfirm)="approve()"
                    >
                      {{ 'tp.action.approveAndInvoice' | translate }}
                    </button>
                  } @else {
                    <nz-alert
                      nzType="warning"
                      nzShowIcon
                      [nzMessage]="'tp.wizard.cannotApprove' | translate"
                    ></nz-alert>
                  }
                  <a nz-button [routerLink]="['/transfer-pricing/runs', run.id]">{{
                    'tp.action.open' | translate
                  }}</a>
                </div>
              }
            } @else {
              <p>{{ 'tp.wizard.saveHint' | translate }}</p>
              <div class="actions">
                <button nz-button (click)="store.goTo(2)">
                  {{ 'tp.action.back' | translate }}
                </button>
                <button nz-button nzType="primary" (click)="saveSimulation()">
                  {{ 'tp.action.saveSimulation' | translate }}
                </button>
              </div>
            }
          </nz-card>
        }
      }
    </nz-spin>
  `,
  styles: `
    .steps {
      margin-bottom: 16px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .hint {
      color: #8c8c8c;
      display: block;
    }
    .class-select {
      min-width: 190px;
    }
    nz-card {
      margin-bottom: 16px;
    }
    .invoices {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;
    }
    .invoice {
      border: 1px solid #f0f0f0;
      border-radius: 6px;
      padding: 12px;
    }
  `,
})
export class RunWizardComponent implements OnInit {
  protected readonly store = inject(RunWizardStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly authStore = inject(AuthStore);

  protected readonly kinds: readonly TpPeriodKind[] = TP_PERIOD_KINDS;
  protected readonly classifications = TP_COST_CLASSIFICATIONS;
  protected readonly statusColor = runStatusColor;
  protected readonly classColor = classificationColor;
  protected readonly toNum = toNumber;

  private readonly drafts = signal<
    Record<string, { classification?: TpCostClassification; note?: string }>
  >({});

  protected readonly canApprove = computed(() =>
    canApproveRuns(this.authStore.activeRoles(), this.authStore.userPermissions()),
  );
  protected readonly scopeValid = computed(() => {
    const form = this.store.form();
    return (
      form.agreement_ids.length > 0 &&
      form.period_start !== '' &&
      form.period_end >= form.period_start &&
      form.exchange_rate > 0
    );
  });

  ngOnInit(): void {
    void this.store.init();
  }

  protected selected(id: string): boolean {
    return this.store.form().agreement_ids.includes(id);
  }

  protected async toStep2(): Promise<void> {
    const outcome = await this.store.runPreview();
    if (outcome.ok) {
      this.store.goTo(1);
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }

  protected draftClass(source: TpCostSource): TpCostClassification {
    return this.drafts()[source.source_reference_id]?.classification ?? source.classification;
  }

  protected draftNote(source: TpCostSource): string {
    return this.drafts()[source.source_reference_id]?.note ?? source.override_note ?? '';
  }

  protected setDraftClass(id: string, classification: TpCostClassification): void {
    this.drafts.update((drafts) => ({ ...drafts, [id]: { ...drafts[id], classification } }));
  }

  protected setDraftNote(id: string, note: string): void {
    this.drafts.update((drafts) => ({ ...drafts, [id]: { ...drafts[id], note } }));
  }

  /** The override needs a different classification and an audit note. */
  protected canOverride(source: TpCostSource): boolean {
    return (
      this.draftClass(source) !== source.classification && this.draftNote(source).trim() !== ''
    );
  }

  protected async applyOverride(source: TpCostSource): Promise<void> {
    if (!this.canOverride(source)) {
      return;
    }
    this.store.setOverride(
      source.source_reference_id,
      this.draftClass(source),
      this.draftNote(source),
    );
    await this.refresh();
  }

  protected async removeOverride(id: string): Promise<void> {
    this.store.removeOverride(id);
    this.drafts.update((drafts) =>
      Object.fromEntries(Object.entries(drafts).filter(([key]) => key !== id)),
    );
    await this.refresh();
  }

  private async refresh(): Promise<void> {
    const outcome = await this.store.runPreview();
    if (!outcome.ok) {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }

  protected async saveSimulation(): Promise<void> {
    const outcome = await this.store.saveSimulation();
    if (outcome.ok) {
      this.message.success(this.translate.instant('tp.message.simulationSaved'));
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }

  protected async approve(): Promise<void> {
    const outcome = await this.store.approve();
    if (outcome.ok) {
      this.message.success(this.translate.instant('tp.message.runApproved'));
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'tp.error.generic'));
    }
  }
}
