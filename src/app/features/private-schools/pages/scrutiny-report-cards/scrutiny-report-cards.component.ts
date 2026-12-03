import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PrivateSchoolsService } from '../../services/private-schools.service';

@Component({
  selector: 'app-scrutiny-report-cards',
  standalone: true,
  imports: [NzCardModule, NzTableModule, NzTagModule, NzButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nz-card nzTitle="Class Council Scrutiny & Digital Report Cards">
      <nz-table #rcTable [nzData]="schoolService.reportCards()" nzSize="small">
        <thead>
          <tr>
            <th>Student</th>
            <th>Term</th>
            <th>Conduct</th>
            <th>Credits</th>
            <th>Outcome</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          @for (rc of rcTable.data; track rc.id) {
            <tr>
              <td>{{ rc.student?.first_name }} {{ rc.student?.last_name }}</td>
              <td>{{ rc.term_period }}</td>
              <td>{{ rc.conduct_grade ?? '-' }}</td>
              <td>{{ rc.school_credits ?? '-' }}</td>
              <td><nz-tag>{{ rc.outcome }}</nz-tag></td>
              <td>
                <nz-tag [nzColor]="rc.status === 'published' ? 'green' : 'orange'">{{ rc.status }}</nz-tag>
              </td>
              <td>
                @if (rc.status !== 'published') {
                  <button nz-button nzSize="small" nzType="primary" (click)="ratifyAndPublish(rc.id)">
                    Ratify & Sign PDF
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
export class ScrutinyReportCardsComponent implements OnInit {
  readonly schoolService = inject(PrivateSchoolsService);

  ngOnInit(): void {
    this.schoolService.loadReportCards().subscribe();
  }

  ratifyAndPublish(id: string): void {
    this.schoolService.ratifyAndPublishReportCard(id).subscribe(() => {
      this.schoolService.loadReportCards().subscribe();
    });
  }
}
