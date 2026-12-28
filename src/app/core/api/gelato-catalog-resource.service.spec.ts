import { GelatoCatalogResourceService } from './gelato-catalog-resource.service';
import { describeResourceGateway } from '../../../testing/resource-gateway.testing';

describeResourceGateway('GelatoCatalogResourceService', GelatoCatalogResourceService, [
  ['GET', '/gelato/ingredients', '/gelato/ingredients'],
  ['POST', '/gelato/ingredients', '/gelato/ingredients'],
  ['PUT', '/gelato/ingredients/{id}', '/gelato/ingredients/p1'],
  ['GET', '/gelato/recipes', '/gelato/recipes'],
  ['GET', '/gelato/recipes/{id}', '/gelato/recipes/p1'],
  ['POST', '/gelato/recipes/{id}/clone', '/gelato/recipes/p1/clone'],
  ['PUT', '/gelato/recipes/{id}/ganache-spec', '/gelato/recipes/p1/ganache-spec'],
  ['GET', '/gelato/lots', '/gelato/lots'],
  ['GET', '/gelato/lots/{id}/genealogy', '/gelato/lots/p1/genealogy'],
  ['POST', '/gelato/scale-readings', '/gelato/scale-readings'],
  ['GET', '/gelato/reference', '/gelato/reference'],
]);
