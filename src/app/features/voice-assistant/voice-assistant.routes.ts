import { Routes } from '@angular/router';
import { moduleGuard } from '@core';
import { VOICE_ASSISTANT_MODULE } from './voice-assistant.util';

export const VOICE_ASSISTANT_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'console' },
  {
    path: 'console',
    canActivate: [moduleGuard(VOICE_ASSISTANT_MODULE)],
    data: { breadcrumb: 'NAV.VOICE_ASSISTANT_CONSOLE', titleKey: 'NAV.VOICE_ASSISTANT_CONSOLE', tab: 'console' },
    loadComponent: () => import('./console/voice-console.component').then((m) => m.VoiceConsoleComponent),
  },
  {
    path: 'pick',
    canActivate: [moduleGuard(VOICE_ASSISTANT_MODULE)],
    data: { breadcrumb: 'NAV.VOICE_ASSISTANT_PICK', titleKey: 'NAV.VOICE_ASSISTANT_PICK', tab: 'pick' },
    loadComponent: () => import('./console/voice-console.component').then((m) => m.VoiceConsoleComponent),
  },
  {
    path: 'logs',
    canActivate: [moduleGuard(VOICE_ASSISTANT_MODULE)],
    data: { breadcrumb: 'NAV.VOICE_ASSISTANT_LOGS', titleKey: 'NAV.VOICE_ASSISTANT_LOGS' },
    loadComponent: () => import('./logs/voice-logs.component').then((m) => m.VoiceLogsComponent),
  },
  {
    path: 'settings',
    canActivate: [moduleGuard(VOICE_ASSISTANT_MODULE)],
    data: { breadcrumb: 'NAV.VOICE_ASSISTANT_SETTINGS', titleKey: 'NAV.VOICE_ASSISTANT_SETTINGS' },
    loadComponent: () => import('./settings/voice-assistant-settings.component').then((m) => m.VoiceAssistantSettingsComponent),
  },
  {
    // Authorization URL of the account linking (Alexa, Google): the platform sends the signed-in user here.
    path: 'link',
    canActivate: [moduleGuard(VOICE_ASSISTANT_MODULE, 'write')],
    data: { breadcrumb: 'NAV.VOICE_ASSISTANT_LINK', titleKey: 'NAV.VOICE_ASSISTANT_LINK' },
    loadComponent: () => import('./link/voice-oauth-consent.component').then((m) => m.VoiceOAuthConsentComponent),
  },
];

