import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HrApiService, TranslateService } from '@core';
import { icons } from '../../icons-provider';
import { HseApiService } from './hse-api.service';
import { HseIncidentsPageComponent } from './hse-incidents-page.component';
import { IncidentReport } from './hse.models';
import { HseStore } from './hse.store';

/** The protected members the template binds to. */
interface Internals {
  form: {
    patchValue(value: Record<string, unknown>): void;
    invalid: boolean;
    getRawValue(): Record<string, unknown>;
  };
  drawerOpen: { (): boolean; set(value: boolean): void };
  openActions(): { protocol: string; action: { description: string } }[];
  submit(): void;
}

const open: IncidentReport = {
  id: 'i1',
  protocol_number: 'INC-IT-2027-0001',
  jurisdiction: 'IT',
  incident_date: '2027-11-20T10:15:00+01:00',
  incident_type: 'first_aid_injury',
  description: 'Cut on a hand',
  prognosis_days: 2,
  status: 'corrective_actions_open',
  root_cause_analysis: null,
  corrective_actions: [
    { description: 'Replace the guard', verification_status: 'open' },
    { description: 'Train the team', verification_status: 'verified' },
  ],
  linked_insurance_claim_id: 'claim-1',
};

const closed: IncidentReport = {
  ...open,
  id: 'i2',
  protocol_number: 'INC-CH-2027-0002',
  jurisdiction: 'CH',
  status: 'closed',
  corrective_actions: [{ description: 'Closed one', verification_status: 'open' }],
  linked_insurance_claim_id: 'claim-2',
};

const wrap = <T>(data: T) => ({ success: true, message: '', data });

describe('HseIncidentsPageComponent', () => {
  const translateSpy = {
    instant: vi.fn((key: string) => key),
    translate: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
  };
  const messageSpy = { success: vi.fn(), error: vi.fn() };
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let hr: { getEmployees: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    api = {
      incidents: vi.fn(() => of(wrap([open, closed]))),
      reportIncident: vi.fn(() => of(wrap({ ...open, id: 'i3', protocol_number: 'INC-IT-2027-0003' }))),
    };
    hr = { getEmployees: vi.fn(() => of({ data: [{ id: 'e1', full_name: 'Anna Rossi' }] })) };
    TestBed.configureTestingModule({
      providers: [
        { provide: HseApiService, useValue: api },
        { provide: HrApiService, useValue: hr },
        { provide: NzMessageService, useValue: messageSpy },
        { provide: TranslateService, useValue: translateSpy },
        provideRouter([]),
        provideNzIcons(icons),
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(HseIncidentsPageComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, internals: fixture.componentInstance as unknown as Internals };
  }

  function fillValid(internals: Internals): void {
    internals.form.patchValue({
      type: 'lost_time_accident_inail_or_suva',
      employeeId: 'e1',
      description: 'Fall from a ladder',
      prognosisDays: 5,
      why1: 'Wet floor',
      why2: '  ',
      why3: 'No signage',
      correctiveAction: ' Add signage ',
    });
  }

  it('lists the incidents with their type, status and claim badge, all texts being translation keys', async () => {
    const { fixture } = await render();
    const el = fixture.nativeElement as HTMLElement;
    const content = el.textContent as string;

    expect(content).toContain('HSE.INC_TITLE');
    expect(content).toContain('HSE.INC_REPORT');
    expect(content).toContain('HSE.INC_PROTOCOL');
    expect(content).toContain('INC-IT-2027-0001');
    expect(content).toContain('Cut on a hand');
    expect(content).toContain('HSE.INC_TYPE_FIRST_AID');
    expect(content).toContain('HSE.INC_STATUS_CAPA_OPEN');
    expect(content).toContain('HSE.INC_STATUS_CLOSED');
    expect(el.querySelector('[data-testid="claim-i1"]')?.textContent).toContain('INAIL');
    expect(el.querySelector('[data-testid="claim-i2"]')?.textContent).toContain('SUVA Sunet');
  });

  it('gathers the unverified actions of the open incidents in the CAPA board', async () => {
    const { fixture, internals } = await render();
    const board = fixture.nativeElement.querySelector('[data-testid="capa-board"]') as HTMLElement;

    expect(internals.openActions()).toHaveLength(1);
    expect(board.textContent).toContain('Replace the guard');
    expect(board.textContent).not.toContain('Train the team');
    expect(board.textContent).not.toContain('Closed one');
  });

  it('shows an empty registry and an empty board without incidents', async () => {
    api['incidents'].mockReturnValue(of(wrap([])));

    const { fixture, internals } = await render();

    expect(internals.openActions()).toEqual([]);
    expect(fixture.nativeElement.querySelectorAll('[data-testid="capa-board"] li')).toHaveLength(0);
    expect(fixture.nativeElement.textContent).not.toContain('INC-IT-2027-0001');
  });

  it('is loading until the registry answers', () => {
    api['incidents'].mockReturnValue(new Subject<unknown>());

    const fixture = TestBed.createComponent(HseIncidentsPageComponent);
    fixture.detectChanges();

    expect(TestBed.inject(HseStore).loading()).toBe(true);
  });

  it('reports a failed load of the registry and of the employees with a translated message', async () => {
    api['incidents'].mockReturnValue(throwError(() => new Error('down')));
    hr.getEmployees.mockReturnValue(throwError(() => new Error('down')));

    await render();

    expect(messageSpy.error).toHaveBeenCalledTimes(2);
    expect(messageSpy.error).toHaveBeenCalledWith('HSE.LOAD_ERROR');
    expect(TestBed.inject(HseStore).loading()).toBe(false);
  });

  it('opens the reporting drawer from the report button', async () => {
    const { fixture, internals } = await render();

    expect(internals.drawerOpen()).toBe(false);

    (fixture.nativeElement.querySelector('[data-testid="report"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(internals.drawerOpen()).toBe(true);
    expect(document.body.querySelector('[data-testid="incident-form"]')).not.toBeNull();
    expect(document.body.textContent).toContain('HSE.INC_ROOT_CAUSE');
    expect(document.body.querySelectorAll('input.why')).toHaveLength(5);
  });

  it('does not report an incident without a description', async () => {
    const { internals } = await render();

    expect(internals.form.invalid).toBe(true);
    internals.submit();

    expect(api['reportIncident']).not.toHaveBeenCalled();
  });

  it('reports the incident with its 5 whys and corrective action, then closes and resets the form', async () => {
    const { internals } = await render();
    internals.drawerOpen.set(true);
    fillValid(internals);

    internals.submit();

    expect(api['reportIncident']).toHaveBeenCalledWith({
      incident_type: 'lost_time_accident_inail_or_suva',
      incident_date: expect.any(String),
      description: 'Fall from a ladder',
      prognosis_days: 5,
      involved_employee_ids: ['e1'],
      injury_dynamics: null,
      root_cause_analysis: { whys: ['Wet floor', 'No signage'], root_cause: 'No signage' },
      corrective_actions: [{ description: 'Add signage', verification_status: 'open' }],
    });
    expect(internals.drawerOpen()).toBe(false);
    expect(internals.form.getRawValue()['description']).toBe('');
    expect(TestBed.inject(HseStore).incidents()[0].protocol_number).toBe('INC-IT-2027-0003');
  });

  it('sends no root cause, action or employee when they are left empty', async () => {
    const { internals } = await render();

    internals.form.patchValue({ description: 'Slip' });
    internals.submit();

    expect(api['reportIncident']).toHaveBeenCalledWith(
      expect.objectContaining({
        involved_employee_ids: [],
        root_cause_analysis: null,
        corrective_actions: [],
      }),
    );
  });

  it('shows the detail of the API on a failed report and keeps the drawer open', async () => {
    const { internals } = await render();
    internals.drawerOpen.set(true);
    internals.form.patchValue({ description: 'Slip' });

    api['reportIncident'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Incident date in the future' } })),
    );
    internals.submit();
    expect(messageSpy.error).toHaveBeenLastCalledWith('Incident date in the future');

    api['reportIncident'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 500, error: null })),
    );
    internals.submit();
    expect(messageSpy.error).toHaveBeenLastCalledWith('HSE.SAVE_ERROR');
    expect(internals.drawerOpen()).toBe(true);
  });
});
