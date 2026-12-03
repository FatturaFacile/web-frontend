import { Component, inject, OnInit } from '@angular/core';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { SC_MASTER_ENTITIES, ScMasterEntity } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { SurgeryLookupStore } from './surgery-clinic.stores';
import { SurgeryMasterTableComponent } from './surgery-master-table.component';

/** Master data of the clinic in one tabbed page: rooms and beds, staff, kits, payer conventions and implant stock lots (the fee rules are on the fees page). */
@Component({
  selector: 'app-surgery-master-data',
  imports: [NzTabsModule, PageHeaderComponent, SurgeryMasterTableComponent, TranslatePipe],
  styleUrl: './surgery-clinic.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.SURGERY_MASTER_DATA' | translate"
      [subtitle]="'SURGERY.UI.master.subtitle' | translate"
    ></app-page-header>

    <nz-tabs>
      @for (entity of entities; track entity) {
        <nz-tab [nzTitle]="'SURGERY.UI.master.tab.' + entity | translate">
          <ng-template nz-tab>
            <app-surgery-master-table [entity]="entity" />
          </ng-template>
        </nz-tab>
      }
    </nz-tabs>
  `,
})
export class SurgeryMasterDataComponent implements OnInit {
  private readonly lookups = inject(SurgeryLookupStore);

  protected readonly entities: readonly ScMasterEntity[] = SC_MASTER_ENTITIES.filter(
    (entity) => entity !== 'fee-rules',
  );

  ngOnInit(): void {
    void this.lookups.load();
  }
}
