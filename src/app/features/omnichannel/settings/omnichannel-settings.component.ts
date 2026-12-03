import { Component, signal } from '@angular/core';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { OmnichannelAccountsPanelComponent } from './omnichannel-accounts-panel.component';
import { OmnichannelTemplatesPanelComponent } from './omnichannel-templates-panel.component';

export type OmnichannelSettingsTab = 'accounts' | 'templates';

/** Settings of the omnichannel messaging: channel accounts (WhatsApp Business, Telegram, SMS gateways) and the approved message templates. */
@Component({
  selector: 'app-omnichannel-settings',
  imports: [
    NzCardModule,
    NzTabsModule,
    PageHeaderComponent,
    TranslatePipe,
    OmnichannelAccountsPanelComponent,
    OmnichannelTemplatesPanelComponent,
  ],
  template: `
    <app-page-header [title]="'OMNICHANNEL.SETTINGS.TITLE' | translate" [subtitle]="'OMNICHANNEL.SETTINGS.SUBTITLE' | translate" />
    <nz-card>
      <nz-tabs [nzSelectedIndex]="tab() === 'accounts' ? 0 : 1" (nzSelectedIndexChange)="tab.set($event === 0 ? 'accounts' : 'templates')">
        <nz-tab [nzTitle]="'OMNICHANNEL.SETTINGS.TAB_ACCOUNTS' | translate">
          @if (tab() === 'accounts') {
            <app-omnichannel-accounts-panel />
          }
        </nz-tab>
        <nz-tab [nzTitle]="'OMNICHANNEL.SETTINGS.TAB_TEMPLATES' | translate">
          @if (tab() === 'templates') {
            <app-omnichannel-templates-panel />
          }
        </nz-tab>
      </nz-tabs>
    </nz-card>
  `,
})
export class OmnichannelSettingsComponent {
  protected readonly tab = signal<OmnichannelSettingsTab>('accounts');
}
