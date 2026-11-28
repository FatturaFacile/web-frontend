import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  SS_AVAILABILITY_KINDS,
  SS_LICENSE_TYPES,
  SS_REGIMES,
  SS_RETENTION_MODES,
  SsAvailabilityKind,
  SsDiscipline,
  SsInstructor,
  SsInstructorPayload,
  SsLicenseType,
  SsRegime,
  SsRetentionMode,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SkiInstructorsStore, SkiLookupStore } from './ski-school.stores';
import { feedbackOf, SsFeedback, toNumber } from './ski-school.util';

interface InstructorForm {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  license_type: SsLicenseType;
  license_number: string;
  license_valid_until: string;
  hourly_rate: number;
  retention_mode: SsRetentionMode;
  retention_value: number;
  collaboration_regime: SsRegime;
  withholding_percent: number;
  max_weekly_hours: number | null;
  is_active: boolean;
  languages: string[];
  disciplines: SsDiscipline[];
  notes: string;
}

function blankForm(): InstructorForm {
  return {
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    license_type: 'SWISS_SNOWSPORTS',
    license_number: '',
    license_valid_until: '',
    hourly_rate: 0,
    retention_mode: 'PERCENT',
    retention_value: 10,
    collaboration_regime: 'FREELANCE',
    withholding_percent: 0,
    max_weekly_hours: null,
    is_active: true,
    languages: [],
    disciplines: [],
    notes: '',
  };
}

/**
 * The roster: multilingual instructors and guides with licence, disciplines, spoken languages, hourly rate and the secretariat retention /
 * collaboration regime that drive the payout statements, plus the availability windows and blackouts the planning board respects.
 */
@Component({
  selector: 'app-ski-school-instructors',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [SkiInstructorsStore],
  styleUrl: './ski-school.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SKI_SCHOOL_INSTRUCTORS' | translate"
      [subtitle]="'skiSchool.section.instructorsSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        [nzType]="f.type"
        nzShowIcon
        [nzMessage]="f.key | translate: f.params"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field" for="si-search">
        <span>{{ 'skiSchool.filter.search' | translate }}</span>
        <input nz-input id="si-search" [(ngModel)]="search" (ngModelChange)="reload()" />
      </label>
      <label class="field" for="si-discipline">
        <span>{{ 'skiSchool.filter.discipline' | translate }}</span>
        <nz-select
          nzId="si-discipline"
          nzAllowClear
          [(ngModel)]="disciplineFilter"
          (ngModelChange)="reload()"
        >
          @for (discipline of disciplines(); track discipline) {
            <nz-option
              [nzValue]="discipline"
              [nzLabel]="'skiSchool.discipline.' + discipline | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="si-language">
        <span>{{ 'skiSchool.filter.language' | translate }}</span>
        <nz-select
          nzId="si-language"
          nzAllowClear
          [(ngModel)]="languageFilter"
          (ngModelChange)="reload()"
        >
          @for (language of languages(); track language) {
            <nz-option [nzValue]="language" [nzLabel]="language"></nz-option>
          }
        </nz-select>
      </label>
      <span class="spacer"></span>
      <button nz-button nzType="primary" data-test="new-instructor" (click)="openForm(null)">
        {{ 'skiSchool.action.newInstructor' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table #table [nzData]="store.items()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'skiSchool.column.name' | translate }}</th>
            <th>{{ 'skiSchool.column.license' | translate }}</th>
            <th>{{ 'skiSchool.column.disciplines' | translate }}</th>
            <th>{{ 'skiSchool.column.languages' | translate }}</th>
            <th>{{ 'skiSchool.column.hourlyRate' | translate }}</th>
            <th>{{ 'skiSchool.column.retention' | translate }}</th>
            <th>{{ 'skiSchool.column.regime' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (instructor of table.data; track instructor.id) {
            <tr [class.muted]="!instructor.is_active" data-test="instructor-row">
              <td>{{ instructor.full_name }}</td>
              <td>
                {{ 'skiSchool.licenseType.' + instructor.license_type | translate }}
                @if (instructor.license_valid_until) {
                  <br /><small class="hint">{{ instructor.license_valid_until }}</small>
                }
              </td>
              <td>
                @for (discipline of instructor.disciplines; track discipline) {
                  <nz-tag>{{ 'skiSchool.discipline.' + discipline | translate }}</nz-tag>
                }
              </td>
              <td>
                <span class="lang-badges">
                  @for (language of instructor.languages; track language.code) {
                    <nz-tag nzColor="blue">{{ language.code }}</nz-tag>
                  }
                </span>
              </td>
              <td>{{ toNumber(instructor.hourly_rate) | number: '1.2-2' }}</td>
              <td>
                {{ 'skiSchool.retentionMode.' + instructor.retention_mode | translate }}
                @if (instructor.retention_mode !== 'NONE') {
                  ({{ toNumber(instructor.retention_value) | number: '1.0-2' }})
                }
              </td>
              <td>{{ 'skiSchool.regime.' + instructor.collaboration_regime | translate }}</td>
              <td>
                <button nz-button nzSize="small" (click)="openForm(instructor)">
                  {{ 'skiSchool.action.edit' | translate }}
                </button>
                <button nz-button nzSize="small" (click)="openAvailability(instructor)">
                  {{ 'skiSchool.action.availability' | translate }}
                </button>
                <button nz-button nzSize="small" nzDanger (click)="remove(instructor)">
                  {{ 'skiSchool.action.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzTitle]="'skiSchool.section.instructorForm' | translate"
      [nzOkText]="'skiSchool.action.save' | translate"
      [nzCancelText]="'skiSchool.action.cancel' | translate"
      [nzOkDisabled]="!canSave()"
      nzWidth="760px"
      (nzOnOk)="save()"
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (formError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.key | translate: f.params"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="si-first">
            <span>{{ 'skiSchool.field.firstName' | translate }}</span>
            <input nz-input id="si-first" [(ngModel)]="form.first_name" />
          </label>
          <label class="field" for="si-last">
            <span>{{ 'skiSchool.field.lastName' | translate }}</span>
            <input nz-input id="si-last" [(ngModel)]="form.last_name" />
          </label>
          <label class="field" for="si-email">
            <span>{{ 'skiSchool.field.email' | translate }}</span>
            <input nz-input id="si-email" [(ngModel)]="form.email" />
          </label>
          <label class="field" for="si-phone">
            <span>{{ 'skiSchool.field.phone' | translate }}</span>
            <input nz-input id="si-phone" [(ngModel)]="form.phone" />
          </label>
          <label class="field" for="si-license-type">
            <span>{{ 'skiSchool.field.licenseType' | translate }}</span>
            <nz-select nzId="si-license-type" [(ngModel)]="form.license_type">
              @for (type of licenseTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'skiSchool.licenseType.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="si-license-number">
            <span>{{ 'skiSchool.field.licenseNumber' | translate }}</span>
            <input nz-input id="si-license-number" [(ngModel)]="form.license_number" />
          </label>
          <label class="field" for="si-license-until">
            <span>{{ 'skiSchool.field.licenseValidUntil' | translate }}</span>
            <input
              nz-input
              id="si-license-until"
              type="date"
              [(ngModel)]="form.license_valid_until"
            />
          </label>
          <label class="field" for="si-rate">
            <span>{{ 'skiSchool.field.hourlyRate' | translate }}</span>
            <nz-input-number
              nzId="si-rate"
              [nzMin]="0"
              [(ngModel)]="form.hourly_rate"
            ></nz-input-number>
          </label>
          <label class="field" for="si-disciplines">
            <span>{{ 'skiSchool.field.disciplines' | translate }}</span>
            <nz-select nzId="si-disciplines" nzMode="multiple" [(ngModel)]="form.disciplines">
              @for (discipline of disciplines(); track discipline) {
                <nz-option
                  [nzValue]="discipline"
                  [nzLabel]="'skiSchool.discipline.' + discipline | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="si-languages">
            <span>{{ 'skiSchool.field.languages' | translate }}</span>
            <nz-select nzId="si-languages" nzMode="tags" [(ngModel)]="form.languages">
              @for (language of languages(); track language) {
                <nz-option [nzValue]="language" [nzLabel]="language"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="si-retention-mode">
            <span>{{ 'skiSchool.field.retentionMode' | translate }}</span>
            <nz-select nzId="si-retention-mode" [(ngModel)]="form.retention_mode">
              @for (mode of retentionModes; track mode) {
                <nz-option
                  [nzValue]="mode"
                  [nzLabel]="'skiSchool.retentionMode.' + mode | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="si-retention-value">
            <span>{{ 'skiSchool.field.retentionValue' | translate }}</span>
            <nz-input-number
              nzId="si-retention-value"
              [nzMin]="0"
              [nzDisabled]="form.retention_mode === 'NONE'"
              [(ngModel)]="form.retention_value"
            ></nz-input-number>
          </label>
          <label class="field" for="si-regime">
            <span>{{ 'skiSchool.field.collaborationRegime' | translate }}</span>
            <nz-select nzId="si-regime" [(ngModel)]="form.collaboration_regime">
              @for (regime of regimes; track regime) {
                <nz-option
                  [nzValue]="regime"
                  [nzLabel]="'skiSchool.regime.' + regime | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="si-withholding">
            <span>{{ 'skiSchool.field.withholdingPercent' | translate }}</span>
            <nz-input-number
              nzId="si-withholding"
              [nzMin]="0"
              [nzMax]="100"
              [(ngModel)]="form.withholding_percent"
            ></nz-input-number>
          </label>
          <label class="field" for="si-max-hours">
            <span>{{ 'skiSchool.field.maxWeeklyHours' | translate }}</span>
            <nz-input-number
              nzId="si-max-hours"
              [nzMin]="0"
              [nzMax]="168"
              [(ngModel)]="form.max_weekly_hours"
            ></nz-input-number>
          </label>
          <label class="field" for="si-active">
            <span>{{ 'skiSchool.field.isActive' | translate }}</span>
            <nz-switch nzId="si-active" [(ngModel)]="form.is_active"></nz-switch>
          </label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="store.detail() !== null"
      [nzTitle]="'skiSchool.section.availability' | translate"
      [nzFooter]="null"
      nzWidth="640px"
      (nzOnCancel)="store.close()"
    >
      <ng-container *nzModalContent>
        @if (store.detail(); as detail) {
          <h4>{{ detail.full_name }}</h4>
          <div class="form-grid">
            <label class="field" for="sa-date">
              <span>{{ 'skiSchool.field.date' | translate }}</span>
              <input nz-input id="sa-date" type="date" [(ngModel)]="slotDate" />
            </label>
            <label class="field" for="sa-start">
              <span>{{ 'skiSchool.field.startTime' | translate }}</span>
              <input nz-input id="sa-start" type="time" [(ngModel)]="slotStart" />
            </label>
            <label class="field" for="sa-end">
              <span>{{ 'skiSchool.field.endTime' | translate }}</span>
              <input nz-input id="sa-end" type="time" [(ngModel)]="slotEnd" />
            </label>
            <label class="field" for="sa-kind">
              <span>{{ 'skiSchool.field.availabilityKind' | translate }}</span>
              <nz-select nzId="sa-kind" [(ngModel)]="slotKind">
                @for (kind of kinds; track kind) {
                  <nz-option
                    [nzValue]="kind"
                    [nzLabel]="'skiSchool.availabilityKind.' + kind | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="sa-note">
              <span>{{ 'skiSchool.field.note' | translate }}</span>
              <input nz-input id="sa-note" [(ngModel)]="slotNote" />
            </label>
          </div>
          <p>
            <button
              nz-button
              nzType="primary"
              data-test="add-availability"
              [disabled]="slotDate === '' || slotStart === '' || slotEnd === ''"
              (click)="addAvailability(detail)"
            >
              {{ 'skiSchool.action.add' | translate }}
            </button>
          </p>
          @for (slot of detail.availabilities; track slot.id) {
            <div class="student-row">
              <nz-tag [nzColor]="slot.kind === 'BLACKOUT' ? 'red' : 'green'">{{
                'skiSchool.availabilityKind.' + slot.kind | translate
              }}</nz-tag>
              <span>
                {{ slot.slot_date }} {{ slot.start_time }}–{{ slot.end_time }} {{ slot.note }}
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  (click)="removeAvailability(detail, slot.id)"
                >
                  {{ 'skiSchool.action.delete' | translate }}
                </button>
              </span>
            </div>
          } @empty {
            <p class="hint">{{ 'skiSchool.label.noAvailability' | translate }}</p>
          }
        }
      </ng-container>
    </nz-modal>
  `,
})
export class SkiSchoolInstructorsComponent implements OnInit {
  protected readonly store = inject(SkiInstructorsStore);
  private readonly lookup = inject(SkiLookupStore);

  protected readonly licenseTypes = SS_LICENSE_TYPES;
  protected readonly retentionModes = SS_RETENTION_MODES;
  protected readonly regimes = SS_REGIMES;
  protected readonly kinds = SS_AVAILABILITY_KINDS;
  protected readonly toNumber = toNumber;

  protected readonly disciplines = () => this.lookup.reference()?.disciplines ?? [];
  protected readonly languages = () =>
    this.lookup.reference()?.languages ?? ['IT', 'DE', 'FR', 'EN'];

  protected readonly feedback = signal<SsFeedback | null>(null);
  protected readonly formError = signal<SsFeedback | null>(null);
  protected readonly formOpen = signal(false);
  protected editing: SsInstructor | null = null;
  protected form: InstructorForm = blankForm();

  protected search = '';
  protected disciplineFilter: string | null = null;
  protected languageFilter: string | null = null;

  protected slotDate = '';
  protected slotStart = '08:00';
  protected slotEnd = '12:00';
  protected slotKind: SsAvailabilityKind = 'BLACKOUT';
  protected slotNote = '';

  async ngOnInit(): Promise<void> {
    await this.lookup.load();
    await this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.load({
      search: this.search,
      discipline: this.disciplineFilter ?? undefined,
      language: this.languageFilter ?? undefined,
    });
  }

  protected canSave(): boolean {
    return (
      this.form.first_name.trim() !== '' &&
      this.form.last_name.trim() !== '' &&
      this.form.languages.length > 0 &&
      this.form.disciplines.length > 0
    );
  }

  protected openForm(instructor: SsInstructor | null): void {
    this.editing = instructor;
    this.formError.set(null);
    this.form =
      instructor === null
        ? {
            ...blankForm(),
            retention_mode: this.lookup.reference()?.settings.default_retention_mode ?? 'PERCENT',
            retention_value: toNumber(
              this.lookup.reference()?.settings.default_retention_value ?? 10,
            ),
          }
        : {
            first_name: instructor.first_name,
            last_name: instructor.last_name,
            email: instructor.email ?? '',
            phone: instructor.phone ?? '',
            license_type: instructor.license_type,
            license_number: instructor.license_number ?? '',
            license_valid_until: instructor.license_valid_until ?? '',
            hourly_rate: toNumber(instructor.hourly_rate),
            retention_mode: instructor.retention_mode,
            retention_value: toNumber(instructor.retention_value),
            collaboration_regime: instructor.collaboration_regime,
            withholding_percent: toNumber(instructor.withholding_percent),
            max_weekly_hours:
              instructor.max_weekly_hours === null ? null : toNumber(instructor.max_weekly_hours),
            is_active: instructor.is_active,
            languages: instructor.languages.map((language) => language.code),
            disciplines: [...instructor.disciplines],
            notes: instructor.notes ?? '',
          };
    this.formOpen.set(true);
  }

  protected payload(): SsInstructorPayload {
    const form = this.form;
    return {
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email === '' ? null : form.email,
      phone: form.phone === '' ? null : form.phone,
      license_type: form.license_type,
      license_number: form.license_number === '' ? null : form.license_number,
      license_valid_until: form.license_valid_until === '' ? null : form.license_valid_until,
      hourly_rate: form.hourly_rate,
      retention_mode: form.retention_mode,
      retention_value: form.retention_value,
      collaboration_regime: form.collaboration_regime,
      withholding_percent: form.withholding_percent,
      max_weekly_hours: form.max_weekly_hours,
      is_active: form.is_active,
      notes: form.notes === '' ? null : form.notes,
      languages: form.languages.map((code) => ({ code: code.toUpperCase(), proficiency: null })),
      disciplines: form.disciplines,
    };
  }

  protected async save(): Promise<void> {
    const outcome = await this.store.save(this.payload(), this.editing?.id ?? null);
    if (!outcome.ok) {
      this.formError.set(feedbackOf(outcome, ''));
      return;
    }
    this.formOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.instructorSaved'));
    await this.lookup.load(true);
    await this.reload();
  }

  protected async remove(instructor: SsInstructor): Promise<void> {
    const outcome = await this.store.remove(instructor.id);
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.instructorDeleted'));
    await this.reload();
  }

  protected openAvailability(instructor: SsInstructor): Promise<void> {
    return this.store.open(instructor.id);
  }

  protected async addAvailability(instructor: SsInstructor): Promise<void> {
    const outcome = await this.store.addAvailability(instructor.id, {
      slot_date: this.slotDate,
      start_time: this.slotStart,
      end_time: this.slotEnd,
      kind: this.slotKind,
      note: this.slotNote === '' ? null : this.slotNote,
    });
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.availabilitySaved'));
    await this.store.open(instructor.id);
  }

  protected async removeAvailability(instructor: SsInstructor, id: string): Promise<void> {
    const outcome = await this.store.removeAvailability(id);
    this.feedback.set(feedbackOf(outcome, 'skiSchool.message.availabilityRemoved'));
    await this.store.open(instructor.id);
  }
}
