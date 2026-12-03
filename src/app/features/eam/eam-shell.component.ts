import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { TranslatePipe } from '@shared';
import { EamBreakdownModalComponent } from './eam-breakdown-modal.component';
import { EamCatalogService, EamEventsService } from './eam-catalog.service';
import { EamTPipe, EamTranslationService } from './eam-translation.service';

export interface EamNavItem {
  path: string;
  /** Key of the platform dictionary (the menu keys are served like every other module). */
  navKey: string;
}

export const EAM_NAV: readonly EamNavItem[] = [
  { path: 'dashboard', navKey: 'NAV.EAM_DASHBOARD' },
  { path: 'assets', navKey: 'NAV.EAM_ASSETS' },
  { path: 'plans', navKey: 'NAV.EAM_PLANS' },
  { path: 'work-orders', navKey: 'NAV.EAM_WORK_ORDERS' },
  { path: 'calendar', navKey: 'NAV.EAM_CALENDAR' },
  { path: 'spares', navKey: 'NAV.EAM_SPARES' },
  { path: 'safety-register', navKey: 'NAV.EAM_SAFETY_REGISTER' },
];

/** Frame of the EAM area: the section tabs and the always visible "Segnala Guasto Bordo Linea" quick action; it loads the dictionary and the catalogs once. */
@Component({
  selector: 'app-eam-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EamBreakdownModalComponent,
    EamTPipe,
    NzButtonModule,
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslatePipe,
  ],
  styleUrl: './eam.scss',
  template: `
    <div class="eam-bar" data-test="eam-bar">
      <nav class="eam-nav" [attr.aria-label]="'NAV.EAM' | translate">
        @for (item of nav; track item.path) {
          <a
            class="eam-nav-link"
            routerLinkActive="active"
            [routerLink]="['/eam', item.path]"
            [attr.data-test]="'eam-nav-' + item.path"
          >
            {{ item.navKey | translate }}
          </a>
        }
      </nav>
      <button
        nz-button
        nzType="primary"
        nzDanger
        nzSize="large"
        type="button"
        class="breakdown-cta"
        data-test="report-breakdown"
        (click)="breakdownOpen.set(true)"
      >
        {{ 'EAM.UI.report_breakdown' | eamT }}
      </button>
    </div>

    <router-outlet />

    <app-eam-breakdown-modal [(visible)]="breakdownOpen" (reported)="events.notify()" />
  `,
})
export class EamShellComponent implements OnInit {
  private readonly texts = inject(EamTranslationService);
  private readonly catalog = inject(EamCatalogService);
  protected readonly events = inject(EamEventsService);

  protected readonly nav = EAM_NAV;
  protected readonly breakdownOpen = signal(false);

  ngOnInit(): void {
    void this.texts.load();
    void this.catalog.load();
  }
}
