import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AiGovernanceApiService } from './ai-governance-api.service';
import { AiGovernanceOptOutsComponent } from './ai-governance-opt-outs.component';
import {
  all,
  baseProviders,
  byId,
  inBody,
  ok,
  optOutFixture,
  page,
  settle,
} from './ai-governance.testing';

describe('AiGovernanceOptOutsComponent', () => {
  let fixture: ComponentFixture<AiGovernanceOptOutsComponent>;
  let api: Record<string, ReturnType<typeof vi.fn>>;
  const message = { success: vi.fn(), error: vi.fn() };

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(AiGovernanceOptOutsComponent);
    await settle(fixture);
  }

  beforeEach(() => {
    api = {
      optOuts: vi.fn(() =>
        ok(
          [
            optOutFixture(),
            optOutFixture({
              id: 'oo-2',
              subject_type: 'user',
              revoked_at: '2026-12-02T09:00:00Z',
              is_active: false,
            }),
          ],
          page(2),
        ),
      ),
      createOptOut: vi.fn(() => ok(optOutFixture())),
      revokeOptOut: vi.fn(() => ok(optOutFixture({ is_active: false }))),
      selfOptOut: vi.fn(() => ok({ opted_out: false, opt_out: null })),
      setSelfOptOut: vi.fn(() =>
        ok({ opted_out: true, opt_out: optOutFixture({ subject_type: 'user' }) }),
      ),
      optOutStatus: vi.fn(() => ok({ opted_out: false, opt_out: null })),
    };
    TestBed.configureTestingModule({
      providers: baseProviders([
        { provide: AiGovernanceApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
      ]) as never,
    });
  });

  afterEach(() => {
    fixture?.nativeElement.remove();
    document.body
      .querySelectorAll('.cdk-overlay-container')
      .forEach((node) => (node.innerHTML = ''));
    vi.restoreAllMocks();
  });

  it('lists the active opt-outs first and offers to revoke only the active ones', async () => {
    await create();

    expect(api['optOuts']).toHaveBeenCalledWith(
      expect.objectContaining({ active: true, subject_type: null }),
    );
    expect(
      all(fixture, '[data-testid^="optout-"]').filter((row) => row.tagName === 'TR'),
    ).toHaveLength(2);
    expect(byId(fixture, 'revoke-oo-1')).not.toBeNull();
    expect(byId(fixture, 'revoke-oo-2')).toBeNull();
  });

  it('shows the self service switch of the signed-in user', async () => {
    await create();

    expect(byId(fixture, 'self')?.querySelector('[data-testid="ai-opt-out"]')).not.toBeNull();
    expect(api['selfOptOut']).toHaveBeenCalled();
  });

  it('registers an opt-out of a customer', async () => {
    await create();
    byId(fixture, 'add')?.click();
    await settle(fixture);
    const id = inBody('n-id') as HTMLInputElement;
    id.value = 'c-9';
    id.dispatchEvent(new Event('input'));
    await settle(fixture);
    inBody('save')?.click();
    await settle(fixture);

    expect(api['createOptOut']).toHaveBeenCalledWith('customer', 'c-9', null);
    expect(api['optOuts']).toHaveBeenCalledTimes(2);
  });

  it('shows the refusal of an unknown subject', async () => {
    api['createOptOut'].mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { detail: 'Subject not found' } }),
      ),
    );
    await create();
    byId(fixture, 'add')?.click();
    await settle(fixture);
    const id = inBody('n-id') as HTMLInputElement;
    id.value = 'nope';
    id.dispatchEvent(new Event('input'));
    await settle(fixture);
    inBody('save')?.click();
    await settle(fixture);

    expect(inBody('form-error')?.textContent).toContain('Subject not found');
  });

  it('revokes an opt-out and reloads', async () => {
    await create();
    (
      fixture.componentInstance as unknown as {
        revoke: (row: ReturnType<typeof optOutFixture>) => void;
      }
    ).revoke(optOutFixture());
    await settle(fixture);

    expect(api['revokeOptOut']).toHaveBeenCalledWith('oo-1');
    expect(api['optOuts']).toHaveBeenCalledTimes(2);
  });

  it('shows an error when the registry cannot be loaded', async () => {
    api['optOuts'].mockReturnValue(throwError(() => new Error('boom')));
    await create();

    expect(byId(fixture, 'load-error')).not.toBeNull();
  });
});
