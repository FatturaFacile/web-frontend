/** Role of a person inside the supplier organisation (`OWNER` and `ADMIN` manage the colleagues). */
export type SupplierOrgRole = 'OWNER' | 'ADMIN' | 'ACCOUNTING' | 'LOGISTICS' | 'QUALITY';

export const SUPPLIER_ORG_ROLES: readonly SupplierOrgRole[] = [
  'OWNER',
  'ADMIN',
  'ACCOUNTING',
  'LOGISTICS',
  'QUALITY',
];

export type SupplierUserStatus = 'INVITED' | 'ACTIVE' | 'SUSPENDED';

export type SecondFactorMethod = 'totp' | 'email';

export const SECOND_FACTOR_METHODS: readonly SecondFactorMethod[] = ['totp', 'email'];

/** A person of the supplier organisation who signs in to the portal without a password. */
export interface SupplierPortalUser {
  id: string;
  name: string;
  email: string;
  orgRole: SupplierOrgRole;
  status: SupplierUserStatus;
  locale: string | null;
  twoFactorEnabled: boolean;
  twoFactorMethod: SecondFactorMethod | null;
  lastLoginAt: string | null;
  invitedAt: string | null;
}

/** The supplier company the session belongs to. */
export interface SupplierIdentity {
  id: string;
  companyName: string;
  tenantId: string | null;
}

export interface SupplierSessionInfo {
  authMethod: 'session' | 'token';
  user: SupplierPortalUser | null;
  supplier: SupplierIdentity;
  expiresAt: string | null;
  twoFactorVerified: boolean | null;
}

export interface AuthenticatedLogin {
  status: 'AUTHENTICATED';
  token: string;
  expiresAt: string;
  user: SupplierPortalUser;
}

export interface SecondFactorChallenge {
  status: 'SECOND_FACTOR_REQUIRED';
  secondFactorToken: string;
  method: SecondFactorMethod;
  expiresInSeconds: number;
}

export type LoginOutcome = AuthenticatedLogin | SecondFactorChallenge;

/** Answer of `login-request`: the same whether or not the address belongs to a user. */
export interface LoginRequestReceipt {
  expiresInSeconds: number;
}

export interface TwoFactorSetup {
  method: SecondFactorMethod;
  /** Shared secret of an authenticator app (`totp` only). */
  secret: string | null;
  otpauthUri: string | null;
  /** The code was mailed (`email` only). */
  sent: boolean;
  expiresInSeconds: number | null;
}

export interface NewOrgUser {
  name: string;
  email: string;
  orgRole: SupplierOrgRole;
  locale: string | null;
}

export interface OrgUserChanges {
  name?: string;
  orgRole?: SupplierOrgRole;
  locale?: string | null;
}

/** The code of the login (6 digits, optionally split `123 456`): whitespace is dropped before it is sent. */
export function normalizeLoginCode(raw: string): string {
  return raw.replace(/\s+/g, '');
}

export function isValidLoginCode(raw: string): boolean {
  return /^\s*\d{3}\s?\d{3}\s*$/.test(raw);
}

/** The 64 character (hex) token of a magic link. */
export function isMagicLinkToken(raw: string | null | undefined): raw is string {
  return typeof raw === 'string' && /^[0-9a-f]{64}$/i.test(raw);
}

export function canManageOrgUsers(user: Pick<SupplierPortalUser, 'orgRole'> | null): boolean {
  return user !== null && (user.orgRole === 'OWNER' || user.orgRole === 'ADMIN');
}
