import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PrivateSchoolsService } from '../../services/private-schools.service';

@Component({
  selector: 'app-academic-setup',
  standalone: true,
  imports: [
    FormsModule,
    NzCardModule,
    NzTableModule,
    NzTagModule,
    NzButtonModule,
    NzModalModule,
    NzInputModule,
    NzSelectModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nz-card nzTitle="Academic Setup & Student Enrollments">
      <div style="margin-bottom: 16px; display: flex; gap: 16px; flex-wrap: wrap;">
        <div>
          <strong>Active Academic Years:</strong> {{ schoolService.academicYears().length }}
        </div>
        <div>
          <strong>Classes:</strong> {{ schoolService.classes().length }}
        </div>
        <div>
          <strong>Enrollments:</strong> {{ schoolService.enrollments().length }}
        </div>
      </div>

      <nz-card nzType="inner" nzTitle="Live Tuition Calculator" style="margin-bottom: 16px;">
        <div style="display: flex; gap: 12px; flex-wrap: wrap; align-items: center;">
          <label>Annual Tuition (€): <input nz-input type="number" [(ngModel)]="calcTuition" style="width: 120px;" /></label>
          <label>Sibling Discount (€): <input nz-input type="number" [(ngModel)]="calcSibling" style="width: 120px;" /></label>
          <label>Scholarship (€): <input nz-input type="number" [(ngModel)]="calcScholarship" style="width: 120px;" /></label>
          <label>Optional Services (€): <input nz-input type="number" [(ngModel)]="calcOptional" style="width: 120px;" /></label>
          <strong>Net Annual Total: €{{ netTuitionTotal() }}</strong>
        </div>
      </nz-card>

      <nz-table #enrollTable [nzData]="schoolService.enrollments()" nzSize="small">
        <thead>
          <tr>
            <th>Contract #</th>
            <th>Student</th>
            <th>Level</th>
            <th>Regime</th>
            <th>Net Total</th>
            <th>Arrears Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (item of enrollTable.data; track item.id) {
            <tr>
              <td>{{ item.contract_number }}</td>
              <td>{{ item.student?.first_name }} {{ item.student?.last_name }}</td>
              <td>{{ item.school_level }}</td>
              <td><nz-tag>{{ item.fiscal_regime }}</nz-tag></td>
              <td>{{ (item.net_annual_total_cents / 100).toFixed(2) }}</td>
              <td>
                @if (item.arrears_locked) {
                  <nz-tag nzColor="red">Re-Enrollment Locked</nz-tag>
                } @else {
                  <nz-tag nzColor="green">Clear</nz-tag>
                }
              </td>
              <td>
                @if (item.arrears_locked) {
                  <button nz-button nzSize="small" nzType="primary" (click)="openOverrideModal(item.id)">
                    Principal Override
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <nz-modal
        [(nzVisible)]="overrideModalVisible"
        nzTitle="Principal Arrears Override"
        (nzOnCancel)="overrideModalVisible.set(false)"
        (nzOnOk)="submitOverride()"
      >
        <ng-container *nzModalContent>
          <input nz-input placeholder="Auditable override reason" [(ngModel)]="overrideReason" />
        </ng-container>
      </nz-modal>
    </nz-card>
  `,
})
export class AcademicSetupComponent implements OnInit {
  readonly schoolService = inject(PrivateSchoolsService);

  readonly calcTuition = signal(12000);
  readonly calcSibling = signal(1200);
  readonly calcScholarship = signal(0);
  readonly calcOptional = signal(800);
  readonly netTuitionTotal = computed(() =>
    Math.max(0, this.calcTuition() + this.calcOptional() - this.calcSibling() - this.calcScholarship()),
  );

  readonly overrideModalVisible = signal(false);
  readonly selectedContractId = signal<string | null>(null);
  readonly overrideReason = signal('');

  ngOnInit(): void {
    this.schoolService.loadAcademicYears().subscribe();
    this.schoolService.loadClasses().subscribe();
    this.schoolService.loadEnrollments().subscribe();
  }

  openOverrideModal(contractId: string): void {
    this.selectedContractId.set(contractId);
    this.overrideReason.set('');
    this.overrideModalVisible.set(true);
  }

  submitOverride(): void {
    const id = this.selectedContractId();
    if (!id || !this.overrideReason().trim()) {
      return;
    }
    this.schoolService.overrideArrearsLock(id, this.overrideReason()).subscribe(() => {
      this.overrideModalVisible.set(false);
      this.schoolService.loadEnrollments().subscribe();
    });
  }
}
