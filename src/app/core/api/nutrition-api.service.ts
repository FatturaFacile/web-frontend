import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/laravel-http.utils';
import {
  NuBillingDocument,
  NuBillingPayload,
  NuBillingProfile,
  NuBillingProfilePayload,
  NuBill,
  NuComparison,
  NuDashboard,
  NuDiaryEntry,
  NuDiaryFilters,
  NuDiarySummary,
  NuDictionary,
  NuEnvelope,
  NuFood,
  NuFoodFilters,
  NuLogMealPayload,
  NuMealPlan,
  NuMealPlanPayload,
  NuMeasurement,
  NuMeasurementFilters,
  NuMeasurementPayload,
  NuMeasurementPreview,
  NuPackage,
  NuPackagePayload,
  NuPatientPlan,
  NuPlanFilters,
  NuRecord,
  NuRecordFilters,
  NuRecordPayload,
  NuShoppingList,
  NuSubstitutionPayload,
  NuSubstitutionPreview,
  NuTotals,
  NuTransmissionPayload,
  NuTrend,
} from '../models';

type Envelope<T> = Observable<NuEnvelope<T>>;

/** Endpoints of the nutrition practice module (Mod 270): practitioner portal and patient app. */
@Service()
export class NutritionApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/nutrition`;
  private readonly app = `${this.base}/patient-app`;

  // --- Dictionary and dashboard ---

  getDictionary(): Envelope<NuDictionary> {
    return this.http.get<NuEnvelope<NuDictionary>>(`${this.base}/dictionary`);
  }

  getDashboard(): Envelope<NuDashboard> {
    return this.http.get<NuEnvelope<NuDashboard>>(`${this.base}/dashboard`);
  }

  // --- Patient records ---

  listRecords(filters: NuRecordFilters = {}): Envelope<NuRecord[]> {
    return this.http.get<NuEnvelope<NuRecord[]>>(`${this.base}/records`, {
      params: toHttpParams({ ...filters }),
    });
  }

  getRecord(id: string): Envelope<NuRecord> {
    return this.http.get<NuEnvelope<NuRecord>>(`${this.base}/records/${id}`);
  }

  saveRecord(payload: Partial<NuRecordPayload>, id: string | null = null): Envelope<NuRecord> {
    return id === null
      ? this.http.post<NuEnvelope<NuRecord>>(`${this.base}/records`, payload)
      : this.http.put<NuEnvelope<NuRecord>>(`${this.base}/records/${id}`, payload);
  }

  archiveRecord(id: string): Envelope<NuRecord> {
    return this.http.post<NuEnvelope<NuRecord>>(`${this.base}/records/${id}/archive`, {});
  }

  /** The patient PDF report (visit comparison, trend charts, recommendations, active plan and shopping list). */
  downloadReport(id: string): Observable<Blob> {
    return this.http.get(`${this.base}/records/${id}/report`, { responseType: 'blob' });
  }

  // --- Care packages ---

  listPackages(recordId: string): Envelope<NuPackage[]> {
    return this.http.get<NuEnvelope<NuPackage[]>>(`${this.base}/records/${recordId}/packages`);
  }

  createPackage(recordId: string, payload: NuPackagePayload): Envelope<NuPackage> {
    return this.http.post<NuEnvelope<NuPackage>>(
      `${this.base}/records/${recordId}/packages`,
      payload,
    );
  }

  updatePackage(id: string, payload: Partial<NuPackagePayload>): Envelope<NuPackage> {
    return this.http.put<NuEnvelope<NuPackage>>(`${this.base}/packages/${id}`, payload);
  }

  cancelPackage(id: string): Envelope<NuPackage> {
    return this.http.post<NuEnvelope<NuPackage>>(`${this.base}/packages/${id}/cancel`, {});
  }

  scheduleNext(id: string, date: string): Envelope<NuPackage> {
    return this.http.post<NuEnvelope<NuPackage>>(`${this.base}/packages/${id}/schedule-next`, {
      next_recommended_visit_date: date,
    });
  }

  remind(id: string): Envelope<NuPackage> {
    return this.http.post<NuEnvelope<NuPackage>>(`${this.base}/packages/${id}/remind`, {});
  }

  // --- Anthropometry and BIA ---

  listMeasurements(
    recordId: string,
    filters: NuMeasurementFilters = {},
  ): Envelope<NuMeasurement[]> {
    return this.http.get<NuEnvelope<NuMeasurement[]>>(
      `${this.base}/records/${recordId}/measurements`,
      { params: toHttpParams({ ...filters }) },
    );
  }

  createMeasurement(recordId: string, payload: NuMeasurementPayload): Envelope<NuMeasurement> {
    return this.http.post<NuEnvelope<NuMeasurement>>(
      `${this.base}/records/${recordId}/measurements`,
      payload,
    );
  }

  /** Live calculation: nothing is saved. */
  previewMeasurement(
    recordId: string,
    payload: NuMeasurementPayload,
  ): Envelope<NuMeasurementPreview> {
    return this.http.post<NuEnvelope<NuMeasurementPreview>>(
      `${this.base}/records/${recordId}/measurements/preview`,
      payload,
    );
  }

  getTrend(recordId: string): Envelope<NuTrend> {
    return this.http.get<NuEnvelope<NuTrend>>(
      `${this.base}/records/${recordId}/measurements/trend`,
    );
  }

  compare(
    recordId: string,
    current?: string | null,
    previous?: string | null,
  ): Envelope<NuComparison> {
    return this.http.get<NuEnvelope<NuComparison>>(
      `${this.base}/records/${recordId}/measurements/compare`,
      { params: toHttpParams({ current, previous }) },
    );
  }

  getMeasurement(id: string): Envelope<NuMeasurement> {
    return this.http.get<NuEnvelope<NuMeasurement>>(`${this.base}/measurements/${id}`);
  }

  deleteMeasurement(id: string): Envelope<null> {
    return this.http.delete<NuEnvelope<null>>(`${this.base}/measurements/${id}`);
  }

  // --- Foods and meal plans ---

  listFoods(filters: NuFoodFilters = {}): Envelope<NuFood[]> {
    return this.http.get<NuEnvelope<NuFood[]>>(`${this.base}/foods`, {
      params: toHttpParams({ ...filters }),
    });
  }

  previewSubstitution(payload: NuSubstitutionPayload): Envelope<NuSubstitutionPreview> {
    return this.http.post<NuEnvelope<NuSubstitutionPreview>>(
      `${this.base}/substitutions/preview`,
      payload,
    );
  }

  listMealPlans(recordId: string, filters: NuPlanFilters = {}): Envelope<NuMealPlan[]> {
    return this.http.get<NuEnvelope<NuMealPlan[]>>(`${this.base}/records/${recordId}/meal-plans`, {
      params: toHttpParams({ ...filters }),
    });
  }

  createMealPlan(recordId: string, payload: NuMealPlanPayload): Envelope<NuMealPlan> {
    return this.http.post<NuEnvelope<NuMealPlan>>(
      `${this.base}/records/${recordId}/meal-plans`,
      payload,
    );
  }

  getMealPlan(id: string): Envelope<NuMealPlan> {
    return this.http.get<NuEnvelope<NuMealPlan>>(`${this.base}/meal-plans/${id}`);
  }

  /** The given items replace the existing ones. */
  updateMealPlan(id: string, payload: NuMealPlanPayload): Envelope<NuMealPlan> {
    return this.http.put<NuEnvelope<NuMealPlan>>(`${this.base}/meal-plans/${id}`, payload);
  }

  getTotals(id: string): Envelope<NuTotals> {
    return this.http.get<NuEnvelope<NuTotals>>(`${this.base}/meal-plans/${id}/totals`);
  }

  publishMealPlan(id: string): Envelope<NuMealPlan> {
    return this.http.post<NuEnvelope<NuMealPlan>>(`${this.base}/meal-plans/${id}/publish`, {});
  }

  archiveMealPlan(id: string): Envelope<NuMealPlan> {
    return this.http.post<NuEnvelope<NuMealPlan>>(`${this.base}/meal-plans/${id}/archive`, {});
  }

  getShoppingList(planId: string): Envelope<NuShoppingList> {
    return this.http.get<NuEnvelope<NuShoppingList>>(
      `${this.base}/meal-plans/${planId}/shopping-list`,
    );
  }

  /** Regenerates the list without the pantry foods (names matched case insensitively). */
  regenerateShoppingList(planId: string, pantryExclusions: string[]): Envelope<NuShoppingList> {
    return this.http.post<NuEnvelope<NuShoppingList>>(
      `${this.base}/meal-plans/${planId}/shopping-list`,
      { pantry_exclusions: pantryExclusions },
    );
  }

  // --- Food diary ---

  listDiary(recordId: string, filters: NuDiaryFilters = {}): Envelope<NuDiaryEntry[]> {
    return this.http.get<NuEnvelope<NuDiaryEntry[]>>(`${this.base}/records/${recordId}/diary`, {
      params: toHttpParams({ ...filters }),
    });
  }

  diarySummary(
    recordId: string,
    from?: string | null,
    to?: string | null,
  ): Envelope<NuDiarySummary> {
    return this.http.get<NuEnvelope<NuDiarySummary>>(
      `${this.base}/records/${recordId}/diary/summary`,
      { params: toHttpParams({ from, to }) },
    );
  }

  reviewDiary(id: string, feedback: string | null): Envelope<NuDiaryEntry> {
    return this.http.post<NuEnvelope<NuDiaryEntry>>(`${this.base}/diary/${id}/review`, {
      practitioner_feedback: feedback,
    });
  }

  /** A photo of an entry as a blob (the endpoint needs the credentials of the session). */
  getDiaryPhoto(id: string, index: number): Observable<Blob> {
    return this.http.get(`${this.base}/diary/${id}/photos/${index}`, { responseType: 'blob' });
  }

  // --- Healthcare billing ---

  getBillingProfile(): Envelope<NuBillingProfile> {
    return this.http.get<NuEnvelope<NuBillingProfile>>(`${this.base}/billing/profile`);
  }

  saveBillingProfile(payload: NuBillingProfilePayload): Envelope<NuBillingProfile> {
    return this.http.put<NuEnvelope<NuBillingProfile>>(`${this.base}/billing/profile`, payload);
  }

  listDocuments(recordId: string): Envelope<NuBillingDocument[]> {
    return this.http.get<NuEnvelope<NuBillingDocument[]>>(
      `${this.base}/records/${recordId}/billing/documents`,
    );
  }

  previewBilling(recordId: string, payload: NuBillingPayload): Envelope<NuBill> {
    return this.http.post<NuEnvelope<NuBill>>(
      `${this.base}/records/${recordId}/billing/preview`,
      payload,
    );
  }

  createInvoice(recordId: string, payload: NuBillingPayload): Envelope<NuBillingDocument> {
    return this.http.post<NuEnvelope<NuBillingDocument>>(
      `${this.base}/records/${recordId}/billing/invoice`,
      payload,
    );
  }

  recordTransmission(id: string, payload: NuTransmissionPayload): Envelope<NuBillingDocument> {
    return this.http.post<NuEnvelope<NuBillingDocument>>(
      `${this.base}/billing/documents/${id}/transmission`,
      payload,
    );
  }

  /** Swiss tariff 590 medical invoice XML. */
  getDocumentXml(id: string): Observable<string> {
    return this.http.get(`${this.base}/billing/documents/${id}/xml`, { responseType: 'text' });
  }

  // --- Patient app (a patient reaches the own record only) ---

  getPatientPlan(recordId: string): Envelope<NuPatientPlan> {
    return this.http.get<NuEnvelope<NuPatientPlan>>(`${this.app}/records/${recordId}/meal-plan`);
  }

  listPatientDiary(recordId: string, filters: NuDiaryFilters = {}): Envelope<NuDiaryEntry[]> {
    return this.http.get<NuEnvelope<NuDiaryEntry[]>>(`${this.app}/records/${recordId}/diary`, {
      params: toHttpParams({ ...filters }),
    });
  }

  /** Logs a meal as multipart form data: the scalar fields, `actual_foods[i][...]` and the `photos[]` files. */
  logMeal(
    recordId: string,
    payload: NuLogMealPayload,
    photos: File[] = [],
  ): Envelope<NuDiaryEntry> {
    return this.http.post<NuEnvelope<NuDiaryEntry>>(
      `${this.app}/records/${recordId}/diary`,
      logMealFormData(payload, photos),
    );
  }

  checkShoppingItem(planId: string, foodName: string, checked: boolean): Envelope<NuShoppingList> {
    return this.http.put<NuEnvelope<NuShoppingList>>(
      `${this.app}/meal-plans/${planId}/shopping-list/check`,
      { food_name: foodName, checked },
    );
  }

  getPatientPhoto(id: string, index: number): Observable<Blob> {
    return this.http.get(`${this.app}/diary/${id}/photos/${index}`, { responseType: 'blob' });
  }
}

/** Multipart body of a meal log: blank values are left out and booleans are not used by the endpoint. */
export function logMealFormData(payload: NuLogMealPayload, photos: File[]): FormData {
  const form = new FormData();
  const { actual_foods, ...scalars } = payload;

  for (const [key, value] of Object.entries(scalars)) {
    if (value !== null && value !== undefined && value !== '') {
      form.append(key, String(value));
    }
  }

  (actual_foods ?? []).forEach((food, index) => {
    form.append(`actual_foods[${index}][name]`, food.name);
    if (food.grams !== null && food.grams !== undefined) {
      form.append(`actual_foods[${index}][grams]`, String(food.grams));
    }
    if (food.kcal !== null && food.kcal !== undefined) {
      form.append(`actual_foods[${index}][kcal]`, String(food.kcal));
    }
  });

  for (const photo of photos) {
    form.append('photos[]', photo, photo.name);
  }

  return form;
}
