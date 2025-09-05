"use server";

import { summarizeDailyPriceTrends, type SummarizeDailyPriceTrendsInput } from '@/ai/flows/summarize-daily-price-trends';
import { z } from 'zod';

const SummarizeInputSchema = z.object({
  symbol: z.string(),
  alerts: z.array(
    z.object({
      percent: z.number(),
      old: z.number(),
      new: z.number(),
      time: z.string(),
    })
  ),
});

export async function getSummary(input: SummarizeDailyPriceTrendsInput): Promise<string> {
  try {
    const validatedInput = SummarizeInputSchema.parse(input);
    const result = await summarizeDailyPriceTrends(validatedInput);
    return result.summary;
  } catch (error) {
    console.error("Error generating summary:", error);
    if (error instanceof z.ZodError) {
      return "There was an issue with the data format. Could not generate summary.";
    }
    return "An unexpected error occurred while generating the summary.";
  }
}
