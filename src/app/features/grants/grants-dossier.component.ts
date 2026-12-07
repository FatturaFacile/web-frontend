import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { GR_GSE_STATUSES, GrDossierPayload, GrGseStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { GrantsCalculatorComponent } from './grants-calculator.component';
import { GrantsFeedbackComponent, GrantsPillarLightsComponent } from './grants-shared.components';
import { GrantsDossierStore } from './grants.stores';
import {
  blankToNull,
  enumKey,
  feedbackOf,
  GrFeedback,
  GrOutcome,
  lightColor,
  todayIso,
} from './grants.util';

/**
 * Transizione 5.0 dossier of a project: the calculator, the GSE ex-ante / ex-post communications, the interconnection of the asset (Mod 020 / Mod 163),
 * the auditor certification, the five pillar traffic light and the closure (refused by the API while invoice anomalies are open).
 */
@Component({
  selector: 'app-grants-dossier',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    GrantsCalculatorComponent,
    GrantsFeedbackComponent,
    GrantsPillarLightsComponent,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [GrantsDossierStore],
  styleUrl: './grants.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.GRANTS_DOSSIER' | translate"
      [subtitle]="'GRANTS.DOSSIER.subtitle' | translate"
    ></app-page-header>

    <app-grants-feedback [feedback]="feedback()"></app-grants-feedback>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dossier(); as dossier) {
        <div class="toolbar" data-test="dossier-summary">
          <nz-tag data-test="dossier-status">{{ statusKey(dossier.status) | translate }}</nz-tag>
          <nz-tag [nzColor]="dossier.energy_reduction_tier === 'none' ? 'error' : 'success'">{{
            tierKey(dossier.energy_reduction_tier) | translate
          }}</nz-tag>
          <span
            >{{ 'GRANTS.CALC.credit' | translate }}:
            <strong>{{
              dossier.calculated_tax_credit_amount | currency: 'EUR' : 'symbol' : '1.2-2'
            }}</strong></span
          >
          @if (dossier.compliance_pillars_state; as state) {
            <app-grants-pillar-lights [pillars]="state.pillars"></app-grants-pillar-lights>
            <nz-tag [nzColor]="color(state.overall)">{{
              lightKey(state.overall) | translate
            }}</nz-tag>
          }
          <span class="spacer"></span>
          <a nz-button data-test="open-schedule" [routerLink]="['/grants/schedule', dossier.id]">{{
            'GRANTS.ACTION.openSchedule' | translate
          }}</a>
          <button
            nz-button
            nzDanger
            data-test="close-dossier"
            [disabled]="store.isClosed()"
            nz-popconfirm
            [nzPopconfirmTitle]="'GRANTS.DOSSIER.confirmClose' | translate"
            (nzOnConfirm)="run(store.close(dossier.id), 'GRANTS.MSG.dossier_closed')"
          >
            {{ 'GRANTS.ACTION.closeDossier' | translate }}
          </button>
        </div>
      }

      <nz-tabs>
        <nz-tab [nzTitle]="'GRANTS.DOSSIER.tabCalculator' | translate">
          <app-grants-calculator
            [initial]="store.dossier()"
            [simulation]="store.simulation()"
            [canSave]="!store.isClosed()"
            (simulate)="simulate($event)"
            (save)="saveDossier($event)"
          ></app-grants-calculator>
        </nz-tab>

        @if (store.dossier(); as dossier) {
          <nz-tab [nzTitle]="'GRANTS.DOSSIER.tabGse' | translate">
            <div class="schedule-grid">
              <nz-card [nzTitle]="'GRANTS.DOSSIER.exAnte' | translate" data-test="ex-ante-card">
                <form
                  [formGroup]="exAnteForm"
                  class="form-grid"
                  (ngSubmit)="submitExAnte(dossier.id)"
                >
                  <div class="field">
                    <label for="ea-protocol">{{ 'GRANTS.FIELD.protocol' | translate }}</label>
                    <input nz-input id="ea-protocol" formControlName="protocol" />
                  </div>
                  <div class="field">
                    <label for="ea-date">{{ 'GRANTS.FIELD.date' | translate }}</label>
                    <input nz-input id="ea-date" type="date" formControlName="date" />
                  </div>
                  <div class="field">
                    <label for="ea-status">{{ 'GRANTS.FIELD.status' | translate }}</label>
                    <nz-select id="ea-status" formControlName="status">
                      @for (status of gseStatuses; track status) {
                        <nz-option
                          [nzValue]="status"
                          [nzLabel]="gseKey(status) | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </div>
                  <button
                    nz-button
                    nzType="primary"
                    data-test="save-ex-ante"
                    [disabled]="exAnteForm.invalid || store.isClosed()"
                  >
                    {{ 'GRANTS.ACTION.save' | translate }}
                  </button>
                </form>
              </nz-card>

              <nz-card
                [nzTitle]="'GRANTS.DOSSIER.interconnection' | translate"
                data-test="interconnection-card"
              >
                <form
                  [formGroup]="interForm"
                  class="form-grid"
                  (ngSubmit)="submitInterconnection(dossier.id)"
                >
                  <div class="field">
                    <label for="ic-date">{{ 'GRANTS.FIELD.date' | translate }}</label>
                    <input nz-input id="ic-date" type="date" formControlName="date" />
                  </div>
                  <div class="field">
                    <label for="ic-iot">{{ 'GRANTS.FIELD.iot_device_id' | translate }}</label>
                    <input nz-input id="ic-iot" formControlName="iot_device_id" />
                  </div>
                  <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                  <label nz-checkbox formControlName="verified">{{
                    'GRANTS.FIELD.verified' | translate
                  }}</label>
                  <button
                    nz-button
                    nzType="primary"
                    data-test="save-interconnection"
                    [disabled]="interForm.invalid || store.isClosed()"
                  >
                    {{ 'GRANTS.ACTION.save' | translate }}
                  </button>
                </form>
              </nz-card>

              <nz-card [nzTitle]="'GRANTS.DOSSIER.exPost' | translate" data-test="ex-post-card">
                <form
                  [formGroup]="exPostForm"
                  class="form-grid"
                  (ngSubmit)="submitExPost(dossier.id)"
                >
                  <div class="field">
                    <label for="ep-protocol">{{ 'GRANTS.FIELD.protocol' | translate }}</label>
                    <input nz-input id="ep-protocol" formControlName="protocol" />
                  </div>
                  <div class="field">
                    <label for="ep-date">{{ 'GRANTS.FIELD.date' | translate }}</label>
                    <input nz-input id="ep-date" type="date" formControlName="date" />
                  </div>
                  <div class="field">
                    <label for="ep-status">{{ 'GRANTS.FIELD.status' | translate }}</label>
                    <nz-select id="ep-status" formControlName="status">
                      @for (status of gseStatuses; track status) {
                        <nz-option
                          [nzValue]="status"
                          [nzLabel]="gseKey(status) | translate"
                        ></nz-option>
                      }
                    </nz-select>
                  </div>
                  <button
                    nz-button
                    nzType="primary"
                    data-test="save-ex-post"
                    [disabled]="exPostForm.invalid || store.isClosed()"
                  >
                    {{ 'GRANTS.ACTION.save' | translate }}
                  </button>
                </form>
              </nz-card>

              <nz-card [nzTitle]="'GRANTS.DOSSIER.auditor' | translate" data-test="auditor-card">
                <form
                  [formGroup]="auditorForm"
                  class="form-grid"
                  (ngSubmit)="submitAuditor(dossier.id)"
                >
                  <div class="field">
                    <label for="au-ref">{{ 'GRANTS.FIELD.reference' | translate }}</label>
                    <input nz-input id="au-ref" formControlName="reference" />
                  </div>
                  <div class="field">
                    <label for="au-date">{{ 'GRANTS.FIELD.date' | translate }}</label>
                    <input nz-input id="au-date" type="date" formControlName="date" />
                  </div>
                  <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
                  <label nz-checkbox formControlName="certified">{{
                    'GRANTS.FIELD.certified' | translate
                  }}</label>
                  <button
                    nz-button
                    nzType="primary"
                    data-test="save-auditor"
                    [disabled]="auditorForm.invalid || store.isClosed()"
                  >
                    {{ 'GRANTS.ACTION.save' | translate }}
                  </button>
                </form>
              </nz-card>
            </div>
          </nz-tab>

          <nz-tab [nzTitle]="'GRANTS.DOSSIER.tabPillars' | translate">
            @if (store.pillars(); as pillars) {
              <ul class="plain-list" data-test="pillar-list">
                @for (key of pillarKeys; track key) {
                  <li>
                    <nz-tag [nzColor]="color(pillars[key].light)">{{
                      lightKey(pillars[key].light) | translate
                    }}</nz-tag>
                    {{ pillarKey(key) | translate }} —
                    {{ reasonKey(pillars[key].reason) | translate }}
                  </li>
                }
              </ul>
            }
          </nz-tab>
        }
      </nz-tabs>
    </nz-spin>
  `,
})
export class GrantsDossierComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  /** Route parameter `projectId`. */
  protected readonly projectId = (): string => this.route.snapshot.paramMap.get('projectId') ?? '';

  protected readonly store = inject(GrantsDossierStore);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly feedback = signal<GrFeedback | null>(null);
  protected readonly gseStatuses = GR_GSE_STATUSES;
  protected readonly pillarKeys = [
    'order',
    'invoices',
    'delivery',
    'appraisal',
    'f24_oic16',
  ] as const;
  protected readonly color = lightColor;

  protected readonly exAnteForm = this.fb.group({
    protocol: ['', [Validators.required, Validators.maxLength(80)]],
    date: [todayIso(), Validators.required],
    status: this.fb.control<GrGseStatus>('submitted'),
  });
  protected readonly exPostForm = this.fb.group({
    protocol: ['', [Validators.required, Validators.maxLength(80)]],
    date: [todayIso(), Validators.required],
    status: this.fb.control<GrGseStatus>('submitted'),
  });
  protected readonly interForm = this.fb.group({
    date: [todayIso(), Validators.required],
    iot_device_id: [''],
    verified: [true],
  });
  protected readonly auditorForm = this.fb.group({
    reference: ['', [Validators.required, Validators.maxLength(80)]],
    date: [todayIso(), Validators.required],
    certified: [true],
  });

  ngOnInit(): void {
    void this.store.loadForProject(this.projectId());
  }

  protected statusKey(status: string): string {
    return enumKey('DOSSIER_STATUS', status);
  }

  protected tierKey(tier: string): string {
    return enumKey('ENERGY_TIER', tier);
  }

  protected gseKey(status: string): string {
    return enumKey('GSE_STATUS', status);
  }

  protected lightKey(light: string): string {
    return enumKey('LIGHT', light);
  }

  protected pillarKey(key: string): string {
    return enumKey('PILLAR', key);
  }

  protected reasonKey(reason: string): string {
    return `GRANTS.PILLAR.REASON.${reason}`;
  }

  protected async simulate(payload: GrDossierPayload): Promise<void> {
    const outcome = await this.store.simulate(payload);
    this.feedback.set(outcome.ok ? null : feedbackOf(outcome, 'GRANTS.MSG.simulated'));
  }

  protected async saveDossier(payload: GrDossierPayload): Promise<void> {
    const dossier = this.store.dossier();
    const outcome = dossier
      ? await this.store.update(dossier.id, payload)
      : await this.store.create(this.projectId(), payload);
    this.feedback.set(feedbackOf(outcome, 'GRANTS.MSG.dossier_saved'));
  }

  protected async run(pending: Promise<GrOutcome>, successKey: string): Promise<void> {
    this.feedback.set(feedbackOf(await pending, successKey));
  }

  protected submitExAnte(id: string): Promise<void> {
    const value = this.exAnteForm.getRawValue();
    return this.run(
      this.store.exAnte(id, {
        protocol: value.protocol.trim(),
        date: value.date,
        status: value.status,
      }),
      'GRANTS.MSG.ex_ante_saved',
    );
  }

  protected submitExPost(id: string): Promise<void> {
    const value = this.exPostForm.getRawValue();
    return this.run(
      this.store.exPost(id, {
        protocol: value.protocol.trim(),
        date: value.date,
        status: value.status,
      }),
      'GRANTS.MSG.ex_post_saved',
    );
  }

  protected submitInterconnection(id: string): Promise<void> {
    const value = this.interForm.getRawValue();
    return this.run(
      this.store.interconnection(id, {
        date: value.date,
        verified: value.verified,
        iot_device_id: blankToNull(value.iot_device_id),
      }),
      'GRANTS.MSG.interconnection_saved',
    );
  }

  protected submitAuditor(id: string): Promise<void> {
    const value = this.auditorForm.getRawValue();
    return this.run(
      this.store.auditor(id, {
        reference: value.reference.trim(),
        date: value.date,
        certified: value.certified,
      }),
      'GRANTS.MSG.auditor_saved',
    );
  }
}
