/** Non-profit area of the associations module (Mod 107): dashboard, restricted funds and the annual fee campaign. */

export type NonProfitJurisdiction = 'CH' | 'IT';

export type FeeChannel = 'swiss_qr_bill' | 'sepa_sdd' | 'fattura_pa' | 'stripe' | 'manual';

export type FeeCampaignStatus = 'draft' | 'processing' | 'completed' | 'partially_failed';

export type FeeCampaignItemStatus = 'pending' | 'invoiced' | 'paid' | 'waived' | 'failed';

export type FundType = 'unrestricted' | 'temporarily_restricted' | 'board_designated';

export interface NonProfitDashboard {
  year: number;
  jurisdiction: NonProfitJurisdiction;
  currency: string;
  members: { active: number; voting: number };
  dues: { billed: string; collected: string; campaigns: number };
  funds: { restricted: string; unrestricted: string; total: string };
  donations: { deductible: string; non_deductible: string; count: number };
}

export interface FundBalanceRow {
  /** Null for the unrestricted fund. */
  id: string | null;
  code: string;
  name: string | null;
  fund_type: FundType;
  is_active: boolean;
  target_amount: string | null;
  income: string;
  released: string;
  balance: string;
  progress_percent: number | null;
}

export interface FundBalances {
  funds: FundBalanceRow[];
  totals: { restricted: string; unrestricted: string; total: string };
}

/** Channels the jurisdiction allows for the notices of a fee campaign, the first being the default. */
export const FEE_CHANNELS: Readonly<Record<NonProfitJurisdiction, readonly FeeChannel[]>> = {
  CH: ['swiss_qr_bill', 'manual'],
  IT: ['sepa_sdd', 'fattura_pa', 'stripe', 'manual'],
};

export interface FeeCampaignPreviewRequest {
  fiscal_year: number;
  due_date: string;
  membership_type_ids?: string[] | null;
}

export interface FeeCampaignRequest extends FeeCampaignPreviewRequest {
  campaign_name: string;
  billing_date: string;
  payment_channel?: FeeChannel | null;
  include_open_amount_donation_slip?: boolean;
}

export interface FeeCampaignPreviewRow {
  member_id: string;
  member_name: string;
  membership_type: string;
  family_id: string | null;
  position: number | null;
  base_amount: string;
  discount_percentage: string;
  discount_amount: string;
  final_amount: string;
  status: 'pending' | 'waived';
  waive_reason: 'honorary' | 'no_fee' | null;
}

export interface FeeCampaignPreview {
  data: FeeCampaignPreviewRow[];
  meta: { members: number; total: string };
}

export interface FeeCampaign {
  id: string;
  fiscal_year: number;
  campaign_name: string;
  billing_date: string;
  due_date: string;
  jurisdiction: NonProfitJurisdiction;
  payment_channel: FeeChannel;
  include_open_amount_donation_slip: boolean;
  status: FeeCampaignStatus;
  members_count: number;
  processed_count: number;
  generated_invoices_count: number;
  total_billed_amount: string;
  total_collected_amount: string;
}

export interface FeeCampaignSummary {
  campaign: FeeCampaign;
  items_by_status: Partial<Record<FeeCampaignItemStatus, number>>;
  progress_percent: number;
  collection_rate: number;
}

export interface FeeCampaignItemRow {
  id: string;
  member_id: string;
  member_name: string;
  base_amount: string;
  discount_amount: string;
  final_amount: string;
  payment_channel: FeeChannel;
  status: FeeCampaignItemStatus;
  waive_reason: string | null;
  failure_reason: string | null;
}

export interface FeeCampaignItems {
  items: FeeCampaignItemRow[];
  totals: { billed: string; collected: string; waived: number; failed: number };
}

/** Whether the campaign still has work to do on the server. */
export function isFeeCampaignRunning(status: FeeCampaignStatus): boolean {
  return status === 'processing';
}
