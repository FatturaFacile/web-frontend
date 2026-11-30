import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CertifiedMailAccount, PermissionsService, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CertifiedMailConfigStore } from './certified-mail-config.store';
import { CERTIFIED_MAIL_MODULE } from './certified-mail.util';
import { CmAccountDrawerComponent } from './cm-account-drawer.component';

/** Certified mailboxes (Mod 306): PEC / REM and Swiss IncaMail / PrivaSphere accounts with connection health. */
@Component({
  selector: 'app-cm-accounts',
  imports: [
    DatePipe,
    PageHeaderComponent,
    TranslatePipe,
    CmAccountDrawerComponent,
    NzAlertModule,
    NzButtonModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  styleUrl: './certified-mail.scss',
  template: `
    <app-page-header
      [title]="'certifiedMail.accounts.title' | translate"
      [subtitle]="'certifiedMail.accounts.subtitle' | translate"
    />

    <div class="cmx-toolbar">
      <span class="cmx-spacer"></span>
      @if (canWrite) {
        <button nz-button nzType="primary" data-testid="cmx-account-new" (click)="edit(null)">
          {{ 'certifiedMail.accounts.new' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.error(); as error) {
        <nz-alert class="cmx-banner" nzType="error" nzShowIcon [nzMessage]="error | translate" />
      }
      <nz-table
        #table
        [nzData]="store.accounts()"
        [nzShowPagination]="false"
        data-testid="cmx-account-table"
      >
        <thead>
          <tr>
            <th scope="col">{{ 'certifiedMail.accounts.name' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.accounts.provider' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.accounts.address' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.accounts.health' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.accounts.lastSync' | translate }}</th>
            <th scope="col">{{ 'certifiedMail.deadlines.col.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (account of table.data; track account.id) {
            <tr [attr.data-testid]="'cmx-account-row-' + account.id">
              <td>
                {{ account.name }}
                @if (!account.is_active) {
                  <nz-tag>{{ 'certifiedMail.accounts.inactive' | translate }}</nz-tag>
                }
              </td>
              <td>{{ 'certifiedMail.providerType.' + account.provider_type | translate }}</td>
              <td>{{ account.address }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(account)">{{
                  'certifiedMail.connectionStatus.' + account.connection_status | translate
                }}</nz-tag>
                @if (account.last_error) {
                  <small>{{ account.last_error }}</small>
                }
              </td>
              <td>{{ account.last_sync_at | date: 'dd/MM/yyyy HH:mm' }}</td>
              <td>
                @if (canWrite) {
                  <button nz-button nzSize="small" (click)="edit(account)">
                    {{ 'certifiedMail.accounts.edit' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    [nzLoading]="store.busyId() === account.id"
                    [attr.data-testid]="'cmx-account-test-' + account.id"
                    (click)="test(account)"
                  >
                    {{ 'certifiedMail.accounts.test' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    [nzLoading]="store.busyId() === account.id"
                    (click)="sync(account)"
                  >
                    {{ 'certifiedMail.inbox.syncNow' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    [attr.data-testid]="'cmx-account-delete-' + account.id"
                    (click)="confirmDelete(account)"
                  >
                    {{ 'certifiedMail.accounts.delete' | translate }}
                  </button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="6">{{ 'certifiedMail.accounts.empty' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-cm-account-drawer
      [(open)]="drawerOpen"
      [account]="editing()"
      (saved)="store.loadAccounts()"
    />
  `,
})
export class CmAccountsComponent implements OnInit {
  protected readonly store = inject(CertifiedMailConfigStore);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);
  private readonly i18n = inject(TranslateService);
  protected readonly canWrite = inject(PermissionsService).canWrite(CERTIFIED_MAIL_MODULE);

  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<CertifiedMailAccount | null>(null);

  ngOnInit(): void {
    void this.store.loadAccounts();
  }

  protected statusColor(account: CertifiedMailAccount): string {
    return account.connection_status === 'ok'
      ? 'green'
      : account.connection_status === 'failed'
        ? 'red'
        : 'default';
  }

  protected edit(account: CertifiedMailAccount | null): void {
    this.editing.set(account);
    this.drawerOpen.set(true);
  }

  protected async test(account: CertifiedMailAccount): Promise<void> {
    const outcome = await this.store.testConnection(account.id);
    if (outcome.ok && outcome.data?.ok) {
      this.message.success(this.i18n.translate('certifiedMail.accounts.testOk'));
    } else {
      this.message.error(
        outcome.data?.message ??
          this.i18n.translate(outcome.error ?? 'certifiedMail.accounts.testFailed'),
      );
    }
  }

  protected async sync(account: CertifiedMailAccount): Promise<void> {
    const outcome = await this.store.syncAccount(account.id);
    if (outcome.ok && outcome.data !== null) {
      this.message.success(
        this.i18n.translate('certifiedMail.inbox.synced', { count: outcome.data.new_messages }),
      );
    } else {
      this.message.error(this.i18n.translate(outcome.error ?? 'certifiedMail.error.sync'));
    }
  }

  protected confirmDelete(account: CertifiedMailAccount): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('certifiedMail.accounts.deleteTitle', { name: account.name }),
      nzContent: this.i18n.translate('certifiedMail.accounts.deleteContent'),
      nzOkDanger: true,
      nzOkText: this.i18n.translate('certifiedMail.accounts.delete'),
      nzCancelText: this.i18n.translate('certifiedMail.reply.cancel'),
      nzOnOk: async () => {
        const outcome = await this.store.deleteAccount(account.id);
        if (!outcome.ok) {
          this.message.error(this.i18n.translate(outcome.error ?? 'certifiedMail.error.generic'));
        }
      },
    });
  }
}
