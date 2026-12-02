import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { I18nService } from '@core/i18n/i18n.service';
import { applyFieldErrors } from '../../core/supplier-api-error';
import { SupplierFormErrors } from '../../core/supplier-form-errors';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierSessionService } from '../../core/supplier-session.service';
import { SupplierTranslatePipe, SupplierTranslator } from '../../core/supplier-translator.service';
import {
  SUPPLIER_ORG_ROLES,
  SupplierOrgRole,
  SupplierPortalUser,
} from '../../domain/auth.model';
import { TeamStore } from '../../state/team-security.stores';
import { userStatusColor } from '../../ui/colors';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

/**
 * `/supplier-area/team`: the colleagues of the supplier organisation (owners and administrators only): invite, change
 * the role, suspend and reactivate. Only an owner creates, changes or suspends owners; nobody suspends themselves.
 */
@Component({
  selector: 'app-supplier-team-page',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    SupplierTranslatePipe,
    SupplierStateComponent,
    SupplierTagComponent,
  ],
  providers: [TeamStore],
  template: `
    <h1>{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.TITLE' | st }}</h1>

    <section class="panel" aria-labelledby="team-invite-title">
      <h2 id="team-invite-title">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.INVITE' | st }}</h2>
      @if (inviteError(); as message) {
        <nz-alert nzType="error" nzShowIcon role="alert" [nzMessage]="message" />
      }
      <form [formGroup]="inviteForm" (ngSubmit)="invite()" novalidate>
        <label for="team-name">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.NAME' | st }}</label>
        <input nz-input id="team-name" maxlength="150" formControlName="name" />
        @if (formErrors.of(inviteForm.controls.name); as message) {
          <div class="field-error" role="alert">{{ message }}</div>
        }

        <label for="team-email">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.EMAIL' | st }}</label>
        <input nz-input id="team-email" type="email" maxlength="255" formControlName="email" />
        @if (formErrors.of(inviteForm.controls.email); as message) {
          <div class="field-error" role="alert">{{ message }}</div>
        }

        <label for="team-role">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.ROLE' | st }}</label>
        <nz-select nzId="team-role" formControlName="orgRole">
          @for (role of assignableRoles(); track role) {
            <nz-option [nzValue]="role" [nzLabel]="'SUPPLIER_QUALIFICATION.PORTAL.ROLE.' + role | st" />
          }
        </nz-select>

        <label for="team-locale">{{ 'SUPPLIER_AREA.LANGUAGE' | st }}</label>
        <nz-select nzId="team-locale" formControlName="locale">
          @for (language of i18n.languages; track language.code) {
            <nz-option [nzValue]="language.code" [nzLabel]="language.flag + ' ' + language.label" />
          }
        </nz-select>

        <button nz-button nzType="primary" type="submit" [nzLoading]="store.busy() === 'new'">
          {{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.INVITE' | st }}
        </button>
      </form>
    </section>

    <app-supplier-state
      [loading]="store.loading()"
      [error]="store.error()"
      [empty]="store.users().length === 0"
      (retry)="store.load()"
    >
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.NAME' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.EMAIL' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.ROLE' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.STATUS' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.TWO_FACTOR' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.LAST_LOGIN' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.ACTIONS' | st }}</th>
            </tr>
          </thead>
          <tbody>
            @for (user of store.users(); track user.id) {
              <tr [attr.data-user]="user.email">
                <td>{{ user.name }}</td>
                <td>{{ user.email }}</td>
                <td>
                  <label class="sr-only" [for]="'team-role-' + user.id">
                    {{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.ROLE' | st }} {{ user.name }}
                  </label>
                  <nz-select
                    [nzId]="'team-role-' + user.id"
                    [ngModel]="user.orgRole"
                    [nzDisabled]="!canChange(user) || store.busy() === user.id"
                    (ngModelChange)="changeRole(user, $event)"
                    style="min-width: 160px"
                  >
                    @for (role of roleOptionsFor(user); track role) {
                      <nz-option [nzValue]="role" [nzLabel]="'SUPPLIER_QUALIFICATION.PORTAL.ROLE.' + role | st" />
                    }
                  </nz-select>
                </td>
                <td>
                  <app-supplier-tag
                    prefix="SUPPLIER_QUALIFICATION.PORTAL.USER_STATUS"
                    [value]="user.status"
                    [color]="statusColor(user.status)"
                  />
                </td>
                <td>
                  {{
                    (user.twoFactorEnabled
                      ? 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.ENABLED'
                      : 'SUPPLIER_QUALIFICATION.PORTAL.TWO_FACTOR.DISABLED'
                    ) | st
                  }}
                </td>
                <td>{{ fmt.dateTime(user.lastLoginAt) }}</td>
                <td>
                  @if (canChange(user)) {
                    @if (user.status === 'SUSPENDED') {
                      <button
                        nz-button
                        nzSize="small"
                        type="button"
                        [nzLoading]="store.busy() === user.id"
                        (click)="reactivate(user)"
                      >
                        {{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.REACTIVATE' | st }}
                      </button>
                    } @else {
                      <button
                        nz-button
                        nzDanger
                        nzSize="small"
                        type="button"
                        [nzLoading]="store.busy() === user.id"
                        (click)="suspend(user)"
                      >
                        {{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.SUSPEND' | st }}
                      </button>
                    }
                  }
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </app-supplier-state>
  `,
  styles: `
    h1 {
      margin-bottom: 16px;
      font-size: 22px;
    }
    .panel {
      margin-bottom: 16px;
      padding: 16px;
      background: #fff;
      border-radius: 8px;
      display: grid;
      gap: 8px;
    }
    form {
      display: grid;
      gap: 8px;
      max-width: 420px;
    }
    .table-wrap {
      overflow-x: auto;
      background: #fff;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 8px;
      text-align: left;
      vertical-align: top;
      border-bottom: 1px solid #f0f0f0;
    }
    .field-error {
      color: #cf1322;
      font-size: 13px;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  `,
})
export class SupplierTeamPageComponent implements OnInit {
  protected readonly store = inject(TeamStore);
  protected readonly i18n = inject(I18nService);
  protected readonly formErrors = inject(SupplierFormErrors);
  protected readonly fmt = inject(SupplierFormat);
  private readonly session = inject(SupplierSessionService);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);

  protected readonly statusColor = userStatusColor;
  protected readonly inviteError = signal<string | null>(null);

  /** Only an owner may create, change or suspend owners. */
  protected readonly assignableRoles = computed<readonly SupplierOrgRole[]>(() =>
    this.session.user()?.orgRole === 'OWNER' ? SUPPLIER_ORG_ROLES : SUPPLIER_ORG_ROLES.filter((role) => role !== 'OWNER'),
  );

  protected readonly inviteForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(150)] }),
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(255)],
    }),
    orgRole: new FormControl<SupplierOrgRole>('ACCOUNTING', { nonNullable: true }),
    locale: new FormControl(this.i18n.currentLanguage(), { nonNullable: true }),
  });

  ngOnInit(): void {
    void this.store.load();
  }

  protected isSelf(user: SupplierPortalUser): boolean {
    return this.session.user()?.id === user.id;
  }

  /** Nobody changes themselves here, and only an owner touches an owner. */
  protected canChange(user: SupplierPortalUser): boolean {
    if (this.isSelf(user)) {
      return false;
    }
    return user.orgRole !== 'OWNER' || this.session.user()?.orgRole === 'OWNER';
  }

  protected roleOptionsFor(user: SupplierPortalUser): readonly SupplierOrgRole[] {
    const roles = this.assignableRoles();
    return roles.includes(user.orgRole) ? roles : [user.orgRole, ...roles];
  }

  protected async invite(): Promise<void> {
    this.inviteError.set(null);
    this.inviteForm.markAllAsTouched();
    if (this.inviteForm.invalid || this.store.busy() !== null) {
      return;
    }
    const value = this.inviteForm.getRawValue();
    const outcome = await this.store.invite({
      name: value.name,
      email: value.email,
      orgRole: value.orgRole,
      locale: value.locale,
    });
    if (outcome.ok) {
      this.inviteForm.reset({ name: '', email: '', orgRole: 'ACCOUNTING', locale: this.i18n.currentLanguage() });
      this.message.success(this.translator.t('SUPPLIER_AREA.TEAM.INVITED'));
      return;
    }
    const unmapped = applyFieldErrors(this.inviteForm, outcome.error);
    this.inviteError.set(unmapped[0] ?? outcome.message);
  }

  protected async changeRole(user: SupplierPortalUser, role: SupplierOrgRole): Promise<void> {
    if (role === user.orgRole) {
      return;
    }
    const outcome = await this.store.update(user.id, { orgRole: role });
    if (!outcome.ok) {
      this.message.error(outcome.message);
      await this.store.load();
    }
  }

  protected async suspend(user: SupplierPortalUser): Promise<void> {
    const outcome = await this.store.suspend(user.id);
    if (!outcome.ok) {
      this.message.error(outcome.message);
    }
  }

  protected async reactivate(user: SupplierPortalUser): Promise<void> {
    const outcome = await this.store.reactivate(user.id);
    if (!outcome.ok) {
      this.message.error(outcome.message);
    }
  }
}
