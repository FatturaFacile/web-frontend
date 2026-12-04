import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { supplierApiBase } from '../../core/supplier-area.config';
import {
  LoginOutcome,
  LoginRequestReceipt,
  NewOrgUser,
  OrgUserChanges,
  SecondFactorMethod,
  SupplierPortalUser,
  SupplierSessionInfo,
  TwoFactorSetup,
} from '../../domain/auth.model';
import {
  DataDto,
  LoginRequestReceiptDto,
  PortalUserDto,
  SessionInfoDto,
  TwoFactorSetupDto,
  VerifyPayloadDto,
  VerifyResultDto,
} from '../dto/supplier-area.dto';
import {
  toLoginOutcome,
  toLoginReceipt,
  toNewOrgUserDto,
  toOrgUserChangesDto,
  toPortalUser,
  toSessionInfo,
  toTwoFactorSetup,
} from '../mappers/auth.mapper';

/**
 * Passwordless sign-in, session, second factor and the colleagues of the supplier organisation
 * (`{api}/supplier-self-service/auth/*` and `/org/users`). Provided in the supplier-area routes, so it uses the isolated
 * `HttpClient` of the area.
 */
@Injectable()
export class SupplierAuthRepository {
  private readonly http = inject(HttpClient);

  /** Always answers the same, whether or not the address belongs to a user (no enumeration). */
  requestLogin(email: string, tenantId: string | null = null): Observable<LoginRequestReceipt> {
    return this.http
      .post<DataDto<LoginRequestReceiptDto>>(`${supplierApiBase()}/auth/login-request`, {
        email: email.trim(),
        ...(tenantId ? { tenant_id: tenantId } : {}),
      })
      .pipe(map((response) => toLoginReceipt(response.data)));
  }

  verifyCode(email: string, code: string): Observable<LoginOutcome> {
    return this.verify({ email: email.trim(), code });
  }

  verifyLink(token: string): Observable<LoginOutcome> {
    return this.verify({ token });
  }

  secondFactor(secondFactorToken: string, code: string): Observable<LoginOutcome> {
    return this.http
      .post<DataDto<VerifyResultDto>>(`${supplierApiBase()}/auth/second-factor`, {
        second_factor_token: secondFactorToken,
        code,
      })
      .pipe(map((response) => toLoginOutcome(response.data)));
  }

  session(): Observable<SupplierSessionInfo> {
    return this.http
      .get<DataDto<SessionInfoDto>>(`${supplierApiBase()}/auth/session`)
      .pipe(map((response) => toSessionInfo(response.data)));
  }

  logout(): Observable<void> {
    return this.http.post(`${supplierApiBase()}/auth/logout`, {}).pipe(map(() => undefined));
  }

  setupTwoFactor(method: SecondFactorMethod): Observable<TwoFactorSetup> {
    return this.http
      .post<DataDto<TwoFactorSetupDto> | TwoFactorSetupDto>(`${supplierApiBase()}/auth/2fa/setup`, { method })
      .pipe(
        map((response) => toTwoFactorSetup('data' in response ? response.data : response)),
      );
  }

  enableTwoFactor(method: SecondFactorMethod, code: string): Observable<SupplierPortalUser> {
    return this.http
      .post<DataDto<PortalUserDto>>(`${supplierApiBase()}/auth/2fa/enable`, { method, code })
      .pipe(map((response) => toPortalUser(response.data)));
  }

  sendDisableCode(): Observable<void> {
    return this.http.post(`${supplierApiBase()}/auth/2fa/send-code`, {}).pipe(map(() => undefined));
  }

  disableTwoFactor(code: string): Observable<SupplierPortalUser> {
    return this.http
      .post<DataDto<PortalUserDto>>(`${supplierApiBase()}/auth/2fa/disable`, { code })
      .pipe(map((response) => toPortalUser(response.data)));
  }

  users(): Observable<SupplierPortalUser[]> {
    return this.http
      .get<DataDto<PortalUserDto[]>>(`${supplierApiBase()}/org/users`)
      .pipe(map((response) => response.data.map(toPortalUser)));
  }

  inviteUser(user: NewOrgUser): Observable<SupplierPortalUser> {
    return this.http
      .post<DataDto<PortalUserDto>>(`${supplierApiBase()}/org/users`, toNewOrgUserDto(user))
      .pipe(map((response) => toPortalUser(response.data)));
  }

  updateUser(id: string, changes: OrgUserChanges): Observable<SupplierPortalUser> {
    return this.http
      .put<DataDto<PortalUserDto>>(`${supplierApiBase()}/org/users/${id}`, toOrgUserChangesDto(changes))
      .pipe(map((response) => toPortalUser(response.data)));
  }

  suspendUser(id: string): Observable<SupplierPortalUser> {
    return this.http
      .post<DataDto<PortalUserDto>>(`${supplierApiBase()}/org/users/${id}/suspend`, {})
      .pipe(map((response) => toPortalUser(response.data)));
  }

  reactivateUser(id: string): Observable<SupplierPortalUser> {
    return this.http
      .post<DataDto<PortalUserDto>>(`${supplierApiBase()}/org/users/${id}/reactivate`, {})
      .pipe(map((response) => toPortalUser(response.data)));
  }

  private verify(payload: VerifyPayloadDto): Observable<LoginOutcome> {
    return this.http
      .post<DataDto<VerifyResultDto>>(`${supplierApiBase()}/auth/verify`, payload)
      .pipe(map((response) => toLoginOutcome(response.data)));
  }
}
