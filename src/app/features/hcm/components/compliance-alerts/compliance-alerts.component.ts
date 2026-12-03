import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { ComplianceAlertsResponse } from '../../hcm.models';
import { HcmDossierService } from '../../hcm.service';

@Component({
  selector: 'app-hcm-compliance-alerts',
  standalone: true,
  imports: [NzAlertModule, NzCardModule, NzGridModule, NzStatisticModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="hcm-alerts-heading">
      <h2 id="hcm-alerts-heading">HCM.ALERTS.TITLE</h2>
      @if (alerts(); as data) {
        <div nz-row [nzGutter]="16">
          <div nz-col [nzSpan]="6">
            <nz-card><nz-statistic [nzValue]="data.expiring_permits.length" nzTitle="Expiring Permits"></nz-statistic></nz-card>
          </div>
          <div nz-col [nzSpan]="6">
            <nz-card><nz-statistic [nzValue]="data.expiring_contracts.length" nzTitle="Expiring Contracts"></nz-statistic></nz-card>
          </div>
          <div nz-col [nzSpan]="6">
            <nz-card><nz-statistic [nzValue]="data.telework_alerts.length" nzTitle="Telework >=20%"></nz-statistic></nz-card>
          </div>
          <div nz-col [nzSpan]="6">
            <nz-card><nz-statistic [nzValue]="data.pending_change_requests" nzTitle="Pending ESS Requests"></nz-statistic></nz-card>
          </div>
        </div>
      }
    </section>
  `,
})
export class ComplianceAlertsComponent implements OnInit {
  private readonly service = inject(HcmDossierService);
  readonly alerts = signal<ComplianceAlertsResponse | null>(null);

  ngOnInit(): void {
    this.service.getComplianceAlerts().subscribe((res) => this.alerts.set(res.data));
  }
}
