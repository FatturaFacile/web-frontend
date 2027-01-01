import { ChangeDetectionStrategy, Component } from '@angular/core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { MgmtActivityComponent } from './mgmt-activity.component';
import { MgmtMagicLinksComponent } from './mgmt-magic-links.component';
import { MgmtPortalUsersComponent } from './mgmt-portal-users.component';
import { MgmtProfileChangesComponent } from './mgmt-profile-changes.component';

/** Buyer-side management of the supplier self-service portal: magic links, company data changes and the supplier activity log. */
@Component({
  selector: 'app-supplier-portal-management',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MgmtActivityComponent, MgmtMagicLinksComponent, MgmtPortalUsersComponent, MgmtProfileChangesComponent, NzTabsModule, PageHeaderComponent, TranslatePipe],
  template: `
    <app-page-header [title]="'SUPPLIER_PORTAL_MGMT.TITLE' | translate" [subtitle]="'SUPPLIER_PORTAL_MGMT.SUBTITLE' | translate" />
    <nz-tabs>
      <nz-tab [nzTitle]="'SUPPLIER_PORTAL_MGMT.TAB_LINKS' | translate"><ng-template nz-tab><app-mgmt-magic-links /></ng-template></nz-tab>
      <nz-tab [nzTitle]="'SUPPLIER_PORTAL_MGMT.TAB_USERS' | translate"><ng-template nz-tab><app-mgmt-portal-users /></ng-template></nz-tab>
      <nz-tab [nzTitle]="'SUPPLIER_PORTAL_MGMT.TAB_PROFILE_CHANGES' | translate"><ng-template nz-tab><app-mgmt-profile-changes /></ng-template></nz-tab>
      <nz-tab [nzTitle]="'SUPPLIER_PORTAL_MGMT.TAB_ACTIVITY' | translate"><ng-template nz-tab><app-mgmt-activity /></ng-template></nz-tab>
    </nz-tabs>
  `,
})
export class SupplierPortalManagementComponent {}
