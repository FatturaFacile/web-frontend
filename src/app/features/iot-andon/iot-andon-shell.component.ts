import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { IotStore } from './iot-andon.store';

/** Frame of the industrial IoT screens (Mod 163): header, tab navigation and the shared dictionary / lookups. */
@Component({
  selector: 'app-iot-andon-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeaderComponent, RouterLink, RouterLinkActive, RouterOutlet, TranslatePipe],
  template: `
    <app-page-header [title]="'PAGE_TITLE.IOT_ANDON' | translate"></app-page-header>

    <nav class="tabs" [attr.aria-label]="'NAV.IOT_ANDON' | translate">
      <a
        routerLink="."
        routerLinkActive="active"
        [routerLinkActiveOptions]="{ exact: true }"
        data-test="tab-board"
        >{{ 'NAV.IOT_ANDON_BOARD' | translate }}</a
      >
      <a routerLink="downtime" routerLinkActive="active" data-test="tab-downtime">{{
        'NAV.IOT_ANDON_DOWNTIME' | translate
      }}</a>
      <a routerLink="energy" routerLinkActive="active" data-test="tab-energy">{{
        'NAV.IOT_ANDON_ENERGY' | translate
      }}</a>
      <a routerLink="gateways" routerLinkActive="active" data-test="tab-gateways">{{
        'NAV.IOT_ANDON_GATEWAYS' | translate
      }}</a>
    </nav>

    <router-outlet></router-outlet>
  `,
  styles: `
    .tabs {
      display: flex;
      gap: 4px;
      margin-bottom: 16px;
      border-bottom: 1px solid #d9d9d9;
    }
    .tabs a {
      padding: 8px 16px;
      color: inherit;
      border-bottom: 2px solid transparent;
    }
    .tabs a.active {
      color: #1677ff;
      border-bottom-color: #1677ff;
      font-weight: 600;
    }
  `,
})
export class IotAndonShellComponent implements OnInit {
  protected readonly store = inject(IotStore);

  ngOnInit(): void {
    void this.store.loadReferences();
  }
}
