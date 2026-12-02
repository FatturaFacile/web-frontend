import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  AllocatedNumber,
  AllocateNumberPayload,
  Art36Settlement,
  BranchAssignment,
  BranchAssignmentPayload,
  BranchContext,
  BranchEnvelope,
  BranchFilters,
  BranchLetterhead,
  BranchPnl,
  BranchPnlQuery,
  CompanyBranch,
  CompanyBranchPayload,
  GeoPriceList,
  GeoPriceListFilters,
  GeoPriceListOverride,
  GeoPriceListPayload,
  InternalTransfer,
  InternalTransferPayload,
  ResolvedPrice,
  ResolvePricePayload,
  SectionalSequence,
  SectionalSequencePayload,
  SequenceFilters,
  SequencePreview,
  SequencePreviewPayload,
  SettlementQuery,
  VatActivity,
  VatActivityPayload,
} from '../models/multi-branch.models';

type Envelope<T> = Observable<BranchEnvelope<T>>;

/** Endpoints of the multi-branch module (Mod 185): branches, sectional sequences, geographic price lists, Art. 36 activities and the branch P&L. */
@Service()
export class MultiBranchApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/multi-branch`;

  // --- Context and assignments ---

  getContext(): Envelope<BranchContext> {
    return this.http.get<BranchEnvelope<BranchContext>>(`${this.base}/context`);
  }

  getAssignments(userId: string): Envelope<BranchAssignment[]> {
    return this.http.get<BranchEnvelope<BranchAssignment[]>>(
      `${this.base}/users/${userId}/branch-assignments`,
    );
  }

  saveAssignments(
    userId: string,
    assignments: BranchAssignmentPayload[],
  ): Envelope<BranchAssignment[]> {
    return this.http.put<BranchEnvelope<BranchAssignment[]>>(
      `${this.base}/users/${userId}/branch-assignments`,
      { assignments },
    );
  }

  // --- Branches ---

  listBranches(filters: BranchFilters = {}): Envelope<CompanyBranch[]> {
    return this.http.get<BranchEnvelope<CompanyBranch[]>>(`${this.base}/branches`, {
      params: toHttpParams(filters),
    });
  }

  getBranch(id: string): Envelope<CompanyBranch> {
    return this.http.get<BranchEnvelope<CompanyBranch>>(`${this.base}/branches/${id}`);
  }

  saveBranch(payload: CompanyBranchPayload, id?: string): Envelope<CompanyBranch> {
    return id
      ? this.http.put<BranchEnvelope<CompanyBranch>>(`${this.base}/branches/${id}`, payload)
      : this.http.post<BranchEnvelope<CompanyBranch>>(`${this.base}/branches`, payload);
  }

  deleteBranch(id: string): Envelope<null> {
    return this.http.delete<BranchEnvelope<null>>(`${this.base}/branches/${id}`);
  }

  getLetterhead(id: string): Envelope<BranchLetterhead> {
    return this.http.get<BranchEnvelope<BranchLetterhead>>(
      `${this.base}/branches/${id}/letterhead`,
    );
  }

  // --- Sequences ---

  listSequences(filters: SequenceFilters = {}): Envelope<SectionalSequence[]> {
    return this.http.get<BranchEnvelope<SectionalSequence[]>>(`${this.base}/sequences`, {
      params: toHttpParams(filters),
    });
  }

  saveSequence(
    payload: Partial<SectionalSequencePayload>,
    id?: string,
  ): Envelope<SectionalSequence> {
    return id
      ? this.http.put<BranchEnvelope<SectionalSequence>>(`${this.base}/sequences/${id}`, payload)
      : this.http.post<BranchEnvelope<SectionalSequence>>(`${this.base}/sequences`, payload);
  }

  deleteSequence(id: string): Envelope<null> {
    return this.http.delete<BranchEnvelope<null>>(`${this.base}/sequences/${id}`);
  }

  previewSequence(payload: SequencePreviewPayload): Envelope<SequencePreview> {
    return this.http.post<BranchEnvelope<SequencePreview>>(
      `${this.base}/sequences/preview`,
      payload,
    );
  }

  allocateNumber(payload: AllocateNumberPayload): Envelope<AllocatedNumber> {
    return this.http.post<BranchEnvelope<AllocatedNumber>>(
      `${this.base}/sequences/allocate`,
      payload,
    );
  }

  // --- Geographic price lists ---

  listGeoPriceLists(filters: GeoPriceListFilters = {}): Envelope<GeoPriceList[]> {
    return this.http.get<BranchEnvelope<GeoPriceList[]>>(`${this.base}/geo-price-lists`, {
      params: toHttpParams(filters),
    });
  }

  getGeoPriceList(id: string): Envelope<GeoPriceList> {
    return this.http.get<BranchEnvelope<GeoPriceList>>(`${this.base}/geo-price-lists/${id}`);
  }

  saveGeoPriceList(payload: Partial<GeoPriceListPayload>, id?: string): Envelope<GeoPriceList> {
    return id
      ? this.http.put<BranchEnvelope<GeoPriceList>>(`${this.base}/geo-price-lists/${id}`, payload)
      : this.http.post<BranchEnvelope<GeoPriceList>>(`${this.base}/geo-price-lists`, payload);
  }

  deleteGeoPriceList(id: string): Envelope<null> {
    return this.http.delete<BranchEnvelope<null>>(`${this.base}/geo-price-lists/${id}`);
  }

  syncOverrides(id: string, overrides: GeoPriceListOverride[]): Envelope<GeoPriceList> {
    return this.http.put<BranchEnvelope<GeoPriceList>>(
      `${this.base}/geo-price-lists/${id}/overrides`,
      {
        overrides,
      },
    );
  }

  resolvePrice(payload: ResolvePricePayload): Envelope<ResolvedPrice> {
    return this.http.post<BranchEnvelope<ResolvedPrice>>(
      `${this.base}/geo-price-lists/resolve-price`,
      payload,
    );
  }

  // --- Art. 36 separate VAT activities ---

  listActivities(): Envelope<VatActivity[]> {
    return this.http.get<BranchEnvelope<VatActivity[]>>(`${this.base}/art36/activities`, {
      params: toHttpParams({ per_page: 100 }),
    });
  }

  saveActivity(payload: Partial<VatActivityPayload>, id?: string): Envelope<VatActivity> {
    return id
      ? this.http.put<BranchEnvelope<VatActivity>>(`${this.base}/art36/activities/${id}`, payload)
      : this.http.post<BranchEnvelope<VatActivity>>(`${this.base}/art36/activities`, payload);
  }

  deleteActivity(id: string): Envelope<null> {
    return this.http.delete<BranchEnvelope<null>>(`${this.base}/art36/activities/${id}`);
  }

  listTransfers(perPage = 50): Envelope<InternalTransfer[]> {
    return this.http.get<BranchEnvelope<InternalTransfer[]>>(`${this.base}/art36/transfers`, {
      params: toHttpParams({ per_page: perPage }),
    });
  }

  issueTransfer(payload: InternalTransferPayload): Envelope<InternalTransfer> {
    return this.http.post<BranchEnvelope<InternalTransfer>>(
      `${this.base}/art36/transfers`,
      payload,
    );
  }

  getSettlement(query: SettlementQuery): Envelope<Art36Settlement> {
    return this.http.get<BranchEnvelope<Art36Settlement>>(`${this.base}/art36/settlement`, {
      params: toHttpParams(query),
    });
  }

  // --- Reports ---

  getProfitAndLoss(query: BranchPnlQuery): Envelope<BranchPnl> {
    return this.http.get<BranchEnvelope<BranchPnl>>(`${this.base}/reports/branch-profit-and-loss`, {
      params: toHttpParams(query),
    });
  }
}
