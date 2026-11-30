import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ChatbotChannelConfig, ChatbotChannelPayload, PermissionsService } from '@core';
import { TranslatePipe } from '@shared';
import { ChatbotChannelDrawerComponent } from './chatbot-channel-drawer.component';
import { ChatbotConfigStore } from './chatbot-config.store';
import { ChatbotKnowledgeTabComponent } from './chatbot-knowledge-tab.component';
import { PORTAL_CHATBOT_MODULE } from './portal-chatbot.util';

/** Back-office configuration of the portal chatbot: channels (keys, locales, tools, widget look) and knowledge base. */
@Component({
  selector: 'app-chatbot-config-page',
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    TranslatePipe,
    ChatbotChannelDrawerComponent,
    ChatbotKnowledgeTabComponent,
  ],
  providers: [ChatbotConfigStore],
  styleUrl: './portal-chatbot.scss',
  template: `
    <section class="pcb-config" data-testid="pcb-config">
      <h1>{{ 'portalChatbot.config.title' | translate }}</h1>
      @if (store.error(); as error) {
        <nz-alert
          nzType="error"
          nzShowIcon
          nzCloseable
          [nzMessage]="error | translate"
          (nzOnClose)="store.dismissError()"
        />
      }
      <nz-spin [nzSpinning]="store.loading()">
        <nz-tabs>
          <nz-tab [nzTitle]="'portalChatbot.config.channels' | translate">
            @if (canWrite()) {
              <button
                nz-button
                nzType="primary"
                type="button"
                data-testid="pcb-channel-add"
                (click)="openNew()"
              >
                {{ 'portalChatbot.config.newChannel' | translate }}
              </button>
            }
            <nz-table
              #channels
              [nzData]="store.channels()"
              [nzShowPagination]="false"
              nzSize="small"
            >
              <thead>
                <tr>
                  <th>{{ 'portalChatbot.config.name' | translate }}</th>
                  <th>{{ 'portalChatbot.config.channel' | translate }}</th>
                  <th>{{ 'portalChatbot.config.locales' | translate }}</th>
                  <th>{{ 'portalChatbot.config.publicKey' | translate }}</th>
                  <th>{{ 'portalChatbot.config.enabled' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (channel of channels.data; track channel.id) {
                  <tr [attr.data-testid]="'pcb-channel-' + channel.id">
                    <td>{{ channel.name }}</td>
                    <td>{{ 'portalChatbot.channel.' + channel.channel | translate }}</td>
                    <td>{{ channel.enabled_locales.join(', ') }}</td>
                    <td>
                      <code>{{ channel.public_key }}</code>
                      @if (channel.webhook_path) {
                        <small>{{ channel.webhook_path }}</small>
                      }
                    </td>
                    <td>
                      <nz-tag [nzColor]="channel.is_enabled ? 'green' : 'default'">
                        {{
                          (channel.is_enabled
                            ? 'portalChatbot.config.on'
                            : 'portalChatbot.config.off'
                          ) | translate
                        }}
                      </nz-tag>
                    </td>
                    <td>
                      @if (canWrite()) {
                        <button nz-button nzSize="small" type="button" (click)="openEdit(channel)">
                          {{ 'portalChatbot.config.edit' | translate }}
                        </button>
                        <button
                          nz-button
                          nzSize="small"
                          type="button"
                          nz-popconfirm
                          [nzPopconfirmTitle]="'portalChatbot.config.confirmRotate' | translate"
                          (nzOnConfirm)="store.rotateKey(channel.id)"
                        >
                          {{ 'portalChatbot.config.rotateKey' | translate }}
                        </button>
                        <button
                          nz-button
                          nzDanger
                          nzSize="small"
                          type="button"
                          nz-popconfirm
                          [nzPopconfirmTitle]="'portalChatbot.config.confirmDelete' | translate"
                          (nzOnConfirm)="store.deleteChannel(channel.id)"
                        >
                          {{ 'portalChatbot.knowledge.delete' | translate }}
                        </button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-tab>
          <nz-tab [nzTitle]="'portalChatbot.config.knowledge' | translate">
            <app-chatbot-knowledge-tab
              [documents]="store.documents()"
              [status]="store.status()"
              [saving]="store.saving()"
              [canWrite]="canWrite()"
              (saved)="store.saveDocument($event)"
              (remove)="store.deleteDocument($event)"
              (reindex)="store.reindex()"
            />
          </nz-tab>
        </nz-tabs>
      </nz-spin>

      <app-chatbot-channel-drawer
        [open]="drawerOpen()"
        [channel]="editing()"
        [options]="store.options()"
        [saving]="store.saving()"
        (saved)="save($event)"
        (closed)="drawerOpen.set(false)"
      />
    </section>
  `,
})
export class ChatbotConfigPageComponent implements OnInit {
  protected readonly store = inject(ChatbotConfigStore);
  private readonly permissions = inject(PermissionsService);

  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<ChatbotChannelConfig | null>(null);
  protected readonly canWrite = computed(() => this.permissions.canWrite(PORTAL_CHATBOT_MODULE));

  ngOnInit(): void {
    void this.store.load();
  }

  protected openNew(): void {
    this.editing.set(null);
    this.drawerOpen.set(true);
  }

  protected openEdit(channel: ChatbotChannelConfig): void {
    this.editing.set(channel);
    this.drawerOpen.set(true);
  }

  protected async save(payload: ChatbotChannelPayload): Promise<void> {
    const current = this.editing();
    const outcome = current
      ? await this.store.updateChannel(current.id, payload)
      : await this.store.createChannel(payload);
    if (outcome.ok) {
      this.drawerOpen.set(false);
    }
  }
}
