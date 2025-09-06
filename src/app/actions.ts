
"use server";

import { summarizeDailyPriceTrends, type SummarizeDailyPriceTrendsInput } from '@/ai/flows/summarize-daily-price-trends';
import { z } from 'zod';

export async function getSummary(input: SummarizeDailyPriceTrendsInput): Promise<string> {
  try {
    const result = await summarizeDailyPriceTrends(input);
    return result.summary;
  } catch (error) {
    if (error instanceof Error) {
        console.error("Error generating summary:", error.message, error.stack);
    } else {
        console.error("An unknown error occurred:", error);
    }

    if (error instanceof z.ZodError) {
      return "There was an issue with the data format. Could not generate summary.";
    }
    return "An unexpected error occurred while generating the summary. Please check the logs for more details.";
  }
}
