import {
  LoginOutcome,
  LoginRequestReceipt,
  NewOrgUser,
  OrgUserChanges,
  SECOND_FACTOR_METHODS,
  SecondFactorMethod,
  SUPPLIER_ORG_ROLES,
  SupplierPortalUser,
  SupplierSessionInfo,
  SupplierUserStatus,
  TwoFactorSetup,
} from '../../domain/auth.model';
import {
  LoginRequestReceiptDto,
  NewOrgUserDto,
  PortalUserDto,
  SessionInfoDto,
  TwoFactorSetupDto,
  VerifyResultDto,
} from '../dto/supplier-area.dto';
import { oneOf, oneOfOrNull } from './mapper.utils';

const USER_STATUSES: readonly SupplierUserStatus[] = ['INVITED', 'ACTIVE', 'SUSPENDED'];

export function toPortalUser(dto: PortalUserDto): SupplierPortalUser {
  return {
    id: dto.id,
    name: dto.name,
    email: dto.email,
    orgRole: oneOf(dto.org_role?.toUpperCase(), SUPPLIER_ORG_ROLES, 'QUALITY'),
    status: oneOf(dto.status?.toUpperCase(), USER_STATUSES, 'INVITED'),
    locale: dto.locale ?? null,
    twoFactorEnabled: dto.two_factor_enabled === true,
    twoFactorMethod: oneOfOrNull(dto.two_factor_method, SECOND_FACTOR_METHODS),
    lastLoginAt: dto.last_login_at ?? null,
    invitedAt: dto.invited_at ?? null,
  };
}

export function toLoginOutcome(dto: VerifyResultDto): LoginOutcome {
  if (dto.status === 'SECOND_FACTOR_REQUIRED') {
    return {
      status: 'SECOND_FACTOR_REQUIRED',
      secondFactorToken: dto.second_factor_token,
      method: oneOf<SecondFactorMethod>(dto.method, SECOND_FACTOR_METHODS, 'totp'),
      expiresInSeconds: dto.expires_in_seconds ?? 600,
    };
  }
  return {
    status: 'AUTHENTICATED',
    token: dto.token,
    expiresAt: dto.expires_at,
    user: toPortalUser(dto.user),
  };
}

export function toLoginReceipt(dto: LoginRequestReceiptDto | null | undefined): LoginRequestReceipt {
  return { expiresInSeconds: dto?.expires_in_seconds ?? 600 };
}

export function toSessionInfo(dto: SessionInfoDto): SupplierSessionInfo {
  return {
    authMethod: dto.auth_method === 'session' ? 'session' : 'token',
    user: dto.user ? toPortalUser(dto.user) : null,
    supplier: {
      id: dto.supplier.id,
      companyName: dto.supplier.company_name,
      tenantId: dto.supplier.tenant_id ?? null,
    },
    expiresAt: dto.session?.expires_at ?? null,
    twoFactorVerified: dto.session ? dto.session.two_factor_verified : null,
  };
}

export function toTwoFactorSetup(dto: TwoFactorSetupDto): TwoFactorSetup {
  return {
    method: oneOf<SecondFactorMethod>(dto.method, SECOND_FACTOR_METHODS, 'totp'),
    secret: dto.secret ?? null,
    otpauthUri: dto.otpauth_uri ?? null,
    sent: dto.sent === true,
    expiresInSeconds: dto.expires_in_seconds ?? null,
  };
}

export function toNewOrgUserDto(user: NewOrgUser): NewOrgUserDto {
  return {
    name: user.name.trim(),
    email: user.email.trim(),
    org_role: user.orgRole,
    ...(user.locale ? { locale: user.locale } : {}),
  };
}

export function toOrgUserChangesDto(changes: OrgUserChanges): Record<string, string | null> {
  const dto: Record<string, string | null> = {};
  if (changes.name !== undefined) {
    dto['name'] = changes.name.trim();
  }
  if (changes.orgRole !== undefined) {
    dto['org_role'] = changes.orgRole;
  }
  if (changes.locale !== undefined) {
    dto['locale'] = changes.locale;
  }
  return dto;
}
