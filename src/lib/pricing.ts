import type {
  DynamicCatalogConfig,
  PricingRulesConfig
} from '../types/index.ts';
import { getStoredDynamicCatalog, getStoredPricingRules } from './catalogStore.ts';
import {
  calculateOrderPricingPure,
  type CalculateOrderPricingParams,
  type PricingBreakdown
} from './pricingEngine.ts';

export type { PricingBreakdown };

export function calculateOrderPricing(
  params: Omit<CalculateOrderPricingParams, 'catalog' | 'pricingRules'> & {
    catalog?: DynamicCatalogConfig;
    pricingRules?: PricingRulesConfig;
  }
): PricingBreakdown {
  return calculateOrderPricingPure({
    ...params,
    catalog: params.catalog ?? getStoredDynamicCatalog(),
    pricingRules: params.pricingRules ?? getStoredPricingRules()
  });
}
