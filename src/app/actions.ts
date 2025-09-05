
"use server";

import { summarizeDailyPriceTrends, type SummarizeDailyPriceTrendsInput } from '@/ai/flows/summarize-daily-price-trends';
import { z } from 'zod';

export async function getSummary(input: SummarizeDailyPriceTrendsInput): Promise<string> {
  try {
    // The validation is now handled inside the summarizeDailyPriceTrends function
    const result = await summarizeDailyPriceTrends(input);
    return result.summary;
  } catch (error) {
    console.error("Error generating summary:", error);
    if (error instanceof z.ZodError) {
      // This case might be less likely now but good to keep for robustness
      return "There was an issue with the data format. Could not generate summary.";
    }
    // Provide a more generic but informative error for other issues
    return "An unexpected error occurred while generating the summary. Please check the logs for more details.";
  }
}
