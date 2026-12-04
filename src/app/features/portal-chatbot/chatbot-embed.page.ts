import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PortalAiChatbotWidgetComponent } from './portal-ai-chatbot-widget.component';

/** Public page of the embeddable chat widget (iframe of the company website): the unguessable public key of the channel is the credential. */
@Component({
  selector: 'app-chatbot-embed-page',
  imports: [PortalAiChatbotWidgetComponent],
  styleUrl: './portal-chatbot.scss',
  template: `<app-portal-ai-chatbot-widget
    mode="public"
    [publicKey]="publicKey"
    [docked]="true"
  />`,
})
export class ChatbotEmbedPageComponent {
  protected readonly publicKey = inject(ActivatedRoute).snapshot.paramMap.get('publicKey');
}
