import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  PermissionsService,
  PS_AVAILABILITY_STATUSES,
  PS_COMPLIANCE_LEVELS,
  PS_DOCUMENT_TYPES,
  PS_JURISDICTION_PROFILES,
  PS_QUALIFICATIONS,
  PS_VERIFICATION_STATUSES,
  PsComplianceLevel,
  PsGuard,
  PsGuardPayload,
  PsLicense,
  PsLicensePayload,
  PsMatrixDocument,
  PsMatrixRow,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PsGuardsStore } from './private-security.stores';
import {
  complianceColor,
  feedbackOf,
  PS_MODULE_GUARDS,
  PS_MODULE_LICENSES,
  PsFeedback,
  verificationColor,
} from './private-security.util';

/** Draft of the guard form; `id` is null for a new guard. */
export interface PsGuardDraft extends PsGuardPayload {
  id: string | null;
  badge_number: string;
  full_name: string;
  qualification: NonNullable<PsGuardPayload['qualification']>;
  jurisdiction_profile: NonNullable<PsGuardPayload['jurisdiction_profile']>;
  availability_status: NonNullable<PsGuardPayload['availability_status']>;
  is_active: boolean;
}

export function blankGuard(): PsGuardDraft {
  return {
    id: null,
    badge_number: '',
    full_name: '',
    qualification: 'armed_gpg',
    jurisdiction_profile: 'IT_DM_269_2010',
    weapon_serial: null,
    weapon_caliber: null,
    radio_terminal_id: null,
    availability_status: 'available',
    is_active: true,
  };
}

/** Payload of a guard draft: an unarmed guard carries no weapon. */
export function guardPayload(draft: PsGuardDraft): PsGuardPayload {
  const armed = draft.qualification === 'armed_gpg';
  return {
    badge_number: draft.badge_number.trim(),
    full_name: draft.full_name.trim(),
    qualification: draft.qualification,
    jurisdiction_profile: draft.jurisdiction_profile,
    weapon_serial: armed ? draft.weapon_serial || null : null,
    weapon_caliber: armed ? draft.weapon_caliber || null : null,
    radio_terminal_id: draft.radio_terminal_id || null,
    availability_status: draft.availability_status,
    is_active: draft.is_active,
  };
}

/** Draft of the form of a regulatory document; `id` is null for a new document. */
export interface PsLicenseDraft {
  id: string | null;
  document_type: NonNullable<PsLicensePayload['document_type']>;
  document_number: string;
  issuing_authority: string;
  issue_date: string;
  expiry_date: string;
  grace_days: number;
  verification_status: NonNullable<PsLicensePayload['verification_status']>;
  notes: string;
}

export function blankLicense(): PsLicenseDraft {
  return {
    id: null,
    document_type: 'prefectural_decree',
    document_number: '',
    issuing_authority: '',
    issue_date: '',
    expiry_date: '',
    grace_days: 0,
    verification_status: 'valid',
    notes: '',
  };
}

export function licenseDraftOf(license: PsLicense): PsLicenseDraft {
  return {
    id: license.id,
    document_type: license.document_type,
    document_number: license.document_number ?? '',
    issuing_authority: license.issuing_authority ?? '',
    issue_date: license.issue_date ?? '',
    expiry_date: license.expiry_date,
    grace_days: license.grace_days,
    verification_status: license.stored_status,
    notes: license.notes ?? '',
  };
}

export function licensePayload(draft: PsLicenseDraft): PsLicensePayload {
  return {
    document_type: draft.document_type,
    document_number: draft.document_number.trim() || null,
    issuing_authority: draft.issuing_authority.trim() || null,
    issue_date: draft.issue_date || null,
    expiry_date: draft.expiry_date,
    grace_days: draft.grace_days,
    verification_status: draft.verification_status,
    notes: draft.notes.trim() || null,
  };
}

/** The documents that decide the level of a guard in the matrix columns. */
const MATRIX_TYPES = PS_DOCUMENT_TYPES;

/**
 * GPG roster and the firearm / decree expiry ledger: every guard with the compliance badge (a guard with an expired mandatory credential is BLOCKED),
 * the drawer of the regulatory documents (prefectural decree, firearm carry licence, medical certificate, shooting range qualification) with the days
 * remaining, and the expiry matrix of the whole roster.
 */
@Component({
  selector: 'app-ps-guards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [PsGuardsStore],
  styleUrl: './private-security.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.PRIVATE_SECURITY_GUARDS' | translate"
      [subtitle]="'PRIVATE_SECURITY.UI.guards.subtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('PRIVATE_SECURITY.UI.error.unknown' | translate)"
      ></nz-alert>
    }

    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type === 'success' ? 'success' : 'error'"
        nzShowIcon
        nzCloseable
        [nzMessage]="f.text ?? (f.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }

    <nz-tabs (nzSelectedIndexChange)="onTab($event)">
      <nz-tab [nzTitle]="'PRIVATE_SECURITY.UI.guards.roster' | translate">
        <div class="toolbar">
          <label class="field grow" for="ps-guard-search">
            <span>{{ 'PRIVATE_SECURITY.UI.filter.search' | translate }}</span>
            <input
              nz-input
              id="ps-guard-search"
              data-test="guard-search"
              [ngModel]="search()"
              (ngModelChange)="onSearch($event)"
            />
          </label>
          <label class="field" for="ps-guard-level">
            <span>{{ 'PRIVATE_SECURITY.UI.column.compliance' | translate }}</span>
            <nz-select
              nzId="ps-guard-level"
              nzAllowClear
              [nzPlaceHolder]="'PRIVATE_SECURITY.UI.filter.all' | translate"
              [ngModel]="levelFilter()"
              (ngModelChange)="levelFilter.set($event ?? null)"
            >
              @for (level of levels; track level) {
                <nz-option
                  [nzValue]="level"
                  [nzLabel]="'PRIVATE_SECURITY.V.compliance_level.' + level | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <span class="spacer"></span>
          @if (canManage()) {
            <button nz-button nzType="primary" data-test="new-guard" (click)="newGuard()">
              {{ 'PRIVATE_SECURITY.UI.guards.newGuard' | translate }}
            </button>
          }
        </div>

        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #table
            nzSize="small"
            [nzData]="rows()"
            [nzShowPagination]="rows().length > 20"
            [nzPageSize]="20"
            [nzNoResult]="'PRIVATE_SECURITY.UI.empty.guards' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'PRIVATE_SECURITY.UI.column.badge' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.guard' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.qualification' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.profile' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.availability' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.compliance' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (guard of table.data; track guard.id) {
                <tr data-test="guard-row">
                  <td>{{ guard.badge_number }}</td>
                  <td>{{ guard.full_name }}</td>
                  <td>{{ 'PRIVATE_SECURITY.V.qualification.' + guard.qualification | translate }}</td>
                  <td>{{ 'PRIVATE_SECURITY.V.jurisdiction_profile.' + guard.jurisdiction_profile | translate }}</td>
                  <td>{{ 'PRIVATE_SECURITY.V.availability_status.' + guard.availability_status | translate }}</td>
                  <td>
                    <nz-tag data-test="compliance-badge" [nzColor]="levelColor(guard.compliance_level)">{{
                      'PRIVATE_SECURITY.V.compliance_level.' + guard.compliance_level | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    <button nz-button nzSize="small" data-test="open-ledger" (click)="openLedger(guard)">
                      {{ 'PRIVATE_SECURITY.UI.guards.documents' | translate }}
                    </button>
                    @if (canManage()) {
                      <button nz-button nzSize="small" data-test="edit-guard" (click)="editGuard(guard)">
                        {{ 'PRIVATE_SECURITY.UI.action.edit' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'PRIVATE_SECURITY.UI.guards.matrix' | translate">
        <nz-table
          #matrixTable
          nzSize="small"
          nzTableLayout="auto"
          [nzData]="store.matrix()"
          [nzShowPagination]="false"
          [nzNoResult]="'PRIVATE_SECURITY.UI.empty.guards' | translate"
        >
          <thead>
            <tr>
              <th>{{ 'PRIVATE_SECURITY.UI.column.guard' | translate }}</th>
              <th>{{ 'PRIVATE_SECURITY.UI.column.compliance' | translate }}</th>
              @for (type of matrixTypes; track type) {
                <th>{{ 'PRIVATE_SECURITY.V.document_type.' + type | translate }}</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of matrixTable.data; track row.guard_id) {
              <tr data-test="matrix-row">
                <td>{{ row.full_name }} <small class="hint">{{ row.badge_number }}</small></td>
                <td>
                  <nz-tag [nzColor]="levelColor(row.level)">{{
                    'PRIVATE_SECURITY.V.compliance_level.' + row.level | translate
                  }}</nz-tag>
                </td>
                @for (type of matrixTypes; track type) {
                  <td>
                    @if (cell(row, type); as document) {
                      <nz-tag [nzColor]="statusColor(document.status)">{{ document.expiry_date }}</nz-tag>
                      <small [class]="daysClass(document.days_remaining)">{{
                        'PRIVATE_SECURITY.UI.guards.daysLeft' | translate: { days: document.days_remaining }
                      }}</small>
                    } @else {
                      <span class="hint">—</span>
                    }
                  </td>
                }
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-drawer
      nzPlacement="right"
      [nzWidth]="760"
      [nzVisible]="ledgerOpen()"
      [nzTitle]="ledgerTitle()"
      (nzOnClose)="closeLedger()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selected(); as guard) {
          @if (guard.compliance_level === 'blocked') {
            <nz-alert
              class="blocked-banner"
              data-test="blocked-banner"
              nzType="error"
              nzShowIcon
              [nzMessage]="'PRIVATE_SECURITY.UI.guards.blockedTitle' | translate"
              [nzDescription]="'PRIVATE_SECURITY.UI.guards.blockedHelp' | translate"
            ></nz-alert>
          }

          @if (ledgerFeedback(); as f) {
            <nz-alert
              class="feedback"
              data-test="ledger-feedback"
              [nzType]="f.type === 'success' ? 'success' : 'error'"
              nzShowIcon
              [nzMessage]="f.text ?? (f.key | translate)"
            ></nz-alert>
          }

          <nz-table
            #licenses
            nzSize="small"
            [nzData]="guard.licenses ?? []"
            [nzShowPagination]="false"
            [nzNoResult]="'PRIVATE_SECURITY.UI.empty.documents' | translate"
          >
            <thead>
              <tr>
                <th>{{ 'PRIVATE_SECURITY.UI.column.document' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.number' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.expiry' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.daysLeft' | translate }}</th>
                <th>{{ 'PRIVATE_SECURITY.UI.column.status' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (license of licenses.data; track license.id) {
                <tr data-test="license-row">
                  <td>{{ 'PRIVATE_SECURITY.V.document_type.' + license.document_type | translate }}</td>
                  <td>{{ license.document_number ?? '—' }}</td>
                  <td>{{ license.expiry_date }}</td>
                  <td [class]="daysClass(license.days_remaining)">{{ license.days_remaining }}</td>
                  <td>
                    <nz-tag [nzColor]="statusColor(license.verification_status)">{{
                      'PRIVATE_SECURITY.V.verification_status.' + license.verification_status | translate
                    }}</nz-tag>
                  </td>
                  <td>
                    @if (canLicenses()) {
                      <button nz-button nzSize="small" data-test="edit-license" (click)="editLicense(license)">
                        {{ 'PRIVATE_SECURITY.UI.action.edit' | translate }}
                      </button>
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        nz-popconfirm
                        [nzPopconfirmTitle]="'PRIVATE_SECURITY.UI.confirm.delete' | translate"
                        (nzOnConfirm)="removeLicense(guard.id, license.id)"
                      >
                        {{ 'PRIVATE_SECURITY.UI.action.delete' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>

          @if (canLicenses()) {
            <h4 class="section-title">
              {{
                (license().id === null
                  ? 'PRIVATE_SECURITY.UI.guards.addDocument'
                  : 'PRIVATE_SECURITY.UI.guards.editDocument') | translate
              }}
            </h4>
            <div class="form-grid">
              <label class="field" for="ps-lic-type">
                <span>{{ 'PRIVATE_SECURITY.UI.column.document' | translate }} *</span>
                <nz-select
                  nzId="ps-lic-type"
                  [ngModel]="license().document_type"
                  (ngModelChange)="patchLicense({ document_type: $event })"
                >
                  @for (type of documentTypes; track type) {
                    <nz-option
                      [nzValue]="type"
                      [nzLabel]="'PRIVATE_SECURITY.V.document_type.' + type | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="ps-lic-number">
                <span>{{ 'PRIVATE_SECURITY.UI.column.number' | translate }}</span>
                <input
                  nz-input
                  id="ps-lic-number"
                  [ngModel]="license().document_number"
                  (ngModelChange)="patchLicense({ document_number: $event })"
                />
              </label>
              <label class="field" for="ps-lic-authority">
                <span>{{ 'PRIVATE_SECURITY.UI.field.issuingAuthority' | translate }}</span>
                <input
                  nz-input
                  id="ps-lic-authority"
                  [ngModel]="license().issuing_authority"
                  (ngModelChange)="patchLicense({ issuing_authority: $event })"
                />
              </label>
              <label class="field" for="ps-lic-issue">
                <span>{{ 'PRIVATE_SECURITY.UI.field.issueDate' | translate }}</span>
                <input
                  nz-input
                  id="ps-lic-issue"
                  type="date"
                  [ngModel]="license().issue_date"
                  (ngModelChange)="patchLicense({ issue_date: $event })"
                />
              </label>
              <label class="field" for="ps-lic-expiry">
                <span>{{ 'PRIVATE_SECURITY.UI.column.expiry' | translate }} *</span>
                <input
                  nz-input
                  id="ps-lic-expiry"
                  type="date"
                  data-test="license-expiry"
                  [ngModel]="license().expiry_date"
                  (ngModelChange)="patchLicense({ expiry_date: $event })"
                />
              </label>
              <label class="field" for="ps-lic-grace">
                <span>{{ 'PRIVATE_SECURITY.UI.field.graceDays' | translate }}</span>
                <nz-input-number
                  nzId="ps-lic-grace"
                  [nzMin]="0"
                  [nzMax]="365"
                  [ngModel]="license().grace_days"
                  (ngModelChange)="patchLicense({ grace_days: $event ?? 0 })"
                ></nz-input-number>
              </label>
              <label class="field" for="ps-lic-status">
                <span>{{ 'PRIVATE_SECURITY.UI.column.status' | translate }}</span>
                <nz-select
                  nzId="ps-lic-status"
                  [ngModel]="license().verification_status"
                  (ngModelChange)="patchLicense({ verification_status: $event })"
                >
                  @for (status of statuses; track status) {
                    <nz-option
                      [nzValue]="status"
                      [nzLabel]="'PRIVATE_SECURITY.V.verification_status.' + status | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="ps-lic-notes">
                <span>{{ 'PRIVATE_SECURITY.UI.field.notes' | translate }}</span>
                <input
                  nz-input
                  id="ps-lic-notes"
                  [ngModel]="license().notes"
                  (ngModelChange)="patchLicense({ notes: $event })"
                />
              </label>
            </div>
            <div class="toolbar">
              <button
                nz-button
                nzType="primary"
                data-test="save-license"
                [disabled]="license().expiry_date === '' || saving()"
                [nzLoading]="saving()"
                (click)="saveLicense(guard.id)"
              >
                {{ 'PRIVATE_SECURITY.UI.action.save' | translate }}
              </button>
              @if (license().id !== null) {
                <button nz-button (click)="license.set(blank())">
                  {{ 'PRIVATE_SECURITY.UI.action.cancel' | translate }}
                </button>
              }
            </div>
          }
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="guardOpen()"
      [nzTitle]="'PRIVATE_SECURITY.UI.guards.guardForm' | translate"
      [nzOkText]="'PRIVATE_SECURITY.UI.action.save' | translate"
      [nzCancelText]="'PRIVATE_SECURITY.UI.action.cancel' | translate"
      [nzOkDisabled]="guard().badge_number.trim() === '' || guard().full_name.trim() === '' || saving()"
      [nzOkLoading]="saving()"
      nzWidth="680px"
      (nzOnOk)="saveGuard()"
      (nzOnCancel)="guardOpen.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="ps-guard-badge">
            <span>{{ 'PRIVATE_SECURITY.UI.column.badge' | translate }} *</span>
            <input
              nz-input
              id="ps-guard-badge"
              [ngModel]="guard().badge_number"
              (ngModelChange)="patchGuard({ badge_number: $event })"
            />
          </label>
          <label class="field" for="ps-guard-name">
            <span>{{ 'PRIVATE_SECURITY.UI.field.fullName' | translate }} *</span>
            <input
              nz-input
              id="ps-guard-name"
              [ngModel]="guard().full_name"
              (ngModelChange)="patchGuard({ full_name: $event })"
            />
          </label>
          <label class="field" for="ps-guard-qualification">
            <span>{{ 'PRIVATE_SECURITY.UI.column.qualification' | translate }}</span>
            <nz-select
              nzId="ps-guard-qualification"
              [ngModel]="guard().qualification"
              (ngModelChange)="patchGuard({ qualification: $event })"
            >
              @for (item of qualifications; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'PRIVATE_SECURITY.V.qualification.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-guard-profile">
            <span>{{ 'PRIVATE_SECURITY.UI.column.profile' | translate }}</span>
            <nz-select
              nzId="ps-guard-profile"
              [ngModel]="guard().jurisdiction_profile"
              (ngModelChange)="patchGuard({ jurisdiction_profile: $event })"
            >
              @for (item of profiles; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'PRIVATE_SECURITY.V.jurisdiction_profile.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (guard().qualification === 'armed_gpg') {
            <label class="field" for="ps-guard-weapon">
              <span>{{ 'PRIVATE_SECURITY.UI.field.weaponSerial' | translate }}</span>
              <input
                nz-input
                id="ps-guard-weapon"
                [ngModel]="guard().weapon_serial"
                (ngModelChange)="patchGuard({ weapon_serial: $event })"
              />
            </label>
            <label class="field" for="ps-guard-caliber">
              <span>{{ 'PRIVATE_SECURITY.UI.field.weaponCaliber' | translate }}</span>
              <input
                nz-input
                id="ps-guard-caliber"
                [ngModel]="guard().weapon_caliber"
                (ngModelChange)="patchGuard({ weapon_caliber: $event })"
              />
            </label>
          }
          <label class="field" for="ps-guard-radio">
            <span>{{ 'PRIVATE_SECURITY.UI.field.radioTerminal' | translate }}</span>
            <input
              nz-input
              id="ps-guard-radio"
              [ngModel]="guard().radio_terminal_id"
              (ngModelChange)="patchGuard({ radio_terminal_id: $event })"
            />
          </label>
          <label class="field" for="ps-guard-availability">
            <span>{{ 'PRIVATE_SECURITY.UI.column.availability' | translate }}</span>
            <nz-select
              nzId="ps-guard-availability"
              [ngModel]="guard().availability_status"
              (ngModelChange)="patchGuard({ availability_status: $event })"
            >
              @for (item of availabilities; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'PRIVATE_SECURITY.V.availability_status.' + item | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="ps-guard-active">
            <span>{{ 'PRIVATE_SECURITY.UI.field.active' | translate }}</span>
            <nz-switch
              nzId="ps-guard-active"
              [ngModel]="guard().is_active"
              (ngModelChange)="patchGuard({ is_active: $event })"
            ></nz-switch>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class PsGuardsComponent implements OnInit {
  protected readonly store = inject(PsGuardsStore);
  private readonly permissions = inject(PermissionsService);

  protected readonly levels = PS_COMPLIANCE_LEVELS;
  protected readonly qualifications = PS_QUALIFICATIONS;
  protected readonly profiles = PS_JURISDICTION_PROFILES;
  protected readonly availabilities = PS_AVAILABILITY_STATUSES;
  protected readonly documentTypes = PS_DOCUMENT_TYPES;
  protected readonly statuses = PS_VERIFICATION_STATUSES;
  protected readonly matrixTypes = MATRIX_TYPES;

  protected readonly search = signal('');
  protected readonly levelFilter = signal<PsComplianceLevel | null>(null);
  protected readonly feedback = signal<PsFeedback | null>(null);
  protected readonly dialogError = signal<PsFeedback | null>(null);
  protected readonly ledgerFeedback = signal<PsFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly guardOpen = signal(false);
  protected readonly ledgerOpen = signal(false);
  protected readonly guard = signal<PsGuardDraft>(blankGuard());
  protected readonly license = signal<PsLicenseDraft>(blankLicense());

  protected readonly rows = computed(() => {
    const level = this.levelFilter();
    return this.store.guards().filter((guard) => level === null || guard.compliance_level === level);
  });
  protected readonly ledgerTitle = computed(() => {
    const selected = this.store.selected();
    return selected === null ? '' : `${selected.full_name} · ${selected.badge_number}`;
  });

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): Promise<void> {
    return this.store.load();
  }

  protected canManage(): boolean {
    return this.permissions.canWrite(PS_MODULE_GUARDS);
  }

  protected canLicenses(): boolean {
    return this.permissions.canWrite(PS_MODULE_LICENSES);
  }

  protected levelColor(level: PsComplianceLevel): string {
    return complianceColor(level);
  }

  protected statusColor = verificationColor;

  protected blank = blankLicense;

  /** Color of the days left: green while comfortable, orange in the warning window, red once expired. */
  protected daysClass(days: number): string {
    return days < 0 ? 'days-over' : days <= 30 ? 'days-soon' : 'days-ok';
  }

  protected cell(row: PsMatrixRow, type: (typeof MATRIX_TYPES)[number]): PsMatrixDocument | null {
    return row.documents[type] ?? null;
  }

  protected onTab(index: number): void {
    if (index === 1) {
      void this.store.loadMatrix();
    }
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    if (this.searchTimer !== null) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(
      () => void this.store.load({ ...this.store.filters(), search: value.trim() || undefined }),
      300,
    );
  }

  protected newGuard(): void {
    this.dialogError.set(null);
    this.guard.set(blankGuard());
    this.guardOpen.set(true);
  }

  protected editGuard(guard: PsGuard): void {
    this.dialogError.set(null);
    this.guard.set({
      id: guard.id,
      badge_number: guard.badge_number,
      full_name: guard.full_name,
      qualification: guard.qualification,
      jurisdiction_profile: guard.jurisdiction_profile,
      weapon_serial: guard.weapon_serial,
      weapon_caliber: guard.weapon_caliber,
      radio_terminal_id: guard.radio_terminal_id,
      availability_status: guard.availability_status,
      is_active: guard.is_active,
    });
    this.guardOpen.set(true);
  }

  protected patchGuard(patch: Partial<PsGuardDraft>): void {
    this.guard.update((current) => ({ ...current, ...patch }));
  }

  protected async saveGuard(): Promise<void> {
    const draft = this.guard();
    this.saving.set(true);
    const outcome = await this.store.saveGuard(guardPayload(draft), draft.id);
    this.saving.set(false);
    if (outcome.ok) {
      this.guardOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.guards.saved'));
    } else {
      this.dialogError.set(feedbackOf(outcome, ''));
    }
  }

  protected async openLedger(guard: PsGuard): Promise<void> {
    this.ledgerFeedback.set(null);
    this.license.set(blankLicense());
    this.ledgerOpen.set(true);
    await this.store.select(guard.id);
  }

  protected closeLedger(): void {
    this.ledgerOpen.set(false);
    void this.store.select(null);
  }

  protected patchLicense(patch: Partial<PsLicenseDraft>): void {
    this.license.update((current) => ({ ...current, ...patch }));
  }

  protected editLicense(license: PsLicense): void {
    this.license.set(licenseDraftOf(license));
  }

  protected async saveLicense(guardId: string): Promise<void> {
    const draft = this.license();
    this.saving.set(true);
    const outcome = await this.store.saveLicense(guardId, licensePayload(draft), draft.id);
    this.saving.set(false);
    this.ledgerFeedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.guards.documentSaved'));
    if (outcome.ok) {
      this.license.set(blankLicense());
    }
  }

  protected async removeLicense(guardId: string, licenseId: string): Promise<void> {
    const outcome = await this.store.deleteLicense(guardId, licenseId);
    this.ledgerFeedback.set(feedbackOf(outcome, 'PRIVATE_SECURITY.UI.guards.documentRemoved'));
  }
}
