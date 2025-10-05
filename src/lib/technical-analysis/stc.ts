
import type { OHLCV } from '@/lib/technical-analysis';
import { calculateEMA } from '@/lib/technical-analysis';

/**
 * Calculates the Stochastic Oscillator values (%K).
 * This is a helper for the Schaff Trend Cycle.
 */
function calculateStochasticPercentK(data: OHLCV[], period: number): (number | null)[] {
    if (data.length < period) return Array(data.length).fill(null);

    const percentK: (number | null)[] = [];
    for (let i = 0; i < data.length; i++) {
        if (i < period - 1) {
            percentK.push(null);
            continue;
        }
        const slice = data.slice(i - period + 1, i + 1);
        const lowestLow = Math.min(...slice.map(d => d.low));
        const highestHigh = Math.max(...slice.map(d => d.high));
        const currentClose = data[i].close;

        if (highestHigh === lowestLow) {
            percentK.push(i > 0 && percentK[i - 1] !== null ? percentK[i - 1] : 50);
        } else {
            percentK.push(100 * ((currentClose - lowestLow) / (highestHigh - lowestLow)));
        }
    }
    return percentK;
}

/**
 * Calculates the Schaff Trend Cycle (STC).
 * @param data - Array of OHLCV data.
 * @param stcLength - The primary length for the STC calculation (e.g., 10).
 * @param fastLength - The fast EMA length for the internal MACD (e.g., 23).
 * @param slowLength - The slow EMA length for the internal MACD (e.g., 50).
 * @returns An array of STC values or null.
 */
export function calculateSTC(data: OHLCV[], stcLength: number, fastLength: number, slowLength: number): (number | null)[] {
    if (data.length < slowLength + stcLength) {
        return Array(data.length).fill(null);
    }

    // 1. Stochastic %K
    const percentK = calculateStochasticPercentK(data, stcLength);

    // 2. Smoothed %K (v1)
    const validPercentK = percentK.filter(v => v !== null) as number[];
    const v1 = calculateEMA(validPercentK, fastLength);

    // 3. Smoothed v1 (v2)
    const validV1 = v1.filter(v => v !== null) as number[];
    const v2 = calculateEMA(validV1, slowLength);
    
    // 4. MACD Line (m)
    const m: (number | null)[] = [];
    let v1Index = 0;
    let v2Index = 0;
    for (let i = 0; i < percentK.length; i++) {
        if (percentK[i] !== null) {
            const v1Value = v1[v1Index];
            if (v1Value !== null) {
                const v2Value = v2[v2Index];
                if (v2Value !== null) {
                    m.push(v1Value - v2Value);
                    v2Index++;
                } else {
                    m.push(null);
                }
                v1Index++;
            } else {
                m.push(null);
            }
        } else {
            m.push(null);
        }
    }

    // 5. Stochastic of MACD Line (pf)
    const validM = m.filter(v => v !== null) as number[];
    const pf: (number | null)[] = [];
    for (let i = 0; i < validM.length; i++) {
        if (i < stcLength - 1) {
            pf.push(null);
            continue;
        }
        const slice = validM.slice(i - stcLength + 1, i + 1);
        const lowestM = Math.min(...slice);
        const highestM = Math.max(...slice);
        const currentM = validM[i];
        
        if (highestM === lowestM) {
            pf.push(i > 0 && pf[i-1] !== null ? pf[i-1] : 50);
        } else {
            pf.push(100 * ((currentM - lowestM) / (highestM - lowestM)));
        }
    }
    
    // 6. Smoothed pf (v3) -> STC
    const validPf = pf.filter(v => v !== null) as number[];
    const v3 = calculateEMA(validPf, fastLength);

    // 7. Smoothed v3 (v4) -> Final STC
    const validV3 = v3.filter(v => v !== null) as number[];
    const v4 = calculateEMA(validV3, slowLength);


    // Align final results with original data length
    const finalResults: (number | null)[] = Array(data.length).fill(null);
    const validResults = v4.filter(r => r !== null) as number[];
    const offset = data.length - validResults.length;
    for (let i = 0; i < validResults.length; i++) {
        if (offset + i < data.length) {
            finalResults[offset + i] = validResults[i];
        }
    }

    return finalResults;
}
