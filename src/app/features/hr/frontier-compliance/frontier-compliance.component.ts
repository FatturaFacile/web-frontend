import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EmployeeResource, HrApiService, PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { CrudOption } from '../shared/crud/crud.types';
import { Art165PanelComponent } from './art165-panel.component';
import { DocumentsPanelComponent } from './documents-panel.component';
import { TeleworkDashboardComponent } from './telework-dashboard.component';

/** Cross-border frontier workers IT-CH: teleworking threshold, Art. 165 TUIR statement and Swiss certificates. */
@Component({
  selector: 'app-frontier-compliance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzCardModule,
    NzInputNumberModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    Art165PanelComponent,
    DocumentsPanelComponent,
    TeleworkDashboardComponent,
  ],
  template: `
    <app-page-header [title]="'xborder.page.title' | translate" [subtitle]="'xborder.page.subtitle' | translate" />
    <nz-card>
      <div class="mb-3">
        <label for="xb-year">{{ 'xborder.field.year' | translate }}</label><br />
        <nz-input-number id="xb-year" [nzMin]="2024" [nzMax]="2100" [ngModel]="year()" (ngModelChange)="setYear($event)" />
      </div>
      <nz-tabs>
        <nz-tab [nzTitle]="'xborder.tabs.telework' | translate">
          <app-telework-dashboard [year]="year()" [canWrite]="canWrite()" />
        </nz-tab>
        <nz-tab [nzTitle]="'xborder.tabs.art165' | translate">
          <app-art165-panel [year]="year()" [employees]="employeeOptions()" [canWrite]="canWrite()" />
        </nz-tab>
        <nz-tab [nzTitle]="'xborder.tabs.documents' | translate">
          <app-frontier-documents-panel [year]="year()" [employees]="employeeOptions()" />
        </nz-tab>
      </nz-tabs>
    </nz-card>
  `,
})
export class FrontierComplianceComponent implements OnInit {
  private readonly hrApi = inject(HrApiService);
  private readonly permissions = inject(PermissionsService);

  protected readonly year = signal(new Date().getFullYear());
  protected readonly canWrite = computed(() => this.permissions.canWrite('payroll'));
  private readonly employees = signal<EmployeeResource[]>([]);
  protected readonly employeeOptions = computed<CrudOption[]>(() =>
    this.employees().map((e) => ({ value: e.id, label: `${e.employee_number} - ${e.full_name}` })),
  );

  ngOnInit(): void {
    this.hrApi.getEmployees({ per_page: 100 }).subscribe({ next: (res) => this.employees.set(res.data) });
  }

  protected setYear(value: number | null): void {
    if (value !== null && value >= 2024) {
      this.year.set(value);
    }
  }
}
