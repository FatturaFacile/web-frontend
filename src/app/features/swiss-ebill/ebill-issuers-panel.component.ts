import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  EBILL_PROVIDERS,
  EbillEnvelope,
  EbillIssuer,
  EbillProvider,
  PermissionsService,
  ResourceRow,
  SwissEbillApiService,
  TranslateService,
} from '@core';
import { TranslatePipe } from '@shared';
import { ResourceFormComponent } from '@shared/ui/resource-panel/resource-form.component';
import { Observable, tap } from 'rxjs';
import { EBILL_ISSUER_FIELDS } from './ebill-issuer-form';
import { EbillIssuersStore } from './ebill-issuers.store';
import { EbillOutcome, SWISS_EBILL_MODULE } from './swiss-ebill.util';

/** List of the eBill issuers (billing entities with their own biller ID) and the form to add one. */
@Component({
  selector: 'app-ebill-issuers-panel',
  imports: [FormsModule, TranslatePipe, NzButtonModule, NzInputModule, NzModalModule, NzPopconfirmModule, NzSelectModule, NzTableModule, NzTagModule, ResourceFormComponent],
  providers: [EbillIssuersStore],
  styleUrl: './swiss-ebill.scss',
  template: `
    <section class="panel" data-test="issuers">
      <h2>{{ 'swissEbill.issuers.title' | translate }}</h2>
      <p>{{ 'swissEbill.issuers.hint' | translate }}</p>
      <nz-table #issuerTable [nzData]="store.issuers()" [nzLoading]="store.loading()" [nzFrontPagination]="false">
        <thead>
          <tr>
            <th>{{ 'COMMON.NAME' | translate }}</th>
            <th>{{ 'swissEbill.issuers.billerId' | translate }}</th>
            <th>{{ 'swissEbill.field.provider' | translate }}</th>
            <th>{{ 'COMMON.STATUS' | translate }}</th>
            @if (canWrite) {
              <th></th>
            }
          </tr>
        </thead>
        <tbody>
          @for (issuer of issuerTable.data; track issuer.id) {
            <tr>
              <td>
                {{ issuer.issuer_name ?? issuer.biller_id ?? '—' }}
                @if (issuer.is_default) {
                  <nz-tag nzColor="blue">{{ 'swissEbill.issuers.default' | translate }}</nz-tag>
                }
              </td>
              <td>{{ issuer.biller_id ?? '—' }}</td>
              <td>{{ 'swissEbill.provider.' + issuer.provider | translate }}</td>
              <td>
                <nz-tag [nzColor]="issuer.ebill_enabled ? 'green' : 'default'">
                  {{ (issuer.ebill_enabled ? 'swissEbill.issuers.enabled' : 'swissEbill.issuers.disabled') | translate }}
                </nz-tag>
              </td>
              @if (canWrite) {
                <td class="flex flex-wrap gap-1">
                  @if (!issuer.is_default) {
                    <button nz-button nzSize="small" type="button" data-test="issuer-make-default" (click)="makeDefault(issuer.id)">
                      {{ 'swissEbill.issuers.makeDefault' | translate }}
                    </button>
                  }
                  <button nz-button nzSize="small" type="button" data-test="issuer-test" (click)="test(issuer.id)">
                    {{ 'swissEbill.issuers.testConnection' | translate }}
                  </button>
                  <button nz-button nzSize="small" type="button" data-test="issuer-edit" (click)="editing.set(issuer)">
                    {{ 'RES.ACTION.EDIT' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="issuer-rotate-secret"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'swissEbill.confirm.rotate.body' | translate"
                    (nzOnConfirm)="rotate(issuer.id)"
                  >
                    {{ 'swissEbill.action.rotateSecret' | translate }}
                  </button>
                  @if (!issuer.is_default) {
                    <button
                      nz-button
                      nzSize="small"
                      nzDanger
                      type="button"
                      data-test="issuer-delete"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'swissEbill.issuers.deleteConfirm' | translate"
                      (nzOnConfirm)="remove(issuer.id)"
                    >
                      {{ 'COMMON.DELETE' | translate }}
                    </button>
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </nz-table>

      @if (canWrite) {
        <div class="grid">
          <label class="field" for="eb-issuer-name">
            <span>{{ 'COMMON.NAME' | translate }}</span>
            <input nz-input id="eb-issuer-name" [ngModel]="name()" (ngModelChange)="name.set($event)" />
          </label>
          <label class="field" for="eb-issuer-biller">
            <span>{{ 'swissEbill.issuers.billerId' | translate }}</span>
            <input nz-input id="eb-issuer-biller" [ngModel]="billerId()" (ngModelChange)="billerId.set($event)" />
          </label>
          <label class="field" for="eb-issuer-provider">
            <span>{{ 'swissEbill.field.provider' | translate }}</span>
            <nz-select nzId="eb-issuer-provider" [ngModel]="provider()" (ngModelChange)="provider.set($event)">
              @for (p of providers; track p) {
                <nz-option [nzValue]="p" [nzLabel]="'swissEbill.provider.' + p | translate" />
              }
            </nz-select>
          </label>
        </div>
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="issuer-add"
          [nzLoading]="store.saving()"
          [disabled]="name().trim() === ''"
          (click)="add()"
        >
          {{ 'swissEbill.issuers.add' | translate }}
        </button>
      }

      <nz-modal
        [nzVisible]="editing() !== null"
        [nzTitle]="'RES.ACTION.EDIT' | translate"
        [nzFooter]="null"
        [nzWidth]="720"
        (nzOnCancel)="editing.set(null)"
      >
        <ng-container *nzModalContent>
          @if (editing(); as issuer) {
            <app-resource-form
              [fields]="issuerFields"
              [initial]="rowOf(issuer)"
              [saveFn]="saveIssuer"
              (saved)="editing.set(null)"
              (cancelled)="editing.set(null)"
            />
          }
        </ng-container>
      </nz-modal>

      <nz-modal
        [nzVisible]="newSecret() !== null"
        [nzTitle]="'swissEbill.field.webhookSecret' | translate"
        [nzCancelText]="null"
        (nzOnOk)="newSecret.set(null)"
        (nzOnCancel)="newSecret.set(null)"
      >
        <ng-container *nzModalContent>
          <p>{{ 'swissEbill.toast.secretRotated' | translate }}</p>
          <input
            nz-input
            readonly
            data-test="issuer-new-secret"
            [value]="newSecret()"
            [attr.aria-label]="'swissEbill.field.webhookSecret' | translate"
          />
        </ng-container>
      </nz-modal>
    </section>
  `,
})
export class EbillIssuersPanelComponent implements OnInit {
  protected readonly store = inject(EbillIssuersStore);
  private readonly api = inject(SwissEbillApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(SWISS_EBILL_MODULE);
  protected readonly providers = EBILL_PROVIDERS;
  protected readonly name = signal('');
  protected readonly billerId = signal('');
  protected readonly provider = signal<EbillProvider>('sandbox_simulator');
  protected readonly issuerFields = EBILL_ISSUER_FIELDS;
  protected readonly editing = signal<EbillIssuer | null>(null);
  /** The secret just issued, shown once and dropped when the dialog closes. */
  protected readonly newSecret = signal<string | null>(null);
  protected readonly saveIssuer = (body: Record<string, unknown>): Observable<EbillEnvelope<EbillIssuer>> =>
    this.api.updateIssuer(this.editing()?.id ?? '', body).pipe(
      tap(({ data }) => {
        this.store.replace(data);
        this.message.success(this.i18n.instant('RES.MSG.DONE'));
      }),
    );

  ngOnInit(): void {
    void this.store.load();
  }

  protected async add(): Promise<void> {
    const outcome = await this.store.create({
      issuer_name: this.name().trim(),
      biller_id: this.billerId().trim() || null,
      provider: this.provider(),
      ebill_enabled: true,
    });
    if (outcome.ok) {
      this.name.set('');
      this.billerId.set('');
      this.message.success(this.i18n.instant('swissEbill.issuers.added'));
    } else {
      this.message.error(this.i18n.instant(outcome.errorKey ?? 'swissEbill.issuers.addFailed'));
    }
  }
  protected async makeDefault(id: string): Promise<void> {
    this.notify(await this.store.makeDefault(id), 'swissEbill.issuers.defaultSet');
  }

  protected async remove(id: string): Promise<void> {
    this.notify(await this.store.remove(id), 'swissEbill.issuers.deleted');
  }

  protected rowOf(issuer: EbillIssuer): ResourceRow {
    return { ...issuer };
  }

  protected async rotate(id: string): Promise<void> {
    const outcome = await this.store.rotateSecret(id);
    this.newSecret.set(outcome.secret);
    if (!outcome.ok) {
      this.message.error(this.i18n.instant(outcome.errorKey ?? 'swissEbill.issuers.addFailed'));
    }
  }

  protected async test(id: string): Promise<void> {
    this.notify(await this.store.testConnection(id), 'swissEbill.issuers.connectionTested');
  }

  private notify(outcome: EbillOutcome, successKey: string): void {
    if (outcome.ok) {
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.message.error(this.i18n.instant(outcome.errorKey ?? 'swissEbill.issuers.addFailed'));
    }
  }
}
