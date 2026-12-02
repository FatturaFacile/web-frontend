import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NzMessageService } from 'ng-zorro-antd/message';
import { afterEach, describe, expect, it } from 'vitest';
import { TranslateService } from '@core';
import { RejectReasonModalComponent } from './reject-reason-modal.component';
import { TimesheetApprovalsComponent } from './timesheet-approvals.component';
import { ApprovalInbox } from './timesheets.models';

const INBOX: ApprovalInbox = {
  pm: {
    entries: [
      {
        entry_id: 'e1',
        project_id: 'p1',
        project_name: 'Website',
        wbs_name: 'Design',
        employee_id: 'u1',
        employee_name: 'Ada',
        work_date: '2026-12-01',
        hours: '8.00',
        is_billable: true,
        description: null,
        revenue: '960.00',
        cost: '400.00',
        margin: '560.00',
      },
      {
        entry_id: 'e2',
        project_id: 'p1',
        project_name: 'Website',
        wbs_name: null,
        employee_id: 'u2',
        employee_name: 'Bob',
        work_date: '2026-12-02',
        hours: '4.00',
        is_billable: true,
        description: null,
        revenue: '480.00',
        cost: '200.00',
        margin: '280.00',
      },
    ],
    summary: { revenue: '1440.00', cost: '600.00', margin: '840.00' },
  },
  line_manager: {
    periods: [
      {
        id: 'pe1',
        employee_id: 'u1',
        employee_name: 'Ada',
        week_iso: '2026-W49',
        total_logged_hours: '40.00',
        billable_hours: '32.00',
        non_billable_hours: '8.00',
        status: 'Submitted',
        attendance_status: 'UnderLogged',
        attendance_delta: '2.00',
      },
    ],
    expense_reports: [],
  },
};

let fixture: ComponentFixture<TimesheetApprovalsComponent> | null = null;

async function settle(): Promise<void> {
  await fixture?.whenStable();
  fixture?.detectChanges();
  await new Promise<void>((resolve) => setTimeout(resolve, 20));
  fixture?.detectChanges();
}

async function render() {
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [TimesheetApprovalsComponent],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      NzMessageService,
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

  fixture = TestBed.createComponent(TimesheetApprovalsComponent);
  const http = TestBed.inject(HttpTestingController);

  fixture.detectChanges();
  http
    .expectOne((request) => request.url.includes('/timesheets/approvals/inbox'))
    .flush({ data: INBOX });
  await settle();

  return {
    http,
    component: fixture.componentInstance,
    element: fixture.nativeElement as HTMLElement,
  };
}

describe('TimesheetApprovalsComponent', () => {
  afterEach(() => {
    fixture?.destroy();
    fixture = null;
    TestBed.resetTestingModule();
  });

  it('lists the hours waiting for the project manager and the weeks of the line manager', async () => {
    const { component, element } = await render();

    expect(element.querySelector('[data-testid="ap-entry-e1"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="ap-entry-e2"]')).not.toBeNull();

    // The weeks of the line manager sit in the second tab, which only renders once it is selected.
    component.tab.set(1);
    await settle();

    expect(element.querySelector('[data-testid="ap-period-pe1"]')).not.toBeNull();
    expect(element.querySelector('[data-status="UnderLogged"]')).not.toBeNull();
  });

  it('previews revenue, cost and margin of the selection', async () => {
    const { component } = await render();

    expect(component.selectedSummary().margin).toBe('840.00');

    component.toggleEntry('e1', true);

    expect(component.selectedSummary()).toEqual({
      revenue: '960.00',
      cost: '400.00',
      margin: '560.00',
    });
  });

  it('approves the selected entries in bulk', async () => {
    const { http, component } = await render();

    component.toggleAllEntries(true);
    expect(component.selectedEntries().size).toBe(2);

    const done = component.bulkApproveEntries();
    const request = http.expectOne((candidate) =>
      candidate.url.endsWith('/timesheets/entries/pm-approve'),
    );

    expect(request.request.body).toEqual({ entry_ids: ['e1', 'e2'] });
    request.flush({ data: { approved: 2 } });
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
    http
      .expectOne((candidate) => candidate.url.includes('/timesheets/approvals/inbox'))
      .flush({ data: INBOX });
    await done;

    expect(component.selectedEntries().size).toBe(0);
  });

  it('approves a weekly timesheet', async () => {
    const { http, component } = await render();

    const done = component.approvePeriod(INBOX.line_manager.periods[0]);
    http
      .expectOne((request) => request.url.endsWith('/timesheets/periods/pe1/approve'))
      .flush({ data: {} });
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
    http
      .expectOne((request) => request.url.includes('/timesheets/approvals/inbox'))
      .flush({ data: INBOX });
    await done;
  });

  it('rejects an entry only with a reason', async () => {
    const { http, component } = await render();

    component.askReject({ kind: 'entry', entry: INBOX.pm.entries[0] });
    expect(component.rejectOpen()).toBe(true);
    expect(component.rejectSubject()).toContain('Ada');

    await component.reject('   ');
    http.expectNone((request) => request.url.includes('/pm-reject'));

    const done = component.reject('Not billable');
    const request = http.expectOne((candidate) =>
      candidate.url.endsWith('/timesheets/entries/e1/pm-reject'),
    );

    expect(request.request.body).toEqual({ reason: 'Not billable' });
    request.flush({});
    await new Promise<void>((resolve) => setTimeout(resolve, 10));
    http
      .expectOne((candidate) => candidate.url.includes('/timesheets/approvals/inbox'))
      .flush({ data: INBOX });
    await done;

    expect(component.rejectOpen()).toBe(false);
  });
});

describe('RejectReasonModalComponent', () => {
  it('stays invalid until a reason is written and emits it trimmed', async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [RejectReasonModalComponent],
      providers: [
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

    const modal = TestBed.createComponent(RejectReasonModalComponent).componentInstance;
    const reasons: string[] = [];
    modal.confirmed.subscribe((reason) => reasons.push(reason));

    expect(modal.valid()).toBe(false);
    modal.confirm();
    expect(reasons).toEqual([]);

    modal.reason.set('  wrong project ');
    expect(modal.valid()).toBe(true);
    modal.confirm();
    expect(reasons).toEqual(['wrong project']);
  });
});
