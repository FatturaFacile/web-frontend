import { Routes } from '@angular/router';

/**
 * Portal AI chatbot (Mod 307). The parent route guards the module (see `app.routes.ts`); the embeddable public widget
 * (`/chatbot/embed/:publicKey`) is declared outside the application shell next to the other public pages.
 */
export const PORTAL_CHATBOT_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    data: {
      breadcrumb: 'NAV.PORTAL_CHATBOT_CONSOLE',
      title: 'PAGE_TITLE.PORTAL_CHATBOT_CONSOLE',
    },
    loadComponent: () =>
      import('./chatbot-handoff-console.component').then((m) => m.ChatbotHandoffConsoleComponent),
  },
  {
    path: 'config',
    data: {
      breadcrumb: 'NAV.PORTAL_CHATBOT_CONFIG',
      title: 'PAGE_TITLE.PORTAL_CHATBOT_CONFIG',
    },
    loadComponent: () =>
      import('./chatbot-config-page.component').then((m) => m.ChatbotConfigPageComponent),
  },
];
