import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NcrKpis, QualityNcrApiService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NcrCapaPanelComponent } from './ncr-capa-panel.component';

/** Company CAPA register: filters, delayed effectiveness check scheduling and sign-off, with the indicator cards. */
@Component({
  selector: 'app-capa-register',
  styleUrl: './ncr.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NcrCapaPanelComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzCardModule,
    NzStatisticModule,
  ],
  template: `
    <app-page-header
      [title]="'QUALITY_NCR.CAPA_TITLE' | translate"
      [subtitle]="'QUALITY_NCR.CAPA_SUBTITLE' | translate"
    />

    @if (kpis(); as data) {
      <div class="stats-grid">
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_CAPA_OPEN' | translate"
            [nzValue]="data.capa.open"
        /></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_OVERDUE_CAPA' | translate"
            [nzValue]="data.capa.overdue"
        /></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_PENDING_CHECKS' | translate"
            [nzValue]="data.effectiveness.pending"
        /></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_OVERDUE_CHECKS' | translate"
            [nzValue]="data.effectiveness.overdue"
        /></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_UPCOMING_CHECKS' | translate"
            [nzValue]="data.effectiveness.upcoming_30_days"
        /></nz-card>
        <nz-card nzSize="small"
          ><nz-statistic
            [nzTitle]="'QUALITY_NCR.KPI_NOT_EFFECTIVE' | translate"
            [nzValue]="data.effectiveness.not_effective"
        /></nz-card>
      </div>
    }

    <nz-card class="main-card">
      <app-ncr-capa-panel [standalone]="true" [editable]="true" (changed)="loadKpis()" />
    </nz-card>
  `,
})
export class CapaRegisterComponent implements OnInit {
  private readonly api = inject(QualityNcrApiService);

  readonly kpis = signal<NcrKpis | null>(null);

  ngOnInit(): void {
    this.loadKpis();
  }

  loadKpis(): void {
    this.api.getKpis().subscribe({
      next: (response) => this.kpis.set(response.data),
      error: () => this.kpis.set(null),
    });
  }
}
