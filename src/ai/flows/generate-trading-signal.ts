
'use server';

/**
 * @fileOverview Generates trading signals based on technical indicators.
 * - generateTradingSignal - Analyzes a single symbol for bullish or bearish signals.
 * - generateAllTradingSignals - Analyzes all watched symbols and returns active signals.
 */

import { ai } from '@/ai/genkit';
import { z } from 'zod';
import { calculateATR, calculateMACD, calculateSuperTrend, calculateRSI, calculateROC, calculateSAR, calculateChandelierExit, type OHLCV, calculateEMA, calculateTSI, calculateStochastic, calculateSSLChannel, calculateDMI, calculateAwesomeOscillator, calculateVWAP, calculateBXTrender, calculateVortex } from '@/lib/technical-analysis';
import { calculateSTC } from '@/lib/technical-analysis/stc';
import { SYMBOLS_TO_WATCH } from '@/lib/constants';
import { 
    GenerateTradingSignalInputSchema,
    GenerateTradingSignalOutputSchema,
    AllSignalsInputSchema,
    AllSignalsOutputSchema,
    type GenerateTradingSignalInput,
    type GenerateTradingSignalOutput,
    type AllSignalsInput,
    type AllSignalsOutput,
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


const generateTradingSignalFlow = ai.defineFlow(
  {
    name: 'generateTradingSignalFlow',
    inputSchema: GenerateTradingSignalInputSchema,
    outputSchema: GenerateTradingSignalOutputSchema,
  },
  async ({ symbol, timeframe, strategy }) => {
    const ohlcv = await fetchOHLCV(symbol, timeframe);

    if (!ohlcv || ohlcv.length < 2) {
        return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough historical data." };
    }
    
    const latestIndex = ohlcv.length - 1;
    const latestCandle = ohlcv[latestIndex];
    const atrResults = calculateATR(ohlcv, ATR_PERIOD);
    const latestAtr = atrResults[latestIndex];

    switch (strategy) {
        case "ULTRA_SIGNAL": {
            if (!latestAtr) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate ATR for risk management." };
            }
            const strategies: GenerateTradingSignalInput['strategy'][] = ["MACD", "SUPERTREND", "RSI", "ROC", "PSAR", "CHANDELIER_EXIT", "2_EMA_CROSS", "TSI", "Stochastic", "SSL Channel", "DMI (ADX)", "Awesome Oscillator", "VWAP", "Ichimoku", "B-Xtrender", "Vortex Indicator", "STC"];
            const signals = await Promise.all(
                strategies.map(s => generateTradingSignalFlow({ symbol, timeframe, strategy: s }))
            );

            const longSignals = signals.filter(s => s.signalType === 'LONG').length;
            const shortSignals = signals.filter(s => s.signalType === 'SHORT').length;
            const totalSignals = strategies.length;

            const consensusThreshold = 0.7; // 70%

            if (longSignals / totalSignals >= consensusThreshold) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Ultra Signal: Bullish consensus with ${longSignals}/${totalSignals} indicators.`
                };
            }

            if (shortSignals / totalSignals >= consensusThreshold) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Ultra Signal: Bearish consensus with ${shortSignals}/${totalSignals} indicators.`
                };
            }

            return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: `No strong consensus found (Long: ${longSignals}, Short: ${shortSignals}).` };
        }
        case "SUPER_SIGNAL": {
            if (ohlcv.length < EMA_SLOW_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for Super Signal." };
            }

            const closePrices = ohlcv.map(d => d.close);
            
            // 1. Trend Confirmation (EMA Cross)
            const fastEma = calculateEMA(closePrices, EMA_FAST_PERIOD);
            const slowEma = calculateEMA(closePrices, EMA_SLOW_PERIOD);
            const latestFastEma = fastEma[latestIndex];
            const latestSlowEma = slowEma[latestIndex];
            if (!latestFastEma || !latestSlowEma) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate EMAs for trend." };
            }
            const isUptrend = latestFastEma > latestSlowEma;
            const isDowntrend = latestFastEma < latestSlowEma;

            // 2. Momentum Confirmation (MACD)
            const macdResults = calculateMACD(closePrices, MACD_FAST_PERIOD, MACD_SLOW_PERIOD, MACD_SIGNAL_PERIOD);
            const latestMacd = macdResults[latestIndex];
            if (!latestMacd) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate MACD for momentum." };
            }
            const isMacdBullish = latestMacd.macdLine > latestMacd.signalLine;
            const isMacdBearish = latestMacd.macdLine < latestMacd.signalLine;

            // 3. Volatility/Trend Confirmation (SuperTrend)
            const superTrendResults = calculateSuperTrend(ohlcv, SUPERTREND_PERIOD, SUPERTREND_MULTIPLIER);
            const latestSuperTrend = superTrendResults[latestIndex];
            if (!latestSuperTrend) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate SuperTrend for confirmation." };
            }
            const isSuperTrendBullish = latestSuperTrend.direction === 1;
            const isSuperTrendBearish = latestSuperTrend.direction === -1;
            
            if (!latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate ATR for risk management." };
            }

            // Check for LONG signal
            if (isUptrend && isMacdBullish && isSuperTrendBullish) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Super Signal: EMA(50)>EMA(200), MACD bullish, and SuperTrend is up.`
                };
            }

            // Check for SHORT signal
            if (isDowntrend && isMacdBearish && isSuperTrendBearish) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Super Signal: EMA(50)<EMA(200), MACD bearish, and SuperTrend is down.`
                };
            }
            break;
        }
        case "STC": {
            const stcResults = calculateSTC(ohlcv, STC_LENGTH, STC_FAST_LENGTH, STC_SLOW_LENGTH);
            const latestStc = stcResults[latestIndex];
            const prevStc = stcResults[latestIndex - 1];

            if (latestStc === null || prevStc === null || !latestAtr) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate STC." };
            }

            const is_bullish_cross = prevStc <= 25 && latestStc > 25;
            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Schaff Trend Cycle (STC) crossed above 25.`
                };
            }

            const is_bearish_cross = prevStc >= 75 && latestStc < 75;
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Schaff Trend Cycle (STC) crossed below 75.`
                };
            }
            break;
        }
        case "Vortex Indicator": {
            if (ohlcv.length < VORTEX_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for Vortex Indicator." };
            }
            const vortexResults = calculateVortex(ohlcv, VORTEX_PERIOD);
            const latestVortex = vortexResults[latestIndex];
            const prevVortex = vortexResults[latestIndex - 1];

            if (!latestVortex || !prevVortex || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate Vortex Indicator." };
            }

            if (latestVortex.viPlus > latestVortex.viMinus && prevVortex.viPlus <= prevVortex.viMinus) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Vortex VI+ crossed above VI-.`
                };
            }
            if (latestVortex.viPlus < latestVortex.viMinus && prevVortex.viPlus >= prevVortex.viMinus) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Vortex VI+ crossed below VI-.`
                };
            }
            break;
        }
        case "B-Xtrender": {
            const bxResults = calculateBXTrender(ohlcv);
            const latestBx = bxResults[latestIndex];
            const prevBx = bxResults[latestIndex - 1];

            if (!latestBx || !prevBx || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate B-Xtrender." };
            }

            const is_bullish_cross = latestBx.maShortTermXtrender > prevBx.maShortTermXtrender && latestBx.longTermXtrender > 0 && latestBx.longTermXtrender > prevBx.longTermXtrender && latestBx.shortTermXtrender > 0 && latestBx.shortTermXtrender > prevBx.shortTermXtrender;
            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "B-Xtrender bullish signal."
                };
            }

            const is_bearish_cross = latestBx.maShortTermXtrender < prevBx.maShortTermXtrender && latestBx.longTermXtrender < 0 && latestBx.longTermXtrender < prevBx.longTermXtrender && latestBx.shortTermXtrender < 0 && latestBx.shortTermXtrender < prevBx.shortTermXtrender;
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "B-Xtrender bearish signal."
                };
            }
            break;
        }
        case "Ichimoku": {
            const closePrices = ohlcv.map(d => d.close);
            if (closePrices.length < ICHIMOKU_KIJUN) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for Ichimoku." };
            }
            const tenkan = calculateEMA(closePrices, ICHIMOKU_TENKAN);
            const kijun = calculateEMA(closePrices, ICHIMOKU_KIJUN);

            const latestTenkan = tenkan[latestIndex];
            const prevTenkan = tenkan[latestIndex - 1];
            const latestKijun = kijun[latestIndex];
            const prevKijun = kijun[latestIndex - 1];

            if (!latestTenkan || !prevTenkan || !latestKijun || !prevKijun || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate Ichimoku lines." };
            }
            
            const is_bullish_cross = prevTenkan <= prevKijun && latestTenkan > latestKijun;
            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Bullish Ichimoku (Tenkan/Kijun) crossover."
                };
            }

            const is_bearish_cross = prevTenkan >= prevKijun && latestTenkan < latestKijun;
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Bearish Ichimoku (Tenkan/Kijun) crossover."
                };
            }
            break;
        }
        case "VWAP": {
            const vwapResults = calculateVWAP(ohlcv);
            const latestVwap = vwapResults[latestIndex];
            const prevVwap = vwapResults[latestIndex - 1];

            if (!latestVwap || !prevVwap || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate VWAP." };
            }

            if (latestCandle.close > latestVwap.vwap && ohlcv[latestIndex - 1].close <= prevVwap.vwap) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Price crossed above VWAP.`
                };
            }
            if (latestCandle.close < latestVwap.vwap && ohlcv[latestIndex - 1].close >= prevVwap.vwap) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Price crossed below VWAP.`
                };
            }
            break;
        }
        case "Awesome Oscillator": {
            if (ohlcv.length < AO_SLOW_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for Awesome Oscillator." };
            }
            const aoResults = calculateAwesomeOscillator(ohlcv, AO_FAST_PERIOD, AO_SLOW_PERIOD);
            const latestAo = aoResults[latestIndex];
            const prevAo = aoResults[latestIndex - 1];

            if (latestAo === null || prevAo === null || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate Awesome Oscillator." };
            }

            if (latestAo > 0 && prevAo <= 0) { // Bullish zero-line crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Awesome Oscillator crossed above zero.`
                };
            }
            if (latestAo < 0 && prevAo >= 0) { // Bearish zero-line crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Awesome Oscillator crossed below zero.`
                };
            }
            break;
        }
        case "DMI (ADX)": {
            if (ohlcv.length < DMI_LEN + DMI_ADX_SMOOTHING) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for DMI (ADX)." };
            }
            const dmiResults = calculateDMI(ohlcv, DMI_LEN, DMI_ADX_SMOOTHING);
            const latestDmi = dmiResults[latestIndex];
            const prevDmi = dmiResults[latestIndex - 1];

            if (!latestDmi || !prevDmi || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate DMI/ADX." };
            }
            
            const adxThreshold = 20;
            if (latestDmi.adx > adxThreshold && latestDmi.pdi > latestDmi.ndi && prevDmi.pdi <= prevDmi.ndi) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `DMI+ crossed above DMI- with ADX > ${adxThreshold}.`
                };
            }
            if (latestDmi.adx > adxThreshold && latestDmi.pdi < latestDmi.ndi && prevDmi.pdi >= prevDmi.ndi) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `DMI+ crossed below DMI- with ADX > ${adxThreshold}.`
                };
            }
            break;
        }
        case "SSL Channel": {
            if (ohlcv.length < SSL_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for SSL Channel." };
            }
            const sslResults = calculateSSLChannel(ohlcv, SSL_PERIOD);
            const latestSsl = sslResults[latestIndex];
            const prevSsl = sslResults[latestIndex - 1];

            if (!latestSsl || !prevSsl || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate SSL Channel." };
            }

            if (latestSsl.sslUp > latestSsl.sslDown && prevSsl.sslUp <= prevSsl.sslDown) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `SSL Channel bullish crossover.`
                };
            }
            if (latestSsl.sslUp < latestSsl.sslDown && prevSsl.sslUp >= prevSsl.sslDown) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `SSL Channel bearish crossover.`
                };
            }
            break;
        }
        case "Stochastic": {
            if (ohlcv.length < STOCH_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for Stochastic." };
            }
            const stochResults = calculateStochastic(ohlcv, STOCH_PERIOD, STOCH_SMOOTH_K, STOCH_SMOOTH_D);
            const latestStoch = stochResults[latestIndex];
            const prevStoch = stochResults[latestIndex - 1];

            if (!latestStoch || !prevStoch || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate Stochastic." };
            }
            
            if (latestStoch.k > latestStoch.d && prevStoch.k <= prevStoch.d) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Stochastic %K crossed above %D.`
                };
            }
            if (latestStoch.k < latestStoch.d && prevStoch.k >= prevStoch.d) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Stochastic %K crossed below %D.`
                };
            }
            break;
        }
        case "TSI": {
            const closePrices = ohlcv.map(d => d.close);
            if (closePrices.length < TSI_LONG_PERIOD) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for TSI." };
            }
            const tsiResults = calculateTSI(closePrices, TSI_LONG_PERIOD, TSI_SHORT_PERIOD, TSI_SIGNAL_PERIOD);
            const latestTsi = tsiResults[latestIndex];
            const prevTsi = tsiResults[latestIndex - 1];

            if (!latestTsi || !prevTsi || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate TSI." };
            }

            if (latestTsi.tsi > latestTsi.signal && prevTsi.tsi <= prevTsi.signal) { // Bullish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `TSI crossed above signal line.`
                };
            }
            if (latestTsi.tsi < latestTsi.signal && prevTsi.tsi >= prevTsi.signal) { // Bearish crossover
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `TSI crossed below signal line.`
                };
            }
            break;
        }
        
        case "2_EMA_CROSS": {
            const closePrices = ohlcv.map(d => d.close);
            if (closePrices.length < EMA_SLOW_PERIOD) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for EMA Cross." };
            }
            const fastEma = calculateEMA(closePrices, EMA_FAST_PERIOD);
            const slowEma = calculateEMA(closePrices, EMA_SLOW_PERIOD);

            const latestFast = fastEma[latestIndex];
            const prevFast = fastEma[latestIndex - 1];
            const latestSlow = slowEma[latestIndex];
            const prevSlow = slowEma[latestIndex - 1];

            if (!latestFast || !prevFast || !latestSlow || !prevSlow || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate EMAs." };
            }
            
            const is_bullish_cross = prevFast <= prevSlow && latestFast > latestSlow;
            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `Bullish ${EMA_FAST_PERIOD}/${EMA_SLOW_PERIOD} EMA crossover.`
                };
            }

            const is_bearish_cross = prevFast >= prevSlow && latestFast < latestSlow;
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `Bearish ${EMA_FAST_PERIOD}/${EMA_SLOW_PERIOD} EMA crossover.`
                };
            }
            break;
        }

        case "CHANDELIER_EXIT": {
            const chandelierResults = calculateChandelierExit(ohlcv, CE_PERIOD, CE_MULTIPLIER);
            const latestChandelier = chandelierResults[latestIndex];
            const prevChandelier = chandelierResults[latestIndex-1];

            if (!latestChandelier || !prevChandelier || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate Chandelier Exit." };
            }

            if (latestChandelier.direction === 1 && prevChandelier.direction === -1) { // Bullish trend start
                const entry_price = latestCandle.close;
                const sl = latestChandelier.longStop;
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Price crossed above Chandelier Exit Short Stop."
                };
            }
            if (latestChandelier.direction === -1 && prevChandelier.direction === 1) { // Bearish trend start
                const entry_price = latestCandle.close;
                const sl = latestChandelier.shortStop;
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Price crossed below Chandelier Exit Long Stop."
                };
            }
            break;
        }
        case "PSAR": {
             if (ohlcv.length < 2) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for PSAR." };
            }
            const sarResults = calculateSAR(ohlcv, PSAR_START, PSAR_INCREMENT, PSAR_MAX);
            const latestSar = sarResults[latestIndex];
            const prevSar = sarResults[latestIndex-1];

            if (!latestSar || !prevSar || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate PSAR." };
            }

            if (latestSar > latestCandle.close && prevSar <= ohlcv[latestIndex - 1].close) { // Bearish reversal
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Parabolic SAR flipped above price."
                };
            }
            if (latestSar < latestCandle.close && prevSar >= ohlcv[latestIndex - 1].close) { // Bullish reversal
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Parabolic SAR flipped below price."
                };
            }
            break;
        }

        case "ROC": {
            if (ohlcv.length < ROC_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for ROC." };
            }
            const closePrices = ohlcv.map(d => d.close);
            const rocResults = calculateROC(closePrices, ROC_PERIOD);
            const latestRoc = rocResults[latestIndex];
            const prevRoc = rocResults[latestIndex-1];

            if (latestRoc === null || prevRoc === null || latestAtr === null) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate ROC." };
            }

            if (latestRoc > 0 && prevRoc <= 0) { // Bullish crossover zero line
                 const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Rate of Change (ROC) crossed above zero."
                };
            }
             if (latestRoc < 0 && prevRoc >= 0) { // Bearish crossover zero line
                 const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Rate of Change (ROC) crossed below zero."
                };
            }
            break;
        }

        case "RSI": {
            const rsiLevel = 50;
            if (ohlcv.length < RSI_PERIOD + 1) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for RSI." };
            }
            const closePrices = ohlcv.map(d => d.close);
            const rsiResults = calculateRSI(closePrices, RSI_PERIOD);
            const latestRsi = rsiResults[latestIndex];
            const prevRsi = rsiResults[latestIndex-1];

            if (latestRsi === null || prevRsi === null || latestAtr === null) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate RSI." };
            }

            if (latestRsi > rsiLevel && prevRsi <= rsiLevel) { // Bullish crossover midline
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: `RSI crossed above ${rsiLevel}.`
                };
            }
            if (latestRsi < rsiLevel && prevRsi >= rsiLevel) { // Bearish crossover midline
                 const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: `RSI crossed below ${rsiLevel}.`
                };
            }
            break;
        }

        case "SUPERTREND": {
            if (ohlcv.length < SUPERTREND_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for SuperTrend." };
            }
            const superTrendResults = calculateSuperTrend(ohlcv, SUPERTREND_PERIOD, SUPERTREND_MULTIPLIER);
            const latestSuperTrend = superTrendResults[latestIndex];
            const prevSuperTrend = superTrendResults[latestIndex - 1];

            if (!latestSuperTrend || !prevSuperTrend) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate SuperTrend." };
            }
            
            const is_bullish_cross = latestSuperTrend.direction === 1 && prevSuperTrend.direction === -1;
            const is_bearish_cross = latestSuperTrend.direction === -1 && prevSuperTrend.direction === 1;

            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = latestSuperTrend.superTrend;
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Price crossed above SuperTrend."
                };
            }
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = latestSuperTrend.superTrend;
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Price crossed below SuperTrend."
                };
            }
            break;
        }

        case "MACD":
        default: {
            if (ohlcv.length < MACD_SLOW_PERIOD + MACD_SIGNAL_PERIOD) {
                return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data for MACD." };
            }
            const closePrices = ohlcv.map(d => d.close);
            const macdResults = calculateMACD(closePrices, MACD_FAST_PERIOD, MACD_SLOW_PERIOD, MACD_SIGNAL_PERIOD);

            if (latestIndex < 1 || macdResults.length <= latestIndex || atrResults.length <= latestIndex || !latestAtr) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Not enough data points." };
            }
            
            const latest = macdResults[latestIndex];
            const previous = macdResults[latestIndex - 1];

            if (!latest || !previous) {
                 return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Could not calculate indicators." };
            }

            const is_bullish_cross = previous.macdLine <= previous.signalLine && latest.macdLine > latest.signalLine;
            if (is_bullish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price - (latestAtr * 2);
                const risk = entry_price - sl;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for LONG." };
                return {
                    signalType: "LONG", asset: symbol, timeframe, entry: entry_price, 
                    tp1: entry_price + risk * 1.5, tp2: entry_price + risk * 3.0, sl,
                    reason: "Bullish MACD crossover."
                };
            }

            const is_bearish_cross = previous.macdLine >= previous.signalLine && latest.macdLine < latest.signalLine;
            if (is_bearish_cross) {
                const entry_price = latestCandle.close;
                const sl = entry_price + (latestAtr * 2);
                const risk = sl - entry_price;
                if (risk <= 0) return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Invalid risk for SHORT." };
                return {
                    signalType: "SHORT", asset: symbol, timeframe, entry: entry_price,
                    tp1: entry_price - risk * 1.5, tp2: entry_price - risk * 3.0, sl,
                    reason: "Bearish MACD crossover."
                };
            }
            break;
        }
    }

    return { signalType: "NO_SIGNAL", asset: symbol, timeframe, entry: null, tp1: null, tp2: null, sl: null, reason: "Trading conditions were not met." };
  }
);


// --- Flow to scan all symbols ---

export async function generateAllTradingSignals(input: AllSignalsInput): Promise<AllSignalsOutput> {
  return generateAllTradingSignalsFlow(input);
}

const generateAllTradingSignalsFlow = ai.defineFlow(
  {
    name: 'generateAllTradingSignalsFlow',
    inputSchema: AllSignalsInputSchema,
    outputSchema: AllSignalsOutputSchema,
  },
  async ({ strategy, timeframe }) => {
    console.log(`Starting scan of ${SYMBOLS_TO_WATCH.length} symbols using ${strategy} strategy on ${timeframe} timeframe.`);
    
    const analysisPromises = SYMBOLS_TO_WATCH.map(symbol => 
      generateTradingSignalFlow({ symbol, timeframe: timeframe || '1h', strategy: strategy || 'MACD' })
    );

    const results = await Promise.all(analysisPromises);

    const activeSignals = results.filter(result => result.signalType !== 'NO_SIGNAL');
    
    console.log(`Scan complete. Found ${activeSignals.length} active signals.`);
    
    return {
      signals: activeSignals,
    };
  }
);
