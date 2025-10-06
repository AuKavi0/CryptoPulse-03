
'use server';

/**
 * @fileOverview Provides a detailed AI analysis of a given trading signal.
 *
 * - analyzeTradingSignal - A function that takes a trading signal and returns a detailed analysis.
 * - AnalyzeTradingSignalInput - The input type for the analyzeTradingsignal function.
 * - AnalyzeTradingSignalOutput - The return type for the analyzeTradingSignal function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { 
    AnalyzeTradingSignalInputSchema, 
    AnalyzeTradingSignalOutputSchema,
    type AnalyzeTradingSignalInput,
    type AnalyzeTradingSignalOutput,
} from '@/app/lib/schemas';


export async function analyzeTradingSignal(input: AnalyzeTradingSignalInput): Promise<AnalyzeTradingSignalOutput> {
  return await analyzeTradingSignalFlow(input);
}


const analysisPrompt = ai.definePrompt({
    name: 'analyzeTradingSignalPrompt',
    input: { schema: AnalyzeTradingSignalInputSchema },
    output: { schema: AnalyzeTradingSignalOutputSchema },
    prompt: `You are a senior technical analyst at a crypto hedge fund. A junior analyst has presented you with a trading signal. Your task is to provide a detailed, professional analysis of this signal using markdown for clear formatting.

The signal is for **{{asset}}** on the **{{timeframe}}** timeframe.
- **Signal Type**: {{signalType}}
- **Reason**: "{{reason}}"
- **Entry Price**: {{entry}}
- **Take Profit 1**: {{tp1}}
- **Take Profit 2**: {{tp2}}
- **Stop Loss**: {{sl}}

Your analysis should be a multi-paragraph string formatted with markdown, starting with a '### Signal Logic' heading.

### Signal Logic
Start by clearly explaining what the "{{reason}}" means in simple terms. For example, if it's a 'Bullish MACD crossover', explain that short-term momentum is increasing relative to long-term momentum, suggesting a potential shift in trend.

### Confluence & Strength
Discuss why this signal is (or isn't) strong. If it's a composite signal like "Super Signal", emphasize the strength of having multiple indicators (trend, momentum, volatility) in agreement.

### Risk & Reward
Analyze the provided stop-loss and take-profit levels.
- Calculate the Risk-to-Reward Ratio for both TP1 and TP2.
- Comment on whether these ratios are favorable (e.g., > 1.5:1 is generally good).
- Mention what a trader should watch out for. For example, "While the signal is bullish, traders should be cautious of the upcoming resistance at $XXXX."

### Conclusive Summary
End with a concluding paragraph summarizing your confidence in the signal and any final recommendations. (e.g., "Overall, this presents a high-probability long setup, but confirmation on a higher timeframe is recommended.").

Your tone should be professional, insightful, and educational. Do not include any calculations in the text, just the final ratios and analysis.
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
    
    try {
        const { output } = await analysisPrompt(input);

        if (!output) {
            throw new Error("AI model returned no output.");
        }
        
        // The output from the prompt is already a parsed JSON object
        // matching AnalyzeTradingSignalOutputSchema. No manual parsing is needed.
        return output;
        
    } catch (e: any) {
        console.error("Error in analyzeTradingSignalFlow:", e);
        return { analysis: `An error occurred during analysis: ${e.message || "Unknown error."}` };
    }
  }
);

