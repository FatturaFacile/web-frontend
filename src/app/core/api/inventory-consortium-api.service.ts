import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  Consortium,
  ConsortiumDecision,
  ConsortiumEnvelope,
  ConsortiumMember,
  ConsortiumOwnStatement,
  ConsortiumPage,
  ConsortiumPayload,
  ConsortiumPriceBreak,
  ConsortiumRun,
  ConsortiumStatement,
  PurchaseDraftExecution,
  PurchaseDraftResult,
} from '../models/inventory-consortium.models';

type Envelope<T> = Observable<ConsortiumEnvelope<T>>;

/** Endpoints of the purchasing consortium and of the "buy" execution of the inventory optimization (Mod 235). */
@Service()
export class InventoryConsortiumApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/inventory-optimization`;

  listConsortia(): Observable<ConsortiumPage<Consortium>> {
    return this.http.get<ConsortiumPage<Consortium>>(`${this.base}/consortia`);
  }

  getConsortium(id: string): Envelope<Consortium> {
    return this.http.get<ConsortiumEnvelope<Consortium>>(`${this.base}/consortia/${id}`);
  }

  createConsortium(payload: ConsortiumPayload): Envelope<Consortium> {
    return this.http.post<ConsortiumEnvelope<Consortium>>(`${this.base}/consortia`, payload);
  }

  updateConsortium(id: string, payload: ConsortiumPayload): Envelope<Consortium> {
    return this.http.put<ConsortiumEnvelope<Consortium>>(`${this.base}/consortia/${id}`, payload);
  }

  savePriceBreaks(id: string, breaks: ConsortiumPriceBreak[]): Envelope<Consortium> {
    return this.http.put<ConsortiumEnvelope<Consortium>>(
      `${this.base}/consortia/${id}/price-breaks`,
      { breaks },
    );
  }

  inviteMember(
    id: string,
    memberTenantId: string,
    sharePct: number | null,
  ): Envelope<ConsortiumMember> {
    return this.http.post<ConsortiumEnvelope<ConsortiumMember>>(
      `${this.base}/consortia/${id}/members`,
      { member_tenant_id: memberTenantId, share_pct: sharePct },
    );
  }

  updateMemberShare(
    id: string,
    memberId: string,
    sharePct: number | null,
  ): Envelope<ConsortiumMember> {
    return this.http.put<ConsortiumEnvelope<ConsortiumMember>>(
      `${this.base}/consortia/${id}/members/${memberId}`,
      { share_pct: sharePct },
    );
  }

  removeMember(id: string, memberId: string): Envelope<null> {
    return this.http.delete<ConsortiumEnvelope<null>>(
      `${this.base}/consortia/${id}/members/${memberId}`,
    );
  }

  listInvitations(): Envelope<ConsortiumMember[]> {
    return this.http.get<ConsortiumEnvelope<ConsortiumMember[]>>(
      `${this.base}/consortium-invitations`,
    );
  }

  respondInvitation(id: string, decision: ConsortiumDecision): Envelope<ConsortiumMember> {
    return this.http.post<ConsortiumEnvelope<ConsortiumMember>>(
      `${this.base}/consortium-invitations/${id}/respond`,
      { decision },
    );
  }

  listRuns(consortiumId: string): Observable<ConsortiumPage<ConsortiumRun>> {
    return this.http.get<ConsortiumPage<ConsortiumRun>>(
      `${this.base}/consortia/${consortiumId}/runs`,
    );
  }

  generateRun(consortiumId: string): Envelope<ConsortiumRun> {
    return this.http.post<ConsortiumEnvelope<ConsortiumRun>>(
      `${this.base}/consortia/${consortiumId}/runs`,
      {},
    );
  }

  getRun(id: string): Envelope<ConsortiumRun> {
    return this.http.get<ConsortiumEnvelope<ConsortiumRun>>(`${this.base}/consortium-runs/${id}`);
  }

  approveRun(id: string): Envelope<ConsortiumRun> {
    return this.http.post<ConsortiumEnvelope<ConsortiumRun>>(
      `${this.base}/consortium-runs/${id}/approve`,
      {},
    );
  }

  orderRun(id: string): Envelope<ConsortiumRun> {
    return this.http.post<ConsortiumEnvelope<ConsortiumRun>>(
      `${this.base}/consortium-runs/${id}/order`,
      {},
    );
  }

  cancelRun(id: string): Envelope<ConsortiumRun> {
    return this.http.post<ConsortiumEnvelope<ConsortiumRun>>(
      `${this.base}/consortium-runs/${id}/cancel`,
      {},
    );
  }

  runStatements(id: string): Envelope<ConsortiumStatement[]> {
    return this.http.get<ConsortiumEnvelope<ConsortiumStatement[]>>(
      `${this.base}/consortium-runs/${id}/statements`,
    );
  }

  ownStatements(): Envelope<ConsortiumOwnStatement[]> {
    return this.http.get<ConsortiumEnvelope<ConsortiumOwnStatement[]>>(
      `${this.base}/consortium-statements`,
    );
  }

  createPurchaseDrafts(calculationIds: string[]): Envelope<PurchaseDraftResult> {
    return this.http.post<ConsortiumEnvelope<PurchaseDraftResult>>(
      `${this.base}/purchase-drafts`,
      { calculation_ids: calculationIds },
    );
  }

  listPurchaseDrafts(): Observable<ConsortiumPage<PurchaseDraftExecution>> {
    return this.http.get<ConsortiumPage<PurchaseDraftExecution>>(`${this.base}/purchase-drafts`);
  }
}
