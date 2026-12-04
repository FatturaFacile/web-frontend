import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { TranslatePipe } from '@shared';
import { ConsErrorComponent } from './cons-error.component';
import { GroupConsolidationStore } from './group-consolidation.store';
import { enumKey, statusTone } from './group-consolidation.util';

interface WorkspaceTab {
  path: string;
  labelKey: string;
}

export const CONS_WORKSPACE_TABS: WorkspaceTab[] = [
  { path: 'overview', labelKey: 'NAV.CONS_OVERVIEW' },
  { path: 'tree', labelKey: 'NAV.CONS_TREE' },
  { path: 'matrix', labelKey: 'NAV.CONS_MATRIX' },
  { path: 'reconciliation', labelKey: 'NAV.CONS_RECONCILIATION' },
  { path: 'upi', labelKey: 'NAV.CONS_UPI' },
  { path: 'goodwill', labelKey: 'NAV.CONS_GOODWILL' },
  { path: 'journals', labelKey: 'NAV.CONS_JOURNALS' },
  { path: 'statements', labelKey: 'NAV.CONS_STATEMENTS' },
];

/** Workspace of one consolidation perimeter: header with the status and the tabs of the consolidation pages. */
@Component({
  selector: 'app-cons-workspace',
  imports: [
    RouterLink,
    RouterLinkActive,
    RouterOutlet,
    TranslatePipe,
    NzBadgeModule,
    NzSpinModule,
    ConsErrorComponent,
  ],
  template: `
    <a routerLink="/group-consolidation/perimeters" class="back" data-testid="cons-back">
      {{ 'CONS.UI.BACK_TO_PERIMETERS' | translate }}
    </a>
    @if (store.perimeter(); as perimeter) {
      <header class="cons-ws-head" data-testid="cons-workspace-header">
        <h2>{{ perimeter.code }} · {{ perimeter.name }}</h2>
        <nz-badge
          [nzStatus]="tone()"
          [nzText]="statusKey() | translate"
          data-testid="cons-workspace-status"
        />
        <span class="meta">
          {{ perimeter.presentation_currency }} ·
          {{ 'CONS.ENUM.STANDARD.' + perimeter.accounting_standard.toUpperCase() | translate }} ·
          {{ perimeter.fiscal_year }}
        </span>
      </header>
      <nav class="cons-tabs" [attr.aria-label]="'CONS.UI.WORKSPACE_NAV' | translate">
        @for (tab of tabs; track tab.path) {
          <a [routerLink]="tab.path" routerLinkActive="active" data-testid="cons-tab">{{
            tab.labelKey | translate
          }}</a>
        }
      </nav>
      <app-cons-error />
      <router-outlet />
    } @else {
      <app-cons-error />
      <nz-spin [nzSpinning]="store.loading()" />
    }
  `,
  styles: [
    '.back{display:inline-block;margin-bottom:8px}.cons-ws-head{display:flex;align-items:center;gap:16px;flex-wrap:wrap}.cons-ws-head h2{margin:0}.meta{opacity:.7}.cons-tabs{display:flex;gap:4px;flex-wrap:wrap;border-bottom:1px solid var(--ant-color-border,#d9d9d9);margin:12px 0 16px}.cons-tabs a{padding:8px 14px;border-bottom:2px solid transparent}.cons-tabs a.active{border-bottom-color:var(--ant-color-primary,#1677ff);font-weight:600}',
  ],
})
export class ConsWorkspaceComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly tabs = CONS_WORKSPACE_TABS;

  ngOnInit(): void {
    void this.store.loadDictionary();
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      const id = params.get('id');

      if (id !== null) {
        void this.store.openPerimeter(id);
      }
    });
  }

  protected statusKey(): string {
    return enumKey('STATUS', this.store.perimeter()?.status ?? 'draft');
  }

  protected tone(): 'default' | 'processing' | 'warning' | 'success' {
    return statusTone(this.store.perimeter()?.status ?? 'draft');
  }
}
