import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BankImportHistoryTabComponent } from './bank-import-history-tab.component';
import { BankImportProfilesTabComponent } from './bank-import-profiles-tab.component';
import { BankImportRulesTabComponent } from './bank-import-rules-tab.component';

export const MANAGE_TABS = ['profiles', 'rules', 'history'] as const;
export type ManageTab = (typeof MANAGE_TABS)[number];

/** Management of the import engine: profiles (presets and company), the rules of a profile and the import history. */
@Component({
  selector: 'app-bank-import-manage-page',
  imports: [
    RouterLink,
    NzButtonModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    BankImportHistoryTabComponent,
    BankImportProfilesTabComponent,
    BankImportRulesTabComponent,
  ],
  template: `
    <app-page-header [title]="'PAGE_TITLE.BANK_IMPORT_PROFILES' | translate">
      <a
        nz-button
        nzType="primary"
        header-actions
        routerLink="/treasury/bank-import"
        data-test="wizard-link"
      >
        {{ 'BANK_IMPORT.BTN.NEW_IMPORT' | translate }}
      </a>
    </app-page-header>

    <nz-tabs
      [nzSelectedIndex]="index()"
      (nzSelectedIndexChange)="select($event)"
      data-test="manage-tabs"
    >
      <nz-tab [nzTitle]="'BANK_IMPORT.TAB.PROFILES' | translate">
        <ng-template nz-tab>
          <app-bank-import-profiles-tab />
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'BANK_IMPORT.TAB.RULES' | translate">
        <ng-template nz-tab>
          <app-bank-import-rules-tab />
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'BANK_IMPORT.TAB.HISTORY' | translate">
        <ng-template nz-tab>
          <app-bank-import-history-tab />
        </ng-template>
      </nz-tab>
    </nz-tabs>
  `,
  styles: ':host{display:block}',
})
export class BankImportManagePageComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly tab = signal<ManageTab>('profiles');
  protected readonly index = computed(() => MANAGE_TABS.indexOf(this.tab()));

  ngOnInit(): void {
    const requested = this.route.snapshot.queryParamMap.get('tab');
    const found = MANAGE_TABS.find((candidate) => candidate === requested);
    if (found) {
      this.tab.set(found);
    }
  }

  protected select(index: number): void {
    const tab = MANAGE_TABS[index] ?? 'profiles';
    this.tab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      replaceUrl: true,
    });
  }
}
