import { Component, inject, signal } from '@angular/core';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WsConsoleActivityComponent } from './ws-console-activity.component';
import { WsConsoleConflictsComponent } from './ws-console-conflicts.component';
import { WsConsoleDevicesComponent } from './ws-console-devices.component';
import { WsConsolePlaygroundComponent } from './ws-console-playground.component';
import { WsConsoleStore } from './ws.stores';

/** The supervisor console of the scanning terminals: live activity, devices and profiles, the GS1 playground, sync conflicts. */
@Component({
  selector: 'app-ws-scanning-console',
  imports: [
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    WsConsoleActivityComponent,
    WsConsoleConflictsComponent,
    WsConsoleDevicesComponent,
    WsConsolePlaygroundComponent,
  ],
  styleUrl: './ws.scss',
  template: `
    <app-page-header
      [title]="'WMSSCAN.UI.con.title' | translate"
      [subtitle]="'WMSSCAN.UI.con.subtitle' | translate"
    ></app-page-header>

    <nz-tabs [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="tab.set($event)">
      <nz-tab [nzTitle]="'WMSSCAN.UI.con.tabActivity' | translate">
        <ng-template nz-tab>
          <app-ws-console-activity></app-ws-console-activity>
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'WMSSCAN.UI.con.tabDevices' | translate">
        <ng-template nz-tab>
          <app-ws-console-devices></app-ws-console-devices>
        </ng-template>
      </nz-tab>
      <nz-tab [nzTitle]="'WMSSCAN.UI.con.tabPlayground' | translate">
        <ng-template nz-tab>
          <app-ws-console-playground></app-ws-console-playground>
        </ng-template>
      </nz-tab>
      <nz-tab
        [nzTitle]="
          'WMSSCAN.UI.con.tabConflicts'
            | translate: { count: store.overview()?.open_conflicts ?? 0 }
        "
      >
        <ng-template nz-tab>
          <app-ws-console-conflicts></app-ws-console-conflicts>
        </ng-template>
      </nz-tab>
    </nz-tabs>
  `,
})
export class ScanningConsoleComponent {
  protected readonly store = inject(WsConsoleStore);
  protected readonly tab = signal(0);
}
