import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { ComplianceStore } from './compliance.store';
import { DAIRY_CHEESE_REGULATORY_MODULE } from './dairy-cheese.util';
import { FilingPanelComponent } from './filing-panel.component';
import { TracePanelComponent } from './trace-panel.component';

/**
 * Regulatory compliance and HACCP traceability (Mod 298): the DBMilch.ch / TSM filing (CH), the SIAN telematic milk register
 * (IT) and the bidirectional recall tracer.
 */
@Component({
  selector: 'app-dairy-compliance',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FilingPanelComponent,
    PageHeaderComponent,
    TracePanelComponent,
    TranslatePipe,
    NzAlertModule,
    NzTabsModule,
  ],
  providers: [ComplianceStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.DAIRY_COMPLIANCE' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="error | translate"
        (nzOnClose)="store.clearError()"
      ></nz-alert>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'DAIRY.TAB.DBMILCH' | translate">
        <app-dairy-filing-panel authority="dbmilch" [canFile]="canFile"></app-dairy-filing-panel>
      </nz-tab>
      <nz-tab [nzTitle]="'DAIRY.TAB.SIAN' | translate">
        <app-dairy-filing-panel authority="sian" [canFile]="canFile"></app-dairy-filing-panel>
      </nz-tab>
      <nz-tab [nzTitle]="'DAIRY.TAB.TRACE' | translate">
        <app-dairy-trace-panel [canRecall]="canFile"></app-dairy-trace-panel>
      </nz-tab>
    </nz-tabs>
  `,
  styles: `
    .feedback {
      margin-bottom: 12px;
    }
  `,
})
export class ComplianceComponent implements OnInit {
  readonly store = inject(ComplianceStore);

  readonly canFile = inject(PermissionsService).canWrite(DAIRY_CHEESE_REGULATORY_MODULE);

  ngOnInit(): void {
    void this.store.loadSubmissions();
  }
}
