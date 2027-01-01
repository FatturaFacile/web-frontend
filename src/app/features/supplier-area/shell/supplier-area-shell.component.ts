import { Component, computed, effect, inject, OnInit } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { SUPPLIER_AREA_LOGIN_PATH, SUPPLIER_AREA_PATH } from '../core/supplier-area.config';
import { SupplierSessionService } from '../core/supplier-session.service';
import { SupplierTranslatePipe } from '../core/supplier-translator.service';
import { SupplierAuthRepository } from '../data-access/repositories/supplier-auth.repository';
import { SupplierLanguageSelectorComponent } from '../ui/supplier-ui.components';

interface NavItem {
  path: string;
  labelKey: string;
  /** Only for users who manage the organisation (owners and administrators). */
  adminOnly?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { path: 'onboarding', labelKey: 'SUPPLIER_SELF.NAV.ONBOARDING' },
  { path: 'home', labelKey: 'SUPPLIER_SELF.NAV.HOME' },
  { path: 'dossier', labelKey: 'SUPPLIER_AREA.NAV.DOSSIER' },
  { path: 'rfqs', labelKey: 'SUPPLIER_SELF.NAV.RFQS' },
  { path: 'orders', labelKey: 'SUPPLIER_ORDERS.NAV.ORDERS' },
  { path: 'proposals', labelKey: 'SUPPLIER_ORDERS.NAV.PROPOSALS' },
  { path: 'asns', labelKey: 'SUPPLIER_ORDERS.NAV.ASNS' },
  { path: 'compliance', labelKey: 'SUPPLIER_SELF.NAV.COMPLIANCE' },
  { path: 'invoices', labelKey: 'SUPPLIER_SELF.NAV.INVOICES' },
  { path: 'profile', labelKey: 'SUPPLIER_SELF.NAV.PROFILE' },
  { path: 'bank', labelKey: 'SUPPLIER_SELF.NAV.BANK' },
  { path: 'activity', labelKey: 'SUPPLIER_SELF.NAV.ACTIVITY' },
  { path: 'rating', labelKey: 'SUPPLIER_AREA.NAV.RATING' },
  { path: 'self-billing/agreements', labelKey: 'SUPPLIER_AREA.NAV.AGREEMENTS' },
  { path: 'self-billing/documents', labelKey: 'SUPPLIER_AREA.NAV.DOCUMENTS' },
  { path: 'team', labelKey: 'SUPPLIER_AREA.NAV.TEAM', adminOnly: true },
  { path: 'security', labelKey: 'SUPPLIER_AREA.NAV.SECURITY' },
];

/**
 * Frame of the external supplier area: its own header, navigation and language choice. It has nothing of the back-office
 * shell, and a session that ends (logout, timeout, refused token) sends the supplier back to the supplier login.
 */
@Component({
  selector: 'app-supplier-area-shell',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    NzButtonModule,
    SupplierTranslatePipe,
    SupplierLanguageSelectorComponent,
  ],
  template: `
    <header class="area-header">
      <span class="area-brand">
        <strong>{{ 'SUPPLIER_AREA.TITLE' | st }}</strong>
        @if (session.supplier(); as supplier) {
          <span class="company">{{ supplier.companyName }}</span>
        }
      </span>
      <nav class="area-nav" [attr.aria-label]="'SUPPLIER_AREA.TITLE' | st">
        @for (item of items(); track item.path) {
          <a [routerLink]="base + '/' + item.path" routerLinkActive="active">{{ item.labelKey | st }}</a>
        }
      </nav>
      <span class="area-user">
        @if (session.user(); as user) {
          <span class="user-name">{{ user.name }}</span>
        }
        <app-supplier-language-selector />
        <button nz-button nzType="default" nzSize="small" type="button" (click)="logout()">
          {{ 'SUPPLIER_QUALIFICATION.PORTAL.LOGIN.LOGOUT' | st }}
        </button>
      </span>
    </header>
    <main class="area-main"><router-outlet /></main>
  `,
  styles: `
    :host {
      display: block;
      min-height: 100vh;
      background: #f5f6f8;
    }
    .area-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      background: #001529;
      color: #fff;
    }
    .area-brand {
      display: grid;
      margin-right: auto;
    }
    .company {
      font-size: 12px;
      opacity: 0.8;
    }
    .area-nav {
      display: flex;
      gap: 16px;
      order: 3;
      width: 100%;
      overflow-x: auto;
    }
    .area-nav a {
      color: #fff;
      opacity: 0.8;
      padding: 4px 0;
      text-decoration: none;
      border-bottom: 2px solid transparent;
      white-space: nowrap;
    }
    .area-nav a.active {
      opacity: 1;
      border-bottom-color: #1677ff;
    }
    .area-user {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .area-main {
      max-width: 1200px;
      margin: 0 auto;
      padding: 16px;
    }
    @media (min-width: 992px) {
      .area-nav {
        order: 0;
        width: auto;
      }
      .area-header {
        padding: 12px 32px;
      }
    }
  `,
})
export class SupplierAreaShellComponent implements OnInit {
  protected readonly session = inject(SupplierSessionService);
  private readonly repository = inject(SupplierAuthRepository);
  private readonly router = inject(Router);

  protected readonly base = SUPPLIER_AREA_PATH;
  protected readonly items = computed(() =>
    NAV_ITEMS.filter((item) => !item.adminOnly || this.session.canManageUsers()),
  );

  /** A session that ends by itself (timeout, refused token, logout in another tab of this one) leaves the area. */
  private readonly leaveWhenSignedOut = effect(() => {
    if (!this.session.isAuthenticated()) {
      void this.router.navigate([SUPPLIER_AREA_LOGIN_PATH]);
    }
  });

  ngOnInit(): void {
    // Who is signed in and for which company (also tells the API the session is still good: a 401 ends it).
    this.repository.session().subscribe({
      next: (info) => {
        this.session.setSupplier(info.supplier);
        if (info.user) {
          this.session.setUser(info.user);
        }
      },
      error: () => undefined,
    });
  }

  protected logout(): void {
    const leave = (): void => {
      this.session.clear();
      void this.router.navigate([SUPPLIER_AREA_LOGIN_PATH]);
    };
    this.repository.logout().subscribe({ next: leave, error: leave });
  }
}
