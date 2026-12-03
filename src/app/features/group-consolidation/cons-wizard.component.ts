import { Component, computed, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ConsAmountPipe } from './cons-amount.pipe';
import { ConsFxRatesComponent } from './cons-fx-rates.component';
import { GroupConsolidationStore } from './group-consolidation.store';
import {
  canExecute,
  canFinalize,
  canReopen,
  checkKey,
  CONS_MODULE,
  CONS_WIZARD_STEPS,
  enumKey,
} from './group-consolidation.util';

/** The four steps of a consolidation: configure (perimeter and FX rates), packages, translate and eliminate, finalize; with the validation checks of the run. */
@Component({
  selector: 'app-cons-wizard',
  imports: [
    RouterLink,
    ConsAmountPipe,
    ConsFxRatesComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzModalModule,
    NzProgressModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-steps [nzCurrent]="store.wizardStep()" nzSize="small" data-testid="cons-steps">
      @for (step of steps; track step) {
        <nz-step [nzTitle]="'CONS.UI.STEP_' + step.toUpperCase() | translate" />
      }
    </nz-steps>

    @if (store.perimeter(); as perimeter) {
      <section class="cons-section">
        <h3>{{ 'CONS.UI.STEP_CONFIGURE' | translate }}</h3>
        <dl class="cons-summary" data-testid="cons-summary">
          <dt>{{ 'CONS.UI.HOLDING' | translate }}</dt>
          <dd>{{ holdingName() }}</dd>
          <dt>{{ 'CONS.UI.PERIOD' | translate }}</dt>
          <dd>{{ perimeter.period_start }} – {{ perimeter.period_end }}</dd>
          <dt>{{ 'CONS.UI.FX_TOLERANCE' | translate }}</dt>
          <dd>{{ perimeter.fx_tolerance | consAmount }}</dd>
          <dt>{{ 'CONS.UI.IN_TRANSIT_TOLERANCE' | translate }}</dt>
          <dd>{{ perimeter.in_transit_tolerance | consAmount }}</dd>
        </dl>
        <app-cons-fx-rates />
      </section>

      <section class="cons-section">
        <h3>{{ 'CONS.UI.STEP_PACKAGES' | translate }}</h3>
        <nz-table
          [nzData]="store.nodes()"
          [nzShowPagination]="false"
          nzSize="small"
          data-testid="cons-packages-table"
        >
          <thead>
            <tr>
              <th>{{ 'CONS.UI.COL_ENTITY' | translate }}</th>
              <th>{{ 'CONS.UI.COL_CURRENCY' | translate }}</th>
              <th>{{ 'CONS.UI.COL_METHOD' | translate }}</th>
              <th>{{ 'CONS.UI.COL_PACKAGE' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (node of store.nodes(); track node.id) {
              <tr data-testid="cons-package-row">
                <td>{{ node.name }}</td>
                <td>{{ node.functional_currency }}</td>
                <td>{{ methodKey(node.consolidation_method) | translate }}</td>
                <td>
                  @if (node.has_package) {
                    <nz-tag [nzColor]="node.package_balanced ? 'success' : 'warning'">
                      {{
                        (node.package_balanced
                          ? 'CONS.UI.PACKAGE_BALANCED'
                          : 'CONS.UI.PACKAGE_UNBALANCED'
                        ) | translate
                      }}
                    </nz-tag>
                  } @else {
                    <nz-tag>{{ 'CONS.UI.PACKAGE_MISSING' | translate }}</nz-tag>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        <a nz-button [routerLink]="['../tree']">{{ 'CONS.UI.GO_TO_TREE' | translate }}</a>
      </section>

      <section class="cons-section">
        <h3>{{ 'CONS.UI.STEP_EXECUTE' | translate }}</h3>
        <nz-progress
          [nzPercent]="store.progress().percent"
          [nzStatus]="progressStatus()"
          data-testid="cons-progress"
        />
        <ul class="cons-checks" data-testid="cons-checks">
          @for (check of store.validation()?.checks ?? []; track $index) {
            <li data-testid="cons-check">
              <nz-tag [nzColor]="checkColor(check.ok, check.severity)">
                {{ (check.ok ? 'CONS.UI.CHECK_OK' : severityKey(check.severity)) | translate }}
              </nz-tag>
              {{ checkLabel(check.code) | translate: check.params }}
            </li>
          }
        </ul>
        <div class="actions">
          <button nz-button (click)="store.loadValidation()" data-testid="cons-revalidate">
            {{ 'CONS.UI.REVALIDATE' | translate }}
          </button>
          @if (canWrite && executable()) {
            <button
              nz-button
              nzType="primary"
              [disabled]="!(store.validation()?.ready ?? false)"
              [nzLoading]="store.saving()"
              (click)="execute()"
              data-testid="cons-execute"
            >
              {{ 'CONS.UI.EXECUTE' | translate }}
            </button>
          }
        </div>
        @if (store.result(); as result) {
          <div class="cons-result" data-testid="cons-result">
            <p>{{ 'CONS.UI.RESULT_JOURNALS' | translate: { count: result.journals_count } }}</p>
            <ul>
              <li>{{ 'CONS.UI.RESULT_UPI' | translate }}: {{ result.totals.upi | consAmount }}</li>
              <li>{{ 'CONS.UI.RESULT_DTA' | translate }}: {{ result.totals.dta | consAmount }}</li>
              <li>
                {{ 'CONS.UI.RESULT_GOODWILL' | translate }}:
                {{ result.totals.goodwill | consAmount }}
              </li>
              <li>{{ 'CONS.UI.RESULT_NCI' | translate }}: {{ result.totals.nci | consAmount }}</li>
              <li>{{ 'CONS.UI.RESULT_CTA' | translate }}: {{ result.totals.cta | consAmount }}</li>
            </ul>
            @for (warning of result.warnings; track $index) {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="checkLabel(warning.code) | translate: warning.params ?? {}"
              />
            }
          </div>
        }
      </section>

      <section class="cons-section">
        <h3>{{ 'CONS.UI.STEP_FINALIZE' | translate }}</h3>
        @if (store.translation().length > 0) {
          <nz-table
            [nzData]="store.translation()"
            [nzShowPagination]="false"
            nzSize="small"
            data-testid="cons-translation"
          >
            <thead>
              <tr>
                <th>{{ 'CONS.UI.COL_ENTITY' | translate }}</th>
                <th>{{ 'CONS.UI.COL_CURRENCY' | translate }}</th>
                <th class="num">{{ 'CONS.UI.TR_CLOSING' | translate }}</th>
                <th class="num">{{ 'CONS.UI.TR_AVERAGE' | translate }}</th>
                <th class="num">{{ 'CONS.UI.TR_NET_ASSETS' | translate }}</th>
                <th class="num">{{ 'CONS.UI.TR_CTA' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of store.translation(); track row.node_id) {
                <tr>
                  <td>{{ row.node_name }}</td>
                  <td>{{ row.local_currency }} → {{ row.presentation_currency }}</td>
                  <td class="num">{{ row.closing_rate | consAmount: 6 }}</td>
                  <td class="num">{{ row.average_rate | consAmount: 6 }}</td>
                  <td class="num">{{ row.net_assets_closing | consAmount }}</td>
                  <td class="num">{{ row.cta | consAmount }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
        @if (canWrite) {
          <div class="actions">
            @if (finalizable()) {
              <button
                nz-button
                nzType="primary"
                [nzLoading]="store.saving()"
                (click)="confirmFinalize()"
                data-testid="cons-finalize"
              >
                {{ 'CONS.UI.FINALIZE' | translate }}
              </button>
            }
            @if (reopenable()) {
              <button
                nz-button
                nzDanger
                [nzLoading]="store.saving()"
                (click)="confirmReopen()"
                data-testid="cons-reopen"
              >
                {{ 'CONS.UI.REOPEN' | translate }}
              </button>
            }
          </div>
        }
      </section>
    }
  `,
  styles: [
    '.cons-section{margin-top:24px}.cons-summary{display:grid;grid-template-columns:220px 1fr;gap:4px 12px}.cons-summary dd{margin:0}.cons-checks{list-style:none;padding:0}.cons-checks li{padding:4px 0}.actions{display:flex;gap:8px;margin-top:12px}.num{text-align:right;white-space:nowrap}.cons-result{margin-top:12px}',
  ],
})
export class ConsWizardComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  protected readonly canWrite = inject(PermissionsService).canWrite(CONS_MODULE);
  protected readonly steps = CONS_WIZARD_STEPS;
  protected readonly executable = computed(() =>
    canExecute(this.store.perimeter()?.status ?? 'draft'),
  );
  protected readonly finalizable = computed(() =>
    canFinalize(this.store.perimeter()?.status ?? 'draft'),
  );
  protected readonly reopenable = computed(() =>
    canReopen(this.store.perimeter()?.status ?? 'draft'),
  );

  protected readonly progressStatus = computed<'exception' | 'active'>(() =>
    this.store.progress().errors > 0 ? 'exception' : 'active',
  );

  ngOnInit(): void {
    void this.store.loadValidation();

    if ((this.store.perimeter()?.status ?? 'draft') !== 'draft') {
      void this.store.loadTranslation();
    }
  }

  protected holdingName(): string {
    const id = this.store.perimeter()?.holding_tenant_id;

    return this.store.internalCompanies().find((company) => company.tenant_id === id)?.name ?? '';
  }

  protected methodKey(method: string): string {
    return enumKey('METHOD', method);
  }

  protected checkLabel(code: string): string {
    return checkKey(code);
  }

  protected severityKey(severity: string): string {
    return enumKey('SEVERITY', severity);
  }

  protected checkColor(ok: boolean, severity: string): string {
    if (ok) {
      return 'success';
    }

    return severity === 'error' ? 'error' : severity === 'warning' ? 'warning' : 'default';
  }

  protected async execute(): Promise<void> {
    if (await this.store.execute(false)) {
      await Promise.all([this.store.loadValidation(), this.store.loadTranslation()]);
      this.message.success(this.i18n.translate('CONS.UI.EXECUTED'));
    }
  }

  protected confirmFinalize(): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('CONS.UI.CONFIRM_FINALIZE'),
      nzOkText: this.i18n.translate('CONS.UI.FINALIZE'),
      nzCancelText: this.i18n.translate('CONS.UI.CANCEL'),
      nzOnOk: async () => {
        if (await this.store.finalize()) {
          this.message.success(this.i18n.translate('CONS.UI.FINALIZED'));
        }
      },
    });
  }

  protected confirmReopen(): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('CONS.UI.CONFIRM_REOPEN'),
      nzOkDanger: true,
      nzOkText: this.i18n.translate('CONS.UI.REOPEN'),
      nzCancelText: this.i18n.translate('CONS.UI.CANCEL'),
      nzOnOk: async () => {
        if (await this.store.reopen()) {
          this.message.success(this.i18n.translate('CONS.UI.REOPENED'));
        }
      },
    });
  }
}
