import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PrivateSchoolsService } from '../../services/private-schools.service';

@Component({
  selector: 'app-tuition-billing',
  standalone: true,
  imports: [FormsModule, NzCardModule, NzTableModule, NzTagModule, NzButtonModule, NzSelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nz-card nzTitle="Tuition Billing & Collections (VAT-Exempt IT Art. 10 n. 20 / CH Art. 21 LIVA)">
      <div style="margin-bottom: 16px; display: flex; gap: 12px; align-items: center;">
        <nz-select [(ngModel)]="statusFilter" (ngModelChange)="reload()" style="width: 200px;" nzPlaceHolder="Filter status">
          <nz-option nzValue="" nzLabel="All Installments"></nz-option>
          <nz-option nzValue="pending" nzLabel="Pending"></nz-option>
          <nz-option nzValue="overdue" nzLabel="Overdue"></nz-option>
          <nz-option nzValue="paid" nzLabel="Paid"></nz-option>
        </nz-select>
      </div>

      <nz-table #instTable [nzData]="schoolService.installments()" nzSize="small">
        <thead>
          <tr>
            <th>#</th>
            <th>Due Date</th>
            <th>Amount</th>
            <th>Stamp Duty</th>
            <th>Payment Rail</th>
            <th>VAT Exemption</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (inst of instTable.data; track inst.id) {
            <tr>
              <td>{{ inst.installment_number }}</td>
              <td>{{ inst.due_date }}</td>
              <td>{{ (inst.amount_cents / 100).toFixed(2) }}</td>
              <td>{{ (inst.stamp_duty_cents / 100).toFixed(2) }}</td>
              <td><nz-tag nzColor="blue">{{ inst.payment_rail }}</nz-tag></td>
              <td><nz-tag>{{ inst.vat_exemption_code }}</nz-tag></td>
              <td>
                <nz-tag [nzColor]="inst.status === 'paid' ? 'green' : inst.status === 'overdue' ? 'red' : 'orange'">
                  {{ inst.status }}
                </nz-tag>
              </td>
              <td>
                @if (inst.status !== 'paid') {
                  <button nz-button nzSize="small" nzType="primary" (click)="markPaid(inst.id, inst.amount_cents + inst.stamp_duty_cents)">
                    Mark Paid
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
  `,
})
export class TuitionBillingComponent implements OnInit {
  readonly schoolService = inject(PrivateSchoolsService);
  readonly statusFilter = signal('');

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.schoolService.loadInstallments(this.statusFilter() || undefined).subscribe();
  }

  markPaid(id: string, totalCents: number): void {
    this.schoolService.markInstallmentPaid(id, totalCents).subscribe(() => this.reload());
  }
}
