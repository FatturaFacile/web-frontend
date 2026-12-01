import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PrivateSchoolsService } from '../../services/private-schools.service';

@Component({
  selector: 'app-compliance-center',
  standalone: true,
  imports: [FormsModule, NzCardModule, NzTableModule, NzTagModule, NzButtonModule, NzInputModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nz-card nzTitle="Ministerial & Tax Compliance Center (SIDI/MIM, AdE 730, UST/BFS)">
      <div style="margin-bottom: 16px; display: flex; gap: 12px; flex-wrap: wrap; align-items: center;">
        <button nz-button nzType="primary" (click)="runSidiMim('csv')">Export SIDI/MIM (CSV)</button>
        <button nz-button (click)="runSidiMim('xml')">Export SIDI/MIM (XML)</button>
        <input nz-input type="number" [(ngModel)]="taxYear" style="width: 100px;" />
        <button nz-button nzType="primary" (click)="runAde730()">Export AdE 730 (Cash Basis)</button>
        <button nz-button (click)="runUstBfs()">Export Swiss UST/BFS</button>
      </div>

      <nz-table #expTable [nzData]="schoolService.exportsHistory()" nzSize="small">
        <thead>
          <tr>
            <th>Type</th>
            <th>Format</th>
            <th>Records</th>
            <th>Total Amount</th>
            <th>File Name</th>
            <th>Generated At</th>
          </tr>
        </thead>
        <tbody>
          @for (exp of expTable.data; track exp.id) {
            <tr>
              <td><nz-tag color="blue">{{ exp.export_type }}</nz-tag></td>
              <td>{{ exp.format }}</td>
              <td>{{ exp.record_count }}</td>
              <td>{{ (exp.total_amount_cents / 100).toFixed(2) }}</td>
              <td>{{ exp.file_name }}</td>
              <td>{{ exp.generated_at }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>
  `,
})
export class ComplianceCenterComponent implements OnInit {
  readonly schoolService = inject(PrivateSchoolsService);
  readonly taxYear = signal(new Date().getFullYear());

  ngOnInit(): void {
    this.schoolService.loadAcademicYears().subscribe();
    this.schoolService.loadExportsHistory().subscribe();
  }

  runSidiMim(format: 'csv' | 'xml'): void {
    const yearId = this.schoolService.academicYears()[0]?.id;
    if (!yearId) return;
    this.schoolService.exportSidiMim(yearId, format).subscribe(() => {
      this.schoolService.loadExportsHistory().subscribe();
    });
  }

  runAde730(): void {
    this.schoolService.exportAde730(this.taxYear()).subscribe(() => {
      this.schoolService.loadExportsHistory().subscribe();
    });
  }

  runUstBfs(): void {
    const yearId = this.schoolService.academicYears()[0]?.id;
    if (!yearId) return;
    this.schoolService.exportUstBfs(yearId).subscribe(() => {
      this.schoolService.loadExportsHistory().subscribe();
    });
  }
}
