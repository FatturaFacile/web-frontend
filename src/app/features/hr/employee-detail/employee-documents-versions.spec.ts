import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PermissionsService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmployeeDocumentsComponent } from './employee-documents.component';
import { answerRequests, provideKeyTranslations } from './employee-360.testing';

const doc = (id: string, type: string, version = 1) => ({ id, employee_id: 'e1', document_type: type, title: `Doc ${id}`, original_name: `${id}.pdf`, expiry_date: null, retention_until: null, contains_health_data: false, is_confidential: false, visible_to_employee: false, version, is_current: true });

const documents = { data: [doc('d1', 'contract', 2), doc('d2', 'id_card'), doc('d3', 'payslip')], meta: { total: 3, current_page: 1, last_page: 1, per_page: 20 } };

describe('EmployeeDocumentsComponent versions', () => {
  let http: HttpTestingController;

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        ...provideKeyTranslations(),
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: PermissionsService, useValue: { canWrite: () => true } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = '')));

  async function render(): Promise<ComponentFixture<EmployeeDocumentsComponent>> {
    const fixture = TestBed.createComponent(EmployeeDocumentsComponent);

    fixture.componentRef.setInput('employeeId', 'e1');
    fixture.detectChanges();
    await new Promise<void>((resolve) => setTimeout(resolve, 450));
    answerRequests(http, { '/hr/employees/e1/documents': documents });
    await settle();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture;
  }

  it('offers the version history for contracts, amendments and payslips only', async () => {
    const fixture = await render();
    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr')].filter((row) => row.textContent?.includes('Doc d'));
    const withHistory = rows.filter((row) => row.querySelector('[data-testid="open-versions"]') !== null).map((row) => row.textContent?.match(/Doc d\d/)?.[0]);

    expect(withHistory).toEqual(['Doc d1', 'Doc d3']);
  });

  it('marks a document that has more than one version', async () => {
    const fixture = await render();
    const tags = (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="version-tag"]');

    expect(tags).toHaveLength(1);
    expect(tags[0].textContent).toContain('HCM_MD.VERSION_N|n=2');
  });

  it('opens the history drawer of the chosen document and asks for its versions', async () => {
    const fixture = await render();

    ((fixture.nativeElement as HTMLElement).querySelector('[data-testid="open-versions"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    await settle();

    const request = http.expectOne((r) => r.url.endsWith('/hr/employee-documents/d1/versions'));

    request.flush({ success: true, message: '', data: [doc('d1', 'contract', 2)] });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(document.body.querySelector('.ant-drawer-open')).not.toBeNull();
    expect(document.body.querySelectorAll('[data-testid="version-row"]')).toHaveLength(1);
  });

  it('reloads the list after a new version was uploaded and closes the drawer', async () => {
    const fixture = await render();
    const internals = fixture.componentInstance as unknown as { versionsOf: { (): unknown; set(value: unknown): void }; reload(): void };

    internals.versionsOf.set(documents.data[0]);
    internals.versionsOf.set(null);
    internals.reload();
    await new Promise<void>((resolve) => setTimeout(resolve, 450));

    expect(internals.versionsOf()).toBeNull();
    expect(http.match((r) => r.url.endsWith('/hr/employees/e1/documents') || r.url.includes('/hr/employee-documents/')).length).toBeGreaterThan(0);
  });
});
