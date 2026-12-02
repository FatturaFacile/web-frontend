import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { I18nService } from '@core';
import { PORTAL_USER_ROLES, PortalUser, PortalUserRole } from '@domain/supplier-portal/qualification.models';
import { DateFormatPipe, ModalActionsDirective, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { Observable } from 'rxjs';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { PORTAL_USER_STATUS_COLORS, portalRoleKey, portalUserStatusKey } from '../shared/sp-labels';
import { QualificationStore } from './qualification.store';

/** Users of the supplier on the portal: invitation sender (the invitation mails a one-time login), suspend and reactivate. */
@Component({
  selector: 'app-portal-users-panel',
  imports: [
    DateFormatPipe,
    ModalActionsDirective,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    ProblemAlertComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    @if (!inviteVisible()) {
      <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_QUALIFICATION.ERROR." />
    }
    <div class="toolbar">
      <button nz-button nzType="primary" type="button" (click)="openInvite()" data-testid="invite-button">
        {{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.INVITE' | translate }}
      </button>
    </div>

    <nz-table #table nzSize="small" [nzData]="store.portalUsers()" [nzShowPagination]="false">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.NAME' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.EMAIL' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.ROLE' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.STATUS' | translate }}</th>
          <th>{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.LAST_LOGIN' | translate }}</th>
          <th><span class="sr-only">{{ 'COMMON.ACTIONS' | translate }}</span></th>
        </tr>
      </thead>
      <tbody>
        @for (user of table.data; track user.id) {
          <tr data-testid="portal-user-row">
            <td>{{ user.name }}</td>
            <td>{{ user.email }}</td>
            <td>{{ roleKey(user.orgRole) | translate }}</td>
            <td>
              <nz-tag [nzColor]="statusColors[user.status]">{{ statusKey(user.status) | translate }}</nz-tag>
            </td>
            <td>{{ user.lastLoginAt | appDate: 'dateTime' }}</td>
            <td class="actions">
              @if (user.status === 'SUSPENDED') {
                <button nz-button nzSize="small" type="button" (click)="reactivate(user)" data-testid="reactivate-button">
                  {{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.REACTIVATE' | translate }}
                </button>
              } @else {
                <button nz-button nzSize="small" nzDanger type="button" (click)="suspend(user)" data-testid="suspend-button">
                  {{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.SUSPEND' | translate }}
                </button>
              }
              @if (user.status === 'INVITED') {
                <button nz-button nzSize="small" type="button" (click)="resend(user)" data-testid="resend-button">
                  {{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.RESEND_INVITATION' | translate }}
                </button>
              }
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="6" class="empty">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.EMPTY' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      appModalActions
      okAction="save"
      [nzVisible]="inviteVisible()"
      [nzTitle]="'SUPPLIER_QUALIFICATION.PORTAL.USERS.INVITE' | translate"
      [nzOkDisabled]="form.invalid || store.saving()"
      (nzOnCancel)="inviteVisible.set(false)"
      (nzOnOk)="invite()"
    >
      <ng-container *nzModalContent>
        <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_QUALIFICATION.ERROR." />
        <form [formGroup]="form" class="form">
          <label for="portal-user-name">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.NAME' | translate }}</label>
          <input nz-input id="portal-user-name" formControlName="name" maxlength="190" />
          <label for="portal-user-email">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.EMAIL' | translate }}</label>
          <input nz-input id="portal-user-email" type="email" formControlName="email" maxlength="190" data-testid="invite-email" />
          @if (form.controls.email.touched && form.controls.email.invalid) {
            <small class="error">{{ 'COMMON.VALIDATION.INVALID_EMAIL' | translate }}</small>
          }
          <label for="portal-user-role">{{ 'SUPPLIER_QUALIFICATION.PORTAL.USERS.ROLE' | translate }}</label>
          <nz-select nzId="portal-user-role" formControlName="orgRole">
            @for (role of roles; track role) {
              <nz-option [nzValue]="role" [nzLabel]="roleKey(role) | translate" />
            }
          </nz-select>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .toolbar {
      display: flex;
      justify-content: flex-end;
      margin-bottom: 12px;
    }
    .actions {
      display: flex;
      gap: 6px;
    }
    .form label {
      display: block;
      margin: 12px 0 4px;
      font-weight: 600;
    }
    .error {
      color: var(--ant-color-error, #cf1322);
    }
    .empty {
      text-align: center;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class PortalUsersPanelComponent {
  readonly supplierId = input.required<string>();

  protected readonly store = inject(QualificationStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly roles = PORTAL_USER_ROLES;
  protected readonly roleKey = portalRoleKey;
  protected readonly statusKey = portalUserStatusKey;
  protected readonly statusColors = PORTAL_USER_STATUS_COLORS;
  readonly inviteVisible = signal(false);

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(190)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(190)]],
    orgRole: this.fb.control<PortalUserRole>('ACCOUNTING', Validators.required),
  });

  openInvite(): void {
    this.store.clearError();
    this.form.reset({ name: '', email: '', orgRole: 'ACCOUNTING' });
    this.inviteVisible.set(true);
  }

  invite(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.run(
      this.store.invitePortalUser(this.supplierId(), { name: value.name, email: value.email, orgRole: value.orgRole, locale: null }),
      'SUPPLIER_QUALIFICATION.PORTAL.USERS.INVITED_OK',
      () => this.inviteVisible.set(false),
    );
  }

  suspend(user: PortalUser): void {
    this.run(this.store.suspendPortalUser(user.id), 'SUPPLIER_QUALIFICATION.PORTAL.USERS.UPDATED_OK');
  }

  reactivate(user: PortalUser): void {
    this.run(this.store.reactivatePortalUser(user.id), 'SUPPLIER_QUALIFICATION.PORTAL.USERS.UPDATED_OK');
  }

  resend(user: PortalUser): void {
    this.run(this.store.resendInvitation(user.id), 'SUPPLIER_QUALIFICATION.PORTAL.USERS.SENT_OK');
  }

  private run(action: Observable<boolean>, doneKey: string, onDone?: () => void): void {
    action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ok) => {
      if (ok) {
        this.message.success(this.i18n.translate(doneKey));
        onDone?.();
      }
    });
  }
}
