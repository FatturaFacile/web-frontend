import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentProviders, Provider } from '@angular/core';
import { provideRouter, Routes } from '@angular/router';
import { Page } from '@domain/supplier-portal/common.models';
import { icons } from '../app/icons-provider';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { vi } from 'vitest';

/** Message service double: the screens only call success, error, warning and info. */
export function messageSpy(): { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> } {
  return { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() };
}

/**
 * Providers every screen spec needs: the HTTP client in testing mode (the real I18nService then shows the translation keys,
 * as the dictionary is empty), the router, the icons and the message service double.
 */
export function screenProviders(message: ReturnType<typeof messageSpy>, routes: Routes = []): (Provider | EnvironmentProviders)[] {
  return [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes), provideNzIcons(icons), { provide: NzMessageService, useValue: message }];
}

/** A page of a list answer. */
export function pageOf<T>(items: T[]): Page<T> {
  return { items, meta: { currentPage: 1, perPage: 25, total: items.length, lastPage: 1 } };
}

/** A failed HTTP call as the interceptors pass it on (a 422 problem+json with a stable code). */
export function problemError(status: number, body: Record<string, unknown>): HttpErrorResponse {
  return new HttpErrorResponse({ status, error: body });
}

/** Renders a component the way the table specs of the repo do: first pass, stable, second pass. */
export async function settle(fixture: { detectChanges: () => void; whenStable: () => Promise<unknown> }): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

/** The body rows of the tables of a rendered component (the header and the empty placeholder rows included only if they have cells). */
export function bodyRows(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('tbody tr')).filter((row) => row.querySelector('td'));
}
