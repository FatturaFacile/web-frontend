import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NzMenuModule } from 'ng-zorro-antd/menu';
import { PageHeaderComponent, TranslatePipe } from '@shared';

interface TrNavItem {
  path: string;
  labelKey: string;
}

@Component({
  selector: 'app-treasury-operations-shell',
  styleUrl: './treasury-operations-shell.component.scss',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NzMenuModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'TR.TITLE' | translate" [subtitle]="'TR.SUBTITLE' | translate" />
    <ul nz-menu nzMode="horizontal" class="tr-menu">
      @for (item of items; track item.path) {
        <li nz-menu-item>
          <a [routerLink]="item.path" routerLinkActive="tr-active" ariaCurrentWhenActive="page">{{
            item.labelKey | translate
          }}</a>
        </li>
      }
    </ul>
    <div class="tr-content">
      <router-outlet />
    </div>
  `,
})
export class TreasuryOperationsShellComponent {
  protected readonly items: TrNavItem[] = [
    { path: 'balances', labelKey: 'TR.NAV_BALANCES' },
    { path: 'cash-registers', labelKey: 'TR.NAV_CASH_REGISTERS' },
    { path: 'payment-proposals', labelKey: 'TR.NAV_PROPOSALS' },
    { path: 'iso20022-import', labelKey: 'TR.NAV_ISO20022' },
    { path: 'reconciliation-workbench', labelKey: 'TR.NAV_WORKBENCH' },
    { path: 'iso-upload', labelKey: 'treasuryIso.nav.upload' },
    { path: 'reconciliation-exceptions', labelKey: 'treasuryIso.nav.exceptions' },
    { path: 'payment-run', labelKey: 'TR.NAV_PAYMENT_RUN' },
    { path: 'payment-flows', labelKey: 'tbk.nav.paymentFlows' },
    { path: 'f24', labelKey: 'tbk.nav.f24' },
    { path: 'f24-credits', labelKey: 'tf24.nav.credits' },
    { path: 'sdd-mandates', labelKey: 'tsdd.nav.mandates' },
    { path: 'sdd-collections', labelKey: 'tsdd.nav.collections' },
    { path: 'statement-hub', labelKey: 'tbk.nav.statementHub' },
    { path: 'smart-reconciliation', labelKey: 'tbk.nav.smartReconciliation' },
    { path: 'reconciliation-rules', labelKey: 'TR.NAV_RULES' },
    { path: 'liquidity', labelKey: 'TR.NAV_LIQUIDITY' },
    { path: 'kpis', labelKey: 'TR.NAV_KPIS' },
    { path: 'riba', labelKey: 'TR.NAV_RIBA' },
    { path: 'collections', labelKey: 'TR.NAV_COLLECTIONS' },
    { path: 'pagopa-notices', labelKey: 'TR.NAV_PAGOPA' },
    { path: 'advanced', labelKey: 'TR.NAV_ADVANCED' },
  ];
}
