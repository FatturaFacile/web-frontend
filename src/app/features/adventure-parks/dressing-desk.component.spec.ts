import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdventureParksApiService, AuthStore, I18nService } from '@core';
import { participant, refusal, ticket, translateSpy, wrap } from './adventure-parks.testing';
import { DressingDeskComponent } from './dressing-desk.component';

describe('DressingDeskComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    vi.clearAllMocks();
    document.body
      .querySelectorAll('.cdk-overlay-container')
      .forEach((node) => (node.innerHTML = ''));
    api = {
      getTicketByCode: vi.fn(() => of(wrap(ticket()))),
      assignPpe: vi.fn(),
      recordBriefing: vi.fn(),
      startCourse: vi.fn(),
      markNoShow: vi.fn(),
      returnPpe: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: AdventureParksApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
        { provide: AuthStore, useValue: { user: () => ({ id: 'u-1' }) } },
      ],
    });
  });

  async function render() {
    const fixture = TestBed.createComponent(DressingDeskComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture;
  }

  async function scan(fixture: Awaited<ReturnType<typeof render>>, code: string) {
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector('[data-test="scan-input"]') as HTMLInputElement;
    input.value = code;
    input.dispatchEvent(new Event('input'));
    (root.querySelector('form.scan') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const text = (fixture: Awaited<ReturnType<typeof render>>) =>
    (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('focuses the barcode input and looks the ticket up by the scanned code', async () => {
    const fixture = await render();
    await new Promise((resolve) => setTimeout(resolve));
    const input = (fixture.nativeElement as HTMLElement).querySelector('[data-test="scan-input"]');
    expect(document.activeElement).toBe(input);

    await scan(fixture, 'ADV-0001');

    expect(api['getTicketByCode']).toHaveBeenCalledWith('ADV-0001');
    expect(text(fixture)).toContain('ADV-0001');
    expect(text(fixture)).toContain('adventureParks.desk.waiverSigned');
    expect(text(fixture)).toContain('adventureParks.wristband.BLUE');
    expect(text(fixture)).toContain('Visitor p-1');
  });

  it('records the safety briefing with the user at the desk as instructor', async () => {
    api['recordBriefing'].mockReturnValue(of(wrap(ticket({ briefing_completed: true }))));
    const fixture = await render();
    await scan(fixture, 'ADV-0001');
    const button = () =>
      (fixture.nativeElement as HTMLElement).querySelector(
        '[data-test="record-briefing"]',
      ) as HTMLButtonElement;
    expect(button().disabled).toBe(false);

    button().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api['recordBriefing']).toHaveBeenCalledWith('t-1', 'u-1');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-test="briefing-ok"]'),
    ).not.toBeNull();
    expect(button().disabled).toBe(true);
  });

  it('warns when the waiver of the ticket is not signed', async () => {
    api['getTicketByCode'].mockReturnValue(
      of(wrap(ticket({ waiver_signed: false, status: 'BOOKED' }))),
    );
    const fixture = await render();

    await scan(fixture, 'ADV-0001');

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-test="waiver-missing"]'),
    ).not.toBeNull();
  });

  it('assigns the scanned PPE to the first participant without equipment and moves to the next', async () => {
    const equipped = ticket({
      participants: [
        participant('p-1', {
          assignments: [
            {
              id: 'a-1',
              ppe_id: 'ppe-1',
              serial_code: 'HAR-000001',
              category: 'HARNESS',
              assigned_at: '2026-06-01T09:00:00Z',
              returned_at: null,
            },
          ],
        }),
        participant('p-2'),
      ],
    });
    api['assignPpe'].mockReturnValue(of(wrap(equipped)));
    const fixture = await render();
    await scan(fixture, 'ADV-0001');

    await scan(fixture, 'HAR-000001');

    expect(api['assignPpe']).toHaveBeenCalledWith('t-1', {
      participant_id: 'p-1',
      barcode: 'HAR-000001',
    });
    expect(text(fixture)).toContain('HAR-000001');
    expect(text(fixture)).toContain('adventureParks.desk.assigned');
    const selected = (fixture.nativeElement as HTMLElement).querySelector('.participant.selected');
    expect(selected?.getAttribute('data-test')).toBe('participant-p-2');
  });

  it('opens a blocking dialog with serial, category and reason when the PPE is refused', async () => {
    api['assignPpe'].mockReturnValue(
      throwError(() =>
        refusal('ppe_blocked', {
          serial_code: 'HAR-000099',
          category: 'HARNESS',
          reason: 'INSPECTION_OVERDUE',
        }),
      ),
    );
    const fixture = await render();
    await scan(fixture, 'ADV-0001');

    await scan(fixture, 'HAR-000099');

    const dialog = document.body.querySelector('[data-test="ppe-blocked"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.querySelector('[data-test="blocked-serial"]')?.textContent).toContain(
      'HAR-000099',
    );
    expect(dialog?.querySelector('[data-test="blocked-category"]')?.textContent).toContain(
      'adventureParks.category.HARNESS',
    );
    expect(dialog?.querySelector('[data-test="blocked-reason"]')?.textContent).toContain(
      'adventureParks.blockReason.INSPECTION_OVERDUE',
    );
    // A block is not a generic error: the translated inline alert stays hidden.
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-test="error"]')).toBeNull();
  });

  it('shows the translated refusal when the waiver is missing for the assignment', async () => {
    api['assignPpe'].mockReturnValue(throwError(() => refusal('waiver_missing')));
    const fixture = await render();
    await scan(fixture, 'ADV-0001');

    await scan(fixture, 'HAR-000001');

    expect(text(fixture)).toContain('adventureParks.error.waiver_missing');
  });

  it('gives all the equipment back with one scan of the ticket in return mode', async () => {
    api['returnPpe'].mockReturnValue(of(wrap(ticket({ status: 'RETURNED' }))));
    const fixture = await render();
    fixture.componentInstance['setMode']('return');
    fixture.detectChanges();

    await scan(fixture, 'ADV-0001');

    expect(api['getTicketByCode']).toHaveBeenCalledWith('ADV-0001');
    expect(api['returnPpe']).toHaveBeenCalledWith('t-1', {});
    expect(text(fixture)).toContain('adventureParks.desk.returned');
  });
});
