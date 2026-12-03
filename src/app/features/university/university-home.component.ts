import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { UniPersonaStore } from './university.stores';
import { formatNumber } from './university.util';

/** Counters the registrar dashboard shows, with the page each one opens. */
export const UNI_KPIS: readonly { key: string; route: string; alert: boolean }[] = [
  { key: 'programs', route: '/university/programs', alert: false },
  { key: 'students_active', route: '/university/careers', alert: false },
  { key: 'pre_enrolled', route: '/university/careers', alert: false },
  { key: 'plans_to_approve', route: '/university/study-plans', alert: false },
  { key: 'overdue_installments', route: '/university/tuition', alert: true },
  { key: 'open_sessions', route: '/university/exams', alert: false },
  { key: 'mobility_pending', route: '/university/mobility', alert: false },
  { key: 'graduations_scheduled', route: '/university/graduation', alert: false },
];

/** Landing page of the module: the counters of the registrar office and teachers, and the own career of a student. */
@Component({
  selector: 'app-uni-home',
  imports: [
    NzButtonModule,
    NzCardModule,
    NzStatisticModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  styleUrl: './university.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.UNIVERSITY_HOME' | translate"
      [subtitle]="'UNI.UI.home.subtitle' | translate"
    ></app-page-header>

    @if (persona.staff()) {
      <h3 class="section-title">{{ 'UNI.UI.home.staff' | translate }}</h3>
      <div class="kpi-grid" data-test="kpis">
        @for (kpi of kpis; track kpi.key) {
          <nz-card
            [attr.data-test]="'kpi-' + kpi.key"
            [class.kpi-alert]="kpi.alert && (persona.dashboard()?.[kpi.key] ?? 0) > 0"
          >
            <nz-statistic
              [nzTitle]="'UNI.UI.kpi.' + kpi.key | translate"
              [nzValue]="persona.dashboard()?.[kpi.key] ?? 0"
            ></nz-statistic>
            <a nz-button nzType="link" [routerLink]="kpi.route">{{
              'UNI.UI.home.open' | translate
            }}</a>
          </nz-card>
        }
      </div>
    }

    @for (career of persona.me()?.careers ?? []; track career.id) {
      <nz-card
        class="feedback"
        data-test="own-career"
        [nzTitle]="career.first_name + ' ' + career.last_name"
      >
        <div class="kpi-grid">
          <nz-statistic
            [nzTitle]="'UNI.UI.career.status' | translate"
            [nzValueTemplate]="status"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'UNI.UI.career.credits' | translate"
            [nzValue]="career.earned_credits_cfu_ects"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'UNI.UI.career.weightedGpa' | translate"
            [nzValue]="format(career.weighted_gpa)"
          ></nz-statistic>
          <nz-statistic
            [nzTitle]="'UNI.UI.career.projectedBase' | translate"
            [nzValue]="format(career.projected_graduation_base)"
          ></nz-statistic>
        </div>
        <ng-template #status>
          <nz-tag>{{ 'UNI.V.ENROLLMENT.' + career.enrollment_status | translate }}</nz-tag>
        </ng-template>
        <div class="row-actions">
          <a nz-button routerLink="/university/study-plans">{{
            'NAV.UNIVERSITY_STUDY_PLANS' | translate
          }}</a>
          <a nz-button routerLink="/university/booklet">{{
            'NAV.UNIVERSITY_BOOKLET' | translate
          }}</a>
          <a nz-button routerLink="/university/mobility">{{
            'NAV.UNIVERSITY_MOBILITY' | translate
          }}</a>
          <a nz-button routerLink="/university/graduation">{{
            'NAV.UNIVERSITY_GRADUATION' | translate
          }}</a>
        </div>
      </nz-card>
    } @empty {
      @if (!persona.staff() && persona.loaded()) {
        <p class="hint" data-test="no-career">{{ 'UNI.UI.home.noCareer' | translate }}</p>
      }
    }
  `,
})
export class UniHomeComponent implements OnInit {
  protected readonly persona = inject(UniPersonaStore);
  protected readonly kpis = UNI_KPIS;

  ngOnInit(): void {
    void this.persona.load(true);
  }

  protected format(value: number | null): string {
    return formatNumber(value, 3);
  }
}
