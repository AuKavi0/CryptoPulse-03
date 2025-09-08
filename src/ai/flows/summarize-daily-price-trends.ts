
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


const summarizeDailyPriceTrendsPrompt = ai.definePrompt({
    name: 'summarizeDailyPriceTrendsPrompt',
    input: { schema: SummarizeDailyPriceTrendsInputSchema },
    output: { schema: SummarizeDailyPriceTrendsOutputSchema },
    prompt: `You are a cryptocurrency analyst. Your task is to provide a concise summary based *only* on the list of price alerts below.

- Do not provide a general market overview.
- Focus exclusively on the data provided in the alerts.
- Highlight the most significant price increases and decreases.
- Mention which symbols were the most volatile, considering both the number of alerts and the magnitude of the price changes.
- Your summary should be a single, easy-to-read paragraph.

Price Alerts:
{{#each alerts}}
- Symbol: {{symbol}}, Time: {{time}}, Change: {{percent}}%, Old Price: {{old}}, New Price: {{new}}
{{/each}}
`,
    config: {
        temperature: 0.3,
    },
});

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

    const { output } = await summarizeDailyPriceTrendsPrompt(input);
    return output!;
  }
);
