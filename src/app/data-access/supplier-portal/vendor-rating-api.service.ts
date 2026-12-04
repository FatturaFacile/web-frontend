import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { handleErrorsLocally } from '@core/http/error-handling.context';
import { toHttpParams } from '@core/http/laravel-http.utils';
import { Page } from '@domain/supplier-portal/common.models';
import {
  RatingDashboardQuery,
  RatingDashboardRow,
  RatingHistoryQuery,
  RatingProfile,
  RatingProfileValues,
  RatingSnapshot,
  Scorecard,
  TierDistribution,
} from '@domain/supplier-portal/vendor-rating.models';
import { environment } from '@env';
import { map, Observable } from 'rxjs';
import {
  mapDashboardRow,
  mapDistribution,
  mapProfile,
  mapScorecard,
  mapSnapshot,
  toProfileBody,
} from './vendor-rating.mapper';
import {
  RatingDashboardRowDto,
  RatingProfileDto,
  RatingSnapshotDto,
  ScorecardDto,
  TierDistributionDto,
} from './vendor-rating.dto';
import { mapPage, WireItem, WireList } from './wire.utils';

export interface RatingDashboardPage {
  page: Page<RatingDashboardRow>;
  distribution: TierDistribution;
}

/** Typed HTTP gateway of the vendor rating: dashboard, scorecard, history, recalculation and the tenant profile. */
@Injectable({ providedIn: 'root' })
export class VendorRatingApiService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/supplier-portal/vendor-rating`;

  dashboard(query: RatingDashboardQuery = {}): Observable<RatingDashboardPage> {
    return this.http
      .get<WireList<RatingDashboardRowDto> & { distribution?: TierDistributionDto }>(`${this.base}/dashboard`, {
        params: toHttpParams({
          search: query.search,
          tier: query.tier,
          min_score: query.minScore,
          max_score: query.maxScore,
          sort: query.sort,
          direction: query.direction,
          page: query.page,
          per_page: query.perPage,
        }),
      })
      .pipe(map((body) => ({ page: mapPage(body, mapDashboardRow), distribution: mapDistribution(body.distribution) })));
  }

  scorecard(supplierId: string): Observable<Scorecard> {
    return this.http
      .get<WireItem<ScorecardDto>>(`${this.base}/suppliers/${supplierId}`)
      .pipe(map((body) => mapScorecard(body.data)));
  }

  history(supplierId: string, query: RatingHistoryQuery = {}): Observable<Page<RatingSnapshot>> {
    return this.http
      .get<WireList<RatingSnapshotDto>>(`${this.base}/suppliers/${supplierId}/snapshots`, {
        params: toHttpParams({
          trigger: query.trigger,
          from: query.from,
          to: query.to,
          page: query.page,
          per_page: query.perPage,
        }),
      })
      .pipe(map((body) => mapPage(body, mapSnapshot)));
  }

  /** Rates the supplier now and answers the stored MANUAL snapshot. */
  recalculate(supplierId: string): Observable<RatingSnapshot> {
    return this.http
      .post<WireItem<RatingSnapshotDto>>(`${this.base}/suppliers/${supplierId}/recalculate`, {})
      .pipe(map((body) => mapSnapshot(body.data)));
  }

  /** Queues one recalculation per supplier; answers how many were queued. */
  recalculateAll(): Observable<number> {
    return this.http.post<{ queued?: number }>(`${this.base}/recalculate`, {}).pipe(map((body) => body.queued ?? 0));
  }

  profile(): Observable<RatingProfile> {
    return this.http.get<WireItem<RatingProfileDto>>(`${this.base}/profile`).pipe(map((body) => mapProfile(body.data)));
  }

  /** A 403 (role without the right) and the 422 business codes are shown by the caller. */
  saveProfile(values: RatingProfileValues): Observable<RatingProfile> {
    return this.http
      .put<WireItem<RatingProfileDto>>(`${this.base}/profile`, toProfileBody(values), { context: handleErrorsLocally(403) })
      .pipe(map((body) => mapProfile(body.data)));
  }
}
