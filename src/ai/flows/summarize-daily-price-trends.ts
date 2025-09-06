
'use server';

/**
 * @fileOverview Summarizes the daily price trends for given cryptocurrencies.
 *
 * - summarizeDailyPriceTrends - A function that summarizes the daily price trends for given cryptocurracies.
 * - SummarizeDailyPriceTrendsInput - The input type for the summarizeDailyPriceTrends function.
 * - SummarizeDailyPriceTrendsOutput - The return type for the summarizeDailyPriceTrends function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SummarizeDailyPriceTrendsInputSchema = z.object({
  alerts: z.array(
    z.object({
      symbol: z.string().describe('The cryptocurrency symbol (e.g., BTCUSDT.P).'),
      percent: z.number().describe('The percentage price change.'),
      old: z.number().describe('The old price.'),
      new: z.number().describe('The new price.'),
      time: z.string().describe('The time of the alert (HH:MM:SS).'),
    })
  ).describe('A list of price alerts for various cryptocurrency symbols.'),
});
export type SummarizeDailyPriceTrendsInput = z.infer<typeof SummarizeDailyPriceTrendsInputSchema>;

const SummarizeDailyPriceTrendsOutputSchema = z.object({
  summary: z.string().describe('A concise summary of the daily price trends for the given cryptocurrencies.'),
});
export type SummarizeDailyPriceTrendsOutput = z.infer<typeof SummarizeDailyPriceTrendsOutputSchema>;

export async function summarizeDailyPriceTrends(input: SummarizeDailyPriceTrendsInput): Promise<SummarizeDailyPriceTrendsOutput> {
  return summarizeDailyPriceTrendsFlow(input);
}

const summarizeDailyPriceTrendsFlow = ai.defineFlow(
  {
    name: 'summarizeDailyPriceTrendsFlow',
    inputSchema: SummarizeDailyPriceTrendsInputSchema,
    outputSchema: SummarizeDailyPriceTrendsOutputSchema,
  },
  async (input) => {
    if (!input.alerts || input.alerts.length === 0) {
      return { summary: "No price alerts were provided for analysis. Please trigger some alerts before generating a summary." };
    }

    const { output } = await ai.generate({
      model: 'googleai/gemini-2.5-flash',
      prompt: `You are an expert cryptocurrency analyst. Your job is to summarize the daily price trends for a given list of cryptocurrencies based on a list of price alerts.

Analyze the following price alerts and provide a concise summary of the overall market trend, highlighting significant increases, decreases, volatility, and any correlated movements between symbols.

Price Alerts:
{{#each alerts}}
- Symbol: {{symbol}}, Time: {{time}}, Change: {{percent}}%, Old Price: {{old}}, New Price: {{new}}
{{/each}}
      `,
      input,
      output: {
        schema: SummarizeDailyPriceTrendsOutputSchema,
      },
      config: {
        temperature: 0.5,
      }
    });

    return output!;
  }
);
