import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ATTENDANCE_JURISDICTIONS,
  ATTENDANCE_SECO_REGIMES,
  AttendanceApiService,
  AttendanceJurisdiction,
  AttendanceProfile,
  AttendanceSecoRegime,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { AttendanceDirectory } from './attendance-directory.service';
import {
  formToPayload,
  profileToForm,
  ProfileFormValue,
  SWISS_WEEKLY_LIMITS,
  waiverBlocked,
  weeklyHoursValid,
} from './attendance-profile.util';
import {
  enumKey,
  errorMessage,
  minutesToHours,
  WAIVER_MINIMUM_SALARY_CHF,
} from './attendance.util';

/** One line of the list: an employee with the saved profile, or with the default of the establishment. */
export interface ProfileRow {
  employeeId: string;
  name: string;
  number: string;
  profile: AttendanceProfile | null;
}

/**
 * The attendance profile of every employee: jurisdiction, SECO regime (art. 73 / 73a / 73b), contractual and legal
 * hours, the cross-border telework quota, meal vouchers and the punch rules.
 */
@Component({
  selector: 'app-attendance-profiles',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
  ],
  styles: `
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
    .toolbar {
      display: flex;
      margin-bottom: 12px;
    }
    .toolbar nz-select,
    .toolbar input {
      min-width: 260px;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }
    .switch-row {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .footer {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
  `,
  template: `
    @if (loadFailure(); as failure) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="describe(failure)"></nz-alert>
    }
    <div class="toolbar">
      <label class="sr-only" for="profiles-search">{{
        'ATTENDANCE.EMPLOYEE_SEARCH' | translate
      }}</label>
      <input
        nz-input
        id="profiles-search"
        type="search"
        data-test="search"
        [placeholder]="'ATTENDANCE.EMPLOYEE_SEARCH' | translate"
        [value]="query()"
        (input)="search($event)"
      />
    </div>

    <nz-table
      nzSize="small"
      [nzData]="visible()"
      [nzLoading]="loading() || directory.loading()"
      [nzPageSize]="25"
      [nzNoResult]="'ATTENDANCE.EMPLOYEE_NONE' | translate"
    >
      <thead>
        <tr>
          <th>{{ 'ATTENDANCE.EMPLOYEE' | translate }}</th>
          <th>{{ 'ATTENDANCE.PROFILE_JURISDICTION' | translate }}</th>
          <th>{{ 'ATTENDANCE.PROFILE_REGIME' | translate }}</th>
          <th>{{ 'ATTENDANCE.PROFILE_WEEKLY' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (row of visible(); track row.employeeId) {
          <tr data-test="profile-row">
            <td>{{ row.name }} ({{ row.number }})</td>
            <td>
              @if (row.profile) {
                <nz-tag>{{ jurisdictionKey(row.profile.jurisdiction) | translate }}</nz-tag>
              } @else {
                <nz-tag nzColor="default" data-test="default-profile">{{
                  'ATTENDANCE.PROFILE_DEFAULT' | translate
                }}</nz-tag>
              }
            </td>
            <td>
              @if (row.profile?.effective_regime; as regime) {
                {{ regimeKey(regime) | translate }}
              }
            </td>
            <td>
              @if (row.profile) {
                {{
                  'ATTENDANCE.HOURS_VALUE'
                    | translate: { hours: hours(row.profile.weekly_contractual_minutes) }
                }}
              }
            </td>
            <td>
              <button nz-button nzSize="small" data-test="edit-profile" (click)="edit(row)">
                {{ 'ATTENDANCE.EDIT' | translate }}
              </button>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzWidth]="560"
      [nzTitle]="('ATTENDANCE.PROFILE_TITLE' | translate) + ' - ' + (editing()?.name ?? '')"
      [nzFooter]="drawerFooter"
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form nz-form nzLayout="vertical" [formGroup]="form">
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="profile-jurisdiction">{{
                'ATTENDANCE.PROFILE_JURISDICTION' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-select nzId="profile-jurisdiction" formControlName="jurisdiction">
                  @for (jurisdiction of jurisdictions; track jurisdiction) {
                    <nz-option
                      [nzValue]="jurisdiction"
                      [nzLabel]="jurisdictionKey(jurisdiction) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired nzFor="profile-weekly">{{
                'ATTENDANCE.PROFILE_WEEKLY_INPUT' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-input-number
                  nzId="profile-weekly"
                  formControlName="weeklyHours"
                  [nzMin]="1"
                  [nzMax]="60"
                  [nzStep]="0.5"
                ></nz-input-number>
              </nz-form-control>
            </nz-form-item>
          </div>

          @if (swiss()) {
            <nz-form-item>
              <nz-form-label nzFor="profile-regime">{{
                'ATTENDANCE.PROFILE_REGIME' | translate
              }}</nz-form-label>
              <nz-form-control [nzExtra]="'ATTENDANCE.PROFILE_REGIME_HINT' | translate">
                <nz-select
                  nzId="profile-regime"
                  nzAllowClear
                  formControlName="swissSecoRegime"
                  [nzPlaceHolder]="'ATTENDANCE.PROFILE_REGIME_AUTO' | translate"
                >
                  @for (regime of regimes; track regime) {
                    <nz-option
                      [nzValue]="regime"
                      [nzLabel]="regimeKey(regime) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <div class="grid">
              <nz-form-item>
                <nz-form-label nzFor="profile-salary">{{
                  'ATTENDANCE.PROFILE_SALARY' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <nz-input-number
                    nzId="profile-salary"
                    formControlName="annualGrossSalaryChf"
                    [nzMin]="0"
                    [nzStep]="1000"
                  ></nz-input-number>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="profile-legal-max">{{
                  'ATTENDANCE.PROFILE_LEGAL_MAX' | translate
                }}</nz-form-label>
                <nz-form-control>
                  <nz-select nzId="profile-legal-max" formControlName="swissMaxWeeklyMinutes">
                    @for (limit of weeklyLimits; track limit) {
                      <nz-option
                        [nzValue]="limit"
                        [nzLabel]="'ATTENDANCE.HOURS_VALUE' | translate: { hours: hours(limit) }"
                      ></nz-option>
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            </div>
            <label class="switch-row" for="profile-waiver-signed">
              <nz-switch
                nzId="profile-waiver-signed"
                formControlName="individualWaiverSigned"
              ></nz-switch>
              {{ 'ATTENDANCE.PROFILE_WAIVER_SIGNED' | translate }}
            </label>
            @if (waiverProblem()) {
              <nz-alert
                nzType="error"
                nzShowIcon
                data-test="waiver-error"
                style="margin-bottom: 12px"
                [nzMessage]="
                  'ATTENDANCE.ERR.waiver_requirements_not_met'
                    | translate: { minimum_salary: minimumSalary }
                "
              ></nz-alert>
            }
          }

          <label class="switch-row" for="profile-frontier">
            <nz-switch nzId="profile-frontier" formControlName="isCrossBorderCommuter"></nz-switch>
            {{ 'ATTENDANCE.PROFILE_FRONTIER' | translate }}
          </label>
          @if (frontier()) {
            <nz-form-item>
              <nz-form-label nzFor="profile-telework">{{
                'ATTENDANCE.PROFILE_TELEWORK' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-input-number
                  nzId="profile-telework"
                  formControlName="teleworkMaxPercentage"
                  [nzMin]="0"
                  [nzMax]="100"
                  [nzStep]="1"
                ></nz-input-number>
              </nz-form-control>
            </nz-form-item>
          }

          <label class="switch-row" for="profile-meal">
            <nz-switch nzId="profile-meal" formControlName="mealVoucherEligible"></nz-switch>
            {{ 'ATTENDANCE.PROFILE_MEAL' | translate }}
          </label>
          @if (meal()) {
            <nz-form-item>
              <nz-form-label nzFor="profile-meal-min">{{
                'ATTENDANCE.PROFILE_MEAL_MIN' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-input-number
                  nzId="profile-meal-min"
                  formControlName="mealVoucherMinHours"
                  [nzMin]="0"
                  [nzMax]="24"
                  [nzStep]="0.5"
                ></nz-input-number>
              </nz-form-control>
            </nz-form-item>
          }

          <label class="switch-row" for="profile-geofencing">
            <nz-switch
              nzId="profile-geofencing"
              formControlName="geofencingRequiredOnsite"
            ></nz-switch>
            {{ 'ATTENDANCE.PROFILE_GEOFENCING' | translate }}
          </label>
          <label class="switch-row" for="profile-remote">
            <nz-switch nzId="profile-remote" formControlName="allowRemoteSmartWorking"></nz-switch>
            {{ 'ATTENDANCE.PROFILE_REMOTE' | translate }}
          </label>
          <label class="switch-row" for="profile-break">
            <nz-switch nzId="profile-break" formControlName="autoDeductMandatoryBreak"></nz-switch>
            {{ 'ATTENDANCE.PROFILE_AUTO_BREAK' | translate }}
          </label>

          <nz-form-item>
            <nz-form-label nzFor="profile-badge">{{
              'ATTENDANCE.PROFILE_BADGE' | translate
            }}</nz-form-label>
            <nz-form-control>
              <input
                nz-input
                id="profile-badge"
                maxlength="120"
                formControlName="badgeIdentifier"
              />
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
      <ng-template #drawerFooter>
        <div class="footer">
          <button nz-button (click)="drawerOpen.set(false)">
            {{ 'ATTENDANCE.CANCEL' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            data-test="save-profile"
            [disabled]="!canSave() || saving()"
            (click)="save()"
          >
            {{ 'ATTENDANCE.SAVE' | translate }}
          </button>
        </div>
      </ng-template>
    </nz-drawer>
  `,
})
export class AttendanceProfilesComponent implements OnInit {
  private readonly api = inject(AttendanceApiService);
  readonly directory = inject(AttendanceDirectory);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly jurisdictions = ATTENDANCE_JURISDICTIONS;
  readonly regimes = ATTENDANCE_SECO_REGIMES;
  readonly weeklyLimits = SWISS_WEEKLY_LIMITS;
  readonly minimumSalary = WAIVER_MINIMUM_SALARY_CHF;

  readonly profiles = signal<Record<string, AttendanceProfile>>({});
  readonly loading = signal(false);
  readonly loadFailure = signal<unknown>(null);
  readonly saving = signal(false);
  readonly query = signal('');
  readonly drawerOpen = signal(false);
  readonly editing = signal<ProfileRow | null>(null);

  readonly form = this.fb.group({
    jurisdiction: this.fb.control<AttendanceJurisdiction>('CH', Validators.required),
    swissSecoRegime: this.fb.control<AttendanceSecoRegime | null>(null),
    individualWaiverSigned: this.fb.control(false),
    annualGrossSalaryChf: this.fb.control<number | null>(null),
    weeklyHours: this.fb.control(41, [Validators.required, Validators.min(1), Validators.max(60)]),
    swissMaxWeeklyMinutes: this.fb.control<number>(2700, Validators.required),
    isCrossBorderCommuter: this.fb.control(false),
    teleworkMaxPercentage: this.fb.control(25, [Validators.min(0), Validators.max(100)]),
    mealVoucherEligible: this.fb.control(false),
    mealVoucherMinHours: this.fb.control(5, [Validators.min(0), Validators.max(24)]),
    geofencingRequiredOnsite: this.fb.control(false),
    allowRemoteSmartWorking: this.fb.control(true),
    autoDeductMandatoryBreak: this.fb.control(true),
    badgeIdentifier: this.fb.control('', Validators.maxLength(120)),
  });

  private readonly value = signal<ProfileFormValue>(this.form.getRawValue());

  readonly swiss = computed(() => this.value().jurisdiction === 'CH');
  readonly frontier = computed(() => this.value().isCrossBorderCommuter);
  readonly meal = computed(() => this.value().mealVoucherEligible);
  /** The waiver of art. 73a needs more than CHF 120,000 and a signed individual waiver: checked before the API is asked. */
  readonly waiverProblem = computed(() => waiverBlocked(this.value()));
  readonly canSave = computed(
    () => !this.waiverProblem() && weeklyHoursValid(this.value().weeklyHours) && this.form.valid,
  );

  readonly rows = computed<ProfileRow[]>(() => {
    const saved = this.profiles();
    return this.directory.employees().map((employee) => ({
      employeeId: employee.id,
      name: employee.name,
      number: employee.number,
      profile: saved[employee.id] ?? null,
    }));
  });

  readonly visible = computed(() => {
    const query = this.query().trim().toLowerCase();
    return query === ''
      ? this.rows()
      : this.rows().filter((row) => `${row.name} ${row.number}`.toLowerCase().includes(query));
  });

  constructor() {
    this.form.valueChanges.subscribe(() => this.value.set(this.form.getRawValue()));
    // An Italian employee has no SECO regime, legal weekly maximum or waiver: the form keeps them out of the way.
    effect(() => {
      if (!this.swiss() && this.form.controls.swissSecoRegime.value !== null) {
        this.form.controls.swissSecoRegime.setValue(null);
      }
    });
  }

  ngOnInit(): void {
    void this.directory.load();
    void this.load();
  }

  hours(minutes: number): number {
    return minutesToHours(minutes);
  }

  search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  jurisdictionKey(value: string): string {
    return enumKey('JURISDICTION', value);
  }

  regimeKey(value: string): string {
    return enumKey('SECO_REGIME', value);
  }

  describe(error: unknown): string {
    return errorMessage(error, (key, params) => this.translate.instant(key, params));
  }

  /** Reads the saved profiles page by page; an employee that is not in the answer keeps the default of the establishment. */
  async load(): Promise<void> {
    this.loading.set(true);
    this.loadFailure.set(null);
    try {
      const saved: Record<string, AttendanceProfile> = {};
      let page = 1;
      let last = 1;
      do {
        const response = await firstValueFrom(this.api.getProfiles({ page }));
        for (const profile of response.data) {
          if (!profile.is_default) {
            saved[profile.employee_id] = profile;
          }
        }
        last = response.meta.last_page;
        page += 1;
      } while (page <= last);
      this.profiles.set(saved);
    } catch (error) {
      this.loadFailure.set(error);
    } finally {
      this.loading.set(false);
    }
  }

  /** Opens the drawer on the profile the API holds (or its default) so the form never starts from a stale list. */
  async edit(row: ProfileRow): Promise<void> {
    this.editing.set(row);
    try {
      const response = await firstValueFrom(this.api.getProfile(row.employeeId));
      this.form.reset(profileToForm(response.data));
      this.value.set(this.form.getRawValue());
      this.drawerOpen.set(true);
    } catch (error) {
      this.message.error(this.describe(error));
    }
  }

  async save(): Promise<void> {
    const row = this.editing();
    if (row === null || !this.canSave()) {
      return;
    }
    this.saving.set(true);
    try {
      const response = await firstValueFrom(
        this.api.saveProfile(row.employeeId, formToPayload(this.form.getRawValue())),
      );
      this.profiles.update((current) => ({ ...current, [row.employeeId]: response.data }));
      this.drawerOpen.set(false);
      this.message.success(this.translate.instant('ATTENDANCE.MSG_PROFILE_SAVED'));
    } catch (error) {
      this.message.error(this.describe(error));
    } finally {
      this.saving.set(false);
    }
  }
}
