import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { DossierRow } from '@domain/supplier-portal/qualification.models';
import { DateFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { blockReasonKey, overrideScopeKey } from '../shared/sp-labels';
import { DocumentReviewDrawerComponent } from './document-review-drawer.component';
import { DossierMatrixComponent } from './dossier-matrix.component';
import { OverridePanelComponent } from './override-panel.component';
import { PortalUsersPanelComponent } from './portal-users-panel.component';
import { QualificationStore } from './qualification.store';

/** The compliance dossier of one supplier: checklist matrix, document review, emergency overrides and portal users. */
@Component({
  selector: 'app-supplier-dossier-page',
  imports: [
    DateFormatPipe,
    DocumentReviewDrawerComponent,
    DossierMatrixComponent,
    NzAlertModule,
    NzButtonModule,
    NzSpinModule,
    NzStatisticModule,
    NzTabsModule,
    NzTagModule,
    OverridePanelComponent,
    PageHeaderComponent,
    PortalUsersPanelComponent,
    ProblemAlertComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [QualificationStore],
  template: `
    <app-page-header [title]="title()" [subtitle]="'SUPPLIER_QUALIFICATION.DOSSIER.SUBTITLE' | translate">
      <a header-actions nz-button routerLink="/supplier-portal/qualification/dossier">{{ 'COMMON.BACK' | translate }}</a>
    </app-page-header>

    <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_QUALIFICATION.ERROR." />

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dossier(); as dossier) {
        <section class="summary" data-testid="dossier-summary">
          <nz-statistic [nzTitle]="'SUPPLIER_QUALIFICATION.DOSSIER.COMPLETENESS' | translate" [nzValue]="dossier.summary.completenessPercent + ' %'" />
          <nz-statistic
            [nzTitle]="'SUPPLIER_QUALIFICATION.DOSSIER.REQUIRED_DOCUMENTS' | translate"
            [nzValue]="dossier.summary.approvedCount + ' / ' + dossier.summary.requiredCount"
          />
          <nz-statistic [nzTitle]="'SUPPLIER_QUALIFICATION.DOSSIER.WARNINGS' | translate" [nzValue]="dossier.summary.warningCount" />
          <div class="state">
            @if (dossier.summary.isBlocked) {
              <nz-tag nzColor="red" data-testid="blocked-tag">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.BLOCKED' | translate }}</nz-tag>
            } @else {
              <nz-tag nzColor="green">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COMPLIANT' | translate }}</nz-tag>
            }
          </div>
        </section>

        @if (dossier.summary.blockingIssues.length > 0) {
          <nz-alert
            class="gap"
            nzType="error"
            nzShowIcon
            [nzMessage]="'SUPPLIER_QUALIFICATION.DOSSIER.BLOCKING_ISSUES' | translate"
            [nzDescription]="issues"
          />
          <ng-template #issues>
            <ul class="issues" data-testid="blocking-issues">
              @for (issue of dossier.summary.blockingIssues; track issue.requirementId) {
                <li>{{ issue.code }}: {{ reasonKey(issue.reason) | translate }}</li>
              }
            </ul>
          </ng-template>
        }

        @for (override of activeOverrides(); track override.id) {
          <nz-alert
            class="gap"
            nzType="warning"
            nzShowIcon
            data-testid="override-banner"
            [nzMessage]="'SUPPLIER_QUALIFICATION.OVERRIDE.ACTIVE' | translate"
            [nzDescription]="bannerText"
          />
          <ng-template #bannerText>
            {{ scopeKey(override.scope) | translate }} - {{ 'SUPPLIER_QUALIFICATION.OVERRIDE.EXPIRES_AT' | translate }}:
            {{ override.expiresAt | appDate: 'dateTime' }}
          </ng-template>
        }

        <nz-tabset>
          <nz-tab [nzTitle]="'SUPPLIER_QUALIFICATION.DOSSIER.TAB_DOCUMENTS' | translate">
            <app-dossier-matrix [rows]="dossier.rows" (review)="openReview($event)" (history)="openReview($event)" />
          </nz-tab>
          <nz-tab [nzTitle]="'SUPPLIER_QUALIFICATION.OVERRIDE.TITLE' | translate">
            <app-override-panel [supplierId]="supplierId()" />
          </nz-tab>
          <nz-tab [nzTitle]="'SUPPLIER_QUALIFICATION.PORTAL.USERS.TITLE' | translate">
            <app-portal-users-panel [supplierId]="supplierId()" />
          </nz-tab>
        </nz-tabset>
      }
    </nz-spin>

    <app-document-review-drawer [row]="reviewRow()" [supplierId]="supplierId()" (closed)="reviewRow.set(null)" (decided)="onDecided()" />
  `,
  styles: `
    .summary {
      display: flex;
      flex-wrap: wrap;
      gap: 32px;
      align-items: center;
      margin-bottom: 16px;
    }
    .gap {
      display: block;
      margin-bottom: 12px;
    }
    .issues {
      margin: 0;
      padding-inline-start: 18px;
    }
  `,
})
export class SupplierDossierPageComponent {
  protected readonly store = inject(QualificationStore);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly reasonKey = blockReasonKey;
  protected readonly scopeKey = overrideScopeKey;

  readonly supplierId = computed(() => this.params().get('supplierId') ?? '');
  readonly reviewRow = signal<DossierRow | null>(null);
  readonly title = computed(
    () => this.store.dossier()?.supplier.companyName ?? this.i18n.translate('SUPPLIER_QUALIFICATION.DOSSIER.TITLE'),
  );
  readonly activeOverrides = computed(() => this.store.overrides().filter((override) => override.isActive));

  constructor() {
    effect(() => {
      const id = this.supplierId();
      if (id) {
        untracked(() => {
          this.store.loadDossier(id);
          this.store.loadPortalUsers(id);
        });
      }
    });
  }

  openReview(row: DossierRow): void {
    this.reviewRow.set(row);
  }

  onDecided(): void {
    this.reviewRow.set(null);
    this.message.success(this.i18n.translate('SUPPLIER_QUALIFICATION.DOSSIER.DECIDED_OK'));
    this.store.loadDossier(this.supplierId());
  }
}
