
"use server";

import { summarizeDailyPriceTrends, type SummarizeDailyPriceTrendsInput } from '@/ai/flows/summarize-daily-price-trends';
import { generateNewsFeed, type GenerateNewsFeedInput, type GenerateNewsFeedOutput } from '@/ai/flows/generate-news-feed';
import { 
    generateAllTradingSignals, 
    generateTradingSignal,
    type AllSignalsInput,
    type AllSignalsOutput,
    type GenerateTradingSignalInput,
    type GenerateTradingSignalOutput,
    AllSignalsInputSchema,
    AllSignalsOutputSchema,
    GenerateTradingSignalInputSchema,
    GenerateTradingSignalOutputSchema,
} from '@/ai/flows/generate-trading-signal';
import { 
    analyzeTradingSignal,
    type AnalyzeTradingSignalInput,
    type AnalyzeTradingSignalOutput,
    AnalyzeTradingSignalInputSchema,
    AnalyzeTradingSignalOutputSchema,
} from '@/ai/flows/analyze-trading-signal';

// Re-export schemas and types for client-side components
export type { 
    GenerateTradingSignalInput,
    GenerateTradingSignalOutput,
    AllSignalsInput,
    AllSignalsOutput,
    AnalyzeTradingSignalInput,
    AnalyzeTradingSignalOutput
};

export {
    GenerateTradingSignalInputSchema,
    GenerateTradingSignalOutputSchema,
    AllSignalsInputSchema,
    AllSignalsOutputSchema,
    AnalyzeTradingSignalInputSchema,
    AnalyzeTradingSignalOutputSchema,
};


// Server Actions
export async function getSummary(input: SummarizeDailyPriceTrendsInput): Promise<string> {
  if (!process.env.GEMINI_API_KEY) {
    return "Error: The GEMINI_API_KEY environment variable is not set. Please add it to your .env file.";
  }
  
  try {
    const result = await summarizeDailyPriceTrends(input);
    if (result && result.summary) {
        return result.summary;
    }
    throw new Error("The AI model failed to return a valid summary.");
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

export async function getNewsFeed(input: GenerateNewsFeedInput): Promise<GenerateNewsFeedOutput> {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("The GEMINI_API_KEY environment variable is not set.");
    }
    return await generateNewsFeed(input);
}

export async function getTradingSignal(input: GenerateTradingSignalInput): Promise<GenerateTradingSignalOutput> {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("The GEMINI_API_KEY environment variable is not set.");
    }
    return await generateTradingSignal(input);
}

export async function getAllTradingSignals(input: AllSignalsInput): Promise<GenerateTradingSignalOutput[]> {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("The GEMINI_API_KEY environment variable is not set.");
    }
    const result = await generateAllTradingSignals(input);
    return result.signals;
}

export async function getSignalAnalysis(input: AnalyzeTradingSignalInput): Promise<string> {
    if (!process.env.GEMINI_API_KEY) {
        throw new Error("The GEMINI_API_KEY environment variable is not set.");
    }
    try {
        const result = await analyzeTradingSignal(input);
        return result.analysis;
    } catch (e: any) {
        console.error("Error getting signal analysis:", e);
        return "An error occurred while analyzing the signal. Please try again.";
    }
}
