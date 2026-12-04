import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EmployeeDossier } from '../../hcm.models';
import { HcmDossierService } from '../../hcm.service';

@Component({
  selector: 'app-hcm-employee-directory',
  standalone: true,
  imports: [FormsModule, RouterLink, NzButtonModule, NzInputModule, NzTableModule, NzTagModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="hcm-directory-heading">
      <h1 id="hcm-directory-heading">HCM.DIRECTORY.TITLE</h1>
      <div class="mb-4">
        <input nz-input [(ngModel)]="searchTerm" (ngModelChange)="load()" placeholder="Search..." aria-label="Search employees" />
      </div>
      <nz-table #empTable [nzData]="employees()" [nzLoading]="loading()">
        <thead>
          <tr>
            <th>HCM.FIELD.EMPLOYEE_CODE</th>
            <th>Name</th>
            <th>Status</th>
            <th>HCM.FIELD.BORDER_ZONE</th>
            <th>HCM.FIELD.TELEWORK_YTD</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (emp of empTable.data; track emp.id) {
            <tr>
              <td>{{ emp.employee_code }}</td>
              <td>{{ emp.first_name }} {{ emp.last_name }}</td>
              <td><nz-tag>{{ emp.status }}</nz-tag></td>
              <td>
                @if (emp.is_within_20km_border_zone) {
                  <nz-tag nzColor="blue">20 km</nz-tag>
                }
              </td>
              <td>
                @if (emp.permit_profile; as permit) {
                  <nz-tag [nzColor]="permit.telework_alert_level === 'critical' ? 'red' : permit.telework_alert_level === 'warning' ? 'orange' : 'green'">
                    {{ permit.telework_percentage_ytd }}%
                  </nz-tag>
                }
              </td>
              <td>
                <a nz-button nzType="link" [routerLink]="['/hcm/employees', emp.id]">Open 360°</a>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </section>
  `,
})
export class EmployeeDirectoryComponent implements OnInit {
  private readonly service = inject(HcmDossierService);
  readonly employees = signal<EmployeeDossier[]>([]);
  readonly loading = signal(false);
  searchTerm = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.service.listEmployees({ search: this.searchTerm }).subscribe({
      next: (res) => {
        this.employees.set(res.data);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
