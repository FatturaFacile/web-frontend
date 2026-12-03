import { Component, signal } from '@angular/core';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { VoiceLinkingsPanelComponent } from './voice-linkings-panel.component';
import { VoiceSetupPanelComponent } from './voice-setup-panel.component';

export type VoiceSettingsTab = 'devices' | 'setup';

/** Settings of the hands-free voice assistants: the linked surfaces with their Voice PIN and intents, and the account linking instructions. */
@Component({
  selector: 'app-voice-assistant-settings',
  imports: [NzCardModule, NzTabsModule, PageHeaderComponent, TranslatePipe, VoiceLinkingsPanelComponent, VoiceSetupPanelComponent],
  template: `
    <app-page-header [title]="'VOICE.SETTINGS.TITLE' | translate" [subtitle]="'VOICE.SETTINGS.SUBTITLE' | translate" />
    <nz-card>
      <nz-tabs [nzSelectedIndex]="tab() === 'devices' ? 0 : 1" (nzSelectedIndexChange)="tab.set($event === 0 ? 'devices' : 'setup')">
        <nz-tab [nzTitle]="'VOICE.SETTINGS.TAB_DEVICES' | translate">
          @if (tab() === 'devices') {
            <app-voice-linkings-panel />
          }
        </nz-tab>
        <nz-tab [nzTitle]="'VOICE.SETTINGS.TAB_SETUP' | translate">
          @if (tab() === 'setup') {
            <app-voice-setup-panel />
          }
        </nz-tab>
      </nz-tabs>
    </nz-card>
  `,
})
export class VoiceAssistantSettingsComponent {
  protected readonly tab = signal<VoiceSettingsTab>('devices');
}
