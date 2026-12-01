import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzTableModule } from 'ng-zorro-antd/table';
import { EmployeeDocumentDelivery, EmployeeDossier } from '../../hcm.models';
import { HcmDossierService } from '../../hcm.service';

@Component({
  selector: 'app-hcm-my-dossier',
  standalone: true,
  imports: [NzCardModule, NzDescriptionsModule, NzTableModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="ess-heading">
      <h1 id="ess-heading">HCM.ESS.TITLE</h1>
      @if (dossier(); as me) {
        <nz-card class="mb-4">
          <nz-descriptions nzBordered [nzColumn]="2">
            <nz-descriptions-item nzTitle="HCM.FIELD.EMPLOYEE_CODE">{{ me.employee_code }}</nz-descriptions-item>
            <nz-descriptions-item nzTitle="HCM.FIELD.IBAN">{{ me.iban ?? '-' }}</nz-descriptions-item>
          </nz-descriptions>
        </nz-card>
      }
      <nz-table #myDocsTable [nzData]="documents()">
        <thead>
          <tr>
            <th>Type</th>
            <th>Period</th>
            <th>Published</th>
          </tr>
        </thead>
        <tbody>
          @for (doc of myDocsTable.data; track doc.id) {
            <tr>
              <td>{{ doc.document_type }}</td>
              <td>{{ doc.period_year }}-{{ doc.period_month ?? 'ALL' }}</td>
              <td>{{ doc.published_at ?? '-' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </section>
  `,
})
export class MyDossierComponent implements OnInit {
  private readonly service = inject(HcmDossierService);
  readonly dossier = signal<EmployeeDossier | null>(null);
  readonly documents = signal<EmployeeDocumentDelivery[]>([]);

  ngOnInit(): void {
    this.service.getMyDossier().subscribe((res) => this.dossier.set(res.data));
    this.service.getMyDocuments().subscribe((res) => this.documents.set(res.data));
  }
}
