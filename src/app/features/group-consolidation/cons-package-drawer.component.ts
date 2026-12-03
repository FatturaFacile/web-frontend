import { Component, effect, inject, input, model, untracked } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ConsNode, PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ConsAmountPipe } from './cons-amount.pipe';
import { GroupConsolidationStore } from './group-consolidation.store';
import {
  CONS_MODULE,
  CONS_PACKAGE_ACCEPT,
  enumKey,
  isNegative,
  isPackageFile,
} from './group-consolidation.util';

/** Reporting package of an entity: upload of a CSV, Excel or JSON trial balance (external entities), extraction from the ledger (internal companies) and the lines. */
@Component({
  selector: 'app-cons-package-drawer',
  imports: [
    ConsAmountPipe,
    TranslatePipe,
    NzButtonModule,
    NzDrawerModule,
    NzModalModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzTitle]="'CONS.UI.PACKAGE_TITLE' | translate: { name: node()?.name ?? '' }"
      [nzWidth]="860"
      (nzOnClose)="open.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (canWrite && !store.locked()) {
          <div class="actions">
            <label class="upload" for="cons-package-file" data-testid="cons-package-upload-label">
              {{ 'CONS.UI.PACKAGE_IMPORT' | translate }}
            </label>
            <input
              id="cons-package-file"
              class="file"
              type="file"
              [accept]="accept"
              (change)="pick($event)"
              data-testid="cons-package-file"
            />
            @if (node() !== null && !node()?.is_external) {
              <button
                nz-button
                [nzLoading]="store.saving()"
                (click)="extract()"
                data-testid="cons-package-extract"
              >
                {{ 'CONS.UI.PACKAGE_EXTRACT' | translate }}
              </button>
            }
            @if (store.activePackage() !== null) {
              <button
                nz-button
                nzDanger
                (click)="confirmDelete()"
                data-testid="cons-package-delete"
              >
                {{ 'CONS.UI.PACKAGE_DELETE' | translate }}
              </button>
            }
          </div>
          <p class="hint">{{ 'CONS.UI.PACKAGE_FORMAT_HINT' | translate }}</p>
        }
        @if (store.activePackage(); as pkg) {
          <p data-testid="cons-package-summary">
            <nz-tag>{{ 'CONS.UI.PACKAGE_SOURCE_' + pkg.source.toUpperCase() | translate }}</nz-tag>
            <nz-tag [nzColor]="pkg.is_balanced ? 'success' : 'warning'">
              {{
                (pkg.is_balanced ? 'CONS.UI.PACKAGE_BALANCED' : 'CONS.UI.PACKAGE_UNBALANCED')
                  | translate
              }}
            </nz-tag>
            {{ pkg.currency }} · {{ 'CONS.UI.COL_DEBIT' | translate }}
            {{ pkg.total_debit | consAmount }} · {{ 'CONS.UI.COL_CREDIT' | translate }}
            {{ pkg.total_credit | consAmount }}
          </p>
          <nz-table
            [nzData]="pkg.lines"
            [nzPageSize]="50"
            nzSize="small"
            data-testid="cons-package-lines"
          >
            <thead>
              <tr>
                <th>{{ 'CONS.UI.COL_ACCOUNT' | translate }}</th>
                <th>{{ 'CONS.UI.COL_GROUP_ACCOUNT' | translate }}</th>
                <th>{{ 'CONS.UI.COL_NATURE' | translate }}</th>
                <th class="num">{{ 'CONS.UI.COL_DEBIT' | translate }}</th>
                <th class="num">{{ 'CONS.UI.COL_CREDIT' | translate }}</th>
                <th class="num">{{ 'CONS.UI.COL_OPENING' | translate }}</th>
                <th>{{ 'CONS.UI.COL_IC_TAG' | translate }}</th>
                <th>{{ 'CONS.UI.COL_COUNTERPARTY' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of pkg.lines; track line.id) {
                <tr data-testid="cons-package-line">
                  <td>{{ line.account_code }} {{ line.account_name }}</td>
                  <td>{{ line.group_account_code ?? '' }}</td>
                  <td>{{ natureKey(line.nature) | translate }}</td>
                  <td class="num">{{ line.debit | consAmount }}</td>
                  <td class="num">{{ line.credit | consAmount }}</td>
                  <td class="num" [class.neg]="isNeg(line.opening_balance)">
                    {{ line.opening_balance | consAmount }}
                  </td>
                  <td>
                    @if (line.ic_tag !== null) {
                      {{ tagKey(line.ic_tag) | translate }}
                    }
                  </td>
                  <td>
                    {{
                      line.counterparty_node_id === null
                        ? ''
                        : (store.nodeNames().get(line.counterparty_node_id) ?? '')
                    }}
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        } @else {
          <p data-testid="cons-package-empty">{{ 'CONS.UI.PACKAGE_MISSING' | translate }}</p>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: [
    '.actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.file{position:absolute;width:1px;height:1px;opacity:0}.upload{cursor:pointer;border:1px solid var(--ant-color-primary,#1677ff);padding:4px 15px;border-radius:6px}.hint{opacity:.7}.num{text-align:right;white-space:nowrap}.neg{color:var(--ant-color-error,#ff4d4f)}',
  ],
})
export class ConsPackageDrawerComponent {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  readonly node = input<ConsNode | null>(null);
  readonly open = model<boolean>(false);

  protected readonly canWrite = inject(PermissionsService).canWrite(CONS_MODULE);
  protected readonly accept = CONS_PACKAGE_ACCEPT;

  constructor() {
    effect(() => {
      const node = this.node();

      if (this.open() && node !== null) {
        untracked(() => void this.store.loadPackage(node.id));
      }
    });
  }

  protected natureKey(nature: string): string {
    return enumKey('NATURE', nature);
  }

  protected tagKey(tag: string): string {
    return enumKey('IC_TAG', tag);
  }

  protected isNeg(value: string | null): boolean {
    return isNegative(value);
  }

  protected async pick(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.item(0) ?? null;
    const node = this.node();

    input.value = '';

    if (file === null || node === null) {
      return;
    }

    if (!isPackageFile(file.name)) {
      this.message.error(this.i18n.translate('CONS.UI.PACKAGE_BAD_FILE'));

      return;
    }

    if (await this.store.importPackage(node.id, file)) {
      this.message.success(this.i18n.translate('CONS.UI.PACKAGE_IMPORTED'));
    }
  }

  protected async extract(): Promise<void> {
    const node = this.node();

    if (node !== null && (await this.store.extractPackage(node.id))) {
      this.message.success(this.i18n.translate('CONS.UI.PACKAGE_EXTRACTED'));
    }
  }

  protected confirmDelete(): void {
    const node = this.node();

    if (node === null) {
      return;
    }

    this.modal.confirm({
      nzTitle: this.i18n.translate('CONS.UI.CONFIRM_DELETE_PACKAGE'),
      nzOkDanger: true,
      nzOkText: this.i18n.translate('CONS.UI.DELETE'),
      nzCancelText: this.i18n.translate('CONS.UI.CANCEL'),
      nzOnOk: async () => {
        if (await this.store.deletePackage(node.id)) {
          this.message.success(this.i18n.translate('CONS.UI.DELETED'));
        }
      },
    });
  }
}
