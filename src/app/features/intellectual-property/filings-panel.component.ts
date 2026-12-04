import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  IntellectualPropertyApiService,
  IP_MARK_TYPES,
  IP_NICE_CLASSES,
  IP_OFFICES,
  IP_OPPOSITION_STATUSES,
  IP_STATUSES,
  IpFamily,
  IpFiling,
  IpFilingPayload,
  PermissionsService,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { EntityPickerComponent } from './entity-picker.component';
import { IpFeedbackService } from './ip-feedback.service';
import { IpLookupsService } from './ip-lookups.service';
import {
  blankToNull,
  COUNTRY_CODES,
  INTELLECTUAL_PROPERTY_MODULE,
  OFFICE_COUNTRY,
  supportsNiceClasses,
} from './intellectual-property.util';

/**
 * National and regional filings of a family: the register of applications and grants with the office, the Nice classes of a
 * trademark, the watch service and the opposition tracker, the patent attorney and the link to the intangible asset.
 */
@Component({
  selector: 'app-ip-filings-panel',
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    EntityPickerComponent,
    NzButtonModule,
    NzCheckboxModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  styleUrl: './ip-forms.scss',
  template: `
    @if (canWrite) {
      <div class="toolbar">
        <button nz-button nzType="primary" type="button" (click)="openNew()">
          {{ 'intellectualProperty.action.newFiling' | translate }}
        </button>
      </div>
    }

    <nz-spin [nzSpinning]="loading()">
      <nz-table #table nzSize="small" [nzData]="filings()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th scope="col">{{ 'intellectualProperty.column.office' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.column.application' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.filingDate' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.status' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.field.expirationDate' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.column.opposition' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>
                {{ 'intellectualProperty.office.' + row.jurisdiction_office | translate }}
                <small class="muted">{{ row.country_code }}</small>
              </td>
              <th scope="row">
                {{ row.application_number }}
                @if (row.registration_grant_number) {
                  <small class="muted">{{ row.registration_grant_number }}</small>
                }
                @if (row.watch_service_active) {
                  <nz-tag nzColor="cyan">{{
                    'intellectualProperty.field.watchService' | translate
                  }}</nz-tag>
                }
                @if (row.intangible_asset_id) {
                  <nz-tag nzColor="purple">{{
                    'intellectualProperty.filing.assetLinked' | translate
                  }}</nz-tag>
                }
              </th>
              <td>{{ row.filing_date }}</td>
              <td>{{ 'intellectualProperty.status.' + row.status | translate }}</td>
              <td>{{ row.expiration_date }}</td>
              <td>
                @if (row.opposition_status !== 'NONE') {
                  <nz-tag nzColor="orange">{{
                    'intellectualProperty.opposition.' + row.opposition_status | translate
                  }}</nz-tag>
                }
                {{ row.opposition_deadline }}
              </td>
              <td class="actions">
                @if (canWrite) {
                  <button nz-button nzSize="small" type="button" (click)="openEdit(row)">
                    {{ 'intellectualProperty.action.edit' | translate }}
                  </button>
                  <button nz-button nzSize="small" type="button" (click)="openAsset(row)">
                    {{ 'intellectualProperty.action.linkAsset' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    (click)="confirmDelete(row)"
                  >
                    {{ 'intellectualProperty.action.delete' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && filings().length === 0) {
        <nz-empty [nzNotFoundContent]="'intellectualProperty.filing.empty' | translate"></nz-empty>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="formOpen()"
      [nzWidth]="880"
      [nzFooter]="null"
      [nzTitle]="
        (editingId()
          ? 'intellectualProperty.filing.formTitleEdit'
          : 'intellectualProperty.filing.formTitleNew'
        ) | translate
      "
      (nzOnCancel)="formOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <form [formGroup]="form" (ngSubmit)="save()">
          <div class="grid">
            <label class="field" for="ipfi-office">
              <span>{{ 'intellectualProperty.field.office' | translate }}</span>
              <nz-select
                nzId="ipfi-office"
                formControlName="jurisdiction_office"
                (ngModelChange)="onOffice($event)"
              >
                @for (office of offices; track office) {
                  <nz-option
                    [nzValue]="office"
                    [nzLabel]="'intellectualProperty.office.' + office | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="ipfi-country">
              <span>{{ 'intellectualProperty.field.country' | translate }}</span>
              <nz-select nzId="ipfi-country" nzShowSearch formControlName="country_code">
                @for (code of countries; track code) {
                  <nz-option [nzValue]="code" [nzLabel]="code"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="ipfi-application">
              <span>{{ 'intellectualProperty.field.applicationNumber' | translate }}</span>
              <input
                nz-input
                id="ipfi-application"
                formControlName="application_number"
                maxlength="80"
              />
            </label>
            <label class="field" for="ipfi-filing-date">
              <span>{{ 'intellectualProperty.field.filingDate' | translate }}</span>
              <input nz-input id="ipfi-filing-date" type="date" formControlName="filing_date" />
            </label>
            <label class="field" for="ipfi-publication-number">
              <span>{{ 'intellectualProperty.field.publicationNumber' | translate }}</span>
              <input
                nz-input
                id="ipfi-publication-number"
                formControlName="publication_number"
                maxlength="80"
              />
            </label>
            <label class="field" for="ipfi-publication-date">
              <span>{{ 'intellectualProperty.field.publicationDate' | translate }}</span>
              <input
                nz-input
                id="ipfi-publication-date"
                type="date"
                formControlName="publication_date"
              />
            </label>
            <label class="field" for="ipfi-grant-number">
              <span>{{ 'intellectualProperty.field.grantNumber' | translate }}</span>
              <input
                nz-input
                id="ipfi-grant-number"
                formControlName="registration_grant_number"
                maxlength="80"
              />
            </label>
            <label class="field" for="ipfi-grant-date">
              <span>{{ 'intellectualProperty.field.grantDate' | translate }}</span>
              <input
                nz-input
                id="ipfi-grant-date"
                type="date"
                formControlName="registration_grant_date"
              />
            </label>
            <label class="field" for="ipfi-expiration">
              <span>{{ 'intellectualProperty.field.expirationDate' | translate }}</span>
              <input nz-input id="ipfi-expiration" type="date" formControlName="expiration_date" />
            </label>
            <label class="field" for="ipfi-status">
              <span>{{ 'intellectualProperty.field.status' | translate }}</span>
              <nz-select nzId="ipfi-status" formControlName="status">
                @for (status of statuses; track status) {
                  <nz-option
                    [nzValue]="status"
                    [nzLabel]="'intellectualProperty.status.' + status | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="ipfi-opposition-status">
              <span>{{ 'intellectualProperty.field.oppositionStatus' | translate }}</span>
              <nz-select nzId="ipfi-opposition-status" formControlName="opposition_status">
                @for (status of oppositionStatuses; track status) {
                  <nz-option
                    [nzValue]="status"
                    [nzLabel]="'intellectualProperty.opposition.' + status | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="ipfi-opposition-deadline">
              <span>{{ 'intellectualProperty.field.oppositionDeadline' | translate }}</span>
              <input
                nz-input
                id="ipfi-opposition-deadline"
                type="date"
                formControlName="opposition_deadline"
              />
            </label>
            <label class="field" for="ipfi-attorney">
              <span>{{ 'intellectualProperty.field.patentAttorney' | translate }}</span>
              <app-ip-entity-picker
                inputId="ipfi-attorney"
                [lookup]="lookups.contacts"
                [value]="form.controls.patent_attorney_contact_id.value"
                (valueChange)="form.controls.patent_attorney_contact_id.setValue($event)"
              ></app-ip-entity-picker>
            </label>
            @if (hasClasses()) {
              <label class="field" for="ipfi-mark-type">
                <span>{{ 'intellectualProperty.field.markType' | translate }}</span>
                <nz-select nzId="ipfi-mark-type" nzAllowClear formControlName="trademark_mark_type">
                  @for (type of markTypes; track type) {
                    <nz-option
                      [nzValue]="type"
                      [nzLabel]="'intellectualProperty.markType.' + type | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field span-all" for="ipfi-nice">
                <span>{{ 'intellectualProperty.field.niceClasses' | translate }}</span>
                <nz-select
                  nzId="ipfi-nice"
                  nzMode="multiple"
                  nzShowSearch
                  formControlName="nice_class_numbers"
                >
                  @for (nice of niceClasses; track nice) {
                    <nz-option
                      [nzValue]="nice"
                      [nzLabel]="nice + ' - ' + ('intellectualProperty.nice.' + nice | translate)"
                    ></nz-option>
                  }
                </nz-select>
              </label>
            }
            <div class="check">
              <label
                nz-checkbox
                formControlName="watch_service_active"
                for="ipfi-watch"
                nzId="ipfi-watch"
                >{{ 'intellectualProperty.field.watchService' | translate }}</label
              >
            </div>
            <label class="field span-all" for="ipfi-notes">
              <span>{{ 'intellectualProperty.field.notes' | translate }}</span>
              <textarea
                nz-input
                id="ipfi-notes"
                rows="2"
                formControlName="notes"
                maxlength="5000"
              ></textarea>
            </label>
          </div>
          <div class="footer">
            <button nz-button type="button" (click)="formOpen.set(false)">
              {{ 'intellectualProperty.action.cancel' | translate }}
            </button>
            <button nz-button nzType="primary" type="submit" [disabled]="form.invalid || saving()">
              {{ 'intellectualProperty.action.save' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-modal>

    <nz-modal
      [nzVisible]="assetFiling() !== null"
      [nzFooter]="null"
      [nzTitle]="'intellectualProperty.filing.assetTitle' | translate"
      (nzOnCancel)="assetFiling.set(null)"
    >
      <ng-container *nzModalContent>
        <p class="muted">{{ 'intellectualProperty.filing.assetHint' | translate }}</p>
        <label class="field" for="ipfi-asset">
          <span>{{ 'intellectualProperty.field.intangibleAsset' | translate }}</span>
          <app-ip-entity-picker
            inputId="ipfi-asset"
            [lookup]="lookups.assetsLookup"
            [value]="assetId()"
            (valueChange)="assetId.set($event)"
          ></app-ip-entity-picker>
        </label>
        <div class="footer">
          <button nz-button type="button" (click)="assetFiling.set(null)">
            {{ 'intellectualProperty.action.cancel' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="saving()"
            (click)="saveAsset()"
          >
            {{ 'intellectualProperty.action.save' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class FilingsPanelComponent {
  private readonly api = inject(IntellectualPropertyApiService);
  private readonly feedback = inject(IpFeedbackService);
  private readonly modal = inject(NzModalService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly lookups = inject(IpLookupsService);

  readonly familyId = input.required<string>();

  readonly canWrite = inject(PermissionsService).canWrite(INTELLECTUAL_PROPERTY_MODULE);
  readonly offices = IP_OFFICES;
  readonly statuses = IP_STATUSES;
  readonly oppositionStatuses = IP_OPPOSITION_STATUSES;
  readonly markTypes = IP_MARK_TYPES;
  readonly niceClasses = IP_NICE_CLASSES;
  readonly countries = COUNTRY_CODES;

  readonly filings = signal<IpFiling[]>([]);
  private readonly family = signal<IpFamily | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly formOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly assetFiling = signal<IpFiling | null>(null);
  readonly assetId = signal<string | null>(null);

  /** Only the trademarks and the industrial designs carry Nice classes. */
  readonly hasClasses = computed(() => supportsNiceClasses(this.family()?.ip_type));

  readonly form = this.fb.group({
    jurisdiction_office: ['EPO' as IpFiling['jurisdiction_office'], Validators.required],
    country_code: ['EP', [Validators.required, Validators.minLength(2), Validators.maxLength(3)]],
    application_number: ['', [Validators.required, Validators.maxLength(80)]],
    filing_date: ['', Validators.required],
    publication_number: [''],
    publication_date: [''],
    registration_grant_number: [''],
    registration_grant_date: [''],
    expiration_date: [''],
    nice_class_numbers: [[] as number[]],
    trademark_mark_type: [null as IpFiling['trademark_mark_type']],
    watch_service_active: [false],
    opposition_deadline: [''],
    opposition_status: ['NONE' as IpFiling['opposition_status']],
    patent_attorney_contact_id: [null as string | null],
    status: ['FILED' as IpFiling['status']],
    notes: [''],
  });

  constructor() {
    effect(() => {
      const id = this.familyId();
      untracked(() => void this.load(id));
    });
  }

  async load(id: string = this.familyId()): Promise<void> {
    this.loading.set(true);
    try {
      const [filings, family] = await Promise.all([
        firstValueFrom(this.api.listFilings({ family_id: id })),
        firstValueFrom(this.api.getFamily(id)),
      ]);
      this.filings.set(filings.data);
      this.family.set(family.data);
    } catch {
      this.feedback.fail({
        ok: false,
        errorKey: 'intellectualProperty.error.generic',
        detail: null,
        errors: {},
      });
    } finally {
      this.loading.set(false);
    }
  }

  onOffice(office: string): void {
    const country = OFFICE_COUNTRY[office];
    if (country && !this.editingId()) {
      this.form.controls.country_code.setValue(country);
    }
  }

  openNew(): void {
    this.editingId.set(null);
    this.form.reset();
    this.formOpen.set(true);
  }

  openEdit(row: IpFiling): void {
    this.editingId.set(row.id);
    this.form.reset({
      jurisdiction_office: row.jurisdiction_office,
      country_code: row.country_code,
      application_number: row.application_number,
      filing_date: row.filing_date,
      publication_number: row.publication_number ?? '',
      publication_date: row.publication_date ?? '',
      registration_grant_number: row.registration_grant_number ?? '',
      registration_grant_date: row.registration_grant_date ?? '',
      expiration_date: row.expiration_date ?? '',
      nice_class_numbers: row.nice_class_numbers ?? [],
      trademark_mark_type: row.trademark_mark_type,
      watch_service_active: row.watch_service_active,
      opposition_deadline: row.opposition_deadline ?? '',
      opposition_status: row.opposition_status,
      patent_attorney_contact_id: row.patent_attorney_contact_id,
      status: row.status,
      notes: row.notes ?? '',
    });
    this.formOpen.set(true);
  }

  payload(): IpFilingPayload {
    const value = this.form.getRawValue();
    const classes = this.hasClasses();
    return {
      jurisdiction_office: value.jurisdiction_office,
      country_code: value.country_code.toUpperCase(),
      application_number: value.application_number.trim(),
      filing_date: value.filing_date,
      publication_number: blankToNull(value.publication_number),
      publication_date: blankToNull(value.publication_date),
      registration_grant_number: blankToNull(value.registration_grant_number),
      registration_grant_date: blankToNull(value.registration_grant_date),
      expiration_date: blankToNull(value.expiration_date),
      nice_class_numbers: classes ? value.nice_class_numbers : null,
      trademark_mark_type: classes ? value.trademark_mark_type : null,
      watch_service_active: value.watch_service_active,
      opposition_deadline: blankToNull(value.opposition_deadline),
      opposition_status: value.opposition_status,
      patent_attorney_contact_id: value.patent_attorney_contact_id,
      status: value.status,
      notes: blankToNull(value.notes),
    };
  }

  async save(): Promise<void> {
    if (this.form.invalid) {
      return;
    }
    this.saving.set(true);
    const id = this.editingId();
    const result = await this.feedback.attempt(
      id === null
        ? this.api.createFiling(this.familyId(), this.payload())
        : this.api.updateFiling(id, this.payload()),
      'intellectualProperty.message.filingSaved',
    );
    this.saving.set(false);
    if (result.data) {
      this.formOpen.set(false);
      await this.load();
    }
  }

  openAsset(row: IpFiling): void {
    this.assetId.set(row.intangible_asset_id);
    this.assetFiling.set(row);
  }

  async saveAsset(): Promise<void> {
    const filing = this.assetFiling();
    if (filing === null) {
      return;
    }
    this.saving.set(true);
    const result = await this.feedback.attempt(
      this.api.linkAsset(filing.id, this.assetId()),
      'intellectualProperty.message.assetLinked',
    );
    this.saving.set(false);
    if (result.data) {
      this.assetFiling.set(null);
      await this.load();
    }
  }

  confirmDelete(row: IpFiling): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('intellectualProperty.filing.deleteTitle', {
        number: row.application_number,
      }),
      nzContent: this.translate.instant('intellectualProperty.filing.deleteHint'),
      nzOkDanger: true,
      nzOkText: this.translate.instant('intellectualProperty.action.delete'),
      nzCancelText: this.translate.instant('intellectualProperty.action.cancel'),
      nzOnOk: async () => {
        const result = await this.feedback.attempt(
          this.api.deleteFiling(row.id),
          'intellectualProperty.message.filingDeleted',
        );
        if (result.outcome.ok) {
          await this.load();
        }
      },
    });
  }
}
