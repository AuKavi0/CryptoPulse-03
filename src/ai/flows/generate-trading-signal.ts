
'use server';

/**
 * @fileOverview Generates trading signals based on technical indicators.
 * - generateTradingSignal - Analyzes a single symbol for bullish or bearish signals.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { calculateATR, calculateMACD, calculateSuperTrend, calculateRSI, calculateROC, calculateSAR, calculateChandelierExit, type OHLCV, calculateEMA, calculateTSI, calculateStochastic, calculateSSLChannel, calculateDMI, calculateAwesomeOscillator, calculateVWAP, calculateBXTrender, calculateVortex } from '@/lib/technical-analysis';
import { calculateSTC } from '@/lib/technical-analysis/stc';
import { 
    GenerateTradingSignalInputSchema,
    GenerateTradingSignalOutputSchema,
    type GenerateTradingSignalInput,
    type GenerateTradingSignalOutput,
} from '@/app/lib/schemas';


// --- Configuration ---
const MACD_FAST_PERIOD = 12;
const MACD_SLOW_PERIOD = 26;
const MACD_SIGNAL_PERIOD = 9;
const ATR_PERIOD = 14;
const SUPERTREND_PERIOD = 10;
const SUPERTREND_MULTIPLIER = 3.0;
const RSI_PERIOD = 14;
const ROC_PERIOD = 9;
const PSAR_START = 0.02;
const PSAR_INCREMENT = 0.02;
const PSAR_MAX = 0.2;
const CE_PERIOD = 22;
const CE_MULTIPLIER = 3.0;
const EMA_FAST_PERIOD = 50;
const EMA_SLOW_PERIOD = 200;
const TSI_LONG_PERIOD = 25;
const TSI_SHORT_PERIOD = 13;
const TSI_SIGNAL_PERIOD = 13;
const STOCH_PERIOD = 14;
const STOCH_SMOOTH_K = 3;
const STOCH_SMOOTH_D = 3;
const SSL_PERIOD = 10;
const DMI_LEN = 14;
const DMI_ADX_SMOOTHING = 14;
const AO_FAST_PERIOD = 5;
const AO_SLOW_PERIOD = 34;
const ICHIMOKU_TENKAN = 9;
const ICHIMOKU_KIJUN = 26;
const VORTEX_PERIOD = 14;
const STC_LENGTH = 10;
const STC_FAST_LENGTH = 23;
const STC_SLOW_LENGTH = 50;
const ALL_STRATEGIES = ["MACD", "SUPERTREND", "RSI", "ROC", "PSAR", "CHANDELIER_EXIT", "2_EMA_CROSS", "TSI", "Stochastic", "SSL Channel", "DMI (ADX)", "Awesome Oscillator", "VWAP", "Ichimoku", "B-Xtrender", "Vortex Indicator", "STC"] as const;


function getBaseUrl() {
    return 'https://fapi.binance.com';
}

async function fetchOHLCV(symbol: string, timeframe: string): Promise<OHLCV[] | null> {
    const fetch = (await import('node-fetch')).default;
    try {
        const apiSymbol = symbol.replace('.P', '');
        const baseUrl = getBaseUrl();
        const url = `${baseUrl}/fapi/v1/klines?symbol=${apiSymbol}&interval=${timeframe}&limit=500`;
        const response = await fetch(url);
        
        if (response.status === 404) {
            // console.warn(`Symbol not found on Binance: ${symbol}`);
            return null;
        }

        if (!response.ok) {
            // console.warn(`API Error for ${symbol}: ${response.status} ${response.statusText}`);
            return null;
        }

        try {
            const data = await response.json() as (string | number)[][];
            if (!Array.isArray(data)) {
                //  console.warn(`Unexpected data format for ${symbol}:`, data);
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
            //  console.warn(`Failed to parse JSON for ${symbol}:`, jsonError);
             return null;
        }

    } catch (e: any) {
        return null;
    }
}


export async function generateTradingSignal(input: GenerateTradingSignalInput): Promise<GenerateTradingSignalOutput> {
  return generateTradingSignalFlow(input);
}

const TIMEFRAME_HIERARCHY: GenerateTradingSignalInput['timeframe'][] = ['15m', '30m', '1h', '4h', '12h', '1d'];

const generateTradingSignalFlow = ai.defineFlow(
  {
    name: 'generateTradingSignalFlow',
    inputSchema: GenerateTradingSignalInputSchema,
    outputSchema: GenerateTradingSignalOutputSchema,
  },
  async ({ symbol, timeframe, strategy }) => {
    const ohlcv = await fetchOHLCV(symbol, timeframe);
    const timestamp = new Date().toISOString();

    if (!ohlcv || ohlcv.length < 2) {
        return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough historical data.", timestamp };
    }
    
    const latestIndex = ohlcv.length - 1;
    const latestCandle = ohlcv[latestIndex];
    const atrResults = calculateATR(ohlcv, ATR_PERIOD);
    const latestAtr = atrResults[latestIndex];

    switch (strategy) {
        case "MOON_LANDING": {
            if (!latestAtr) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate ATR for risk management.", timestamp };
            }

            const currentIndex = TIMEFRAME_HIERARCHY.indexOf(timeframe);
            if (currentIndex === -1) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Base timeframe not valid for Moon Landing strategy.", timestamp };
            }

            // 1. Check for crossover on the base timeframe
            const baseMacdResults = calculateMACD(ohlcv.map(c => c.close), MACD_FAST_PERIOD, MACD_SLOW_PERIOD, MACD_SIGNAL_PERIOD);
            if (!baseMacdResults || baseMacdResults.length <= latestIndex) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate MACD for base timeframe.", timestamp };
            }
            const latestBaseMacd = baseMacdResults[latestIndex];
            const prevBaseMacd = baseMacdResults[latestIndex - 1];

            if (!latestBaseMacd || !prevBaseMacd) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough MACD data for crossover check.", timestamp };
            }
            
            const isBullishCross = prevBaseMacd.macdLine <= prevBaseMacd.signalLine && latestBaseMacd.macdLine > latestBaseMacd.signalLine;
            const isBearishCross = prevBaseMacd.macdLine >= prevBaseMacd.signalLine && latestBaseMacd.macdLine < latestBaseMacd.signalLine;

            if (!isBullishCross && !isBearishCross) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "No MACD crossover on the base timeframe.", timestamp };
            }

            // 2. Check for resonance on higher timeframes
            const higherTimeframes = TIMEFRAME_HIERARCHY.slice(currentIndex + 1);
            if (higherTimeframes.length === 0) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "No higher timeframes to check for resonance.", timestamp };
            }
            
            const resonanceChecks = await Promise.all(higherTimeframes.map(async (htf) => {
                const htfOhlcv = await fetchOHLCV(symbol, htf);
                if (!htfOhlcv || htfOhlcv.length === 0) return null;
                const htfMacd = calculateMACD(htfOhlcv.map(c => c.close), MACD_FAST_PERIOD, MACD_SLOW_PERIOD, MACD_SIGNAL_PERIOD);
                if (!htfMacd || htfMacd.length === 0) return null;
                const latestHtfMacd = htfMacd[htfMacd.length - 1];
                return latestHtfMacd ? { isBullish: latestHtfMacd.macdLine > latestHtfMacd.signalLine, isBearish: latestHtfMacd.macdLine < latestHtfMacd.signalLine } : null;
            }));

            const validChecks = resonanceChecks.filter(c => c !== null);
            if (validChecks.length === 0) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not fetch data for resonance check.", timestamp };
            }

            if (isBullishCross) {
                const isBullishResonance = validChecks.every(c => c?.isBullish);
                if (isBullishResonance) {
                    const entry_price = latestCandle.close;
                    const sl = entry_price - (latestAtr * 2);
                    const risk = entry_price - sl;
                    if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                    return {
                        signalType: "LONG", asset: symbol, timeframe, entry: entry_price,
                        tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                        reason: `Moon Landing: Bullish MACD resonance on ${timeframe} and ${higherTimeframes.join(', ')}.`,
                        timestamp
                    };
                } else {
                    return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Bullish crossover without higher timeframe resonance.", timestamp };
                }
            }

            if (isBearishCross) {
                const isBearishResonance = validChecks.every(c => c?.isBearish);
                if (isBearishResonance) {
                    const entry_price = latestCandle.close;
                    const sl = entry_price + (latestAtr * 2);
                    const risk = sl - entry_price;
                    if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                    return {
                        signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                        tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                        reason: `Moon Landing: Bearish MACD resonance on ${timeframe} and ${higherTimeframes.join(', ')}.`,
                        timestamp
                    };
                } else {
                    return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Bearish crossover without higher timeframe resonance.", timestamp };
                }
            }

            break;
        }
        case "ULTRA_SIGNAL": {
            if (!latestAtr) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate ATR for Ultra Signal.", timestamp };
            }
            const analysisPromises = ALL_STRATEGIES.map(strat =>
                generateTradingSignalFlow({ symbol, timeframe, strategy: strat })
            );
            const results = await Promise.all(analysisPromises);
            
            const longSignals = results.filter(r => r.signalType === "LONG").length;
            const shortSignals = results.filter(r => r.signalType === "SHORT").length;
            const totalSignals = longSignals + shortSignals;
            
            const consensusThreshold = 0.7; // 70% consensus needed

            if (totalSignals > 0 && longSignals / totalSignals >= consensusThreshold) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Ultra Signal Consensus: ${longSignals}/${totalSignals} strategies indicate LONG.`,
                    timestamp
                };
            }
            
            if (totalSignals > 0 && shortSignals / totalSignals >= consensusThreshold) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Ultra Signal Consensus: ${shortSignals}/${totalSignals} strategies indicate SHORT.`,
                    timestamp
                };
            }
            
            return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: `No strong consensus found (${longSignals} LONG, ${shortSignals} SHORT).`, timestamp };
        }
        case "SUPER_SIGNAL": {
            if (ohlcv.length < EMA_SLOW_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for Super Signal.", timestamp };
            }

            const closePrices = ohlcv.map(d => d.close);
            
            // 1. Trend Confirmation (EMA Cross)
            const fastEma = calculateEMA(closePrices, EMA_FAST_PERIOD);
            const slowEma = calculateEMA(closePrices, EMA_SLOW_PERIOD);
            const latestFastEma = fastEma[latestIndex];
            const latestSlowEma = slowEma[latestIndex];
            if (!latestFastEma || !latestSlowEma) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate EMAs for trend.", timestamp };
            }
            const isUptrend = latestFastEma > latestSlowEma;
            const isDowntrend = latestFastEma < latestSlowEma;

            // 2. Momentum Confirmation (MACD)
            const macdResults = calculateMACD(closePrices, MACD_FAST_PERIOD, MACD_SLOW_PERIOD, MACD_SIGNAL_PERIOD);
            const latestMacd = macdResults[latestIndex];
            if (!latestMacd) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate MACD for momentum.", timestamp };
            }
            const isMacdBullish = latestMacd.macdLine > latestMacd.signalLine;
            const isMacdBearish = latestMacd.macdLine < latestMacd.signalLine;

            // 3. Volatility/Trend Confirmation (SuperTrend)
            const superTrendResults = calculateSuperTrend(ohlcv, SUPERTREND_PERIOD, SUPERTREND_MULTIPLIER);
            const latestSuperTrend = superTrendResults[latestIndex];
            if (!latestSuperTrend) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate SuperTrend for confirmation.", timestamp };
            }
            const isSuperTrendBullish = latestSuperTrend.direction === 1;
            const isSuperTrendBearish = latestSuperTrend.direction === -1;
            
            if (!latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate ATR for risk management.", timestamp };
            }

            // Check for LONG signal
            if (isUptrend && isMacdBullish && isSuperTrendBullish) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Super Signal: EMA(50)>EMA(200), MACD bullish, and SuperTrend is up.`,
                    timestamp
                };
            }

            // Check for SHORT signal
            if (isDowntrend && isMacdBearish && isSuperTrendBearish) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Super Signal: EMA(50)<EMA(200), MACD bearish, and SuperTrend is down.`,
                    timestamp
                };
            }
            break;
        }
        case "STC": {
            const stcResults = calculateSTC(ohlcv, STC_LENGTH, STC_FAST_LENGTH, STC_SLOW_LENGTH);
            const latestStc = stcResults[latestIndex];
            const prevStc = stcResults[latestIndex - 1];

            if (latestStc === null || prevStc === null || !latestAtr) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate STC.", timestamp };
            }

            const is_bullish_cross = prevStc <= 25 && latestStc > 25;
            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Schaff Trend Cycle (STC) crossed above 25.`,
                    timestamp
                };
            }

            const is_bearish_cross = prevStc >= 75 && latestStc < 75;
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Schaff Trend Cycle (STC) crossed below 75.`,
                    timestamp
                };
            }
            break;
        }
        case "Vortex Indicator": {
            if (ohlcv.length < VORTEX_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for Vortex Indicator.", timestamp };
            }
            const vortexResults = calculateVortex(ohlcv, VORTEX_PERIOD);
            const latestVortex = vortexResults[latestIndex];
            const prevVortex = vortexResults[latestIndex - 1];

            if (!latestVortex || !prevVortex || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate Vortex Indicator.", timestamp };
            }

            if (latestVortex.viPlus > latestVortex.viMinus && prevVortex.viPlus <= prevVortex.viMinus) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Vortex VI+ crossed above VI-.`,
                    timestamp
                };
            }
            if (latestVortex.viPlus < latestVortex.viMinus && prevVortex.viPlus >= prevVortex.viMinus) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Vortex VI+ crossed below VI-.`,
                    timestamp
                };
            }
            break;
        }
        case "B-Xtrender": {
            const bxResults = calculateBXTrender(ohlcv);
            const latestBx = bxResults[latestIndex];
            const prevBx = bxResults[latestIndex - 1];

            if (!latestBx || !prevBx || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate B-Xtrender.", timestamp };
            }

            const is_bullish_cross = latestBx.maShortTermXtrender > prevBx.maShortTermXtrender && latestBx.longTermXtrender > 0 && latestBx.longTermXtrender > prevBx.longTermXtrender && latestBx.shortTermXtrender > 0 && latestBx.shortTermXtrender > prevBx.shortTermXtrender;
            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "B-Xtrender bullish signal.",
                    timestamp
                };
            }

            const is_bearish_cross = latestBx.maShortTermXtrender < prevBx.maShortTermXtrender && latestBx.longTermXtrender < 0 && latestBx.longTermXtrender < prevBx.longTermXtrender && latestBx.shortTermXtrender < 0 && latestBx.shortTermXtrender < prevBx.shortTermXtrender;
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "B-Xtrender bearish signal.",
                    timestamp
                };
            }
            break;
        }
        case "Ichimoku": {
            const closePrices = ohlcv.map(d => d.close);
            if (closePrices.length < ICHIMOKU_KIJUN) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for Ichimoku.", timestamp };
            }
            const tenkan = calculateEMA(closePrices, ICHIMOKU_TENKAN);
            const kijun = calculateEMA(closePrices, ICHIMOKU_KIJUN);

            const latestTenkan = tenkan[latestIndex];
            const prevTenkan = tenkan[latestIndex - 1];
            const latestKijun = kijun[latestIndex];
            const prevKijun = kijun[latestIndex - 1];

            if (!latestTenkan || !prevTenkan || !latestKijun || !prevKijun || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate Ichimoku lines.", timestamp };
            }
            
            const is_bullish_cross = prevTenkan <= prevKijun && latestTenkan > latestKijun;
            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Bullish Ichimoku (Tenkan/Kijun) crossover.",
                    timestamp
                };
            }

            const is_bearish_cross = prevTenkan >= prevKijun && latestTenkan < latestKijun;
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Bearish Ichimoku (Tenkan/Kijun) crossover.",
                    timestamp
                };
            }
            break;
        }
        case "VWAP": {
            const vwapResults = calculateVWAP(ohlcv);
            const latestVwap = vwapResults[latestIndex];
            const prevVwap = vwapResults[latestIndex - 1];

            if (!latestVwap || !prevVwap || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate VWAP.", timestamp };
            }

            if (latestCandle.close > latestVwap.vwap && ohlcv[latestIndex - 1].close <= prevVwap.vwap) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Price crossed above VWAP.`,
                    timestamp
                };
            }
            if (latestCandle.close < latestVwap.vwap && ohlcv[latestIndex - 1].close >= prevVwap.vwap) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Price crossed below VWAP.`,
                    timestamp
                };
            }
            break;
        }
        case "Awesome Oscillator": {
            if (ohlcv.length < AO_SLOW_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for Awesome Oscillator.", timestamp };
            }
            const aoResults = calculateAwesomeOscillator(ohlcv, AO_FAST_PERIOD, AO_SLOW_PERIOD);
            const latestAo = aoResults[latestIndex];
            const prevAo = aoResults[latestIndex - 1];

            if (latestAo === null || prevAo === null || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate Awesome Oscillator.", timestamp };
            }

            if (latestAo > 0 && prevAo <= 0) { // Bullish zero-line crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Awesome Oscillator crossed above zero.`,
                    timestamp
                };
            }
            if (latestAo < 0 && prevAo >= 0) { // Bearish zero-line crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Awesome Oscillator crossed below zero.`,
                    timestamp
                };
            }
            break;
        }
        case "DMI (ADX)": {
            if (ohlcv.length < DMI_LEN + DMI_ADX_SMOOTHING) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for DMI (ADX).", timestamp };
            }
            const dmiResults = calculateDMI(ohlcv, DMI_LEN, DMI_ADX_SMOOTHING);
            const latestDmi = dmiResults[latestIndex];
            const prevDmi = dmiResults[latestIndex - 1];

            if (!latestDmi || !prevDmi || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate DMI/ADX.", timestamp };
            }
            
            const adxThreshold = 20;
            if (latestDmi.adx > adxThreshold && latestDmi.pdi > latestDmi.ndi && prevDmi.pdi <= prevDmi.ndi) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `DMI+ crossed above DMI- with ADX > ${adxThreshold}.`,
                    timestamp
                };
            }
            if (latestDmi.adx > adxThreshold && latestDmi.pdi < latestDmi.ndi && prevDmi.pdi >= prevDmi.ndi) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `DMI+ crossed below DMI- with ADX > ${adxThreshold}.`,
                    timestamp
                };
            }
            break;
        }
        case "SSL Channel": {
            if (ohlcv.length < SSL_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for SSL Channel.", timestamp };
            }
            const sslResults = calculateSSLChannel(ohlcv, SSL_PERIOD);
            const latestSsl = sslResults[latestIndex];
            const prevSsl = sslResults[latestIndex - 1];

            if (!latestSsl || !prevSsl || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate SSL Channel.", timestamp };
            }

            if (latestSsl.sslUp > latestSsl.sslDown && prevSsl.sslUp <= prevSsl.sslDown) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `SSL Channel bullish crossover.`,
                    timestamp
                };
            }
            if (latestSsl.sslUp < latestSsl.sslDown && prevSsl.sslUp >= prevSsl.sslDown) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `SSL Channel bearish crossover.`,
                    timestamp
                };
            }
            break;
        }
        case "Stochastic": {
            if (ohlcv.length < STOCH_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for Stochastic.", timestamp };
            }
            const stochResults = calculateStochastic(ohlcv, STOCH_PERIOD, STOCH_SMOOTH_K, STOCH_SMOOTH_D);
            const latestStoch = stochResults[latestIndex];
            const prevStoch = stochResults[latestIndex - 1];

            if (!latestStoch || !prevStoch || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate Stochastic.", timestamp };
            }
            
            if (latestStoch.k > latestStoch.d && prevStoch.k <= prevStoch.d) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Stochastic %K crossed above %D.`,
                    timestamp
                };
            }
            if (latestStoch.k < latestStoch.d && prevStoch.k >= prevStoch.d) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Stochastic %K crossed below %D.`,
                    timestamp
                };
            }
            break;
        }
        case "TSI": {
            const closePrices = ohlcv.map(d => d.close);
            if (closePrices.length < TSI_LONG_PERIOD) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for TSI.", timestamp };
            }
            const tsiResults = calculateTSI(closePrices, TSI_LONG_PERIOD, TSI_SHORT_PERIOD, TSI_SIGNAL_PERIOD);
            const latestTsi = tsiResults[latestIndex];
            const prevTsi = tsiResults[latestIndex - 1];

            if (!latestTsi || !prevTsi || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate TSI.", timestamp };
            }

            if (latestTsi.tsi > latestTsi.signal && prevTsi.tsi <= prevTsi.signal) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `TSI crossed above signal line.`,
                    timestamp
                };
            }
            if (latestTsi.tsi < latestTsi.signal && prevTsi.tsi >= prevTsi.signal) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `TSI crossed below signal line.`,
                    timestamp
                };
            }
            break;
        }
        
        case "2_EMA_CROSS": {
            const closePrices = ohlcv.map(d => d.close);
            if (closePrices.length < EMA_SLOW_PERIOD) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for EMA Cross.", timestamp };
            }
            const fastEma = calculateEMA(closePrices, EMA_FAST_PERIOD);
            const slowEma = calculateEMA(closePrices, EMA_SLOW_PERIOD);

            const latestFast = fastEma[latestIndex];
            const prevFast = fastEma[latestIndex - 1];
            const latestSlow = slowEma[latestIndex];
            const prevSlow = slowEma[latestIndex - 1];

            if (!latestFast || !prevFast || !latestSlow || !prevSlow || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate EMAs.", timestamp };
            }
            
            const is_bullish_cross = prevFast <= prevSlow && latestFast > latestSlow;
            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Bullish ${EMA_FAST_PERIOD}/${EMA_SLOW_PERIOD} EMA crossover.`,
                    timestamp
                };
            }

            const is_bearish_cross = prevFast >= prevSlow && latestFast < latestSlow;
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Bearish ${EMA_FAST_PERIOD}/${EMA_SLOW_PERIOD} EMA crossover.`,
                    timestamp
                };
            }
            break;
        }

        case "CHANDELIER_EXIT": {
            const chandelierResults = calculateChandelierExit(ohlcv, CE_PERIOD, CE_MULTIPLIER);
            const latestChandelier = chandelierResults[latestIndex];
            const prevChandelier = chandelierResults[latestIndex-1];

            if (!latestChandelier || !prevChandelier || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate Chandelier Exit.", timestamp };
            }

            if (latestChandelier.direction === 1 && prevChandelier.direction === -1) { // Bullish trend start
                const entry_price = latestCandle.close;
                const sl = latestChandelier.longStop;
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Price crossed above Chandelier Exit Short Stop.",
                    timestamp
                };
            }
            if (latestChandelier.direction === -1 && prevChandelier.direction === 1) { // Bearish trend start
                const entry_price = latestCandle.close;
                const sl = latestChandelier.shortStop;
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Price crossed below Chandelier Exit Long Stop.",
                    timestamp
                };
            }
            break;
        }
        case "PSAR": {
             if (ohlcv.length < 2) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for PSAR.", timestamp };
            }
            const sarResults = calculateSAR(ohlcv, PSAR_START, PSAR_INCREMENT, PSAR_MAX);
            const latestSar = sarResults[latestIndex];
            const prevSar = sarResults[latestIndex-1];

            if (!latestSar || !prevSar || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate PSAR.", timestamp };
            }

            if (latestSar > latestCandle.close && prevSar <= ohlcv[latestIndex - 1].close) { // Bearish reversal
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Parabolic SAR flipped above price.",
                    timestamp
                };
            }
            if (latestSar < latestCandle.close && prevSar >= ohlcv[latestIndex - 1].close) { // Bullish reversal
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Parabolic SAR flipped below price.",
                    timestamp
                };
            }
            break;
        }

        case "ROC": {
            if (ohlcv.length < ROC_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for ROC.", timestamp };
            }
            const closePrices = ohlcv.map(d => d.close);
            const rocResults = calculateROC(closePrices, ROC_PERIOD);
            const latestRoc = rocResults[latestIndex];
            const prevRoc = rocResults[latestIndex-1];

            if (latestRoc === null || prevRoc === null || latestAtr === null) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate ROC.", timestamp };
            }

            if (latestRoc > 0 && prevRoc <= 0) { // Bullish crossover zero line
                 const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Rate of Change (ROC) crossed above zero.",
                    timestamp
                };
            }
             if (latestRoc < 0 && prevRoc >= 0) { // Bearish crossover zero line
                 const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Rate of Change (ROC) crossed below zero.",
                    timestamp
                };
            }
            break;
        }

        case "RSI": {
            const rsiLevel = 50;
            if (ohlcv.length < RSI_PERIOD + 1) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for RSI.", timestamp };
            }
            const closePrices = ohlcv.map(d => d.close);
            const rsiResults = calculateRSI(closePrices, RSI_PERIOD);
            const latestRsi = rsiResults[latestIndex];
            const prevRsi = rsiResults[latestIndex-1];

            if (latestRsi === null || prevRsi === null || latestAtr === null) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate RSI.", timestamp };
            }

            if (latestRsi > rsiLevel && prevRsi <= rsiLevel) { // Bullish crossover midline
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `RSI crossed above ${rsiLevel}.`,
                    timestamp
                };
            }
            if (latestRsi < rsiLevel && prevRsi >= rsiLevel) { // Bearish crossover midline
                 const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `RSI crossed below ${rsiLevel}.`,
                    timestamp
                };
            }
            break;
        }

        case "SUPERTREND": {
            if (ohlcv.length < SUPERTREND_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for SuperTrend.", timestamp };
            }
            const superTrendResults = calculateSuperTrend(ohlcv, SUPERTREND_PERIOD, SUPERTREND_MULTIPLIER);
            const latestSuperTrend = superTrendResults[latestIndex];
            const prevSuperTrend = superTrendResults[latestIndex - 1];

            if (!latestSuperTrend || !prevSuperTrend) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate SuperTrend.", timestamp };
            }
            
            const is_bullish_cross = latestSuperTrend.direction === 1 && prevSuperTrend.direction === -1;
            const is_bearish_cross = latestSuperTrend.direction === -1 && prevSuperTrend.direction === 1;

            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = latestSuperTrend.superTrend;
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Price crossed above SuperTrend.",
                    timestamp
                };
            }
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = latestSuperTrend.superTrend;
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Price crossed below SuperTrend.",
                    timestamp
                };
            }
            break;
        }

        case "MACD":
        default: {
            if (ohlcv.length < MACD_SLOW_PERIOD + MACD_SIGNAL_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for MACD.", timestamp };
            }
            const closePrices = ohlcv.map(d => d.close);
            const macdResults = calculateMACD(closePrices, MACD_FAST_PERIOD, MACD_SLOW_PERIOD, MACD_SIGNAL_PERIOD);

            if (latestIndex < 1 || macdResults.length <= latestIndex || atrResults.length <= latestIndex || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data points.", timestamp };
            }
            
            const latest = macdResults[latestIndex];
            const previous = macdResults[latestIndex - 1];

            if (!latest || !previous) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate indicators.", timestamp };
            }

            const is_bullish_cross = previous.macdLine <= previous.signalLine && latest.macdLine > latest.signalLine;
            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG.", timestamp };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Bullish MACD crossover.",
                    timestamp
                };
            }

            const is_bearish_cross = previous.macdLine >= previous.signalLine && latest.macdLine < latest.signalLine;
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT.", timestamp };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Bearish MACD crossover.",
                    timestamp
                };
            }
            break;
        }
    }

    return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Trading conditions were not met.", timestamp };
  }
);

    
