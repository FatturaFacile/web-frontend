import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  FxpAlertFilters,
  FxpBreachProposal,
  FxpClauseLocale,
  FxpClausePreview,
  FxpCorridorEvaluation,
  FxpCorridorPayload,
  FxpCorridorRule,
  FxpDictionary,
  FxpDocumentType,
  FxpEnvelope,
  FxpFxSource,
  FxpGeneratePayload,
  FxpGenerateSummary,
  FxpItemFilters,
  FxpItemPayload,
  FxpItemUpdatePayload,
  FxpMargin,
  FxpMarginAlert,
  FxpMarginDocument,
  FxpMarginLinePayload,
  FxpPriceList,
  FxpPriceListFilters,
  FxpPriceListItem,
  FxpPriceListPayload,
  FxpProposalFilters,
  FxpRepricePayload,
  FxpRepricePreview,
  FxpRepriceResult,
  FxpRoundingPreview,
  FxpRoundingPreviewPayload,
  FxpRoundingProfile,
  FxpRoundingProfileFilters,
  FxpRoundingProfilePayload,
  FxpSpotRate,
  FxpUnlockResult,
} from '../models';

type Envelope<T> = Observable<FxpEnvelope<T>>;

/** Endpoints of the dynamic multi-currency price lists (Issue #455): lists, rounding, FX corridors, repricing and the margin guard. */
@Service()
export class FxPricingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/fx-pricing`;
  private readonly guard = `${this.base}/margin-guard`;

  // --- Dictionary and spot rate ---

  getDictionary(): Envelope<FxpDictionary> {
    return this.http.get<FxpEnvelope<FxpDictionary>>(`${this.base}/dictionary`);
  }

  /** Latest spot rate of a pair from the platform rate table (404 `fx_rate_unavailable` when there is none). */
  getSpotRate(from: string, to: string, source: FxpFxSource | null = null): Envelope<FxpSpotRate> {
    return this.http.get<FxpEnvelope<FxpSpotRate>>(`${this.base}/spot-rate`, {
      params: toHttpParams({ from, to, source: source === 'MANUAL' ? null : source }),
    });
  }

  // --- Rounding profiles ---

  listRoundingProfiles(filters: FxpRoundingProfileFilters = {}): Envelope<FxpRoundingProfile[]> {
    return this.http.get<FxpEnvelope<FxpRoundingProfile[]>>(`${this.base}/rounding-profiles`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getRoundingProfile(id: string): Envelope<FxpRoundingProfile> {
    return this.http.get<FxpEnvelope<FxpRoundingProfile>>(`${this.base}/rounding-profiles/${id}`);
  }

  saveRoundingProfile(
    payload: FxpRoundingProfilePayload,
    id: string | null = null,
  ): Envelope<FxpRoundingProfile> {
    return id === null
      ? this.http.post<FxpEnvelope<FxpRoundingProfile>>(`${this.base}/rounding-profiles`, payload)
      : this.http.put<FxpEnvelope<FxpRoundingProfile>>(
          `${this.base}/rounding-profiles/${id}`,
          payload,
        );
  }

  deleteRoundingProfile(id: string): Envelope<null> {
    return this.http.delete<FxpEnvelope<null>>(`${this.base}/rounding-profiles/${id}`);
  }

  /** Live rounding tester: nothing is saved. */
  previewRounding(payload: FxpRoundingPreviewPayload): Envelope<FxpRoundingPreview> {
    return this.http.post<FxpEnvelope<FxpRoundingPreview>>(
      `${this.base}/rounding-profiles/preview`,
      payload,
    );
  }

  // --- Price lists ---

  listPriceLists(filters: FxpPriceListFilters = {}): Envelope<FxpPriceList[]> {
    return this.http.get<FxpEnvelope<FxpPriceList[]>>(`${this.base}/price-lists`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getPriceList(id: string): Envelope<FxpPriceList> {
    return this.http.get<FxpEnvelope<FxpPriceList>>(`${this.base}/price-lists/${id}`);
  }

  savePriceList(payload: FxpPriceListPayload, id: string | null = null): Envelope<FxpPriceList> {
    return id === null
      ? this.http.post<FxpEnvelope<FxpPriceList>>(`${this.base}/price-lists`, payload)
      : this.http.put<FxpEnvelope<FxpPriceList>>(`${this.base}/price-lists/${id}`, payload);
  }

  deletePriceList(id: string): Envelope<null> {
    return this.http.delete<FxpEnvelope<null>>(`${this.base}/price-lists/${id}`);
  }

  /** The FX adjustment clause as the quote PDF prints it, in one of the PDF languages. */
  getClausePreview(id: string, locale: FxpClauseLocale): Envelope<FxpClausePreview | null> {
    return this.http.get<FxpEnvelope<FxpClausePreview | null>>(
      `${this.base}/price-lists/${id}/clause-preview`,
      { params: toHttpParams({ locale }) },
    );
  }

  // --- Items ---

  listItems(id: string, filters: FxpItemFilters = {}): Envelope<FxpPriceListItem[]> {
    return this.http.get<FxpEnvelope<FxpPriceListItem[]>>(`${this.base}/price-lists/${id}/items`, {
      params: toHttpParams({
        ...filters,
        overrides_only: filters.overrides_only ? 1 : undefined,
      }),
    });
  }

  addItem(id: string, payload: FxpItemPayload): Envelope<FxpPriceListItem> {
    return this.http.post<FxpEnvelope<FxpPriceListItem>>(
      `${this.base}/price-lists/${id}/items`,
      payload,
    );
  }

  generateItems(id: string, payload: FxpGeneratePayload = {}): Envelope<FxpGenerateSummary> {
    return this.http.post<FxpEnvelope<FxpGenerateSummary>>(
      `${this.base}/price-lists/${id}/items/generate`,
      payload,
    );
  }

  /** Inline edit: a changed price becomes a manual override. */
  updateItem(
    id: string,
    itemId: string,
    payload: FxpItemUpdatePayload,
  ): Envelope<FxpPriceListItem> {
    return this.http.put<FxpEnvelope<FxpPriceListItem>>(
      `${this.base}/price-lists/${id}/items/${itemId}`,
      payload,
    );
  }

  resetOverride(id: string, itemId: string): Envelope<FxpPriceListItem> {
    return this.http.post<FxpEnvelope<FxpPriceListItem>>(
      `${this.base}/price-lists/${id}/items/${itemId}/reset-override`,
      {},
    );
  }

  deleteItem(id: string, itemId: string): Envelope<null> {
    return this.http.delete<FxpEnvelope<null>>(`${this.base}/price-lists/${id}/items/${itemId}`);
  }

  // --- Corridor, proposals and guided repricing ---

  getCorridor(id: string): Envelope<FxpCorridorRule | null> {
    return this.http.get<FxpEnvelope<FxpCorridorRule | null>>(
      `${this.base}/price-lists/${id}/corridor`,
    );
  }

  saveCorridor(id: string, payload: FxpCorridorPayload): Envelope<FxpCorridorRule> {
    return this.http.put<FxpEnvelope<FxpCorridorRule>>(
      `${this.base}/price-lists/${id}/corridor`,
      payload,
    );
  }

  evaluateCorridor(id: string): Envelope<FxpCorridorEvaluation | null> {
    return this.http.post<FxpEnvelope<FxpCorridorEvaluation | null>>(
      `${this.base}/price-lists/${id}/corridor/evaluate`,
      {},
    );
  }

  listProposals(filters: FxpProposalFilters = {}): Envelope<FxpBreachProposal[]> {
    return this.http.get<FxpEnvelope<FxpBreachProposal[]>>(`${this.base}/corridor-proposals`, {
      params: toHttpParams({ ...filters }),
    });
  }

  dismissProposal(id: string): Envelope<FxpBreachProposal> {
    return this.http.post<FxpEnvelope<FxpBreachProposal>>(
      `${this.base}/corridor-proposals/${id}/dismiss`,
      {},
    );
  }

  previewReprice(id: string, payload: FxpRepricePayload): Envelope<FxpRepricePreview> {
    return this.http.post<FxpEnvelope<FxpRepricePreview>>(
      `${this.base}/price-lists/${id}/reprice/preview`,
      payload,
    );
  }

  applyReprice(id: string, payload: FxpRepricePayload): Envelope<FxpRepriceResult> {
    return this.http.post<FxpEnvelope<FxpRepriceResult>>(
      `${this.base}/price-lists/${id}/reprice`,
      payload,
    );
  }

  // --- Margin guard of quotes and sales orders ---

  evaluateDocument(documentType: FxpDocumentType, documentId: string): Envelope<FxpMarginDocument> {
    return this.http.post<FxpEnvelope<FxpMarginDocument>>(`${this.guard}/evaluate`, {
      document_type: documentType,
      document_id: documentId,
    });
  }

  /** Margin of a line being typed (nothing is stored). */
  previewMarginLine(payload: FxpMarginLinePayload): Envelope<FxpMargin> {
    return this.http.post<FxpEnvelope<FxpMargin>>(`${this.guard}/preview-line`, payload);
  }

  listAlerts(filters: FxpAlertFilters = {}): Envelope<FxpMarginAlert[]> {
    return this.http.get<FxpEnvelope<FxpMarginAlert[]>>(`${this.guard}/alerts`, {
      params: toHttpParams({ ...filters }),
    });
  }

  /** A manager unlocks every blocked alert of a document with a mandatory reason. */
  unlockDocument(
    documentType: FxpDocumentType,
    documentId: string,
    overrideReason: string,
  ): Envelope<FxpUnlockResult> {
    return this.http.post<FxpEnvelope<FxpUnlockResult>>(
      `${this.guard}/documents/${documentType}/${documentId}/unlock`,
      { override_reason: overrideReason },
    );
  }

  unlockAlert(id: string, overrideReason: string): Envelope<FxpMarginAlert> {
    return this.http.post<FxpEnvelope<FxpMarginAlert>>(`${this.guard}/alerts/${id}/unlock`, {
      override_reason: overrideReason,
    });
  }

  rejectAlert(id: string, overrideReason: string): Envelope<FxpMarginAlert> {
    return this.http.post<FxpEnvelope<FxpMarginAlert>>(`${this.guard}/alerts/${id}/reject`, {
      override_reason: overrideReason,
    });
  }
}
