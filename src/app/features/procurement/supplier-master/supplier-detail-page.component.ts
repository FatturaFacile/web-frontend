import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzSkeletonModule } from 'ng-zorro-antd/skeleton';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { map } from 'rxjs';
import { SupplierCertificationsTabComponent } from './supplier-certifications-tab.component';
import { SupplierDetailStore } from './supplier-detail.store';
import { SupplierOnboardingTabComponent } from './supplier-onboarding-tab.component';
import { SupplierProfileTabComponent } from './supplier-profile-tab.component';
import { SupplierRatingTabComponent } from './supplier-rating-tab.component';
import { eligibilityState, masterStatusColor, tierColor } from './supplier-master.helpers';

/** One supplier: master data, certifications and compliance, ESG onboarding and the vendor rating, in tabs. */
@Component({
  selector: 'app-supplier-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [SupplierDetailStore],
  imports: [
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzIconModule,
    NzSkeletonModule,
    NzTabsModule,
    NzTagModule,
    SupplierCertificationsTabComponent,
    SupplierOnboardingTabComponent,
    SupplierProfileTabComponent,
    SupplierRatingTabComponent,
  ],
  template: `
    <app-page-header
      [title]="store.profile()?.company_name ?? ('supplier_master.detail.title' | translate)"
      [subtitle]="store.profile()?.supplier_code ?? ''"
    >
      <a nz-button routerLink="/procurement/supplier-master" data-testid="back-to-registry">
        <span nz-icon nzType="arrow-left" aria-hidden="true"></span>
        {{ 'supplier_master.detail.back' | translate }}
      </a>
    </app-page-header>

    @if (store.profile(); as profile) {
      <div class="badges" data-testid="detail-badges">
        <nz-tag [nzColor]="statusColor(profile.master_status)">{{
          'supplier_master.status.' + profile.master_status | translate
        }}</nz-tag>
        @if (profile.profile?.country_code; as country) {
          <nz-tag>{{ 'supplier_master.country.' + country | translate }}</nz-tag>
        }
        @if (profile.rating_tier; as tier) {
          <nz-tag [nzColor]="tierColor(tier)"
            >{{ 'supplier_master.tier.' + tier | translate }} · {{ profile.rating_score }}</nz-tag
          >
        }
        @if (poBlocked()) {
          <nz-tag nzColor="error">{{ 'supplier_master.badge.poBlocked' | translate }}</nz-tag>
        }
      </div>
    }

    @if (store.error() && !store.profile()) {
      <nz-alert
        nzType="error"
        nzShowIcon
        [nzMessage]="'supplier_master.detail.loadError' | translate"
        [nzDescription]="store.error()"
      />
    }

    @if (store.busy()['profile'] && !store.profile()) {
      <nz-skeleton [nzActive]="true" />
    } @else if (store.profile()) {
      <nz-tabs [nzAnimated]="false" data-testid="detail-tabs">
        <nz-tab [nzTitle]="'supplier_master.tab.master' | translate">
          <ng-template nzTabContent>
            <app-supplier-profile-tab />
          </ng-template>
        </nz-tab>
        <nz-tab [nzTitle]="'supplier_master.tab.certifications' | translate">
          <ng-template nzTabContent>
            <app-supplier-certifications-tab />
          </ng-template>
        </nz-tab>
        <nz-tab [nzTitle]="'supplier_master.tab.onboarding' | translate">
          <ng-template nzTabContent>
            <app-supplier-onboarding-tab />
          </ng-template>
        </nz-tab>
        <nz-tab [nzTitle]="'supplier_master.tab.rating' | translate">
          <ng-template nzTabContent>
            <app-supplier-rating-tab />
          </ng-template>
        </nz-tab>
      </nz-tabs>
    }
  `,
  styles: `
    .badges {
      display: flex;
      gap: 4px;
      flex-wrap: wrap;
      margin-bottom: 12px;
    }
  `,
})
export class SupplierDetailPageComponent implements OnInit {
  protected readonly store = inject(SupplierDetailStore);
  private readonly supplierId = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('id') ?? '')),
    { initialValue: '' },
  );

  protected readonly statusColor = masterStatusColor;
  protected readonly tierColor = tierColor;

  /** Whether purchase orders are blocked at the issue stage right now. */
  protected readonly poBlocked = computed(() => {
    const eligibility = this.store.eligibility();
    return eligibility !== null && eligibilityState(eligibility.issue) === 'blocked';
  });

  ngOnInit(): void {
    this.store.select(this.supplierId());
    this.store.loadProfile();
    this.store.loadEligibility();
  }
}
