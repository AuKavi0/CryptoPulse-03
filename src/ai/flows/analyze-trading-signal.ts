
'use server';

/**
 * @fileOverview Provides a detailed AI analysis of a given trading signal.
 *
 * - analyzeTradingSignal - A function that takes a trading signal and returns a detailed analysis.
 * - AnalyzeTradingSignalInput - The input type for the analyzeTradingSignal function.
 * - AnalyzeTradingSignalOutput - The return type for the analyzeTradingSignal function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { GenerateTradingSignalOutputSchema } from './generate-trading-signal';

// Schemas for analyze-trading-signal
export const AnalyzeTradingSignalInputSchema = GenerateTradingSignalOutputSchema;
export type AnalyzeTradingSignalInput = z.infer<typeof AnalyzeTradingSignalInputSchema>;

export const AnalyzeTradingSignalOutputSchema = z.object({
  analysis: z.string().describe('A detailed, multi-paragraph analysis of the trading signal, explaining the indicators, potential risks, and market context.'),
});
export type AnalyzeTradingSignalOutput = z.infer<typeof AnalyzeTradingSignalOutputSchema>;


export async function analyzeTradingSignal(input: AnalyzeTradingSignalInput): Promise<AnalyzeTradingSignalOutput> {
  return analyzeTradingSignalFlow(input);
}


const analysisPrompt = ai.definePrompt({
    name: 'analyzeTradingSignalPrompt',
    input: { schema: AnalyzeTradingSignalInputSchema },
    output: { schema: AnalyzeTradingSignalOutputSchema },
    prompt: `You are a senior technical analyst at a crypto hedge fund. A junior analyst has presented you with a trading signal. Your task is to provide a detailed, professional analysis of this signal.

The signal is for {{asset}} on the {{timeframe}} timeframe.
The signal type is: {{signalType}}.
The reason given is: "{{reason}}".
Entry Price: {{entry}}
Take Profit 1: {{tp1}}
Take Profit 2: {{tp2}}
Stop Loss: {{sl}}

Your analysis should be structured as a single JSON object with one key: "analysis". The value should be a multi-paragraph string.

In your analysis, cover the following points:
1.  **Explain the Signal's Logic**: Start by clearly explaining what the "{{reason}}" means in simple terms. For example, if it's a 'Bullish MACD crossover', explain that short-term momentum is increasing relative to long-term momentum, suggesting a potential shift in trend.
2.  **Evaluate Confluence**: Discuss why this signal is (or isn't) strong. If it's a composite signal like "Super Signal", emphasize the strength of having multiple indicators (trend, momentum, volatility) in agreement.
3.  **Assess Risk and Next Steps**: Analyze the provided stop-loss and take-profit levels. Mention what a trader should watch out for. For example, "While the signal is bullish, traders should be cautious of the upcoming resistance at $XXXX" or "Confirmation would be stronger if volume increases on the next candle."
4.  **Provide a Conclusive Summary**: End with a concluding sentence summarizing your confidence in the signal. (e.g., "Overall, this presents a high-probability long setup, but confirmation on a higher timeframe is recommended.").

Your tone should be professional, insightful, and educational.
`,
    config: {
        temperature: 0.5,
    },
});


const analyzeTradingSignalFlow = ai.defineFlow(
  {
    name: 'analyzeTradingSignalFlow',
    inputSchema: AnalyzeTradingSignalInputSchema,
    outputSchema: AnalyzeTradingSignalOutputSchema,
  },
  async (input) => {
    if (input.signalType === 'NO_SIGNAL') {
        return { analysis: "No signal was generated, so no analysis can be provided." };
    }
    const { output } = await analysisPrompt(input);
    return output!;
  }
);
