import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ConsNode, PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ConsMappingsComponent } from './cons-mappings.component';
import { ConsNodeDrawerComponent } from './cons-node-drawer.component';
import { ConsPackageDrawerComponent } from './cons-package-drawer.component';
import { GroupConsolidationStore } from './group-consolidation.store';
import {
  CONS_MODULE,
  ConsTreeRow,
  enumKey,
  flattenOwnershipTree,
} from './group-consolidation.util';

/** Ownership tree (Albero delle Partecipazioni): holding, sub-holdings and subsidiaries with direct, effective and minority ownership and the consolidation method. */
@Component({
  selector: 'app-cons-ownership-tree',
  imports: [
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzModalModule,
    NzTableModule,
    NzTagModule,
    ConsMappingsComponent,
    ConsNodeDrawerComponent,
    ConsPackageDrawerComponent,
  ],
  template: `
    <div class="cons-head">
      <h3>{{ 'CONS.UI.TREE_TITLE' | translate }}</h3>
      @if (editable()) {
        <button nz-button nzType="primary" (click)="addNode(null)" data-testid="cons-node-add-root">
          {{ 'CONS.UI.ADD_ENTITY' | translate }}
        </button>
      }
    </div>
    @if (!store.treeValid()) {
      <nz-alert
        nzType="warning"
        nzShowIcon
        [nzMessage]="'CONS.UI.TREE_INVALID' | translate"
        data-testid="cons-tree-invalid"
      />
      <ul class="issues">
        @for (issue of store.treeIssues(); track $index) {
          <li>{{ issueKey(issue.code) | translate: issue.params ?? {} }}</li>
        }
      </ul>
    }
    <nz-table
      [nzData]="rows()"
      [nzShowPagination]="false"
      nzSize="small"
      data-testid="cons-tree-table"
    >
      <thead>
        <tr>
          <th>{{ 'CONS.UI.COL_ENTITY' | translate }}</th>
          <th>{{ 'CONS.UI.COL_COUNTRY' | translate }}</th>
          <th>{{ 'CONS.UI.COL_CURRENCY' | translate }}</th>
          <th class="num">{{ 'CONS.UI.DIRECT_PCT' | translate }}</th>
          <th class="num">{{ 'CONS.UI.EFFECTIVE_PCT' | translate }}</th>
          <th class="num">{{ 'CONS.UI.NCI_PCT' | translate }}</th>
          <th>{{ 'CONS.UI.COL_METHOD' | translate }}</th>
          <th>{{ 'CONS.UI.COL_PACKAGE' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.node.id) {
          <tr data-testid="cons-tree-row">
            <td>
              <span class="indent" [style.padding-left.px]="row.depth * 24">
                @if (row.hasChildren) {
                  <button
                    class="toggle"
                    type="button"
                    [attr.aria-expanded]="row.expanded"
                    [attr.aria-label]="'CONS.UI.TOGGLE' | translate"
                    (click)="toggle(row.node.id)"
                    data-testid="cons-tree-toggle"
                  >
                    {{ row.expanded ? '▾' : '▸' }}
                  </button>
                }
                {{ row.node.name }}
              </span>
              <nz-tag
                [nzColor]="row.node.is_external ? 'orange' : 'blue'"
                data-testid="cons-tree-origin"
              >
                {{ (row.node.is_external ? 'CONS.UI.EXTERNAL' : 'CONS.UI.INTERNAL') | translate }}
              </nz-tag>
            </td>
            <td>{{ row.node.country }}</td>
            <td>{{ row.node.functional_currency }}</td>
            <td class="num">{{ row.node.direct_ownership_pct }} %</td>
            <td class="num">{{ row.node.effective_ownership_pct }} %</td>
            <td class="num">{{ row.node.nci_pct }} %</td>
            <td>
              <nz-tag [nzColor]="methodColor(row.node.consolidation_method)">
                {{ methodKey(row.node.consolidation_method) | translate }}
              </nz-tag>
            </td>
            <td>
              @if (row.node.has_package) {
                <nz-tag [nzColor]="row.node.package_balanced ? 'success' : 'warning'">
                  {{
                    (row.node.package_balanced
                      ? 'CONS.UI.PACKAGE_BALANCED'
                      : 'CONS.UI.PACKAGE_UNBALANCED'
                    ) | translate
                  }}
                </nz-tag>
              } @else {
                <nz-tag>{{ 'CONS.UI.PACKAGE_MISSING' | translate }}</nz-tag>
              }
            </td>
            <td class="actions">
              <button
                nz-button
                nzSize="small"
                (click)="openPackage(row.node)"
                data-testid="cons-node-package"
              >
                {{ 'CONS.UI.PACKAGE' | translate }}
              </button>
              @if (editable()) {
                <button
                  nz-button
                  nzSize="small"
                  (click)="addNode(row.node.id)"
                  data-testid="cons-node-add-child"
                >
                  {{ 'CONS.UI.ADD_SUBSIDIARY' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  (click)="editNode(row.node)"
                  data-testid="cons-node-edit"
                >
                  {{ 'CONS.UI.EDIT' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  (click)="confirmDelete(row.node)"
                  data-testid="cons-node-delete"
                >
                  {{ 'CONS.UI.DELETE' | translate }}
                </button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <app-cons-mappings />

    <app-cons-node-drawer [node]="editing()" [parentId]="parentId()" [(open)]="nodeOpen" />
    <app-cons-package-drawer [node]="packageNode()" [(open)]="packageOpen" />
  `,
  styles: [
    '.cons-head{display:flex;justify-content:space-between;align-items:center}.num{text-align:right;white-space:nowrap}.actions{display:flex;gap:6px;flex-wrap:wrap}.toggle{border:0;background:none;cursor:pointer;padding:0 6px}.issues{margin:8px 0}app-cons-mappings{display:block;margin-top:32px}',
  ],
})
export class ConsOwnershipTreeComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  private readonly canWrite = inject(PermissionsService).canWrite(CONS_MODULE);
  protected readonly editable = computed(() => this.canWrite && !this.store.locked());
  private readonly collapsed = signal<ReadonlySet<string>>(new Set<string>());
  protected readonly rows = computed<ConsTreeRow[]>(() =>
    flattenOwnershipTree(this.store.tree(), this.collapsed()),
  );
  protected readonly editing = signal<ConsNode | null>(null);
  protected readonly parentId = signal<string | null>(null);
  protected readonly nodeOpen = signal(false);
  protected readonly packageNode = signal<ConsNode | null>(null);
  protected readonly packageOpen = signal(false);

  ngOnInit(): void {
    void this.store.loadNodes();
  }

  protected methodKey(method: string): string {
    return enumKey('METHOD', method);
  }

  protected methodColor(method: string): string {
    return method === 'full_100' ? 'green' : method === 'proportional' ? 'purple' : 'geekblue';
  }

  protected issueKey(code: string): string {
    return `CONS.CHECK.${code.toUpperCase()}`;
  }

  protected toggle(id: string): void {
    this.collapsed.update((current) => {
      const next = new Set(current);

      if (!next.delete(id)) {
        next.add(id);
      }

      return next;
    });
  }

  protected addNode(parent: string | null): void {
    this.editing.set(null);
    this.parentId.set(parent);
    this.nodeOpen.set(true);
  }

  protected editNode(node: ConsNode): void {
    this.editing.set(node);
    this.nodeOpen.set(true);
  }

  protected openPackage(node: ConsNode): void {
    this.packageNode.set(node);
    this.packageOpen.set(true);
  }

  protected confirmDelete(node: ConsNode): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('CONS.UI.CONFIRM_DELETE_NODE', { name: node.name }),
      nzOkDanger: true,
      nzOkText: this.i18n.translate('CONS.UI.DELETE'),
      nzCancelText: this.i18n.translate('CONS.UI.CANCEL'),
      nzOnOk: async () => {
        if (await this.store.deleteNode(node.id)) {
          this.message.success(this.i18n.translate('CONS.UI.DELETED'));
        }
      },
    });
  }
}
