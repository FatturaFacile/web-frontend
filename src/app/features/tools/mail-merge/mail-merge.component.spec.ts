import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunicationApiService } from '@core';
import { MailMergeComponent } from './mail-merge.component';

const campaign = {
  id: 'c1',
  name: 'Opening hours',
  channel: 'email',
  purpose: 'service',
  audience_source: 'list',
  segment_id: null,
  subject: 'Hello',
  body: 'Hi {{name}}',
  status: 'draft',
  sent_count: 2,
  failed_count: 0,
  suppressed_count: 1,
};

const list = {
  columns: [
    { name: 'name', header: 'Name' },
    { name: 'email', header: 'Email' },
  ],
  email_column: 'email',
  count: 2,
  sample: [['Anna', 'anna@example.ch']],
  invalid_count: 1,
  issues: [{ line: 3, reason: 'invalid_email', value: 'x' }],
  duplicates: 1,
};

const message = {
  position: 0,
  total: 2,
  address: 'anna@example.ch',
  subject: 'Hello',
  body: 'Hi Anna',
  suppression_reason: 'opted_out',
  empty_fields: ['town'],
};

describe('MailMergeComponent', () => {
  let fixture: ComponentFixture<MailMergeComponent>;
  let component: MailMergeComponent;
  let api: Record<string, ReturnType<typeof vi.fn>>;

  const element = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${id}"]`);
  const render = () => fixture.detectChanges();

  const create = () => {
    component['patch']({ name: 'Opening hours', subject: 'Hello', body: 'Hi {{name}}' });
    component['setListText']('name;email\nAnna;anna@example.ch');
    component['save']();
    render();
  };

  beforeEach(() => {
    api = {
      getCampaigns: vi.fn(() =>
        of({ data: [campaign, { ...campaign, id: 'c2', audience_source: 'segment' }] }),
      ),
      createCampaign: vi.fn(() => of({ data: campaign })),
      updateCampaign: vi.fn(() => of({ data: campaign })),
      parseCampaignList: vi.fn(() => of({ data: list })),
      saveCampaignList: vi.fn(() => of({ data: list })),
      getCampaignList: vi.fn(() => of({ data: list })),
      getCampaignMessage: vi.fn(() => of({ data: message })),
      testCampaign: vi.fn(() => of({ data: { status: 'simulated', recipient: 'me@example.ch' } })),
      previewCampaign: vi.fn(() =>
        of({ data: { total: 2, deliverable: 1, suppressed: { opted_out: 1 } } }),
      ),
      sendCampaign: vi.fn(() => of({ data: campaign })),
      scheduleCampaign: vi.fn(() => of({ data: campaign })),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: CommunicationApiService, useValue: api }],
    });
    fixture = TestBed.createComponent(MailMergeComponent);
    component = fixture.componentInstance;
    render();
  });

  it('offers only the open campaigns that have a list', () => {
    expect(component['campaigns']().map((item) => item.id)).toEqual(['c1']);
  });

  it('shows the list read from the text', () => {
    component['setListText']('name;email\nAnna;anna@example.ch');
    component['readList']();
    render();

    expect(api['parseCampaignList']).toHaveBeenCalledWith({
      text: 'name;email\nAnna;anna@example.ch',
      email_column: null,
    });
    expect(element('merge-list')?.textContent).toContain('anna@example.ch');
    expect(component['fields']()).toContain('name');
  });

  it('reads a chosen file', async () => {
    const bytes = new TextEncoder().encode('email\nanna@example.ch');

    component['loadFile']([{ arrayBuffer: () => Promise.resolve(bytes.buffer) } as File]);
    await fixture.whenStable();

    expect(component['listText']()).toBe('email\nanna@example.ch');
    expect(api['parseCampaignList']).toHaveBeenCalled();
  });

  it('creates an e-mail campaign and stores its list, sending nothing', () => {
    create();

    expect(api['createCampaign']).toHaveBeenCalledWith({
      name: 'Opening hours',
      channel: 'email',
      purpose: 'service',
      subject: 'Hello',
      body: 'Hi {{name}}',
    });
    expect(api['saveCampaignList']).toHaveBeenCalledWith('c1', expect.anything());
    expect(component['ready']()).toBe(true);
    expect(api['sendCampaign']).not.toHaveBeenCalled();
    expect(api['testCampaign']).not.toHaveBeenCalled();
  });

  it('updates the same campaign after a refused list', () => {
    api['saveCampaignList'].mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 422, error: { message: 'No address' } })),
    );
    create();
    expect(element('merge-notice')?.textContent).toContain('No address');

    component['save']();

    expect(api['updateCampaign']).toHaveBeenCalledWith('c1', expect.anything());
  });

  it('does nothing with a campaign that has unsaved changes', () => {
    create();
    component['patch']({ body: 'Changed' });

    component['send']();
    component['test']();

    expect(api['sendCampaign']).not.toHaveBeenCalled();
    expect(api['testCampaign']).not.toHaveBeenCalled();
  });

  it('previews, tests and checks the audience of a saved campaign', () => {
    component['select']('c1');
    render();

    component['preview'](0);
    component['checkAudience']();
    render();
    expect(element('merge-message')?.textContent).toContain('Hi Anna');
    expect(element('merge-audience')).not.toBeNull();

    component['test']();
    expect(api['testCampaign']).toHaveBeenCalledWith('c1', 0);
    expect(component['notice']()?.values).toEqual({ address: 'me@example.ch' });
  });

  it('reports the result of a send', () => {
    component['select']('c1');

    component['send']();

    expect(api['sendCampaign']).toHaveBeenCalledWith('c1');
    expect(component['finished']()).toBe(true);
    expect(component['notice']()?.values).toEqual({ sent: 2, failed: 0, suppressed: 1 });
  });

  it('schedules only with a date', () => {
    component['select']('c1');
    component['schedule']();
    expect(api['scheduleCampaign']).not.toHaveBeenCalled();

    component['scheduleAt'].set('2030-01-01T10:00');
    component['schedule']();

    expect(api['scheduleCampaign']).toHaveBeenCalledWith(
      'c1',
      new Date('2030-01-01T10:00').toISOString(),
    );
    expect(component['finished']()).toBe(true);
  });

  it('inserts a field into the text', () => {
    component['insert']('name');

    expect(component['form']().body).toBe('{{name}}');
  });
});
