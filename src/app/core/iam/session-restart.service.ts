import { DOCUMENT } from '@angular/common';
import { inject, Service } from '@angular/core';
import { AuthStore } from '../auth/auth.store';

/**
 * Restarts the app after the server changed who the session acts for. The stored profile belongs to the previous user:
 * it is dropped, and the reload asks the API who is signed in now, so that no state of one user reaches the other.
 */
@Service()
export class SessionRestartService {
  private readonly authStore = inject(AuthStore);
  private readonly document = inject(DOCUMENT);

  restart(): void {
    this.authStore.logout();
    this.navigate('/');
  }

  protected navigate(url: string): void {
    this.document.defaultView?.location.assign(url);
  }
}
