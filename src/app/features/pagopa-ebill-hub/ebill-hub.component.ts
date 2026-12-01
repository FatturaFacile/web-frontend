import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EbillBillersComponent } from './ebill-billers.component';
import { EbillLookupComponent } from './ebill-lookup.component';
import { EbillTransmissionsComponent } from './ebill-transmissions.component';
import { PeFeedbackComponent } from './pagopa-ebill-shared.components';
import { EbillHubLookupStore, EbillHubStore } from './pagopa-ebill.stores';

/** Multi-company Swiss eBill hub (SIX Paynet / PostFinance): billers, recipient discovery and the transmission monitor. */
@Component({
  selector: 'app-ebill-hub',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EbillBillersComponent,
    EbillLookupComponent,
    EbillTransmissionsComponent,
    NzButtonModule,
    NzSpinModule,
    NzTabsModule,
    PageHeaderComponent,
    PeFeedbackComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [EbillHubStore],
  styleUrl: './pagopa-ebill.scss',
  template: `
    <app-page-header
      [title]="'EBILL_HUB.title' | translate"
      [subtitle]="'EBILL_HUB.subtitle' | translate"
    ></app-page-header>
    <a nz-button nzType="link" routerLink="/fiscal/pagopa-ebill">{{ 'EBILL_HUB.BUTTON.backToCockpit' | translate }}</a>

    @if (store.error(); as error) {
      <app-pe-feedback [feedback]="{ type: 'error', key: '', outcome: error }" scope="EBILL_HUB"></app-pe-feedback>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'EBILL_HUB.TAB.transmissions' | translate" data-test="tab-transmissions">
          <app-ebill-transmissions></app-ebill-transmissions>
        </nz-tab>
        <nz-tab [nzTitle]="'EBILL_HUB.TAB.billers' | translate" data-test="tab-billers">
          <app-ebill-billers></app-ebill-billers>
        </nz-tab>
        <nz-tab [nzTitle]="'EBILL_HUB.TAB.lookup' | translate" data-test="tab-lookup">
          <app-ebill-lookup></app-ebill-lookup>
        </nz-tab>
      </nz-tabs>
    </nz-spin>
  `,
})
export class EbillHubComponent implements OnInit {
  protected readonly store = inject(EbillHubStore);
  private readonly lookup = inject(EbillHubLookupStore);

  async ngOnInit(): Promise<void> {
    await Promise.all([this.lookup.load(), this.store.loadAll()]);
  }
}
