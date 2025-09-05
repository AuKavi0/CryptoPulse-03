'use server';

/**
 * @fileOverview Summarizes the daily price trends for a given cryptocurrency.
 *
 * - summarizeDailyPriceTrends - A function that summarizes the daily price trends for a given cryptocurrency.
 * - SummarizeDailyPriceTrendsInput - The input type for the summarizeDailyPriceTrends function.
 * - SummarizeDailyPriceTrendsOutput - The return type for the summarizeDailyPriceTrends function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const SummarizeDailyPriceTrendsInputSchema = z.object({
  symbol: z.string().describe('The cryptocurrency symbol to summarize (e.g., BTCUSDT.P).'),
  alerts: z.array(
    z.object({
      percent: z.number().describe('The percentage price change.'),
      old: z.number().describe('The old price.'),
      new: z.number().describe('The new price.'),
      time: z.string().describe('The time of the alert (HH:MM:SS).'),
    })
  ).describe('The list of price alerts for the given cryptocurrency symbol.'),
});
export type SummarizeDailyPriceTrendsInput = z.infer<typeof SummarizeDailyPriceTrendsInputSchema>;

const SummarizeDailyPriceTrendsOutputSchema = z.object({
  summary: z.string().describe('A concise summary of the daily price trend for the given cryptocurrency.'),
});
export type SummarizeDailyPriceTrendsOutput = z.infer<typeof SummarizeDailyPriceTrendsOutputSchema>;

export async function summarizeDailyPriceTrends(input: SummarizeDailyPriceTrendsInput): Promise<SummarizeDailyPriceTrendsOutput> {
  // We need to validate the input here now.
  const validatedInput = SummarizeDailyPriceTrendsInputSchema.parse(input);
  return summarizeDailyPriceTrendsFlow(validatedInput);
}

const summarizeDailyPriceTrendsPrompt = ai.definePrompt({
  name: 'summarizeDailyPriceTrendsPrompt',
  input: {schema: SummarizeDailyPriceTrendsInputSchema},
  output: {schema: SummarizeDailyPriceTrendsOutputSchema},
  prompt: `You are an expert cryptocurrency analyst.  Your job is to summarize the daily price trends for a given cryptocurrency based on a list of price alerts.

  Analyze the following price alerts for {{symbol}} and provide a concise summary of the overall price trend, highlighting significant increases, decreases, and volatility.

  Price Alerts:
  {{#each alerts}}
  - Time: {{time}}, Change: {{percent:.2f}}%, Old Price: {{old:.6f}}, New Price: {{new:.6f}}
  {{/each}}
  `,
});

const summarizeDailyPriceTrendsFlow = ai.defineFlow(
  {
    name: 'summarizeDailyPriceTrendsFlow',
    inputSchema: SummarizeDailyPriceTrendsInputSchema,
    outputSchema: SummarizeDailyPriceTrendsOutputSchema,
  },
  async input => {
    const {output} = await summarizeDailyPriceTrendsPrompt(input);
    return output!;
  }
);
