import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SupplierPortalAreaApiService } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSpinModule } from 'ng-zorro-antd/spin';

interface AreaNavItem {
  path: string;
  label: string;
}

/**
 * Shell of the supplier portal: no application chrome, the session token is the credential. A magic link (`?magic=`) is
 * exchanged for a session and opens the record it was sent for; a personal link (`?token=`) is kept as the session. The
 * token is removed from the address bar either way.
 */
@Component({
  selector: 'app-supplier-area-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzButtonModule, NzSpinModule, RouterLink, RouterLinkActive, RouterOutlet, TranslatePipe],
  template: `
    <div class="area">
      <header class="area-header">
        <h1>{{ 'SUPPLIER_AREA.TITLE' | translate }}</h1>
        @if (state() === 'ready') {
          <button nz-button nzType="default" (click)="logout()">{{ 'SUPPLIER_AREA.LOGOUT' | translate }}</button>
        }
      </header>
      @switch (state()) {
        @case ('loading') {
          <nz-spin />
        }
        @case ('missing') {
          <nz-alert nzType="warning" nzShowIcon [nzMessage]="'SUPPLIER_AREA.MISSING_LINK' | translate" />
        }
        @case ('invalid') {
          <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.INVALID_LINK' | translate" />
        }
        @default {
          <nav class="area-nav" [attr.aria-label]="'SUPPLIER_AREA.NAVIGATION' | translate">
            @for (item of nav; track item.path) {
              <a [routerLink]="['/supplier-portal-area', item.path]" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: item.path === '' }">{{ item.label | translate }}</a>
            }
          </nav>
          <main class="area-content"><router-outlet /></main>
        }
      }
    </div>
  `,
  styles: `
    .area {
      max-width: 1200px;
      margin: 0 auto;
      padding: 16px;
    }
    .area-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .area-nav {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 16px;
      margin: 12px 0 16px;
      padding-bottom: 8px;
      border-bottom: 1px solid rgba(128, 128, 128, 0.3);
    }
    .area-nav a.active {
      font-weight: 600;
      text-decoration: underline;
    }
  `,
})
export class SupplierAreaShellComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly state = signal<'loading' | 'missing' | 'invalid' | 'ready'>('loading');
  readonly nav: AreaNavItem[] = [
    { path: '', label: 'SUPPLIER_AREA.NAV_DASHBOARD' },
    { path: 'rfqs', label: 'SUPPLIER_AREA.NAV_RFQS' },
    { path: 'orders', label: 'SUPPLIER_AREA.NAV_ORDERS' },
    { path: 'asns', label: 'SUPPLIER_AREA.NAV_ASNS' },
    { path: 'compliance', label: 'SUPPLIER_AREA.NAV_COMPLIANCE' },
    { path: 'invoices', label: 'SUPPLIER_AREA.NAV_INVOICES' },
    { path: 'profile', label: 'SUPPLIER_AREA.NAV_PROFILE' },
    { path: 'activity', label: 'SUPPLIER_AREA.NAV_ACTIVITY' },
  ];

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const magic = params.get('magic');
    const legacy = params.get('token');

    if (magic) {
      this.api.exchangeMagicLink(magic).subscribe({
        next: (res) => {
          this.state.set('ready');
          const { purpose, subject_id: subject } = res.data;
          const target = purpose === 'rfq' && subject ? ['rfqs', subject] : purpose === 'purchase_order' && subject ? ['orders', subject] : [''];
          void this.router.navigate(['/supplier-portal-area', ...target], { replaceUrl: true });
        },
        error: () => this.state.set('invalid'),
      });
      return;
    }

    if (legacy) {
      this.api.setToken(legacy);
      void this.router.navigate([], { queryParams: { token: null }, queryParamsHandling: 'merge', replaceUrl: true });
    }

    if (!this.api.token()) {
      this.state.set('missing');
      return;
    }

    this.api.getMe().subscribe({ next: () => this.state.set('ready'), error: () => this.state.set('invalid') });
  }

  logout(): void {
    const done = (): void => {
      this.api.setToken(null);
      this.state.set('missing');
    };
    this.api.logout().subscribe({ next: done, error: done });
  }
}
