
'use server';

/**
 * @fileOverview Scans all symbols for trading signals using a specified strategy.
 * - getAllTradingSignals - Analyzes all symbols for bullish or bearish signals.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { generateTradingSignal } from './generate-trading-signal';
import { SYMBOLS_TO_WATCH } from '@/lib/constants';
import { 
    GenerateAllTradingSignalsInputSchema,
    GenerateAllTradingSignalsOutputSchema,
    type GenerateAllTradingSignalsInput,
    type GenerateAllTradingSignalsOutput,
} from '@/app/lib/schemas';


export async function getAllTradingSignals(input: GenerateAllTradingSignalsInput): Promise<GenerateAllTradingSignalsOutput> {
  return generateAllTradingSignalsFlow(input);
}


const generateAllTradingSignalsFlow = ai.defineFlow(
  {
    name: 'generateAllTradingSignalsFlow',
    inputSchema: GenerateAllTradingSignalsInputSchema,
    outputSchema: GenerateAllTradingSignalsOutputSchema,
  },
  async ({ strategy, timeframe }) => {
    console.log(`Starting scan of ${SYMBOLS_TO_WATCH.length} symbols using ${strategy} strategy on ${timeframe} timeframe.`);
    
    // Create an array of promises, where each promise is a call to generate a signal for a single symbol
    const signalPromises = SYMBOLS_TO_WATCH.map(symbol => 
      generateTradingSignal({ symbol, strategy, timeframe })
    );

    // Execute all promises in parallel
    const allSignals = await Promise.all(signalPromises);

    // Filter out the "NO_SIGNAL" results to return only actionable signals
    const foundSignals = allSignals.filter(signal => signal.signalType !== 'NO_SIGNAL');
    
    console.log(`Scan complete. Found ${foundSignals.length} actionable signals.`);
    
    return { signals: foundSignals };
  }
);
