import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import { toHttpParams } from '../http/http-params.utils';
import { ApiResponse } from '../models/api.models';
import {
  IngredientsQuery,
  GelatoIngredient,
  CreateIngredientRequest,
  RecipesQuery,
  GelatoRecipe,
  CloneRecipeRequest,
  UpdateRecipeGanacheSpecRequest,
  GelatoSaveGanacheSpecResult,
  LotsQuery,
  GelatoLot,
  GelatoLotGenealogy,
  CreateScaleReadingRequest,
  GelatoScaleReading,
  GelatoReference,
} from '../models/gelato-catalog-resource.models';
import { ResourceGateway, resourceRoute } from './resource-gateway';

/** Typed operations behind the `GELATO_CATALOG_PAGE` screen. */
@Service()
export class GelatoCatalogResourceService extends ResourceGateway {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  readonly routes = [
    resourceRoute('GET', '/gelato/ingredients', ({ query }) =>
      this.listIngredients(query as IngredientsQuery),
    ),
    resourceRoute('POST', '/gelato/ingredients', ({ body }) =>
      this.createIngredient(body as CreateIngredientRequest),
    ),
    resourceRoute('PUT', '/gelato/ingredients/{id}', ({ params, body }) =>
      this.updateIngredient(params['id'], body as CreateIngredientRequest),
    ),
    resourceRoute('GET', '/gelato/lots', ({ query }) => this.listLots(query as LotsQuery)),
    resourceRoute('GET', '/gelato/lots/{id}/genealogy', ({ params }) =>
      this.getLotGenealogy(params['id']),
    ),
    resourceRoute('GET', '/gelato/recipes', ({ query }) => this.listRecipes(query as RecipesQuery)),
    resourceRoute('GET', '/gelato/recipes/{id}', ({ params }) => this.getRecipe(params['id'])),
    resourceRoute('POST', '/gelato/recipes/{id}/clone', ({ params, body }) =>
      this.cloneRecipe(params['id'], body as CloneRecipeRequest),
    ),
    resourceRoute('PUT', '/gelato/recipes/{id}/ganache-spec', ({ params, body }) =>
      this.updateRecipeGanacheSpec(params['id'], body as UpdateRecipeGanacheSpecRequest),
    ),
    resourceRoute('GET', '/gelato/reference', () => this.getReference()),
    resourceRoute('POST', '/gelato/scale-readings', ({ body }) =>
      this.createScaleReading(body as CreateScaleReadingRequest),
    ),
  ];

  /** Lists active technical ingredients, optionally filtered by category and search text. */
  listIngredients(query: IngredientsQuery = {}): Observable<ApiResponse<GelatoIngredient[]>> {
    return this.http.get<ApiResponse<GelatoIngredient[]>>(`${this.base}/gelato/ingredients`, {
      params: toHttpParams(query),
    });
  }

  /** Creates a tenant-scoped technical ingredient. */
  createIngredient(body: CreateIngredientRequest): Observable<ApiResponse<GelatoIngredient>> {
    return this.http.post<ApiResponse<GelatoIngredient>>(`${this.base}/gelato/ingredients`, body);
  }

  /** Updates a tenant-scoped technical ingredient. */
  updateIngredient(
    id: string,
    body: CreateIngredientRequest,
  ): Observable<ApiResponse<GelatoIngredient>> {
    return this.http.put<ApiResponse<GelatoIngredient>>(
      `${this.base}/gelato/ingredients/${encodeURIComponent(id)}`,
      body,
    );
  }

  /** Lists balanced gelato recipes ordered by code, optionally filtered by kind. */
  listRecipes(query: RecipesQuery = {}): Observable<ApiResponse<GelatoRecipe[]>> {
    return this.http.get<ApiResponse<GelatoRecipe[]>>(`${this.base}/gelato/recipes`, {
      params: toHttpParams(query),
    });
  }

  /** Retrieves a balanced gelato recipe with its lines. */
  getRecipe(id: string): Observable<ApiResponse<GelatoRecipe>> {
    return this.http.get<ApiResponse<GelatoRecipe>>(
      `${this.base}/gelato/recipes/${encodeURIComponent(id)}`,
    );
  }

  /** Clones a balanced gelato recipe and its lines under a new code. */
  cloneRecipe(id: string, body: CloneRecipeRequest): Observable<ApiResponse<GelatoRecipe>> {
    return this.http.post<ApiResponse<GelatoRecipe>>(
      `${this.base}/gelato/recipes/${encodeURIComponent(id)}/clone`,
      body,
    );
  }

  /** Stores or refreshes the chocolate ganache spec and tempering curve validation for a recipe. */
  updateRecipeGanacheSpec(
    id: string,
    body: UpdateRecipeGanacheSpecRequest,
  ): Observable<ApiResponse<GelatoSaveGanacheSpecResult>> {
    return this.http.put<ApiResponse<GelatoSaveGanacheSpecResult>>(
      `${this.base}/gelato/recipes/${encodeURIComponent(id)}/ganache-spec`,
      body,
    );
  }

  /** Lists pasteurization and churning lots, newest first. */
  listLots(query: LotsQuery = {}): Observable<ApiResponse<GelatoLot[]>> {
    return this.http.get<ApiResponse<GelatoLot[]>>(`${this.base}/gelato/lots`, {
      params: toHttpParams(query),
    });
  }

  /** Returns the genealogy (consumptions, ancestors, descendants) of a lot. */
  getLotGenealogy(id: string): Observable<ApiResponse<GelatoLotGenealogy>> {
    return this.http.get<ApiResponse<GelatoLotGenealogy>>(
      `${this.base}/gelato/lots/${encodeURIComponent(id)}/genealogy`,
    );
  }

  /** Records a weighing station scale reading (operator-entered or from a connected scale). */
  createScaleReading(body: CreateScaleReadingRequest): Observable<ApiResponse<GelatoScaleReading>> {
    return this.http.post<ApiResponse<GelatoScaleReading>>(
      `${this.base}/gelato/scale-readings`,
      body,
    );
  }

  /** Returns the balancing reference data (categories, 14 allergens in IT/DE/FR/EN, tempering curves and freezing curve temperatures). */
  getReference(): Observable<ApiResponse<GelatoReference>> {
    return this.http.get<ApiResponse<GelatoReference>>(`${this.base}/gelato/reference`);
  }
}
