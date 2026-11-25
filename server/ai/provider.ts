import type { AnalyzeMealRequest, MealAnalysis } from '../../shared/api';

/**
 * A vision model that can estimate a meal from a photo.
 * Implementations must keep the image in memory only: never write it to disk, log it or cache it.
 */
export interface MealVisionProvider {
  name: string;
  model: string;
  isConfigured(): boolean;
  analyzeMeal(req: AnalyzeMealRequest): Promise<MealAnalysis>;
}
