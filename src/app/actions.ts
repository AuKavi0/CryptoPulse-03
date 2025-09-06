
"use server";

import { summarizeDailyPriceTrends, type SummarizeDailyPriceTrendsInput } from '@/ai/flows/summarize-daily-price-trends';
import { z } from 'zod';

export async function getSummary(input: SummarizeDailyPriceTrendsInput): Promise<string> {
  try {
    const result = await summarizeDailyPriceTrends(input);
    return result.summary;
  } catch (error: any) {
    console.error("Error generating summary:", error);
    if (error.cause) {
      console.error("Error Cause:", error.cause);
    }
    
    if (error instanceof z.ZodError) {
      return "There was an issue with the data format. Could not generate summary.";
    }

    let errorMessage = "An unexpected error occurred while generating the summary. Please check the server logs for more details.";
    if (error.message) {
      errorMessage = `An error occurred: ${error.message}`;
    }
    
    return errorMessage;
  }
}
