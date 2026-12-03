import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { TranslateService } from '@core';
import { icons } from '../../../icons-provider';
import { binding, identity } from '../collaboration-workspace.fixtures';
import { CollaborationIntegrationService } from '../data-access/collaboration-integration.service';
import { CalendarBinding, CollaborationIdentity } from '../models/collaboration-workspace.models';
import { CalendarBindingsPanelComponent, emptyDraft } from './calendar-bindings-panel.component';

const apiSpy = {
  getProviderCalendars: vi.fn(),
  createBinding: vi.fn(),
  updateBinding: vi.fn(),
  deleteBinding: vi.fn(),
  syncNow: vi.fn(),
};
const messageSpy = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
const translateSpy = {
  translate: vi.fn().mockImplementation((key: string) => key),
  instant: vi.fn().mockImplementation((key: string) => key),
};

type Internals = {
  toggle(binding: CalendarBinding, flag: string, value: boolean): void;
  changeDirection(binding: CalendarBinding, direction: string): void;
  syncNow(binding: CalendarBinding): void;
  remove(binding: CalendarBinding): void;
  openAdd(): void;
  create(): void;
  patchFlag(flag: string, value: boolean): void;
  draft: { (): ReturnType<typeof emptyDraft> };
};

describe('CalendarBindingsPanelComponent', () => {
  let fixture: ComponentFixture<CalendarBindingsPanelComponent>;
  let component: CalendarBindingsPanelComponent;

  const internals = (): Internals => component as unknown as Internals;
  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

  function render(bindings: CalendarBinding[], identities: CollaborationIdentity[] = [identity()]): void {
    fixture.componentRef.setInput('bindings', bindings);
    fixture.componentRef.setInput('identities', identities);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    apiSpy.getProviderCalendars.mockReturnValue(of({ data: [{ id: 'cal-9', name: 'Work' }] }));
    apiSpy.createBinding.mockReturnValue(of({ data: binding() }));
    apiSpy.updateBinding.mockReturnValue(of({ data: binding() }));
    apiSpy.deleteBinding.mockReturnValue(of({ data: null }));
    apiSpy.syncNow.mockReturnValue(of({ data: { binding: binding(), report: { pushed: 1, removed: 0, pulled: 0, echoes: 2, failed: 0, error: null } } }));

    await TestBed.configureTestingModule({
      imports: [CalendarBindingsPanelComponent],
      providers: [
        { provide: CollaborationIntegrationService, useValue: apiSpy },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideNzIcons(icons),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CalendarBindingsPanelComponent);
    component = fixture.componentInstance;
  });

  it('always shows the GDPR / nLPD privacy notice about absences', () => {
    render([]);

    const notice = root().querySelector('[data-testid="privacy-notice"]');
    expect(notice).not.toBeNull();
    expect(root().textContent).toContain('COLLAB_WS_UI.PRIVACY.TITLE');
  });

  it('asks the user to link an account first when there is none that reaches a calendar', () => {
    render([], []);

    expect(root().querySelector('[data-testid="binding-link-first"]')).not.toBeNull();
    expect((root().querySelector('[data-testid="binding-add"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('lists the bindings with the state of the last sync', () => {
    render([binding(), binding({ id: 'bind-2', last_synced_at: null }), binding({ id: 'bind-3', last_sync_error: 'token expired' })]);

    expect(root().querySelectorAll('[data-testid="binding-card"]')).toHaveLength(3);
    expect(root().querySelector('[data-testid="binding-error-text"]')?.textContent).toContain('token expired');
    expect(root().textContent).toContain('COLLAB_WS_UI.CALENDAR.NEVER_SYNCED');
  });

  it('saves a module toggle of a binding and reloads', () => {
    render([binding()]);
    const changed = vi.fn();
    component.changed.subscribe(changed);

    internals().toggle(binding(), 'sync_approved_leaves', true);

    expect(apiSpy.updateBinding).toHaveBeenCalledWith('bind-1', { sync_approved_leaves: true });
    expect(messageSpy.success).toHaveBeenCalled();
    expect(changed).toHaveBeenCalled();
  });

  it('saves a change of direction', () => {
    render([binding()]);

    internals().changeDirection(binding(), 'erp_to_calendar_only');

    expect(apiSpy.updateBinding).toHaveBeenCalledWith('bind-1', { sync_direction: 'erp_to_calendar_only' });
  });

  it('reloads and shows the error when a toggle cannot be saved', () => {
    apiSpy.updateBinding.mockReturnValue(throwError(() => new Error('down')));
    render([binding()]);
    const changed = vi.fn();
    component.changed.subscribe(changed);

    internals().toggle(binding(), 'sync_tax_deadlines', true);

    expect(messageSpy.error).toHaveBeenCalled();
    expect(changed).toHaveBeenCalled();
  });

  it('triggers a manual sync and tells when it finished without an error', () => {
    render([binding()]);

    internals().syncNow(binding());

    expect(apiSpy.syncNow).toHaveBeenCalledWith('bind-1');
    expect(messageSpy.success).toHaveBeenCalledWith('COLLAB_WS_UI.CALENDAR.SYNC_DONE');
  });

  it('warns with the error of a manual sync that failed on the provider side', () => {
    apiSpy.syncNow.mockReturnValue(of({ data: { binding: binding(), report: { pushed: 0, removed: 0, pulled: 0, echoes: 0, failed: 1, error: 'Graph answered HTTP 403' } } }));
    render([binding()]);

    internals().syncNow(binding());

    expect(messageSpy.warning).toHaveBeenCalledWith('Graph answered HTTP 403');
  });

  it('removes a binding', () => {
    render([binding()]);

    internals().remove(binding());

    expect(apiSpy.deleteBinding).toHaveBeenCalledWith('bind-1');
  });

  it('opens the add dialog with the calendars of the linked account and the safe defaults', () => {
    render([], [identity()]);

    internals().openAdd();

    expect(apiSpy.getProviderCalendars).toHaveBeenCalledWith('microsoft_graph_outlook');
    const draft = internals().draft();
    expect(draft.calendarId).toBe('cal-9');
    expect(draft.direction).toBe('bi_directional');
    expect(draft.flags).toEqual({ sync_crm_meetings: true, sync_field_service_visits: true, sync_approved_leaves: false, sync_tax_deadlines: false });
  });

  it('creates a binding with the chosen calendar, direction and modules', () => {
    render([], [identity()]);
    internals().openAdd();
    internals().patchFlag('sync_approved_leaves', true);

    internals().create();

    expect(apiSpy.createBinding).toHaveBeenCalledWith({
      provider: 'microsoft_graph_outlook',
      external_calendar_id: 'cal-9',
      external_calendar_name: 'Work',
      sync_direction: 'bi_directional',
      sync_crm_meetings: true,
      sync_field_service_visits: true,
      sync_approved_leaves: true,
      sync_tax_deadlines: false,
    });
  });
});
