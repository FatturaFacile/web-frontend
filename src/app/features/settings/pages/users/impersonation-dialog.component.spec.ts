import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { I18nService, IamApiService, UserResource } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalService } from 'ng-zorro-antd/modal';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ImpersonationDialogComponent } from './impersonation-dialog.component';

interface Dialog {
  form: { patchValue(value: object): void; getRawValue(): { consent: string; minutes: number } };
  confirmStart(): void;
  confirmEnd(): void;
  expiresAt(): string | null;
}

interface ConfirmOptions {
  nzOkDanger?: boolean;
  nzOnOk: () => Promise<void>;
}

const member: UserResource = {
  id: 'u2',
  name: 'Bruno',
  email: 'bruno@example.test',
  role: 'member',
  is_active: true,
};

describe('ImpersonationDialogComponent', () => {
  const iam = { startImpersonation: vi.fn(), endImpersonation: vi.fn() };
  const message = { success: vi.fn(), error: vi.fn() };
  const confirm = vi.fn<(options: ConfirmOptions) => void>();

  function setup(): { dialog: Dialog; select: (next: UserResource | null) => void } {
    TestBed.overrideComponent(ImpersonationDialogComponent, {
      set: {
        template: '',
        imports: [],
        providers: [{ provide: NzModalService, useValue: { confirm } }],
      },
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: IamApiService, useValue: iam },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
      ],
    });
    const fixture = TestBed.createComponent(ImpersonationDialogComponent);
    const select = (next: UserResource | null): void => {
      fixture.componentRef.setInput('member', next);
      fixture.detectChanges();
    };
    select(member);
    return { dialog: fixture.componentInstance as unknown as Dialog, select };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.resetTestingModule();
  });

  it('refuses to start without a consent or beyond the time limit', () => {
    const { dialog } = setup();

    dialog.confirmStart();
    dialog.form.patchValue({ consent: '   ' });
    dialog.confirmStart();
    dialog.form.patchValue({ consent: 'TICKET-1', minutes: 31 });
    dialog.confirmStart();

    expect(confirm).not.toHaveBeenCalled();
    expect(iam.startImpersonation).not.toHaveBeenCalled();
  });

  it('starts only after the confirmation and shows when the grant expires', async () => {
    iam.startImpersonation.mockReturnValue(of({ expires_at: '2026-01-01T10:15:00Z' }));
    const { dialog, select } = setup();
    dialog.form.patchValue({ consent: ' TICKET-1 ', minutes: 15 });

    dialog.confirmStart();
    expect(iam.startImpersonation).not.toHaveBeenCalled();
    const options = confirm.mock.calls[0][0];
    expect(options.nzOkDanger).toBe(true);
    await options.nzOnOk();

    expect(iam.startImpersonation).toHaveBeenCalledWith('u2', {
      consent_reference: 'TICKET-1',
      ttl_minutes: 15,
    });
    expect(dialog.expiresAt()).toBe('2026-01-01T10:15:00Z');

    select({ ...member, id: 'u3' });
    expect(dialog.expiresAt()).toBeNull();
    expect(dialog.form.getRawValue()).toEqual({ consent: '', minutes: 30 });
  });

  it('ends the sessions after the confirmation and reports a refusal', async () => {
    iam.endImpersonation.mockReturnValueOnce(of({ data: 1 }));
    const { dialog } = setup();

    dialog.confirmEnd();
    await confirm.mock.calls[0][0].nzOnOk();
    expect(iam.endImpersonation).toHaveBeenCalledWith('u2');
    expect(message.success).toHaveBeenCalledWith('iam.impersonation.ended');

    iam.endImpersonation.mockReturnValueOnce(
      throwError(() => new HttpErrorResponse({ status: 409, error: { detail: 'Refused' } })),
    );
    dialog.confirmEnd();
    await confirm.mock.calls[1][0].nzOnOk();
    expect(message.error).toHaveBeenCalledWith('Refused');
  });
});
