import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { MgmtActivityComponent } from './mgmt-activity.component';
import { MgmtAmendmentsComponent } from './mgmt-amendments.component';
import { MgmtAsnsComponent } from './mgmt-asns.component';
import { MgmtMagicLinksComponent } from './mgmt-magic-links.component';
import { MgmtProfileChangesComponent } from './mgmt-profile-changes.component';

/** Buyer-side management of the supplier self-service portal: magic links, counter-proposals, inbound shipments, company data changes, activity. */
@Component({
  selector: 'app-supplier-portal-management',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MgmtActivityComponent, MgmtAmendmentsComponent, MgmtAsnsComponent, MgmtMagicLinksComponent, MgmtProfileChangesComponent, NzTabsModule, PageHeaderComponent, TranslatePipe],
  template: `
    <app-page-header [title]="'SUPPLIER_PORTAL_MGMT.TITLE' | translate" [subtitle]="'SUPPLIER_PORTAL_MGMT.SUBTITLE' | translate" />
    <nz-tabs>
      <nz-tab [nzTitle]="'SUPPLIER_PORTAL_MGMT.TAB_LINKS' | translate"><ng-template nz-tab><app-mgmt-magic-links /></ng-template></nz-tab>
      <nz-tab [nzTitle]="'SUPPLIER_PORTAL_MGMT.TAB_AMENDMENTS' | translate"><ng-template nz-tab><app-mgmt-amendments /></ng-template></nz-tab>
      <nz-tab [nzTitle]="'SUPPLIER_PORTAL_MGMT.TAB_ASNS' | translate"><ng-template nz-tab><app-mgmt-asns /></ng-template></nz-tab>
      <nz-tab [nzTitle]="'SUPPLIER_PORTAL_MGMT.TAB_PROFILE_CHANGES' | translate"><ng-template nz-tab><app-mgmt-profile-changes /></ng-template></nz-tab>
      <nz-tab [nzTitle]="'SUPPLIER_PORTAL_MGMT.TAB_ACTIVITY' | translate"><ng-template nz-tab><app-mgmt-activity /></ng-template></nz-tab>
    </nz-tabs>
  `,
})
export class SupplierPortalManagementComponent {}
