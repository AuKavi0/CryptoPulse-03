
'use server';

/**
 * @fileOverview Generates trading signals based on technical indicators.
 * - generateTradingSignal - Analyzes a single symbol for bullish or bearish signals.
 * - generateAllTradingSignals - Analyzes all watched symbols and returns active signals.
 * - GenerateTradingSignalInput - Input for the single-symbol function.
 * - GenerateTradingSignalOutput - Output for the signal generation functions.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { calculateATR, calculateMACD, type OHLCV } from '@/lib/technical-analysis';
import { SYMBOLS_TO_WATCH } from '@/lib/constants';


// --- Configuration ---
const MACD_FAST_PERIOD = 12;
const MACD_SLOW_PERIOD = 26;
const MACD_SIGNAL_PERIOD = 9;
const ATR_PERIOD = 14;


const GenerateTradingSignalInputSchema = z.object({
  symbol: z.string().describe('The cryptocurrency symbol (e.g., BTCUSDT.P).'),
  timeframe: z.string().default('1h').describe('The timeframe for the analysis (e.g., 1h, 4h, 1d).'),
});
export type GenerateTradingSignalInput = z.infer<typeof GenerateTradingSignalInputSchema>;

const GenerateTradingSignalOutputSchema = z.object({
  signalType: z.enum(["LONG", "SHORT", "NO_SIGNAL"]).describe("The type of signal generated."),
  asset: z.string().describe("The asset for which the signal was generated."),
  timeframe: z.string().describe("The timeframe used for analysis."),
  entry: z.number().nullable().describe("The suggested entry price."),
  tp1: z.number().nullable().describe("The first take-profit target."),
  tp2: z.number().nullable().describe("The second take-profit target."),
  sl: z.number().nullable().describe("The suggested stop-loss price."),
  reason: z.string().describe("A brief explanation of why the signal was or was not generated.")
});
export type GenerateTradingSignalOutput = z.infer<typeof GenerateTradingSignalOutputSchema>;

function getBaseUrl() {
    // This function runs on the server, so it should always use the absolute URL.
    return 'https://fapi.binance.com';
}

async function fetchOHLCV(symbol: string, timeframe: string): Promise<OHLCV[] | null> {
    const fetch = (await import('node-fetch')).default;
    try {
        const apiSymbol = symbol.replace('.P', '');
        const baseUrl = getBaseUrl();
        const url = `${baseUrl}/fapi/v1/klines?symbol=${apiSymbol}&interval=${timeframe}&limit=200`;
        const response = await fetch(url);
        
        if (response.status === 404) {
            console.warn(`Symbol not found on Binance: ${symbol}`);
            return null; // Symbol not found, return null immediately.
        }

        if (!response.ok) {
            console.warn(`API Error for ${symbol}: ${response.status} ${response.statusText}`);
            return null;
        }

        try {
            const data = await response.json() as (string | number)[][];
            if (!Array.isArray(data)) {
                 console.warn(`Unexpected data format for ${symbol}:`, data);
                return null;
            }
            return data.map(d => ({
                timestamp: Number(d[0]),
                open: Number(d[1]),
                high: Number(d[2]),
                low: Number(d[3]),
                close: Number(d[4]),
                volume: Number(d[5]),
            }));
        } catch (jsonError) {
             console.warn(`Failed to parse JSON for ${symbol}:`, jsonError);
             return null;
        }

    } catch (e: any) {
        // Mute connection errors etc.
        // console.error(`Error fetching data for ${symbol}: ${e.message}`);
        return null;
    }
}


export async function generateTradingSignal(input: GenerateTradingSignalInput): Promise<GenerateTradingSignalOutput> {
  return generateTradingSignalFlow(input);
}


const generateTradingSignalFlow = ai.defineFlow(
  {
    name: 'generateTradingSignalFlow',
    inputSchema: GenerateTradingSignalInputSchema,
    outputSchema: GenerateTradingSignalOutputSchema,
  },
  async ({ symbol, timeframe }) => {
    const ohlcv = await fetchOHLCV(symbol, timeframe);

    if (!ohlcv || ohlcv.length < MACD_SLOW_PERIOD + MACD_SIGNAL_PERIOD) {
        return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough historical data for MACD analysis." };
    }

    const closePrices = ohlcv.map(d => d.close);
    const macdResults = calculateMACD(closePrices, MACD_FAST_PERIOD, MACD_SLOW_PERIOD, MACD_SIGNAL_PERIOD);
    const atrResults = calculateATR(ohlcv, ATR_PERIOD);

    // Get the latest two completed candles' data
    const latestIndex = ohlcv.length - 2;
    const previousIndex = ohlcv.length - 3;

    if (latestIndex < 1 || macdResults.length <= latestIndex || atrResults.length <= latestIndex) {
        return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data points for comparison." };
    }

    const latest = {
        close: closePrices[latestIndex],
        macd: macdResults[latestIndex],
        atr: atrResults[latestIndex],
    };

    const previous = {
        macd: macdResults[previousIndex],
    };

    if (!latest.macd || !previous.macd || !latest.atr) {
        return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate technical indicators." };
    }
    
    // --- Bullish Signal Logic (MACD Crossover) ---
    const is_bullish_cross = previous.macd.macdLine <= previous.macd.signalLine && latest.macd.macdLine > latest.macd.signalLine;
    
    if (is_bullish_cross) {
        const entry_price = latest.close!;
        const stop_loss = entry_price - (latest.atr * 2); // Stop-loss based on ATR
        const risk = entry_price - stop_loss;
        
        if (risk <= 0) {
             return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk calculation for LONG signal." };
        }

        const tp1 = entry_price + risk * 1.5;
        const tp2 = entry_price + risk * 3.0;

        return {
            signalType: "LONG",
            asset: symbol,
            timeframe,
            entry: entry_price,
            tp1,
            tp2,
            sl: stop_loss,
            reason: "Bullish MACD crossover detected."
        };
    }

    // --- Bearish Signal Logic (MACD Crossover) ---
    const is_bearish_cross = previous.macd.macdLine >= previous.macd.signalLine && latest.macd.macdLine < latest.macd.signalLine;

    if (is_bearish_cross) {
        const entry_price = latest.close!;
        const stop_loss = entry_price + (latest.atr * 2); // Stop-loss based on ATR
        const risk = stop_loss - entry_price;

        if (risk <= 0) {
            return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk calculation for SHORT signal." };
        }

        const tp1 = entry_price - risk * 1.5;
        const tp2 = entry_price - risk * 3.0;

        return {
            signalType: "SHORT",
            asset: symbol,
            timeframe,
            entry: entry_price,
            tp1,
            tp2,
            sl: stop_loss,
            reason: "Bearish MACD crossover detected."
        };
    }

    return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Trading conditions were not met for a signal." };
  }
);


// --- Flow to scan all symbols ---
const AllSignalsOutputSchema = z.object({
    signals: z.array(GenerateTradingSignalOutputSchema).describe('A list of all active trading signals found.')
});
export type AllSignalsOutput = z.infer<typeof AllSignalsOutputSchema>;

export async function generateAllTradingSignals(): Promise<AllSignalsOutput> {
  return generateAllTradingSignalsFlow();
}

const generateAllTradingSignalsFlow = ai.defineFlow(
  {
    name: 'generateAllTradingSignalsFlow',
    inputSchema: z.void(),
    outputSchema: AllSignalsOutputSchema,
  },
  async () => {
    console.log(`Starting scan of ${SYMBOLS_TO_WATCH.length} symbols.`);
    const timeframe = '1h';
    
    // Concurrently run the analysis on all symbols
    const analysisPromises = SYMBOLS_TO_WATCH.map(symbol => 
      generateTradingSignalFlow({ symbol, timeframe })
    );

    const results = await Promise.all(analysisPromises);

    // Filter out symbols that didn't produce a signal
    const activeSignals = results.filter(result => result.signalType !== 'NO_SIGNAL');
    
    console.log(`Scan complete. Found ${activeSignals.length} active signals.`);
    
    return {
      signals: activeSignals,
    };
  }
);
