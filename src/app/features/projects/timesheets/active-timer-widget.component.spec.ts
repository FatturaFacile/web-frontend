import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PermissionsService, TranslateService } from '@core';
import { ActiveTimerWidgetComponent } from './active-timer-widget.component';
import { ActiveTimer } from './timesheets.models';

const TIMER: ActiveTimer = {
  id: 't1',
  project_id: 'p1',
  project_name: 'Website',
  project_number: 'P-100',
  wbs_node_id: 'w1',
  wbs_name: 'Design',
  ticket_id: null,
  activity_type_code: 'DEV',
  is_billable: true,
  description: null,
  started_at: '2026-12-01T08:00:00Z',
  accumulated_seconds: 0,
  is_paused: false,
  elapsed_seconds: 3661,
  server_time: '2026-12-01T09:01:01Z',
};

let fixture: ComponentFixture<ActiveTimerWidgetComponent> | null = null;

async function render(canRead: boolean, timer: ActiveTimer | null) {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [ActiveTimerWidgetComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: PermissionsService, useValue: { canRead: () => canRead } },
      {
        provide: TranslateService,
        useValue: {
          currentLanguage: signal('en'),
          translate: (key: string) => key,
          instant: (key: string) => key,
        },
      },
    ],
  }).compileComponents();

  fixture = TestBed.createComponent(ActiveTimerWidgetComponent);
  const http = TestBed.inject(HttpTestingController);

  fixture.detectChanges();

  if (canRead) {
    http
      .expectOne(
        (request) => request.url.endsWith('/projects/timesheets/timer') && request.method === 'GET',
      )
      .flush({ data: timer });
  } else {
    http.expectNone((request) => request.url.endsWith('/projects/timesheets/timer'));
  }

  await fixture.whenStable();
  fixture.detectChanges();

  return { http, element: fixture.nativeElement as HTMLElement };
}

describe('ActiveTimerWidgetComponent', () => {
  afterEach(() => {
    fixture?.destroy();
    fixture = null;
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('shows the running clock, the project badge and the billable flag', async () => {
    const { element } = await render(true, TIMER);

    expect(element.querySelector('[data-testid="timer-clock"]')?.textContent?.trim()).toBe(
      '01:01:01',
    );
    expect(element.querySelector('[data-testid="timer-badge"]')?.textContent).toContain('P-100');
    expect(element.querySelector('[data-testid="timer-badge"]')?.textContent).toContain('Design');
    expect(element.querySelector('[data-testid="timer-billable"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="timer-pause"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="timer-resume"]')).toBeNull();
  });

  it('pauses the timer from the top bar and then offers to resume', async () => {
    const { http, element } = await render(true, TIMER);

    (element.querySelector('[data-testid="timer-pause"]') as HTMLButtonElement).click();
    http
      .expectOne((request) => request.url.endsWith('/timesheets/timer/pause'))
      .flush({ data: { ...TIMER, is_paused: true, elapsed_seconds: 3700 } });
    await fixture?.whenStable();
    fixture?.detectChanges();

    expect(element.querySelector('[data-testid="timer-resume"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="timer-clock"]')?.textContent?.trim()).toBe(
      '01:01:40',
    );
  });

  it('stops the timer and clears the widget', async () => {
    const { http, element } = await render(true, TIMER);

    (element.querySelector('[data-testid="timer-stop"]') as HTMLButtonElement).click();
    http
      .expectOne((request) => request.url.endsWith('/timesheets/timer/stop'))
      .flush({ data: { entry: {}, timer: null } });
    await fixture?.whenStable();
    fixture?.detectChanges();

    expect(element.querySelector('[data-testid="timer-clock"]')).toBeNull();
    expect(element.querySelector('[data-testid="timer-switch"]')).not.toBeNull();
  });

  it('offers only the start button when no timer runs', async () => {
    const { element } = await render(true, null);

    expect(element.querySelector('[data-testid="timer-clock"]')).toBeNull();
    expect(element.querySelector('[data-testid="timer-switch"]')).not.toBeNull();
  });

  it('is hidden and silent without access to the projects', async () => {
    const { element } = await render(false, null);

    expect(element.querySelector('.timer-widget')).toBeNull();
  });
});
