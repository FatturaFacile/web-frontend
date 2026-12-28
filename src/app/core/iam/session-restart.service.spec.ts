import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { AuthStore } from '../auth/auth.store';
import { SessionRestartService } from './session-restart.service';

describe('SessionRestartService', () => {
  it('drops the stored profile, then reloads the app', () => {
    const logout = vi.fn();
    TestBed.configureTestingModule({ providers: [{ provide: AuthStore, useValue: { logout } }] });
    const service = TestBed.inject(SessionRestartService);
    const navigate = vi
      .spyOn(service as unknown as { navigate: (url: string) => void }, 'navigate')
      .mockImplementation(() => undefined);

    service.restart();

    expect(logout).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith('/');
    expect(logout.mock.invocationCallOrder[0]).toBeLessThan(navigate.mock.invocationCallOrder[0]);
  });
});
