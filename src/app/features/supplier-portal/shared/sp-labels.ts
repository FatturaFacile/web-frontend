import { Criticality, DossierRowStatus, OverrideScope, PortalUserRole, PortalUserStatus, VerificationStatus } from '@domain/supplier-portal/qualification.models';
import { RatingTier, RatingTierFilter } from '@domain/supplier-portal/vendor-rating.models';
import { AsnStatus, ProposalStatus } from '@domain/supplier-portal/order-collaboration.models';
import { AgreementStatus, RunStatus, SdiStatus } from '@domain/supplier-portal/self-billing.models';

/** Translation keys (served by the API) and tag colours of the values shown by the supplier portal screens. */

export const VERIFICATION_COLORS: Readonly<Record<DossierRowStatus | VerificationStatus, string>> = {
  APPROVED: 'green',
  PENDING_REVIEW: 'gold',
  REJECTED: 'red',
  EXPIRED: 'volcano',
  MISSING: 'default',
  SUPERSEDED: 'default',
};

export const CRITICALITY_COLORS: Readonly<Record<Criticality, string>> = { BLOCKING: 'red', WARNING: 'orange' };

export const PORTAL_USER_STATUS_COLORS: Readonly<Record<PortalUserStatus, string>> = {
  ACTIVE: 'green',
  INVITED: 'blue',
  SUSPENDED: 'red',
};

export const verificationKey = (status: DossierRowStatus | VerificationStatus): string => `SUPPLIER_QUALIFICATION.STATUS.${status}`;
export const criticalityKey = (criticality: Criticality): string => `SUPPLIER_QUALIFICATION.CRITICALITY.${criticality}`;
export const overrideScopeKey = (scope: OverrideScope): string => `SUPPLIER_QUALIFICATION.OVERRIDE.SCOPE.${scope}`;
export const portalRoleKey = (role: PortalUserRole): string => `SUPPLIER_QUALIFICATION.PORTAL.ROLE.${role}`;
export const portalUserStatusKey = (status: PortalUserStatus): string => `SUPPLIER_QUALIFICATION.PORTAL.USER_STATUS.${status}`;
export const blockReasonKey = (reason: string): string => `SUPPLIER_QUALIFICATION.REASON.${reason}`;

/** Colour of a rating tier tag and the hex colour of its gauge and chart points. */
export const TIER_COLORS: Readonly<Record<RatingTierFilter, string>> = {
  A: 'green',
  B: 'blue',
  C: 'orange',
  BLOCKED: 'red',
  UNRATED: 'default',
};

export const TIER_HEX: Readonly<Record<RatingTierFilter, string>> = {
  A: '#389e0d',
  B: '#1677ff',
  C: '#d46b08',
  BLOCKED: '#cf1322',
  UNRATED: '#8c8c8c',
};

export const tierKey = (tier: RatingTier | RatingTierFilter | null): string => `VENDOR_RATING.TIER.${tier ?? 'UNRATED'}.NAME`;
export const tierMeaningKey = (tier: RatingTier | RatingTierFilter | null): string => `VENDOR_RATING.TIER.${tier ?? 'UNRATED'}.MEANING`;
export const kpiNameKey = (key: string): string => `VENDOR_RATING.KPI.${key.toUpperCase()}.NAME`;
export const kpiTooltipKey = (key: string): string => `VENDOR_RATING.KPI.${key.toUpperCase()}.TOOLTIP`;
export const sampleKey = (name: string): string => `VENDOR_RATING.SAMPLE.${name.toUpperCase()}`;
export const triggerKey = (trigger: string): string => `VENDOR_RATING.TRIGGER.${trigger}`;

export const PROPOSAL_COLORS: Readonly<Record<ProposalStatus, string>> = {
  PENDING: 'gold',
  APPROVED: 'green',
  REJECTED: 'red',
  WITHDRAWN: 'default',
};

export const ASN_COLORS: Readonly<Record<AsnStatus, string>> = {
  DRAFT: 'default',
  SUBMITTED: 'blue',
  RECEIVING: 'gold',
  RECEIVED: 'green',
  CANCELLED: 'default',
};

export const proposalStatusKey = (status: ProposalStatus): string => `SUPPLIER_ORDERS.PROPOSAL.STATUS.${status}`;
export const asnStatusKey = (status: AsnStatus): string => `SUPPLIER_ORDERS.ASN.STATUS.${status}`;
export const orderStatusKey = (status: string): string => `SUPPLIER_ORDERS.ORDER_STATUS.${status.toUpperCase()}`;
export const unitTypeKey = (unitType: string): string => `SUPPLIER_ORDERS.ASN.UNIT_TYPE_${unitType.toUpperCase()}`;

export const AGREEMENT_COLORS: Readonly<Record<AgreementStatus, string>> = {
  DRAFT: 'default',
  PENDING_APPROVAL: 'gold',
  ACTIVE: 'green',
  SUSPENDED: 'orange',
  EXPIRED: 'default',
  TERMINATED: 'red',
};

export const RUN_COLORS: Readonly<Record<RunStatus, string>> = {
  DRAFT: 'default',
  GENERATED: 'blue',
  ISSUED: 'green',
  CANCELLED: 'red',
};

export const SDI_COLORS: Readonly<Record<SdiStatus, string>> = {
  SENT: 'blue',
  DELIVERED: 'cyan',
  ACCEPTED: 'green',
  REJECTED: 'red',
  FAILED: 'volcano',
};

export const agreementStatusKey = (status: AgreementStatus): string => `SELF_BILLING.AGREEMENT_STATUS.${status}`;
export const runStatusKey = (status: RunStatus): string => `SELF_BILLING.RUN_STATUS.${status}`;
export const sdiStatusKey = (status: SdiStatus): string => `SELF_BILLING.SDI_STATUS.${status}`;
export const eventKey = (event: string): string => `SELF_BILLING.EVENT.${event.toUpperCase()}`;
