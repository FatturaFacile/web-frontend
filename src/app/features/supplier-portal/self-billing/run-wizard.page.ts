import { Component, computed, DestroyRef, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { SelfBillingApiService } from '@data-access/supplier-portal/self-billing-api.service';
import { DownloadFormat, Run, RunRequest } from '@domain/supplier-portal/self-billing.models';
import { DecimalFormatPipe, MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { downloadBlob } from '@shared/utils/download-blob';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { SourcesTableComponent } from './sources-table.component';
import { SelfBillingStore } from './self-billing.store';

export type WizardStep = 0 | 1 | 2 | 3 | 4;

function periodOrder(group: AbstractControl): ValidationErrors | null {
  const from = group.get('periodFrom')?.value as string;
  const to = group.get('periodTo')?.value as string;
  return from && to && to < from ? { period: true } : null;
}

/** First and last day of the previous month as `YYYY-MM-DD`, the period most agreements bill. */
export function previousMonth(today: Date = new Date()): { from: string; to: string } {
  const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const last = new Date(today.getFullYear(), today.getMonth(), 0);
  const iso = (date: Date): string =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  return { from: iso(first), to: iso(last) };
}

/**
 * "New billing run" wizard: agreement and period, unbilled sources, dry-run preview with the VAT per rate, creation and
 * generation of the document, then the issue. The dry run writes nothing; the sources are claimed when the run is created.
 */
@Component({
  selector: 'app-run-wizard-page',
  imports: [
    DecimalFormatPipe,
    MoneyPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzStepsModule,
    NzTableModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    ReactiveFormsModule,
    RouterLink,
    SourcesTableComponent,
    TranslatePipe,
  ],
  providers: [SelfBillingStore],
  template: `
    <app-page-header [title]="'SELF_BILLING.PAGE_TITLE.NEW_RUN' | translate" [subtitle]="'SELF_BILLING.TITLE' | translate">
      <a header-actions nz-button routerLink="/supplier-portal/self-billing/runs">{{ 'SELF_BILLING.ACTION.BACK' | translate }}</a>
    </app-page-header>

    <nz-steps [nzCurrent]="step()" nzSize="small" class="steps" data-testid="steps">
      <nz-step [nzTitle]="'SELF_BILLING.WIZARD.STEP_AGREEMENT' | translate" />
      <nz-step [nzTitle]="'SELF_BILLING.WIZARD.STEP_SOURCES' | translate" />
      <nz-step [nzTitle]="'SELF_BILLING.WIZARD.STEP_PREVIEW' | translate" />
      <nz-step [nzTitle]="'SELF_BILLING.WIZARD.STEP_GENERATE' | translate" />
      <nz-step [nzTitle]="'SELF_BILLING.WIZARD.STEP_ISSUE' | translate" />
    </nz-steps>

    <app-sp-problem-alert [problem]="store.error()" prefix="SELF_BILLING.ERROR." [upperCase]="true" />

    @switch (step()) {
      @case (0) {
        <nz-card data-testid="step-agreement">
          <form [formGroup]="form" class="grid" (ngSubmit)="toSources()">
            <div class="wide">
              <label for="wiz-agreement">{{ 'SELF_BILLING.FIELD.AGREEMENT_NUMBER' | translate }}</label>
              <nz-select nzId="wiz-agreement" formControlName="agreementId" nzShowSearch>
                @for (agreement of store.agreements(); track agreement.id) {
                  <nz-option [nzValue]="agreement.id" [nzLabel]="agreement.agreementNumber + ' - ' + (agreement.supplierName ?? '')" />
                }
              </nz-select>
            </div>
            <div>
              <label for="wiz-from">{{ 'SELF_BILLING.FIELD.PERIOD_FROM' | translate }}</label>
              <input nz-input id="wiz-from" type="date" formControlName="periodFrom" />
            </div>
            <div>
              <label for="wiz-to">{{ 'SELF_BILLING.FIELD.PERIOD_TO' | translate }}</label>
              <input nz-input id="wiz-to" type="date" formControlName="periodTo" />
            </div>
            @if (form.hasError('period')) {
              <small class="error wide" data-testid="period-error">{{ 'SELF_BILLING.VALIDATION.PERIOD' | translate }}</small>
            }
            <div class="wide">
              <button nz-button nzType="primary" type="submit" [disabled]="form.invalid" data-testid="to-sources">{{ 'SELF_BILLING.ACTION.NEXT' | translate }}</button>
            </div>
          </form>
        </nz-card>
      }
      @case (1) {
        <nz-card data-testid="step-sources">
          <app-sources-table [groups]="store.sources()" [selectable]="true" [selection]="selection()" (selectionChange)="selection.set($event)" />
          <div class="buttons">
            <button nz-button type="button" (click)="step.set(0)">{{ 'SELF_BILLING.ACTION.BACK' | translate }}</button>
            <button nz-button nzType="primary" type="button" [disabled]="selection().length === 0 || store.saving()" (click)="toPreview()" data-testid="to-preview">
              {{ 'SELF_BILLING.ACTION.PREVIEW' | translate }}
            </button>
          </div>
        </nz-card>
      }
      @case (2) {
        <nz-card data-testid="step-preview">
          @if (store.preview(); as preview) {
            <nz-alert nzType="info" nzShowIcon class="gap" [nzMessage]="'SELF_BILLING.TOOLTIP.DRY_RUN' | translate" />
            <dl class="totals">
              <dt>{{ 'SELF_BILLING.FIELD.TOTAL_NET' | translate }}</dt>
              <dd data-testid="preview-net">{{ preview.totalNet | money: preview.currency }}</dd>
              <dt>{{ 'SELF_BILLING.FIELD.TOTAL_TAX' | translate }}</dt>
              <dd data-testid="preview-tax">{{ preview.totalTax | money: preview.currency }}</dd>
              <dt>{{ 'SELF_BILLING.FIELD.TOTAL_GROSS' | translate }}</dt>
              <dd data-testid="preview-gross">{{ preview.totalGross | money: preview.currency }}</dd>
            </dl>
            <nz-table #vat nzSize="small" [nzData]="preview.vatBreakdown" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'SELF_BILLING.FIELD.VAT_RATE' | translate }}</th>
                  <th>{{ 'SELF_BILLING.FIELD.VAT_NATURE' | translate }}</th>
                  <th>{{ 'SELF_BILLING.FIELD.TAXABLE' | translate }}</th>
                  <th>{{ 'SELF_BILLING.FIELD.TAX' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of vat.data; track $index) {
                  <tr data-testid="preview-vat-row">
                    <td>{{ line.rate | appDecimal: 2 }} %</td>
                    <td>{{ line.nature }} {{ line.legalReference }}</td>
                    <td>{{ line.taxable | money: preview.currency }}</td>
                    <td>{{ line.tax | money: preview.currency }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <app-sources-table [groups]="previewGroups()" />
          }
          <div class="buttons">
            <button nz-button type="button" (click)="step.set(1)">{{ 'SELF_BILLING.ACTION.BACK' | translate }}</button>
            <button nz-button nzType="primary" type="button" [disabled]="store.saving() || !store.preview()" (click)="createRun()" data-testid="create-run">
              {{ 'SELF_BILLING.ACTION.CREATE_RUN' | translate }}
            </button>
          </div>
        </nz-card>
      }
      @case (3) {
        <nz-card data-testid="step-generate">
          @if (store.run(); as run) {
            <p>
              <strong>{{ 'SELF_BILLING.FIELD.TOTAL_GROSS' | translate }}:</strong> {{ run.totalGross | money: run.currency }}
            </p>
            <p class="muted">{{ run.documentNumber ?? ('SELF_BILLING.MESSAGE.NUMBER_ASSIGNED_AT_GENERATION' | translate) }}</p>
            <div class="buttons">
              <button nz-button nzType="primary" type="button" [disabled]="store.saving()" (click)="generate()" data-testid="generate">
                {{ 'SELF_BILLING.ACTION.GENERATE' | translate }}
              </button>
              <a nz-button [routerLink]="['/supplier-portal/self-billing/runs', run.id]">{{ 'COMMON.VIEW' | translate }}</a>
            </div>
          }
        </nz-card>
      }
      @case (4) {
        <nz-card data-testid="step-issue">
          @if (store.run(); as run) {
            <p>
              <strong>{{ 'SELF_BILLING.FIELD.DOCUMENT_NUMBER' | translate }}:</strong> {{ run.documentNumber }}
            </p>
            <div class="buttons">
              @if (run.artifacts.hasXml) {
                <button nz-button type="button" (click)="download(run, 'xml')" data-testid="download-xml">{{ 'SELF_BILLING.ACTION.DOWNLOAD_XML' | translate }}</button>
              }
              @if (run.artifacts.hasPdf) {
                <button nz-button type="button" (click)="download(run, 'pdf')" data-testid="download-pdf">{{ 'SELF_BILLING.ACTION.DOWNLOAD_PDF' | translate }}</button>
              }
              @if (run.status === 'GENERATED') {
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="(run.fiscalRegime === 'IT' ? 'SELF_BILLING.MESSAGE.ISSUE_CONFIRM_IT' : 'SELF_BILLING.MESSAGE.ISSUE_CONFIRM_CH') | translate"
                  (nzOnConfirm)="issue()"
                  [disabled]="store.saving()"
                  data-testid="issue"
                >
                  {{ 'SELF_BILLING.ACTION.ISSUE' | translate }}
                </button>
              } @else {
                <a nz-button nzType="primary" [routerLink]="['/supplier-portal/self-billing/runs', run.id]" data-testid="open-run">{{ 'COMMON.VIEW' | translate }}</a>
              }
            </div>
          }
        </nz-card>
      }
    }
  `,
  styles: `
    .steps {
      margin-bottom: 16px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 12px 16px;
    }
    .wide {
      grid-column: 1 / -1;
    }
    label {
      display: block;
      margin-bottom: 4px;
      font-weight: 600;
    }
    .gap {
      display: block;
      margin-bottom: 12px;
    }
    .buttons {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 16px;
    }
    .totals {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 16px;
    }
    dd {
      margin: 0;
    }
    .muted {
      color: var(--ant-color-text-secondary, #595959);
    }
    .error {
      color: var(--ant-color-error, #cf1322);
    }
  `,
})
export class RunWizardPageComponent implements OnInit {
  protected readonly store = inject(SelfBillingStore);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(SelfBillingApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  /** True from the request of the sources until they arrive, when they are all selected. */
  private awaitingSources = false;

  readonly step = signal<WizardStep>(0);
  /** Ids of the sources to bill; the whole list is selected when the sources arrive. */
  readonly selection = signal<string[]>([]);

  readonly form = this.fb.group(
    {
      agreementId: ['', Validators.required],
      periodFrom: [previousMonth().from, Validators.required],
      periodTo: [previousMonth().to, Validators.required],
    },
    { validators: periodOrder },
  );

  readonly allSourceIds = computed(() => this.store.sources().flatMap((group) => group.items.map((item) => item.sourceId)));
  /** The sources shown in the preview are the items the dry run priced. */
  readonly previewGroups = computed(() => {
    const preview = this.store.preview();
    return preview
      ? [{ agreementId: preview.agreementId, agreementNumber: '', supplierId: preview.supplierId, sourceType: 'RECEIPTS' as const, currency: preview.currency, items: preview.items }]
      : [];
  });

  constructor() {
    effect(() => {
      const loading = this.store.loading();
      const ids = this.allSourceIds();
      if (this.awaitingSources && !loading) {
        untracked(() => {
          this.selection.set(ids);
          this.awaitingSources = false;
        });
      }
    });
  }

  ngOnInit(): void {
    this.store.loadAgreements({ status: 'ACTIVE', perPage: 100 });
    const preselected = this.route.snapshot.queryParamMap.get('agreement');
    if (preselected) {
      this.form.controls.agreementId.setValue(preselected);
    }
  }

  private request(generate?: boolean): RunRequest {
    const value = this.form.getRawValue();
    const all = this.allSourceIds();
    const selected = this.selection();
    return {
      agreementId: value.agreementId,
      periodFrom: value.periodFrom,
      periodTo: value.periodTo,
      // Everything selected means "bill the whole period", so the run also picks up what arrives meanwhile.
      sourceIds: selected.length === all.length ? [] : selected,
      generate,
    };
  }

  /** Step 1: the sources of the agreement not billed yet in the period; all of them are selected to start with. */
  toSources(): void {
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.store.clearError();
    this.store.clearPreview();
    this.store.loadSources({ agreementId: value.agreementId, from: value.periodFrom, to: value.periodTo });
    this.selection.set([]);
    this.awaitingSources = true;
    this.step.set(1);
  }

  /** Step 2: the dry run, with the totals and the VAT per rate. */
  toPreview(): void {
    this.store
      .previewRun(this.request())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.step.set(2);
        }
      });
  }

  /** Step 3: creates the run (the sources are claimed from now on). */
  createRun(): void {
    this.store
      .createRun(this.request(false))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((run) => {
        if (run) {
          this.step.set(3);
        }
      });
  }

  generate(): void {
    const run = this.store.run();
    if (!run) {
      return;
    }
    this.store
      .runAction(run.id, 'generate')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.step.set(4);
        }
      });
  }

  issue(): void {
    const run = this.store.run();
    if (!run) {
      return;
    }
    this.store
      .runAction(run.id, 'issue')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.message.success(this.i18n.translate('SELF_BILLING.MESSAGE.ACTION_DONE'));
        } else {
          this.store.refreshRun(run.id);
        }
      });
  }

  download(run: Run, format: DownloadFormat): void {
    this.api
      .downloadRun(run.id, format)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => downloadBlob(blob, `${(run.documentNumber ?? run.id).replaceAll('/', '-')}.${format}`),
        error: () => this.message.error(this.i18n.translate('SELF_BILLING.ERROR.DOWNLOAD_FAILED')),
      });
  }
}
