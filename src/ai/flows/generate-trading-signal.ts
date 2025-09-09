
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
import { calculateATR, calculateAverageVolume, calculateEMA, calculateRSI, type OHLCV } from '@/lib/technical-analysis';
import { SYMBOLS_TO_WATCH } from '@/lib/constants';


// --- Configuration ---
const SHORT_EMA_PERIOD = 12;
const LONG_EMA_PERIOD = 26;
const RSI_PERIOD = 14;
const RSI_OVERBOUGHT = 70;
const RSI_OVERSOLD = 30;
const ATR_PERIOD = 14;
const ATR_MULTIPLIER = 2.0;
const VOLUME_PERIOD = 20;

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
    // When running on the server, we need to use the absolute URL.
    // When running in the browser, the proxy will handle it.
    if (typeof window === 'undefined') {
        return 'https://fapi.binance.com';
    }
    return '/api/binance';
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

    if (!ohlcv || ohlcv.length < LONG_EMA_PERIOD) {
        return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough historical data to perform analysis." };
    }

    const closePrices = ohlcv.map(d => d.close);
    const volumes = ohlcv.map(d => d.volume);

    const shortEmas = calculateEMA(closePrices, SHORT_EMA_PERIOD);
    const longEmas = calculateEMA(closePrices, LONG_EMA_PERIOD);
    const rsis = calculateRSI(closePrices, RSI_PERIOD);
    const atrs = calculateATR(ohlcv, ATR_PERIOD);
    const avgVolumes = calculateAverageVolume(volumes, VOLUME_PERIOD);

    // Get the latest two completed candles
    const latestIndex = ohlcv.length - 2;
    const previousIndex = ohlcv.length - 3;
    
    if (latestIndex < 1 || previousIndex < 0) {
        return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data points for comparison." };
    }

    const latest = {
        short_ema: shortEmas[latestIndex],
        long_ema: longEmas[latestIndex],
        rsi: rsis[latestIndex],
        atr: atrs[latestIndex],
        volume: volumes[latestIndex],
        avg_volume: avgVolumes[latestIndex],
        close: closePrices[latestIndex],
    };

    const previous = {
        short_ema: shortEmas[previousIndex],
        long_ema: longEmas[previousIndex],
    };

    const is_volume_ok = latest.volume && latest.avg_volume && latest.volume > latest.avg_volume;

    // --- Bullish Signal Logic ---
    const is_bullish_cross = previous.short_ema !== null && previous.long_ema !== null && latest.short_ema !== null && latest.long_ema !== null &&
                              previous.short_ema < previous.long_ema && latest.short_ema > latest.long_ema;

    const is_bullish_rsi = latest.rsi !== null && latest.rsi > 50 && latest.rsi < RSI_OVERBOUGHT;
    
    if (is_bullish_cross && is_bullish_rsi && is_volume_ok) {
        const entry_price = latest.close!;
        const stop_loss = entry_price - (latest.atr! * ATR_MULTIPLIER);
        const risk = entry_price - stop_loss;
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
            reason: "Bullish EMA crossover confirmed with strong RSI and high volume."
        };
    }

    // --- Bearish Signal Logic ---
    const is_bearish_cross = previous.short_ema !== null && previous.long_ema !== null && latest.short_ema !== null && latest.long_ema !== null &&
                             previous.short_ema > previous.long_ema && latest.short_ema < latest.long_ema;

    const is_bearish_rsi = latest.rsi !== null && latest.rsi < 50 && latest.rsi > RSI_OVERSOLD;

    if (is_bearish_cross && is_bearish_rsi && is_volume_ok) {
        const entry_price = latest.close!;
        const stop_loss = entry_price + (latest.atr! * ATR_MULTIPLIER);
        const risk = stop_loss - entry_price;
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
            reason: "Bearish EMA crossover confirmed with weak RSI and high volume."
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

    
