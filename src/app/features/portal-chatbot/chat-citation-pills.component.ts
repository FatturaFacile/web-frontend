import { Component, computed, input, signal } from '@angular/core';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ChatCitation } from '@core';
import { TranslatePipe } from '@shared';

/** Source citations of a RAG answer: one pill per passage, expandable to the verified excerpt (manual, section, page). */
@Component({
  selector: 'app-chat-citation-pills',
  imports: [NzTagModule, TranslatePipe],
  styleUrl: './portal-chatbot.scss',
  template: `
    @if (citations().length > 0) {
      <div
        class="pcb-citations"
        role="group"
        [attr.aria-label]="'portalChatbot.citation.sources' | translate"
        data-testid="pcb-citations"
      >
        @for (citation of citations(); track citation.chunk_id; let index = $index) {
          <button
            type="button"
            class="pcb-pill"
            [attr.aria-expanded]="expanded() === index"
            [attr.data-testid]="'pcb-citation-' + index"
            (click)="toggle(index)"
          >
            <i class="fa-solid fa-book-open" aria-hidden="true"></i>
            <span class="pcb-pill-title">{{ label(citation) }}</span>
          </button>
        }
        @if (active(); as citation) {
          <div class="pcb-citation-excerpt" role="note" data-testid="pcb-citation-excerpt">
            <nz-tag>{{ 'portalChatbot.sourceType.' + citation.source_type | translate }}</nz-tag>
            <strong>{{ citation.document_title }}</strong>
            @if (citation.section) {
              <span>
                · {{ 'portalChatbot.citation.section' | translate }}: {{ citation.section }}</span
              >
            }
            @if (citation.page) {
              <span> · {{ 'portalChatbot.citation.page' | translate }}: {{ citation.page }}</span>
            }
            <p>{{ citation.excerpt }}</p>
          </div>
        }
      </div>
    }
  `,
})
export class ChatCitationPillsComponent {
  readonly citations = input.required<ChatCitation[]>();

  protected readonly expanded = signal<number | null>(null);
  protected readonly active = computed(() => {
    const index = this.expanded();
    return index === null ? null : (this.citations()[index] ?? null);
  });

  protected toggle(index: number): void {
    this.expanded.update((current) => (current === index ? null : index));
  }

  protected label(citation: ChatCitation): string {
    return citation.section
      ? `${citation.document_title} · ${citation.section}`
      : citation.document_title;
  }
}
