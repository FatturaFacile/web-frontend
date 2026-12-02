import { Component } from '@angular/core';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { AttendanceCompanySettingsComponent } from './attendance-company-settings.component';
import { AttendanceProfilesComponent } from './attendance-profiles.component';
import { AttendanceSitesComponent } from './attendance-sites.component';

/** `/attendance/settings`: company regime & geofencing defaults, geofence sites, and employee attendance profiles. */
@Component({
  selector: 'app-attendance-settings',
  imports: [
    PageHeaderComponent,
    TranslatePipe,
    AttendanceCompanySettingsComponent,
    AttendanceProfilesComponent,
    AttendanceSitesComponent,
    NzCardModule,
    NzTabsModule,
  ],
  template: `
    <app-page-header
      [title]="'TIMBRATURE.SETTINGS.TITLE' | translate"
      [subtitle]="'ATTENDANCE.SETTINGS_SUBTITLE' | translate"
    ></app-page-header>
    <nz-card>
      <nz-tabs>
        <nz-tab [nzTitle]="'TIMBRATURE.SETTINGS.TITLE' | translate">
          <app-attendance-company-settings></app-attendance-company-settings>
        </nz-tab>
        <nz-tab [nzTitle]="'ATTENDANCE.TAB_SITES' | translate">
          <app-attendance-sites></app-attendance-sites>
        </nz-tab>
        <nz-tab [nzTitle]="'ATTENDANCE.TAB_PROFILES' | translate">
          <app-attendance-profiles></app-attendance-profiles>
        </nz-tab>
      </nz-tabs>
    </nz-card>
  `,
})
export class AttendanceSettingsComponent {}
