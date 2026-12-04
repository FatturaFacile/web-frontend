import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { Provider, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';

/** A refusal the stubbed backend answers with (RFC 7807: `title` is the code, `detail` the localised text). */
export class Refusal {
  constructor(
    readonly detail: string,
    readonly code: string,
    readonly status = 422,
    readonly context?: Record<string, unknown>,
  ) {}
}

export interface EamRender<T> {
  readonly fixture: ComponentFixture<T>;
  readonly http: HttpTestingController;
  /** `METHOD url` of every request the screen sent, in order. */
  readonly requests: string[];
  /** The bodies of the requests, keyed like `requests`. */
  readonly bodies: Map<string, unknown[]>;
  /** Answers the pending requests and renders again, `rounds` times. */
  settle(rounds?: number): Promise<void>;
  /** The element (or `null`) matching a `data-test` attribute anywhere in the document (the modals and drawers live in the overlay). */
  query(test: string): HTMLElement | null;
}

/**
 * Renders a standalone EAM screen over a stubbed backend. `answer` receives every request and returns the `data` of the envelope
 * (or a `Refusal`); the dictionary and the catalogs are answered with empty bodies unless `answer` handles them.
 */
export async function renderEam<T>(
  component: Type<T>,
  answer: (request: TestRequest) => unknown,
  inputs: Record<string, unknown> = {},
  providers: Provider[] = [],
): Promise<EamRender<T>> {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [component],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      provideNzDateFnsAdapter(),
      ...providers,
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(component);
  const http = TestBed.inject(HttpTestingController);
  const requests: string[] = [];
  const bodies = new Map<string, unknown[]>();

  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }

  const settle = async (rounds = 3): Promise<void> => {
    for (let round = 0; round < rounds; round++) {
      fixture.detectChanges();
      await new Promise<void>((resolve) => setTimeout(resolve, 40));

      for (const request of http.match(() => true)) {
        const key = `${request.request.method} ${request.request.url}`;
        requests.push(key);
        bodies.set(key, [...(bodies.get(key) ?? []), request.request.body]);

        if (request.cancelled) {
          continue;
        }

        const data = answer(request);

        if (data instanceof Refusal) {
          request.flush(
            {
              title: data.code,
              code: data.code,
              detail: data.detail,
              ...(data.context !== undefined ? { context: data.context } : {}),
            },
            { status: data.status, statusText: 'Unprocessable Entity' },
          );
        } else if (request.request.responseType === 'blob') {
          request.flush(data instanceof Blob ? data : new Blob(['%PDF']));
        } else {
          request.flush({
            success: true,
            message: '',
            data: data ?? [],
            meta: { total: 0, current_page: 1, last_page: 1, per_page: 25 },
          });
        }
      }

      fixture.detectChanges();
    }
  };

  fixture.detectChanges();

  return {
    fixture,
    http,
    requests,
    bodies,
    settle,
    query: (test: string): HTMLElement | null =>
      document.querySelector<HTMLElement>(`[data-test="${test}"]`),
  };
}

/** Sets the value of an input / textarea and tells Angular about it. */
export function type(element: HTMLElement | null, value: string): void {
  if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
    throw new Error('not an input');
  }
  element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
}
