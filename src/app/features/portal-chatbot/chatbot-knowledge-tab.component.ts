import { DatePipe } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ChatbotKnowledgeDocument,
  ChatbotKnowledgePayload,
  ChatbotKnowledgeStatus,
  ChatKnowledgeSourceType,
} from '@core';
import { TranslatePipe } from '@shared';
import { CHAT_KB_LANGUAGES, CHAT_KNOWLEDGE_SOURCES } from './portal-chatbot.util';

type KbLanguage = (typeof CHAT_KB_LANGUAGES)[number];

/** Knowledge base of the bot (manuals, warranty terms, FAQs): the documents behind the cited answers. */
@Component({
  selector: 'app-chatbot-knowledge-tab',
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './portal-chatbot.scss',
  template: `
    <section data-testid="pcb-knowledge">
      @if (status(); as info) {
        <p class="pcb-kb-status" data-testid="pcb-kb-status">
          {{
            'portalChatbot.knowledge.status'
              | translate: { documents: info.documents, chunks: info.chunks }
          }}
          <nz-tag [nzColor]="info.vector_search ? 'green' : 'default'">
            {{
              (info.vector_search
                ? 'portalChatbot.knowledge.vector'
                : 'portalChatbot.knowledge.lexical'
              ) | translate
            }}
          </nz-tag>
        </p>
      }
      @if (canWrite()) {
        <div class="pcb-kb-actions">
          <button
            nz-button
            nzType="primary"
            type="button"
            data-testid="pcb-kb-add"
            (click)="openNew()"
          >
            {{ 'portalChatbot.knowledge.add' | translate }}
          </button>
          <button
            nz-button
            type="button"
            data-testid="pcb-kb-reindex"
            [disabled]="saving()"
            (click)="reindex.emit()"
          >
            {{ 'portalChatbot.knowledge.reindex' | translate }}
          </button>
        </div>
      }
      <nz-table #docs [nzData]="documents()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'portalChatbot.knowledge.title' | translate }}</th>
            <th>{{ 'portalChatbot.knowledge.sourceType' | translate }}</th>
            <th>{{ 'portalChatbot.knowledge.language' | translate }}</th>
            <th>{{ 'portalChatbot.knowledge.chunks' | translate }}</th>
            <th>{{ 'portalChatbot.knowledge.indexedAt' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (doc of docs.data; track doc.source_type + doc.source_id + doc.locale) {
            <tr>
              <td>
                {{ doc.title }}
                @if (doc.is_global) {
                  <nz-tag>{{ 'portalChatbot.knowledge.global' | translate }}</nz-tag>
                }
              </td>
              <td>{{ 'portalChatbot.sourceType.' + doc.source_type | translate }}</td>
              <td>{{ doc.locale }}</td>
              <td>{{ doc.chunks }}</td>
              <td>{{ doc.indexed_at | date: 'short' }}</td>
              <td>
                @if (canWrite() && !doc.is_global) {
                  <button
                    nz-button
                    nzDanger
                    nzSize="small"
                    type="button"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'portalChatbot.knowledge.confirmDelete' | translate"
                    (nzOnConfirm)="remove.emit(doc)"
                  >
                    {{ 'portalChatbot.knowledge.delete' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>

      <nz-modal
        [nzVisible]="editing()"
        [nzTitle]="'portalChatbot.knowledge.add' | translate"
        [nzOkText]="'portalChatbot.config.save' | translate"
        [nzCancelText]="'portalChatbot.console.cancel' | translate"
        [nzOkDisabled]="!valid()"
        [nzOkLoading]="saving()"
        (nzOnOk)="submit()"
        (nzOnCancel)="editing.set(false)"
      >
        <ng-container *nzModalContent>
          <div class="pcb-form" data-testid="pcb-kb-form">
            <label for="pcb-kb-title">{{ 'portalChatbot.knowledge.title' | translate }}</label>
            <input id="pcb-kb-title" nz-input name="title" maxlength="190" [(ngModel)]="title" />
            <label for="pcb-kb-type">{{ 'portalChatbot.knowledge.sourceType' | translate }}</label>
            <nz-select id="pcb-kb-type" name="type" [(ngModel)]="sourceType">
              @for (type of sourceTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'portalChatbot.sourceType.' + type | translate"
                />
              }
            </nz-select>
            <label for="pcb-kb-language">{{
              'portalChatbot.knowledge.language' | translate
            }}</label>
            <nz-select id="pcb-kb-language" name="language" [(ngModel)]="language">
              @for (item of languages; track item) {
                <nz-option
                  [nzValue]="item"
                  [nzLabel]="'portalChatbot.language.' + item | translate"
                />
              }
            </nz-select>
            <label for="pcb-kb-content">{{ 'portalChatbot.knowledge.content' | translate }}</label>
            <textarea
              id="pcb-kb-content"
              nz-input
              rows="8"
              name="content"
              [(ngModel)]="content"
            ></textarea>
          </div>
        </ng-container>
      </nz-modal>
    </section>
  `,
})
export class ChatbotKnowledgeTabComponent {
  readonly documents = input.required<ChatbotKnowledgeDocument[]>();
  readonly status = input<ChatbotKnowledgeStatus | null>(null);
  readonly saving = input(false);
  readonly canWrite = input(false);

  readonly saved = output<ChatbotKnowledgePayload>();
  readonly remove = output<ChatbotKnowledgeDocument>();
  readonly reindex = output<void>();

  protected readonly sourceTypes = CHAT_KNOWLEDGE_SOURCES;
  protected readonly languages = CHAT_KB_LANGUAGES;
  protected readonly editing = signal(false);
  protected readonly title = signal('');
  protected readonly content = signal('');
  protected readonly sourceType = signal<ChatKnowledgeSourceType>('faq');
  protected readonly language = signal<KbLanguage>('en');
  protected readonly valid = computed(
    () => this.title().trim() !== '' && this.content().trim() !== '',
  );

  protected openNew(): void {
    this.title.set('');
    this.content.set('');
    this.sourceType.set('faq');
    this.language.set('en');
    this.editing.set(true);
  }

  protected submit(): void {
    if (!this.valid()) {
      return;
    }
    this.saved.emit({
      source_type: this.sourceType(),
      locale: this.language(),
      title: this.title().trim(),
      content: this.content().trim(),
    });
    this.editing.set(false);
  }
}
