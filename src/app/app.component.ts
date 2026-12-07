import { HttpErrorResponse } from '@angular/common/http';
import { Component, effect, inject, OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRouteSnapshot, NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { NzLayoutModule } from 'ng-zorro-antd/layout';
import { filter, map } from 'rxjs';
import { AuthApiService } from '@core/api/auth-api.service';
import { AuthStore } from '@core/auth/auth.store';
import { I18nService } from '@core/i18n/i18n.service';
import { regionOfCountry } from '@core/i18n/i18n.types';
import { AppStore } from '@core/state/app.store';
import { DisplayPreferencesService } from '@core/theme/display-preferences.service';
import { ImpersonationBannerComponent } from '@core/iam/impersonation-banner.component';
import { DemoBannerComponent } from './features/sandbox-demo/components/demo-banner.component';
import { ConnectorStatusBannerComponent } from './features/observability/connector-status-banner.component';
import { HeaderComponent, SidebarComponent, BreadcrumbComponent } from './layout';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { SpotlightTourOverlayComponent } from './features/academy/spotlight-tour-overlay.component';
import { ContextualHelpDrawerComponent } from './features/academy/contextual-help-drawer.component';
import { AcademyStore } from './features/academy/academy.store';
import { SpotlightTourEngineService } from './features/academy/spotlight-tour-engine.service';
import { ToastHostComponent } from '@shared/ui/toast/toast-host.component';
import { GlobalSearchComponent } from '@shared/components/global-search/global-search.component';
import { CopilotDrawerComponent } from '@features/copilot/copilot-drawer.component';
import { CopilotStore } from '@features/copilot/copilot.store';
import { SignatureRequestHostComponent } from './features/e-signature/signature-request-host.component';
import { SignatureRequestService } from '@core/services/signature-request.service';
import { TranslationInspectorService } from '@core/i18n/customizer/translation-inspector.service';
import { TranslationLiveSyncService } from '@core/i18n/customizer/translation-live-sync.service';
import { TranslationEditorDrawerComponent } from './features/i18n-customizer/translation-editor-drawer.component';
import { TranslationInspectorOverlayComponent } from './features/i18n-customizer/translation-inspector-overlay.component';

/** True when the deepest active route is a customer-facing page (`data.publicPage`). */
function isPublicPage(root: ActivatedRouteSnapshot): boolean {
  let route: ActivatedRouteSnapshot | null = root;
  while (route) {
    if (route.data?.['publicPage'] === true) {
      return true;
    }
    route = route.firstChild;
  }
  return false;
}

@Component({
  selector: 'app-root',
  styleUrl: './app.component.scss',
  imports: [
    RouterOutlet,
    NzLayoutModule,
    HeaderComponent,
    ImpersonationBannerComponent,
    ConnectorStatusBannerComponent,
    DemoBannerComponent,
    SidebarComponent,
    BreadcrumbComponent,
    GlobalSearchComponent,
    CopilotDrawerComponent,
    ToastHostComponent,
    SpotlightTourOverlayComponent,
    ContextualHelpDrawerComponent,
    SignatureRequestHostComponent,
    TranslationInspectorOverlayComponent,
    TranslationEditorDrawerComponent,
    TranslatePipe,
  ],
  templateUrl: './app.component.html',
  host: { '(document:keydown)': 'onGlobalKeydown($event)' },
})
export class AppComponent implements OnInit {
  readonly appStore = inject(AppStore);
  readonly authStore = inject(AuthStore);
  readonly copilot = inject(CopilotStore);
  readonly academy = inject(AcademyStore);
  readonly tour = inject(SpotlightTourEngineService);
  readonly signatureRequest = inject(SignatureRequestService);
  private readonly authApi = inject(AuthApiService, { optional: true });
  private readonly displayPreferences = inject(DisplayPreferencesService, { optional: true });
  private readonly router = inject(Router);
  private readonly i18n = inject(I18nService);
  private readonly translationInspector = inject(TranslationInspectorService);
  private readonly translationLiveSync = inject(TranslationLiveSyncService);

  onGlobalKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'k') {
      if (!this.copilot.isOpen()) {
        event.preventDefault();
        this.copilot.open();
      }
    }
  }

  /** Swiss and Italian tenants get the regional dictionary of their language (it-CH, de-CH, fr-CH, it-IT). */
  private readonly regionSync = effect(() => this.i18n.setRegion(regionOfCountry(this.authStore.activeJurisdiction())));

  /** Public pages (RMA estimate/tracking) render without the shell, even for signed-in staff. */
  readonly publicPage = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => isPublicPage(this.router.routerState.snapshot.root)),
    ),
    { initialValue: isPublicPage(this.router.routerState.snapshot.root) },
  );

  /** Live translations: the tenant channel is joined once the user is signed in, and left on sign-out. */
  private readonly liveTranslations = effect(() => {
    if (this.authStore.isAuthenticated()) {
      void this.translationLiveSync.start();
    } else {
      this.translationLiveSync.stop();
    }
  });

  ngOnInit(): void {
    this.translationInspector.attach();
    this.syncProfileInBackground();
  }

  private syncProfileInBackground(): void {
    if (this.authStore.isAuthenticated() && this.authApi) {
      this.authApi.me().subscribe({
        next: (res) => {
          if (res?.data) {
            this.authStore.updateProfile(res.data);
          }
        },
        error: (err: unknown) => {
          if (err instanceof HttpErrorResponse && err.status === 401) {
            this.authStore.logout();
          }
        },
      });
    }
  }
}
