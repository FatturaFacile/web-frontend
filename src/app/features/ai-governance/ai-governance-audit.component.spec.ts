import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceAuditComponent } from './ai-governance-audit.component';
import {
  all,
  baseProviders,
  byId,
  inBody,
  logFixture,
  ok,
  page,
  settle,
} from './ai-governance.testing';

describe('AiGovernanceAuditComponent', () => {
  let fixture: ComponentFixture<AiGovernanceAuditComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  const message = { success: vi.fn(), error: vi.fn() };

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(AiGovernanceAuditComponent);
    await settle(fixture);
  }

  async function openFirst(): Promise<void> {
    byId(fixture, 'log-log-1')?.click();
    await settle(fixture);
  }

  beforeEach(() => {
    api = {
      auditLogs: vi.fn(() =>
        ok(
          [
            logFixture(),
            logFixture({
              id: 'log-2',
              chain_sequence: 2,
              status: 'completed',
              requires_hitl: false,
              hitl_status: 'not_required',
              content_intact: false,
            }),
          ],
          page(2),
        ),
      ),
      verifyChain: vi.fn(() => ok({ valid: true, checked: 2, broken_at: null })),
      exportAuditCsv: vi.fn(() => of(new Blob(['a,b'], { type: 'text/csv' }))),
      approve: vi.fn(() =>
        ok(
          logFixture({ status: 'hitl_approved', hitl_status: 'approved', hitl_reviewed_by: 'u2' }),
        ),
      ),
      reject: vi.fn(() =>
        ok(
          logFixture({
            status: 'hitl_rejected',
            hitl_status: 'rejected',
            hitl_reviewed_by: 'u2',
            hitl_notes: 'Wrong',
          }),
        ),
      ),
    };
    TestBed.configureTestingModule({
      providers: baseProviders([
        { provide: AiGovernanceApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
      ]) as never,
    });
    URL.createObjectURL = vi.fn(() => 'blob:export');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    fixture?.nativeElement.remove();
    document.body
      .querySelectorAll('.cdk-overlay-container')
      .forEach((node) => (node.innerHTML = ''));
    vi.restoreAllMocks();
  });

  it('lists the register with the status, the review and the integrity badge of each record', async () => {
    await create();

    expect(all(fixture, '[data-testid^="log-"]')).toHaveLength(2);
    expect(byId(fixture, 'log-log-1')?.textContent).toContain(
      'AI_GOV.STATUS_PENDING_HITL_APPROVAL',
    );
    expect(byId(fixture, 'log-log-1')?.textContent).toContain('AI_GOV.INTEGRITY_OK');
    expect(byId(fixture, 'log-log-2')?.textContent).toContain('AI_GOV.INTEGRITY_BAD');
  });

  it('filters the pending reviews with the queue switch', async () => {
    await create();
    (
      fixture.componentInstance as unknown as { togglePending: (on: boolean) => void }
    ).togglePending(true);
    await settle(fixture);

    expect(api['auditLogs']).toHaveBeenLastCalledWith(
      expect.objectContaining({ hitl_status: 'pending', page: 1 }),
    );
  });

  it('opens the detail with the redacted prompt and response, the counts and the sovereignty proof', async () => {
    await create();
    await openFirst();

    expect(inBody('prompt-preview')?.textContent).toBe('Pay [IBAN_1] to [PER_1]');
    expect(inBody('response-preview')?.textContent).toBe('Done [IBAN_1]');
    expect(inBody('pii-summary')?.textContent).toContain('AI_GOV.PII_IBAN: 2');
    expect(inBody('sovereign-proof')?.textContent).toContain('AI_GOV.SOVEREIGN');
    expect(inBody('hash')?.textContent).toContain('aaaa');
  });

  it('approves a pending result with the notes and refreshes the register', async () => {
    await create();
    await openFirst();
    const notes = inBody('notes') as HTMLTextAreaElement;
    notes.value = 'Checked';
    notes.dispatchEvent(new Event('input'));
    inBody('approve')?.click();
    await settle(fixture);

    expect(api['approve']).toHaveBeenCalledWith('log-1', 'Checked');
    expect(message.success).toHaveBeenCalled();
    expect(api['auditLogs']).toHaveBeenCalledTimes(2);
    expect(inBody('decision')?.textContent).toContain('AI_GOV.HITL_APPROVED');
  });

  it('does not reject without notes, and rejects with them', async () => {
    await create();
    await openFirst();
    inBody('reject')?.click();
    await settle(fixture);

    expect(api['reject']).not.toHaveBeenCalled();
    expect(inBody('review-error')?.textContent).toContain('AI_GOV.NOTES_REQUIRED');

    const notes = inBody('notes') as HTMLTextAreaElement;
    notes.value = 'Wrong';
    notes.dispatchEvent(new Event('input'));
    inBody('reject')?.click();
    await settle(fixture);

    expect(api['reject']).toHaveBeenCalledWith('log-1', 'Wrong');
    expect(inBody('decision')?.textContent).toContain('AI_GOV.HITL_REJECTED');
  });

  it('shows the error of a review that the API refuses', async () => {
    api['approve'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 409, error: { detail: 'Already decided' } }),
      ),
    );
    await create();
    await openFirst();
    inBody('approve')?.click();
    await settle(fixture);

    expect(inBody('review-error')?.textContent).toContain('Already decided');
  });

  it('verifies the hash chain and reports a broken one', async () => {
    await create();
    byId(fixture, 'verify')?.click();
    await settle(fixture);

    expect(byId(fixture, 'chain')?.textContent).toContain('AI_GOV.CHAIN_OK');

    api['verifyChain'].mockReturnValue(ok({ valid: false, checked: 2, broken_at: 2 }));
    byId(fixture, 'verify')?.click();
    await settle(fixture);

    expect(byId(fixture, 'chain')?.textContent).toContain('AI_GOV.CHAIN_BROKEN');
  });

  it('exports the register as CSV with the active filters', async () => {
    await create();
    byId(fixture, 'export')?.click();
    await settle(fixture);

    expect(api['exportAuditCsv']).toHaveBeenCalledWith(expect.objectContaining({ status: null }));
    expect(URL.createObjectURL).toHaveBeenCalled();
  });

  it('shows an error when the register cannot be loaded', async () => {
    api['auditLogs'].mockReturnValue(throwError(() => new Error('boom')));
    await create();

    expect(byId(fixture, 'load-error')).not.toBeNull();
  });
});
