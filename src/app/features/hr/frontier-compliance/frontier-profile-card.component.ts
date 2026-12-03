import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  FrontierCrossBorderApiService,
  FrontierMunicipality,
  FrontierProfile,
  FrontierProfilePayload,
  FrontierRegimeCode,
  I18nService,
} from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { reportHttpError } from '../shared/hr-http.util';

const BORDER_CANTONS = ['TI', 'GR', 'VS'];
const OTHER_CANTONS = ['AG', 'AI', 'AR', 'BE', 'BL', 'BS', 'FR', 'GE', 'GL', 'JU', 'LU', 'NE', 'NW', 'OW', 'SG', 'SH', 'SO', 'SZ', 'TG', 'UR', 'VD', 'ZG', 'ZH'];
const PERMITS = ['G', 'B', 'C', 'L', 'CH'];

/** Frontier fiscal profile of an employee (IT-CH): regime, canton, permit, municipality of residence and eligibility check. */
@Component({
  selector: 'app-frontier-profile-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
    TranslatePipe,
  ],
  template: `
    @if (profile(); as p) {
      <nz-card [nzTitle]="'xborder.profile.title' | translate">
        <div class="mb-3">
          <span>{{ 'xborder.col.regime' | translate }}: </span>
          @if (p.regime) {
            <nz-tag [nzColor]="p.regime === 'old' ? 'blue' : p.regime === 'new' ? 'purple' : 'default'">{{ 'xborder.code.' + p.regime | translate }}</nz-tag>
          } @else {
            <nz-tag>{{ 'xborder.profile.noRegime' | translate }}</nz-tag>
          }
        </div>

        @if (p.eligibility.issues.length > 0 || !p.eligibility.regime_matches) {
          <nz-alert
            class="mb-3"
            nzType="warning"
            nzShowIcon
            [nzMessage]="'xborder.profile.eligibilityTitle' | translate"
            [nzDescription]="issues"
          />
          <ng-template #issues>
            <div>{{ 'xborder.profile.suggested' | translate }}: {{ 'xborder.code.' + p.eligibility.suggested_regime | translate }}</div>
            <ul>
              @for (issue of p.eligibility.issues; track issue) {
                <li>{{ 'xborder.code.' + issue | translate }}</li>
              }
            </ul>
          </ng-template>
        } @else {
          <nz-alert class="mb-3" nzType="success" nzShowIcon [nzMessage]="'xborder.profile.eligible' | translate" />
        }

        <div class="grid gap-3" style="grid-template-columns: repeat(auto-fill, minmax(240px, 1fr))">
          <div>
            <label for="fp-regime">{{ 'xborder.col.regime' | translate }}</label>
            <nz-select id="fp-regime" class="w-full" nzAllowClear [ngModel]="form().regime ?? null" (ngModelChange)="patch({ regime: $event })">
              @for (r of regimes; track r) {
                <nz-option [nzValue]="r" [nzLabel]="'xborder.code.' + r | translate" />
              }
            </nz-select>
          </div>
          <div>
            <label for="fp-from">{{ 'xborder.field.statusValidFrom' | translate }}</label>
            <input id="fp-from" nz-input type="date" [ngModel]="form().status_valid_from ?? ''" (ngModelChange)="patch({ status_valid_from: $event || null })" />
          </div>
          <div>
            <label for="fp-since">{{ 'xborder.field.continuousSince' | translate }}</label>
            <input id="fp-since" nz-input type="date" [ngModel]="form().continuous_employment_since ?? ''" (ngModelChange)="patch({ continuous_employment_since: $event || null })" />
          </div>
          <div>
            <label for="fp-canton">{{ 'xborder.field.workCanton' | translate }}</label>
            <nz-select id="fp-canton" class="w-full" nzAllowClear nzShowSearch [ngModel]="form().work_canton ?? null" (ngModelChange)="patch({ work_canton: $event })">
              @for (c of cantons; track c) {
                <nz-option [nzValue]="c" [nzLabel]="c" />
              }
            </nz-select>
          </div>
          <div>
            <label for="fp-permit">{{ 'xborder.field.permit' | translate }}</label>
            <nz-select id="fp-permit" class="w-full" nzAllowClear [ngModel]="form().swiss_permit_type ?? null" (ngModelChange)="patch({ swiss_permit_type: $event })">
              @for (permit of permits; track permit) {
                <nz-option [nzValue]="permit" [nzLabel]="permit" />
              }
            </nz-select>
          </div>
          <div>
            <label for="fp-municipality">{{ 'xborder.field.municipality' | translate }}</label>
            <nz-select
              id="fp-municipality"
              class="w-full"
              nzAllowClear
              nzShowSearch
              nzServerSearch
              [ngModel]="form().residence_municipality_istat ?? null"
              (nzOnSearch)="searchMunicipalities($event)"
              (ngModelChange)="patch({ residence_municipality_istat: $event })"
            >
              @for (m of municipalities(); track m.istat_code) {
                <nz-option [nzValue]="m.istat_code" [nzLabel]="m.name + ' (' + m.province + ')'" />
              }
            </nz-select>
          </div>
          <div>
            <label for="fp-daily">{{ 'xborder.field.returnsDaily' | translate }}</label><br />
            <nz-switch id="fp-daily" [ngModel]="form().returns_daily ?? false" (ngModelChange)="patch({ returns_daily: $event })" />
          </div>
          <div>
            <label for="fp-80">{{ 'xborder.field.apply80' | translate }}</label><br />
            <nz-switch id="fp-80" [ngModel]="form().apply_80_percent_basis ?? false" (ngModelChange)="patch({ apply_80_percent_basis: $event })" />
          </div>
        </div>

        @if (canWrite()) {
          <button nz-button nzType="primary" class="mt-3" [disabled]="saving()" (click)="save()">{{ 'xborder.profile.save' | translate }}</button>
        }
      </nz-card>
    }
  `,
})
export class FrontierProfileCardComponent {
  readonly employeeId = input.required<string>();
  readonly canWrite = input(false);

  private readonly api = inject(FrontierCrossBorderApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly profile = signal<FrontierProfile | null>(null);
  protected readonly form = signal<FrontierProfilePayload>({});
  protected readonly municipalities = signal<FrontierMunicipality[]>([]);
  protected readonly saving = signal(false);
  protected readonly regimes: FrontierRegimeCode[] = ['old', 'new', 'not_covered'];
  protected readonly cantons = [...BORDER_CANTONS, ...OTHER_CANTONS];
  protected readonly permits = PERMITS;

  constructor() {
    effect(() => {
      const id = this.employeeId();
      this.api.getProfile(id).subscribe({
        next: (res) => this.apply(res.data),
        error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
      });
      this.searchMunicipalities('');
    });
  }

  protected patch(change: FrontierProfilePayload): void {
    this.form.update((current) => ({ ...current, ...change }));
  }

  protected searchMunicipalities(term: string): void {
    this.api.getMunicipalities(term).subscribe({
      next: (res) => this.municipalities.set(res.data),
      error: (err: unknown) => reportHttpError(err, this.message, this.i18n),
    });
  }

  protected save(): void {
    this.saving.set(true);
    this.api.saveProfile(this.employeeId(), this.form()).subscribe({
      next: (res) => {
        this.saving.set(false);
        this.apply(res.data);
        this.message.success(this.i18n.translate('xborder.profile.saved'));
      },
      error: (err: unknown) => {
        this.saving.set(false);
        reportHttpError(err, this.message, this.i18n);
      },
    });
  }

  private apply(profile: FrontierProfile): void {
    const eligibility = profile.eligibility ?? {
      suggested_regime: 'not_covered' as const,
      effective_regime: 'not_covered' as const,
      regime_matches: true,
      issues: [],
    };
    this.profile.set({ ...profile, eligibility });
    this.form.set({
      regime: profile.regime,
      status_valid_from: profile.status_valid_from,
      continuous_employment_since: profile.continuous_employment_since,
      residence_municipality_istat: profile.residence_municipality_istat,
      returns_daily: profile.returns_daily,
      work_canton: profile.work_canton,
      swiss_permit_type: profile.permit_type,
      apply_80_percent_basis: profile.apply_80_percent_basis,
    });
  }
}
