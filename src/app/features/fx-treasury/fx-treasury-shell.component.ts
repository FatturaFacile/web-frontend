import { Component, inject, OnInit } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { FxTreasuryStore } from './fx-treasury.store';

/** Frame of the treasury workspace (Mod 166): header, section links and the shared error banner. */
@Component({
  selector: 'app-fx-treasury-shell',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    NzAlertModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styleUrl: './fx-treasury.scss',
  template: `
    <app-page-header [title]="'FXH.TITLE' | translate" [subtitle]="'FXH.SUBTITLE' | translate" />

    <nav class="fx-nav" data-testid="fx-nav">
      @for (link of links; track link.path) {
        <a [routerLink]="link.path" routerLinkActive="active">{{ link.key | translate }}</a>
      }
    </nav>

    @if (store.error(); as error) {
      <nz-alert
        class="fx-section"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
        data-testid="fx-error"
      />
    }

    <router-outlet />
  `,
})
export class FxTreasuryShellComponent implements OnInit {
  protected readonly store = inject(FxTreasuryStore);

  protected readonly links = [
    { path: 'risk', key: 'FXH.NAV.RISK' },
    { path: 'contracts', key: 'FXH.NAV.CONTRACTS' },
    { path: 'securities', key: 'FXH.NAV.SECURITIES' },
    { path: 'cash-pools', key: 'FXH.NAV.CASH_POOLS' },
    { path: 'compliance', key: 'FXH.NAV.COMPLIANCE' },
  ];

  ngOnInit(): void {
    void this.store.loadOptions();
  }
}
