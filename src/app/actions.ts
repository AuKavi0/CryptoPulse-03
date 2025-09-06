
"use server";

import { summarizeDailyPriceTrends, type SummarizeDailyPriceTrendsInput } from '@/ai/flows/summarize-daily-price-trends';
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

export async function getSummary(input: SummarizeDailyPriceTrendsInput): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    return "Error: The GEMINI_API_KEY environment variable is not set. Please add it to your .env file.";
  }
  
  try {
    const result = await summarizeDailyPriceTrends(input);
    return result.summary;
  } catch (error: any) {
    console.error("Error generating summary:", error);
    
    let errorMessage = "An unexpected error occurred while generating the summary. Please check the server logs for more details.";
    if (error.message) {
      // Provide a more specific error message if available from the caught error
      errorMessage = `An error occurred: ${error.message}`;
    }
    
    return errorMessage;
  }
}
