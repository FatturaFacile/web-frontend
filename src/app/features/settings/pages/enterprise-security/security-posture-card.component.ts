import { ChangeDetectionStrategy, Component, computed, inject, OnInit, output, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzProgressModule, NzProgressStatusType } from 'ng-zorro-antd/progress';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EnterpriseAuthApiService, I18nService, PostureCategoryStatus, PostureRecommendation, PostureSetting, PostureSeverity, SecurityPosture } from '@core';
import { TranslatePipe } from '@shared';
import { enterpriseErrorText } from './enterprise-security.util';

const SEVERITY_COLOR: Record<PostureSeverity, string> = { high: 'red', medium: 'orange', low: 'blue' };

/** Progress status of a score out of 100: green from 75, orange from 50, red below. */
export function scoreStatus(score: number): NzProgressStatusType {
  if (score >= 75) {
    return 'success';
  }
  return score >= 50 ? 'normal' : 'exception';
}

export function categoryStatus(status: PostureCategoryStatus): NzProgressStatusType {
  return status === 'pass' ? 'success' : status === 'partial' ? 'normal' : 'exception';
}

/**
 * Security posture score (0-100) of the tenant: gauge, grade, the points of each category and the recommendations
 * ordered by the points they would add. Choosing a recommendation asks the page to jump to the setting that fixes it.
 */
@Component({
  selector: 'app-security-posture-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzButtonModule, NzCardModule, NzEmptyModule, NzProgressModule, NzTagModule, TranslatePipe],
  template: `
    <nz-card [nzTitle]="'security.posture.title' | translate" [nzLoading]="loading()" [nzExtra]="refreshTpl" data-testid="posture-card">
      <ng-template #refreshTpl>
        <button nz-button nzSize="small" type="button" data-testid="posture-refresh" (click)="load()">{{ 'security.posture.refresh' | translate }}</button>
      </ng-template>

      @if (errorText(); as text) {
        <nz-alert nzType="error" nzShowIcon [nzMessage]="text" data-testid="posture-error"></nz-alert>
      }

      @if (posture(); as data) {
        <div class="layout">
          <div class="gauge">
            <nz-progress nzType="dashboard" [nzPercent]="data.score" [nzStatus]="status()" [nzFormat]="gaugeFormat" data-testid="posture-gauge"></nz-progress>
            <p class="grade" data-testid="posture-grade">{{ 'security.posture.grade' | translate: { grade: data.grade } }}</p>
            <p class="muted" data-testid="posture-adoption">
              {{ 'security.posture.adoption' | translate: { enrolled: data.mfa_adoption.enrolled, total: data.mfa_adoption.total, percent: data.mfa_adoption.percent } }}
            </p>
          </div>

          <div class="categories">
            <h4>{{ 'security.posture.categories' | translate }}</h4>
            @for (category of data.categories; track category.key) {
              <div class="category" [attr.data-testid]="'posture-category-' + category.key">
                <span>{{ category.translation_key | translate }}</span>
                <nz-progress [nzPercent]="(category.score / category.max) * 100" [nzStatus]="categoryProgress(category.status)" [nzShowInfo]="false" nzSize="small"></nz-progress>
                <span class="muted">{{ category.score }}/{{ category.max }}</span>
              </div>
            }
          </div>
        </div>

        <h4>{{ 'security.posture.recommendations' | translate }}</h4>
        @if (data.recommendations.length === 0) {
          <nz-empty nzNotFoundImage="simple" [nzNotFoundContent]="'security.posture.none' | translate" data-testid="posture-none"></nz-empty>
        } @else {
          <ul class="recommendations">
            @for (item of data.recommendations; track item.key) {
              <li>
                <button type="button" class="recommendation" [attr.data-testid]="'posture-recommendation-' + item.key" (click)="select(item)">
                  <nz-tag [nzColor]="color(item.severity)">{{ 'security.posture.severity.' + item.severity | translate }}</nz-tag>
                  <span class="text">{{ item.translation_key | translate }}</span>
                  <span class="points">{{ 'security.posture.points' | translate: { points: item.points } }}</span>
                </button>
              </li>
            }
          </ul>
        }
      }
    </nz-card>
  `,
  styles: `
    .layout { display: flex; flex-wrap: wrap; gap: 24px; margin-bottom: 16px; }
    .gauge { text-align: center; min-width: 200px; }
    .grade { font-size: 18px; font-weight: 600; margin: 0; }
    .categories { flex: 1; min-width: 280px; }
    .category { display: grid; grid-template-columns: 1fr 140px 48px; gap: 12px; align-items: center; }
    .muted { color: var(--ff-color-text-secondary); }
    .recommendations { list-style: none; margin: 0; padding: 0; }
    .recommendation { display: flex; width: 100%; gap: 8px; align-items: center; text-align: left; background: none; border: 0; border-bottom: 1px solid var(--border-color); padding: 8px 0; cursor: pointer; }
    .recommendation:hover, .recommendation:focus-visible { background: var(--ff-color-bg-hover, rgba(0, 0, 0, 0.04)); }
    .text { flex: 1; }
    .points { font-weight: 600; }
  `,
})
export class SecurityPostureCardComponent implements OnInit {
  private readonly api = inject(EnterpriseAuthApiService);
  private readonly i18n = inject(I18nService);

  /** A recommendation was chosen: the setting of the policy form that fixes it. */
  readonly settingSelected = output<PostureSetting>();

  protected readonly loading = signal(false);
  protected readonly errorText = signal<string | null>(null);
  protected readonly posture = signal<SecurityPosture | null>(null);
  protected readonly status = computed(() => scoreStatus(this.posture()?.score ?? 0));
  protected readonly gaugeFormat = (percent: number): string => `${percent}`;

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.errorText.set(null);
    this.api.getPosture().subscribe({
      next: (response) => {
        this.posture.set(response.data);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorText.set(enterpriseErrorText(error) ?? this.i18n.translate('security.posture.load_failed'));
      },
    });
  }

  protected select(item: PostureRecommendation): void {
    this.settingSelected.emit(item.setting);
  }

  protected color(severity: PostureSeverity): string {
    return SEVERITY_COLOR[severity];
  }

  protected categoryProgress(status: PostureCategoryStatus): NzProgressStatusType {
    return categoryStatus(status);
  }
}
