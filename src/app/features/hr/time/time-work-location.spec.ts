import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answerRequests, envelope, provideKeyTranslations } from '../employee-detail/employee-360.testing';
import { CrudField } from '../shared/crud/crud.types';
import { TimeReportComponent } from './time-report.component';
import { TimeComponent } from './time.component';

const report = {
  employee_id: 'u1',
  employee_name: 'Mario Rossi',
  recording_mode: 'Detailed',
  from: '2026-11-01',
  to: '2026-11-30',
  days: [],
  weeks: [],
  worked_minutes: 9600,
  target_minutes: 9600,
  credited_minutes: 9600,
  balance_minutes: 0,
  balance: '0.00',
  statutory_overtime_minutes: 0,
  statutory_overtime_before_minutes: 0,
  statutory_overtime_year_minutes: 0,
  statutory_overtime_cap_minutes: 0,
  days_with_issues: 0,
  issues: [],
};

describe('Work location in the time screens', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), ...provideKeyTranslations()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('time report', () => {
    async function run(workLocationDays: unknown): Promise<HTMLElement> {
      const fixture = TestBed.createComponent(TimeReportComponent);
      const internals = fixture.componentInstance as unknown as {
        from: { set(value: string): void };
        to: { set(value: string): void };
        search(): void;
      };

      fixture.componentRef.setInput('employees', []);
      fixture.detectChanges();
      internals.from.set('2026-11-01');
      internals.to.set('2026-11-30');
      internals.search();

      answerRequests(http, { '/hr/time/report': envelope({ ...report, work_location_days: workLocationDays }) });
      await fixture.whenStable();
      fixture.detectChanges();

      return fixture.nativeElement as HTMLElement;
    }

    it('shows the remote work days of the period with the days of every location', async () => {
      const el = await run({ office: 12, remote: 5, smart_working: 2, client_site: 0, field: 1, unspecified: 1, remote_work_days: 7, total_days: 21 });

      expect(el.querySelector('[data-testid="remote-days"]')?.textContent).toBe('7');
      expect(el.textContent).toContain('HCM_MD.REMOTE_WORK_DAYS');
      expect(el.textContent).toContain('/ 21');

      const tags = [...el.querySelectorAll('[data-testid="location-days"]')].map((tag) => tag.textContent?.trim());

      expect(tags).toEqual([
        'HCM_MD.WORK_LOCATION_OFFICE: 12',
        'HCM_MD.WORK_LOCATION_REMOTE: 5',
        'HCM_MD.WORK_LOCATION_SMART_WORKING: 2',
        'HCM_MD.WORK_LOCATION_FIELD: 1',
        'HCM_MD.WORK_LOCATION_UNSPECIFIED: 1',
      ]);
    });

    it('shows zero remote days and no location tags for a period without records', async () => {
      const el = await run({ office: 0, remote: 0, smart_working: 0, client_site: 0, field: 0, unspecified: 0, remote_work_days: 0, total_days: 0 });

      expect(el.querySelector('[data-testid="remote-days"]')?.textContent).toBe('0');
      expect(el.querySelectorAll('[data-testid="location-days"]')).toHaveLength(0);
    });

    it('shows nothing about locations when the API does not send them', async () => {
      const el = await run(undefined);

      expect(el.querySelector('[data-testid="remote-days"]')).toBeNull();
      expect(el.textContent).toContain('Mario Rossi');
    });
  });

  describe('time event form', () => {
    it('offers the five work locations and a note of up to 255 characters when an event is recorded or corrected', () => {
      const fixture = TestBed.createComponent(TimeComponent);
      const config = (fixture.componentInstance as unknown as { eventsConfig(): { fields: CrudField[] } }).eventsConfig();
      const location = config.fields.find((field) => field.key === 'work_location');
      const note = config.fields.find((field) => field.key === 'work_location_note');

      expect(location?.type).toBe('select');
      expect(location?.nullable).toBe(true);
      expect(location?.required).toBeUndefined();
      expect(location?.options?.().map((option) => option.value)).toEqual(['office', 'remote', 'smart_working', 'client_site', 'field']);
      expect(location?.options?.().map((option) => option.labelKey)).toEqual([
        'HCM_MD.WORK_LOCATION_OFFICE',
        'HCM_MD.WORK_LOCATION_REMOTE',
        'HCM_MD.WORK_LOCATION_SMART_WORKING',
        'HCM_MD.WORK_LOCATION_CLIENT_SITE',
        'HCM_MD.WORK_LOCATION_FIELD',
      ]);
      expect(note).toMatchObject({ type: 'text', nullable: true, maxLength: 255, labelKey: 'HCM360.WORK_LOCATION_NOTE' });
      expect(note?.createOnly).toBeUndefined();
      expect(location?.createOnly).toBeUndefined();
    });
  });
});
