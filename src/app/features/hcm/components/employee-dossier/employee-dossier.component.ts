import { ChangeDetectionStrategy, Component, OnInit, inject, input, signal } from '@angular/core';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { EmployeeDocumentDelivery, EmployeeDossier } from '../../hcm.models';
import { HcmDossierService } from '../../hcm.service';

@Component({
  selector: 'app-hcm-employee-dossier',
  standalone: true,
  imports: [NzDescriptionsModule, NzProgressModule, NzTableModule, NzTabsModule, NzTagModule, NzTimelineModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (dossier(); as emp) {
      <section aria-labelledby="dossier-title">
        <h1 id="dossier-title">{{ emp.first_name }} {{ emp.last_name }} ({{ emp.employee_code }})</h1>
        <nz-tabs>
          <nz-tab nzTitle="HCM.TAB.IDENTITY">
            <nz-descriptions nzBordered [nzColumn]="2">
              <nz-descriptions-item nzTitle="HCM.FIELD.AHV">{{ emp.swiss_ahv_number ?? '-' }}</nz-descriptions-item>
              <nz-descriptions-item nzTitle="HCM.FIELD.CODICE_FISCALE">{{ emp.italian_codice_fiscale ?? '-' }}</nz-descriptions-item>
              <nz-descriptions-item nzTitle="HCM.FIELD.IBAN">{{ emp.iban ?? '-' }}</nz-descriptions-item>
              <nz-descriptions-item nzTitle="HCM.FIELD.BORDER_ZONE">
                <nz-tag [nzColor]="emp.is_within_20km_border_zone ? 'blue' : 'default'">
                  {{ emp.is_within_20km_border_zone ? 'Yes' : 'No' }}
                </nz-tag>
              </nz-descriptions-item>
            </nz-descriptions>
          </nz-tab>
          <nz-tab nzTitle="HCM.TAB.CONTRACT">
            @if (emp.active_contract; as contract) {
              <nz-descriptions nzBordered [nzColumn]="2">
                <nz-descriptions-item nzTitle="Type">{{ contract.contract_type }}</nz-descriptions-item>
                <nz-descriptions-item nzTitle="FTE">{{ contract.fte_percentage }}%</nz-descriptions-item>
                <nz-descriptions-item nzTitle="Annual Salary">{{ contract.base_annual_salary }} {{ contract.currency }}</nz-descriptions-item>
              </nz-descriptions>
            }
          </nz-tab>
          <nz-tab nzTitle="HCM.TAB.PERMITS">
            @if (emp.permit_profile; as permit) {
              <nz-descriptions nzBordered [nzColumn]="2">
                <nz-descriptions-item nzTitle="Permit">{{ permit.permit_type }}</nz-descriptions-item>
                <nz-descriptions-item nzTitle="HCM.FIELD.REGIME">{{ permit.cross_border_regime }}</nz-descriptions-item>
                <nz-descriptions-item nzTitle="HCM.FIELD.TELEWORK_YTD">
                  <nz-progress [nzPercent]="permit.telework_percentage_ytd" [nzStatus]="permit.telework_alert_level === 'critical' ? 'exception' : 'active'"></nz-progress>
                </nz-descriptions-item>
              </nz-descriptions>
            }
          </nz-tab>
          <nz-tab nzTitle="HCM.TAB.VAULT">
            <nz-table #docTable [nzData]="documents()">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Period</th>
                  <th>Published</th>
                  <th>Viewed</th>
                  <th>Downloaded</th>
                </tr>
              </thead>
              <tbody>
                @for (doc of docTable.data; track doc.id) {
                  <tr>
                    <td>{{ doc.document_type }}</td>
                    <td>{{ doc.period_year }}-{{ doc.period_month ?? 'ALL' }}</td>
                    <td>{{ doc.published_at ?? '-' }}</td>
                    <td>{{ doc.viewed_at ?? '-' }}</td>
                    <td>{{ doc.downloaded_at ?? '-' }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>
        </nz-tabs>
      </section>
    }
  `,
})
export class EmployeeDossierComponent implements OnInit {
  private readonly service = inject(HcmDossierService);
  readonly id = input.required<string>();
  readonly dossier = signal<EmployeeDossier | null>(null);
  readonly documents = signal<EmployeeDocumentDelivery[]>([]);

  ngOnInit(): void {
    const empId = this.id();
    this.service.getEmployee(empId).subscribe((res) => this.dossier.set(res.data));
    this.service.getEmployeeDocuments(empId).subscribe((res) => this.documents.set(res.data));
  }
}
