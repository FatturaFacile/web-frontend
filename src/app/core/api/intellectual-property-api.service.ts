import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  IpAgreement,
  IpAgreementFilters,
  IpAgreementPayload,
  IpAgreementStatus,
  IpAnnuity,
  IpAnnuityFilters,
  IpAward,
  IpAwardPayload,
  IpAwardPreview,
  IpCoverageCountry,
  IpDashboard,
  IpDictionary,
  IpEnvelope,
  IpFamily,
  IpFamilyFilters,
  IpFamilyPayload,
  IpFiling,
  IpFilingFilters,
  IpFilingPayload,
  IpLedger,
  IpLedgerFilters,
  IpPage,
  IpPatentBoxCompute,
  IpPatentBoxPayload,
  IpPayPayload,
  IpStatement,
  IpStatementFilters,
  IpStatementPayload,
  IpStatementPreview,
  IpTimelineEvent,
  IpTraceabilityRow,
  IpVerifyResult,
} from '../models';

type Envelope<T> = Observable<IpEnvelope<T>>;

/** Endpoints of the intellectual property module (Mod 384), all under `/api/v1/ip`. */
@Service()
export class IntellectualPropertyApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/ip`;

  // --- Dictionary, dashboard, map ---

  getDictionary(): Envelope<IpDictionary> {
    return this.http.get<IpEnvelope<IpDictionary>>(`${this.base}/dictionary`);
  }

  getDashboard(): Envelope<IpDashboard> {
    return this.http.get<IpEnvelope<IpDashboard>>(`${this.base}/dashboard`);
  }

  getCoverageMap(): Envelope<IpCoverageCountry[]> {
    return this.http.get<IpEnvelope<IpCoverageCountry[]>>(`${this.base}/coverage-map`);
  }

  getTraceability(): Envelope<IpTraceabilityRow[]> {
    return this.http.get<IpEnvelope<IpTraceabilityRow[]>>(`${this.base}/traceability`);
  }

  // --- Families ---

  listFamilies(filters: IpFamilyFilters = {}): Observable<IpPage<IpFamily>> {
    return this.http.get<IpPage<IpFamily>>(`${this.base}/families`, {
      params: toHttpParams(filters),
    });
  }

  getFamily(id: string): Envelope<IpFamily> {
    return this.http.get<IpEnvelope<IpFamily>>(`${this.base}/families/${id}`);
  }

  createFamily(payload: IpFamilyPayload): Envelope<IpFamily> {
    return this.http.post<IpEnvelope<IpFamily>>(`${this.base}/families`, payload);
  }

  updateFamily(id: string, payload: IpFamilyPayload): Envelope<IpFamily> {
    return this.http.put<IpEnvelope<IpFamily>>(`${this.base}/families/${id}`, payload);
  }

  deleteFamily(id: string): Envelope<null> {
    return this.http.delete<IpEnvelope<null>>(`${this.base}/families/${id}`);
  }

  linkProducts(id: string, productSkus: string[]): Envelope<IpFamily> {
    return this.http.put<IpEnvelope<IpFamily>>(`${this.base}/families/${id}/products`, {
      product_skus: productSkus,
    });
  }

  getTimeline(id: string): Envelope<IpTimelineEvent[]> {
    return this.http.get<IpEnvelope<IpTimelineEvent[]>>(`${this.base}/families/${id}/timeline`);
  }

  refreshDeadlines(id: string): Envelope<IpFamily> {
    return this.http.post<IpEnvelope<IpFamily>>(
      `${this.base}/families/${id}/refresh-deadlines`,
      {},
    );
  }

  // --- Filings ---

  listFilings(filters: IpFilingFilters = {}): Envelope<IpFiling[]> {
    return this.http.get<IpEnvelope<IpFiling[]>>(`${this.base}/filings`, {
      params: toHttpParams(filters),
    });
  }

  getFiling(id: string): Envelope<IpFiling> {
    return this.http.get<IpEnvelope<IpFiling>>(`${this.base}/filings/${id}`);
  }

  createFiling(familyId: string, payload: IpFilingPayload): Envelope<IpFiling> {
    return this.http.post<IpEnvelope<IpFiling>>(
      `${this.base}/families/${familyId}/filings`,
      payload,
    );
  }

  updateFiling(id: string, payload: IpFilingPayload): Envelope<IpFiling> {
    return this.http.put<IpEnvelope<IpFiling>>(`${this.base}/filings/${id}`, payload);
  }

  deleteFiling(id: string): Envelope<null> {
    return this.http.delete<IpEnvelope<null>>(`${this.base}/filings/${id}`);
  }

  linkAsset(id: string, intangibleAssetId: string | null): Envelope<IpFiling> {
    return this.http.put<IpEnvelope<IpFiling>>(`${this.base}/filings/${id}/asset`, {
      intangible_asset_id: intangibleAssetId,
    });
  }

  regenerateSchedule(id: string): Envelope<IpAnnuity[]> {
    return this.http.post<IpEnvelope<IpAnnuity[]>>(
      `${this.base}/filings/${id}/regenerate-schedule`,
      {},
    );
  }

  // --- Annuities ---

  listAnnuities(filters: IpAnnuityFilters = {}): Envelope<IpAnnuity[]> {
    return this.http.get<IpEnvelope<IpAnnuity[]>>(`${this.base}/annuities`, {
      params: toHttpParams(filters),
    });
  }

  payAnnuity(id: string, payload: IpPayPayload): Envelope<IpAnnuity> {
    return this.http.post<IpEnvelope<IpAnnuity>>(`${this.base}/annuities/${id}/pay`, payload);
  }

  waiveAnnuity(id: string): Envelope<IpAnnuity> {
    return this.http.post<IpEnvelope<IpAnnuity>>(`${this.base}/annuities/${id}/waive`, {});
  }

  // --- Inventor awards ---

  previewAward(payload: IpAwardPayload): Envelope<IpAwardPreview> {
    return this.http.post<IpEnvelope<IpAwardPreview>>(`${this.base}/awards/preview`, payload);
  }

  listAwards(familyId: string): Envelope<IpAward[]> {
    return this.http.get<IpEnvelope<IpAward[]>>(`${this.base}/families/${familyId}/awards`);
  }

  createAward(familyId: string, payload: IpAwardPayload): Envelope<IpAward> {
    return this.http.post<IpEnvelope<IpAward>>(`${this.base}/families/${familyId}/awards`, payload);
  }

  updateAward(id: string, payload: IpAwardPayload): Envelope<IpAward> {
    return this.http.put<IpEnvelope<IpAward>>(`${this.base}/awards/${id}`, payload);
  }

  approveAward(id: string): Envelope<IpAward> {
    return this.http.post<IpEnvelope<IpAward>>(`${this.base}/awards/${id}/approve`, {});
  }

  payAward(id: string, paidDate: string): Envelope<IpAward> {
    return this.http.post<IpEnvelope<IpAward>>(`${this.base}/awards/${id}/pay`, {
      paid_date: paidDate,
    });
  }

  deleteAward(id: string): Envelope<null> {
    return this.http.delete<IpEnvelope<null>>(`${this.base}/awards/${id}`);
  }

  // --- Licensing agreements ---

  listAgreements(filters: IpAgreementFilters = {}): Observable<IpPage<IpAgreement>> {
    return this.http.get<IpPage<IpAgreement>>(`${this.base}/agreements`, {
      params: toHttpParams(filters),
    });
  }

  getAgreement(id: string): Envelope<IpAgreement> {
    return this.http.get<IpEnvelope<IpAgreement>>(`${this.base}/agreements/${id}`);
  }

  createAgreement(payload: IpAgreementPayload): Envelope<IpAgreement> {
    return this.http.post<IpEnvelope<IpAgreement>>(`${this.base}/agreements`, payload);
  }

  updateAgreement(id: string, payload: IpAgreementPayload): Envelope<IpAgreement> {
    return this.http.put<IpEnvelope<IpAgreement>>(`${this.base}/agreements/${id}`, payload);
  }

  deleteAgreement(id: string): Envelope<null> {
    return this.http.delete<IpEnvelope<null>>(`${this.base}/agreements/${id}`);
  }

  changeAgreementStatus(id: string, status: IpAgreementStatus): Envelope<IpAgreement> {
    return this.http.post<IpEnvelope<IpAgreement>>(`${this.base}/agreements/${id}/status`, {
      status,
    });
  }

  // --- Royalty statements ---

  previewStatement(payload: IpStatementPayload): Envelope<IpStatementPreview> {
    return this.http.post<IpEnvelope<IpStatementPreview>>(
      `${this.base}/statements/preview`,
      payload,
    );
  }

  listStatements(filters: IpStatementFilters = {}): Observable<IpPage<IpStatement>> {
    return this.http.get<IpPage<IpStatement>>(`${this.base}/statements`, {
      params: toHttpParams(filters),
    });
  }

  getStatement(id: string): Envelope<IpStatement> {
    return this.http.get<IpEnvelope<IpStatement>>(`${this.base}/statements/${id}`);
  }

  saveStatement(payload: IpStatementPayload): Envelope<IpStatement> {
    return this.http.post<IpEnvelope<IpStatement>>(`${this.base}/statements`, payload);
  }

  confirmStatement(id: string): Envelope<IpStatement> {
    return this.http.post<IpEnvelope<IpStatement>>(`${this.base}/statements/${id}/confirm`, {});
  }

  disputeStatement(id: string): Envelope<IpStatement> {
    return this.http.post<IpEnvelope<IpStatement>>(`${this.base}/statements/${id}/dispute`, {});
  }

  settleStatement(id: string): Envelope<IpStatement> {
    return this.http.post<IpEnvelope<IpStatement>>(`${this.base}/statements/${id}/settle`, {});
  }

  deleteStatement(id: string): Envelope<null> {
    return this.http.delete<IpEnvelope<null>>(`${this.base}/statements/${id}`);
  }

  // --- Patent Box ---

  computePatentBox(payload: IpPatentBoxPayload): Envelope<IpPatentBoxCompute> {
    return this.http.post<IpEnvelope<IpPatentBoxCompute>>(
      `${this.base}/patent-box/compute`,
      payload,
    );
  }

  listLedgers(filters: IpLedgerFilters = {}): Envelope<IpLedger[]> {
    return this.http.get<IpEnvelope<IpLedger[]>>(`${this.base}/patent-box/ledgers`, {
      params: toHttpParams(filters),
    });
  }

  getLedger(id: string): Envelope<IpLedger> {
    return this.http.get<IpEnvelope<IpLedger>>(`${this.base}/patent-box/ledgers/${id}`);
  }

  saveLedger(payload: IpPatentBoxPayload): Envelope<IpLedger> {
    return this.http.post<IpEnvelope<IpLedger>>(`${this.base}/patent-box/ledgers`, payload);
  }

  generateDossier(id: string, seal = false): Envelope<IpLedger> {
    return this.http.post<IpEnvelope<IpLedger>>(`${this.base}/patent-box/ledgers/${id}/dossier`, {
      seal,
    });
  }

  sealDossier(id: string): Envelope<IpLedger> {
    return this.http.post<IpEnvelope<IpLedger>>(`${this.base}/patent-box/ledgers/${id}/seal`, {});
  }

  verifyDossier(id: string): Envelope<IpVerifyResult> {
    return this.http.get<IpEnvelope<IpVerifyResult>>(
      `${this.base}/patent-box/ledgers/${id}/verify`,
    );
  }
}
