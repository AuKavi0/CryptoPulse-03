

export type OHLCV = {
    timestamp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
};

export function calculateEMA(data: number[], period: number): (number | null)[] {
    if (data.length < period) return Array(data.length).fill(null);

    const k = 2 / (period + 1);
    const emaArray: (number | null)[] = Array(data.length).fill(null);
    
    // Find the first valid data point to start the calculation
    const firstValidIndex = data.findIndex(d => d !== null);
    if (firstValidIndex === -1 || data.length < firstValidIndex + period) {
        return emaArray;
    }

    let sum = 0;
    for (let i = firstValidIndex; i < firstValidIndex + period; i++) {
        sum += data[i];
    }
    emaArray[firstValidIndex + period - 1] = sum / period;

    for (let i = firstValidIndex + period; i < data.length; i++) {
        const prevEma = emaArray[i - 1];
        if (prevEma !== null) {
            emaArray[i] = (data[i] * k) + (prevEma * (1 - k));
        } else {
             // If we hit another null/gap, we might need to reset or handle it.
             // For now, we just propagate null. A more robust solution might re-initialize the SMA.
            emaArray[i] = null;
        }
    }
    return emaArray;
}

export type MACDResult = {
    macdLine: number;
    signalLine: number;
    histogram: number;
};

export function calculateMACD(data: number[], fastPeriod: number, slowPeriod: number, signalPeriod: number): (MACDResult | null)[] {
    const fastEma = calculateEMA(data, fastPeriod);
    const slowEma = calculateEMA(data, slowPeriod);

    const macdLine: (number | null)[] = [];
    for (let i = 0; i < data.length; i++) {
        if (fastEma[i] !== null && slowEma[i] !== null) {
            macdLine.push(fastEma[i]! - slowEma[i]!);
        } else {
            macdLine.push(null);
        }
    }
    
    const validMacdLines = macdLine.filter(v => v !== null) as number[];
    if (validMacdLines.length === 0) {
        return Array(data.length).fill(null);
    }
    const signalEma = calculateEMA(validMacdLines, signalPeriod);
    
    const results: (MACDResult | null)[] = Array(data.length).fill(null);

    // Align signal line back to the original macdLine array
    const alignedSignalLine: (number | null)[] = Array(macdLine.length).fill(null);
    let validIndex = 0;
    for (let i = 0; i < macdLine.length; i++) {
        if (macdLine[i] !== null) {
            if (validIndex < signalEma.length) {
                alignedSignalLine[i] = signalEma[validIndex];
            }
            validIndex++;
        }
    }
    
    for (let i = 0; i < data.length; i++) {
        const ml = macdLine[i];
        const sl = alignedSignalLine[i];
        if (ml !== null && sl !== null) {
            results[i] = {
                macdLine: ml,
                signalLine: sl,
                histogram: ml - sl,
            };
        }
    }
    return results;
}


export function calculateRSI(data: number[], period: number): (number | null)[] {
    if (data.length < period + 1) return Array(data.length).fill(null);

    const rsiArray: (number | null)[] = Array(data.length).fill(null);
    let avgGain = 0;
    let avgLoss = 0;

    // Calculate initial average gain and loss
    let initialChanges = 0;
    for (let i = 1; i <= period; i++) {
        const change = data[i] - data[i-1];
        if (isNaN(change)) continue; // Skip if data is invalid
        initialChanges++;
        if (change > 0) {
            avgGain += change;
        } else {
            avgLoss -= change;
        }
    }
    if (initialChanges === 0) return rsiArray;

    avgGain /= initialChanges;
    avgLoss /= initialChanges;
    
    // Calculate first RSI
    if (avgLoss === 0) {
        rsiArray[period] = 100;
    } else {
        const rs = avgGain / avgLoss;
        rsiArray[period] = 100 - (100 / (1 + rs));
    }


    // Calculate subsequent RSIs
    for (let i = period + 1; i < data.length; i++) {
        const change = data[i] - data[i-1];
        if (isNaN(change)) {
             rsiArray[i] = rsiArray[i-1]; // carry forward on bad data
             continue;
        };
        let gain = 0;
        let loss = 0;
        
        if (change > 0) {
            gain = change;
        } else {
            loss = -change;
        }

        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;
        
        if (avgLoss === 0) {
            rsiArray[i] = 100;
        } else {
            const rs = avgGain / avgLoss;
            rsiArray[i] = 100 - (100 / (1 + rs));
        }
    }

    return rsiArray;
}

export function calculateROC(data: number[], period: number): (number | null)[] {
    if (data.length < period) {
        return Array(data.length).fill(null);
    }
    const rocArray: (number | null)[] = Array(data.length).fill(null);
    for (let i = period; i < data.length; i++) {
        const prevPrice = data[i - period];
        if (prevPrice !== 0 && prevPrice !== null && data[i] !== null) {
            rocArray[i] = ((data[i] - prevPrice) / prevPrice) * 100;
        } else {
            rocArray[i] = 0;
        }
    }
    return rocArray;
}


export function calculateATR(data: OHLCV[], period: number): (number | null)[] {
    if (data.length < period) return Array(data.length).fill(null);
    
    const atrArray: (number | null)[] = Array(data.length).fill(null);
    const trArray: number[] = [];

    // First TR
    trArray.push(data[0].high - data[0].low);
    
    // Subsequent TRs
    for (let i = 1; i < data.length; i++) {
        const highLow = data[i].high - data[i].low;
        const highPrevClose = Math.abs(data[i].high - data[i - 1].close);
        const lowPrevClose = Math.abs(data[i].low - data[i - 1].close);
        trArray.push(Math.max(highLow, highPrevClose, lowPrevClose));
    }

    // First ATR is the average of the first 'period' TRs
    let sum = 0;
    for (let i = 0; i < period; i++) {
        sum += trArray[i];
    }
    atrArray[period - 1] = sum / period;

    // Subsequent ATRs
    for (let i = period; i < data.length; i++) {
        const prevAtr = atrArray[i-1];
        if (prevAtr !== null) {
            atrArray[i] = (prevAtr * (period - 1) + trArray[i]) / period;
        }
    }
    
    return atrArray;
}

export function calculateAverageVolume(data: number[], period: number): (number | null)[] {
    if (data.length < period) return Array(data.length).fill(null);
    
    const avgVolumeArray: (number | null)[] = Array(data.length).fill(null);
    
    for (let i = period - 1; i < data.length; i++) {
        let sum = 0;
        for (let j = 0; j < period; j++) {
            sum += data[i - j];
        }
        avgVolumeArray[i] = sum / period;
    }
    
    return avgVolumeArray;
}


export type SuperTrendResult = {
    superTrend: number;
    direction: number; // 1 for uptrend, -1 for downtrend
};

export function calculateSuperTrend(data: OHLCV[], atrPeriod: number, multiplier: number): (SuperTrendResult | null)[] {
    const atrResults = calculateATR(data, atrPeriod);
    const results: (SuperTrendResult | null)[] = Array(data.length).fill(null);

    if (data.length < atrPeriod) return results;

    let finalUpperBand = 0;
    let finalLowerBand = 0;
    let direction = 1;

    for (let i = atrPeriod; i < data.length; i++) {
        const high = data[i].high;
        const low = data[i].low;
        const close = data[i].close;
        const prevClose = data[i - 1].close;
        const currentAtr = atrResults[i];
        const prevResult = results[i - 1];

        if (currentAtr === null) {
            results[i] = prevResult; // Carry forward if ATR is null
            continue;
        }

        let basicUpperBand = (high + low) / 2 + multiplier * currentAtr;
        let basicLowerBand = (high + low) / 2 - multiplier * currentAtr;
        
        if (i === atrPeriod) {
             finalUpperBand = basicUpperBand;
             finalLowerBand = basicLowerBand;
        } else if (prevResult) {
            finalUpperBand = (basicUpperBand < prevResult.superTrend || prevClose > prevResult.superTrend) ? basicUpperBand : finalUpperBand;
            finalLowerBand = (basicLowerBand > prevResult.superTrend || prevClose < prevResult.superTrend) ? basicLowerBand : finalLowerBand;
        }

        const prevDirection = prevResult ? prevResult.direction : direction;

        if (close > finalUpperBand) {
            direction = 1;
        } else if (close < finalLowerBand) {
            direction = -1;
        } else {
            direction = prevDirection;
        }
        
        const superTrend = direction === 1 ? finalLowerBand : finalUpperBand;
        
        results[i] = { superTrend, direction };
    }
    return results;
}

export function calculateSAR(data: OHLCV[], start: number, increment: number, max: number): (number|null)[] {
    const result: (number|null)[] = new Array(data.length).fill(null);
    if (data.length < 2) return result;

    let isUptrend = data[1].close > data[0].close;
    let af = start;
    let ep = isUptrend ? data[0].high : data[0].low;
    let sar = isUptrend ? data[0].low : data[0].high;
    
    result[1] = sar;

    for (let i = 2; i < data.length; i++) {
        const prevSar = sar;
        const prevEp = ep;
        const prevIsUptrend = isUptrend;

        if (isUptrend) {
            sar = prevSar + af * (prevEp - prevSar);
        } else { // Downtrend
            sar = prevSar - af * (prevSar - prevEp);
        }

        // Reversal
        if ((isUptrend && data[i].low < sar) || (!isUptrend && data[i].high > sar)) {
            isUptrend = !isUptrend;
            sar = prevEp;
            af = start;
            ep = isUptrend ? data[i].high : data[i].low;
        } else {
            // Update Extreme Point and Acceleration Factor
            if ((isUptrend && data[i].high > prevEp) || (!isUptrend && data[i].low < prevEp)) {
                ep = isUptrend ? data[i].high : data[i].low;
                af = Math.min(max, af + increment);
            }
        }
        
        // Ensure SAR doesn't go through the previous two periods' prices
        if (isUptrend) {
            sar = Math.min(sar, data[i - 1].low, data[i - 2].low);
        } else {
            sar = Math.max(sar, data[i - 1].high, data[i - 2].high);
        }

        result[i] = sar;
    }
    return result;
}


export type ChandelierExitResult = {
    longStop: number;
    shortStop: number;
    direction: number; // 1 for long, -1 for short
};

export function calculateChandelierExit(data: OHLCV[], period: number, multiplier: number): (ChandelierExitResult|null)[] {
    const atr = calculateATR(data, period);
    const results: (ChandelierExitResult|null)[] = Array(data.length).fill(null);

    let longStop = 0;
    let shortStop = 0;
    let direction = 1;

    for (let i = 0; i < data.length; i++) {
        if (i < period - 1 || atr[i] === null) {
            results.push(null);
            continue;
        }

        const highestHigh = Math.max(...data.slice(Math.max(0, i - period + 1), i + 1).map(d => d.high));
        const lowestLow = Math.min(...data.slice(Math.max(0, i - period + 1), i + 1).map(d => d.low));

        const currentLongStop = highestHigh - atr[i]! * multiplier;
        const currentShortStop = lowestLow + atr[i]! * multiplier;
        const prevResult = results[i-1];

        if (prevResult) {
            longStop = data[i].close > prevResult.longStop ? Math.max(currentLongStop, prevResult.longStop) : currentLongStop;
            shortStop = data[i].close < prevResult.shortStop ? Math.min(currentShortStop, prevResult.shortStop) : currentShortStop;
        } else {
            longStop = currentLongStop;
            shortStop = currentShortStop;
        }
        
        const prevDirection = prevResult ? prevResult.direction : 1;
        
        if (data[i].close > (prevResult ? prevResult.shortStop : shortStop)) {
            direction = 1;
        } else if (data[i].close < (prevResult ? prevResult.longStop : longStop)) {
            direction = -1;
        } else {
            direction = prevDirection;
        }

        results[i] = { longStop, shortStop, direction };
    }

    return results;
}

export type TSIResult = {
    tsi: number;
    signal: number;
};

export function calculateTSI(data: number[], long: number, short: number, signal: number): (TSIResult | null)[] {
    if (data.length < long) return Array(data.length).fill(null);

    const pc = data.map((d, i) => i > 0 ? d - data[i-1] : 0);
    const absPc = pc.map(p => Math.abs(p));

    const doubleSmooth = (src: (number|null)[], l: number, s: number) => {
        const firstEma = calculateEMA(src.map(v=> v ?? 0), l);
        const secondEma = calculateEMA(firstEma.map(v => v ?? 0), s);
        return secondEma;
    }
    
    const doubleSmoothedPc = doubleSmooth(pc, long, short);
    const doubleSmoothedAbsPc = doubleSmooth(absPc, long, short);
    
    const tsiLine: (number | null)[] = [];
    for(let i = 0; i < data.length; i++) {
        const pcVal = doubleSmoothedPc[i];
        const absPcVal = doubleSmoothedAbsPc[i];
        if (pcVal !== null && absPcVal !== null && absPcVal !== 0) {
            tsiLine.push(100 * (pcVal / absPcVal));
        } else {
            tsiLine.push(null);
        }
    }

    const validTsiValues = tsiLine.filter(v => v !== null) as number[];
    if (validTsiValues.length === 0) {
        return Array(data.length).fill(null);
    }
    const signalEma = calculateEMA(validTsiValues, signal);

    const results: (TSIResult | null)[] = Array(data.length).fill(null);
    let validIndex = 0;
    for (let i = 0; i < data.length; i++) {
        if (tsiLine[i] !== null) {
             const currentSignal = signalEma[validIndex];
             if (currentSignal !== null && currentSignal !== undefined) {
                results[i] = { tsi: tsiLine[i]!, signal: currentSignal };
             }
             validIndex++;
        }
    }
    return results;
}

export type StochasticResult = {
    k: number;
    d: number;
};

export function calculateStochastic(data: OHLCV[], period: number, smoothK: number, smoothD: number): (StochasticResult | null)[] {
    if (data.length < period) return Array(data.length).fill(null);
    
    const stochK: (number | null)[] = [];
    for(let i=0; i<data.length; i++) {
        if (i < period -1) {
            stochK.push(null);
            continue;
        }
        const slice = data.slice(i - period + 1, i + 1);
        const highestHigh = Math.max(...slice.map(d => d.high));
        const lowestLow = Math.min(...slice.map(d => d.low));
        const currentClose = data[i].close;
        if (highestHigh === lowestLow) {
            stochK.push(i > 0 && stochK[i-1] !== null ? stochK[i-1] : 50);
        } else {
            stochK.push(100 * ((currentClose - lowestLow) / (highestHigh - lowestLow)));
        }
    }

    const validStochK = stochK.filter(v => v !== null) as number[];
    if (validStochK.length === 0) return Array(data.length).fill(null);

    const kLineEma = calculateEMA(validStochK, smoothK);
    const dLineEma = calculateEMA(kLineEma.filter(v => v !== null) as number[], smoothD);

    // Align kLine
    const alignedKLine: (number|null)[] = Array(data.length).fill(null);
    let kValidIndex = 0;
    for(let i = 0; i < stochK.length; i++) {
        if (stochK[i] !== null) {
            alignedKLine[i] = kLineEma[kValidIndex];
            kValidIndex++;
        }
    }

    // Align dLine
    const alignedDLine: (number|null)[] = Array(data.length).fill(null);
    let dValidIndex = 0;
    for(let i=0; i < alignedKLine.length; i++) {
        if (alignedKLine[i] !== null) {
            alignedDLine[i] = dLineEma[dValidIndex];
            dValidIndex++;
        }
    }

    const results: (StochasticResult | null)[] = [];
    for(let i = 0; i < data.length; i++) {
        if (alignedKLine[i] !== null && alignedDLine[i] !== null) {
            results.push({ k: alignedKLine[i]!, d: alignedDLine[i]! });
        } else {
            results.push(null);
        }
    }
    
    return results;
}

export type SSLChannelResult = {
    sslUp: number;
    sslDown: number;
};

export function calculateSSLChannel(data: OHLCV[], period: number): (SSLChannelResult | null)[] {
    const smaHigh = calculateEMA(data.map(d => d.high), period);
    const smaLow = calculateEMA(data.map(d => d.low), period);
    
    let hlv = 0;
    const results: (SSLChannelResult | null)[] = [];

    for (let i = 0; i < data.length; i++) {
        if (smaHigh[i] === null || smaLow[i] === null) {
            results.push(null);
            continue;
        }

        if (data[i].close > smaHigh[i]!) {
            hlv = 1;
        } else if (data[i].close < smaLow[i]!) {
            hlv = -1;
        }

        const sslDown = hlv < 0 ? smaHigh[i]! : smaLow[i]!;
        const sslUp = hlv < 0 ? smaLow[i]! : smaHigh[i]!;
        results.push({ sslUp, sslDown });
    }
    return results;
}

export type DMIResult = {
    pdi: number;
    ndi: number;
    adx: number;
};

export function calculateDMI(data: OHLCV[], period: number, adxSmoothing: number): (DMIResult | null)[] {
    if (data.length < period) return Array(data.length).fill(null);

    const results: (DMIResult | null)[] = Array(data.length).fill(null);
    const trA = Array(data.length).fill(0);
    const pdmA = Array(data.length).fill(0);
    const ndmA = Array(data.length).fill(0);
    const pdiA = Array(data.length).fill(0);
    const ndiA = Array(data.length).fill(0);
    const dxA = Array(data.length).fill(0);

    for (let i = 1; i < data.length; i++) {
        const tr = Math.max(data[i].high - data[i].low, Math.abs(data[i].high - data[i - 1].close), Math.abs(data[i].low - data[i - 1].close));
        const pdm = data[i].high - data[i - 1].high > data[i - 1].low - data[i].low ? Math.max(data[i].high - data[i - 1].high, 0) : 0;
        const ndm = data[i - 1].low - data[i].low > data[i].high - data[i - 1].high ? Math.max(data[i - 1].low - data[i].low, 0) : 0;
        
        trA[i] = tr;
        pdmA[i] = pdm;
        ndmA[i] = ndm;
    }

    const sm = (arr: number[], len: number) => {
        const s = Array(arr.length).fill(null);
        let sum = 0;
        for(let i=0; i<len; i++) sum += arr[i];
        s[len-1] = sum;

        for (let i = len; i < arr.length; i++) {
            if (s[i-1] !== null) {
                s[i] = s[i-1] - (s[i-1]/len) + arr[i];
            }
        }
        return s;
    }
    
    const trS = sm(trA, period);
    const pdmS = sm(pdmA, period);
    const ndmS = sm(ndmA, period);

    for (let i = period - 1; i < data.length; i++) {
        if(trS[i] !== 0 && trS[i] !== null){
            pdiA[i] = 100 * (pdmS[i] / trS[i]);
            ndiA[i] = 100 * (ndmS[i] / trS[i]);
        }
        if(pdiA[i] + ndiA[i] !== 0) {
             dxA[i] = 100 * (Math.abs(pdiA[i] - ndiA[i]) / (pdiA[i] + ndiA[i]));
        }
    }
    
    const adxS = sm(dxA, adxSmoothing);

    for (let i = period + adxSmoothing - 2; i < data.length; i++) {
        if (pdiA[i] !== null && ndiA[i] !== null && adxS[i] !== null) {
             results[i] = { pdi: pdiA[i], ndi: ndiA[i], adx: adxS[i] };
        }
    }
    
    return results;
}

export function calculateAwesomeOscillator(data: OHLCV[], fastPeriod: number, slowPeriod: number): (number | null)[] {
    const hlc2 = data.map(d => (d.high + d.low) / 2);
    const fastSma = calculateEMA(hlc2, fastPeriod);
    const slowSma = calculateEMA(hlc2, slowPeriod);

    const results: (number | null)[] = [];
    for(let i = 0; i < data.length; i++){
        if(fastSma[i] !== null && slowSma[i] !== null){
            results.push(fastSma[i]! - slowSma[i]!);
        } else {
            results.push(null);
        }
    }
    return results;
}

export type VWAPResult = {
    vwap: number;
    source: number;
};
export function calculateVWAP(data: OHLCV[]): (VWAPResult | null)[] {
    const results: (VWAPResult | null)[] = [];
    let cumulativeTypicalPriceVolume = 0;
    let cumulativeVolume = 0;

    for (let i = 0; i < data.length; i++) {
        const typicalPrice = (data[i].high + data[i].low + data[i].close) / 3;
        const volume = data[i].volume;
        
        cumulativeTypicalPriceVolume += typicalPrice * volume;
        cumulativeVolume += volume;
        
        if (cumulativeVolume !== 0) {
            results.push({ vwap: cumulativeTypicalPriceVolume / cumulativeVolume, source: typicalPrice });
        } else {
            results.push(null);
        }
    }
    return results;
}

function calculateT3(data: number[], period: number, b: number = 0.7): (number | null)[] {
    if (data.length < period) return Array(data.length).fill(null);

    const e1 = calculateEMA(data, period);
    const e2 = calculateEMA(e1.map(v => v ?? 0), period);
    const e3 = calculateEMA(e2.map(v => v ?? 0), period);
    const e4 = calculateEMA(e3.map(v => v ?? 0), period);
    const e5 = calculateEMA(e4.map(v => v ?? 0), period);
    const e6 = calculateEMA(e5.map(v => v ?? 0), period);

    const c1 = -b * b * b;
    const c2 = 3 * b * b + 3 * b * b * b;
    const c3 = -6 * b * b - 3 * b - 3 * b * b * b;
    const c4 = 1 + 3 * b + b * b * b + 3 * b * b;

    const results: (number | null)[] = [];
    for (let i = 0; i < data.length; i++) {
        if (e6[i] !== null && e5[i] !== null && e4[i] !== null && e3[i] !== null) {
            results.push(c1 * e6[i]! + c2 * e5[i]! + c3 * e4[i]! + c4 * e3[i]!);
        } else {
            results.push(null);
        }
    }
    return results;
}

export type BXTrenderResult = {
    shortTermXtrender: number;
    longTermXtrender: number;
    maShortTermXtrender: number;
};

export function calculateBXTrender(data: OHLCV[]): (BXTrenderResult | null)[] {
    const short_l1 = 5;
    const short_l2 = 20;
    const short_l3 = 15;
    const long_l1 = 5;
    const long_l2 = 10;
    const t3_period = 5;

    const closePrices = data.map(d => d.close);
    const ema_short1 = calculateEMA(closePrices, short_l1);
    const ema_short2 = calculateEMA(closePrices, short_l2);
    const ema_long1 = calculateEMA(closePrices, long_l1);
    const ema_long2 = calculateEMA(closePrices, long_l2);

    const diff_short = ema_short1.map((v, i) => (v !== null && ema_short2[i] !== null) ? v - ema_short2[i]! : null);
    const diff_long = ema_long1.map((v, i) => (v !== null && ema_long2[i] !== null) ? v - ema_long2[i]! : null);

    const rsi_short = calculateRSI(diff_short.map(v=>v??0), short_l3);
    const rsi_long = calculateRSI(diff_long.map(v=>v??0), long_l2);

    const shortTermXtrender = rsi_short.map(v => v !== null ? v - 50 : null);
    const longTermXtrender = rsi_long.map(v => v !== null ? v - 50 : null);

    const maShortTermXtrender = calculateT3(shortTermXtrender.filter(v => v !== null) as number[], t3_period);

    const results: (BXTrenderResult | null)[] = Array(data.length).fill(null);

    // This alignment is tricky. We'll approximate by padding with nulls at the start.
    const align = (source: (number|null)[], targetLength: number) => {
        const aligned = Array(targetLength).fill(null);
        const offset = targetLength - source.length;
        for(let i=0; i<source.length; i++){
            if(offset + i >= 0) {
                aligned[offset + i] = source[i];
            }
        }
        return aligned;
    }

    const alignedSTX = align(shortTermXtrender, data.length);
    const alignedLTX = align(longTermXtrender, data.length);
    const alignedMASTX = align(maShortTermXtrender, data.length);


    for (let i = 0; i < data.length; i++) {
        const stx = alignedSTX[i];
        const ltx = alignedLTX[i];
        const ma_stx = alignedMASTX[i];

        if (stx !== null && ltx !== null && ma_stx !== null) {
            results[i] = {
                shortTermXtrender: stx,
                longTermXtrender: ltx,
                maShortTermXtrender: ma_stx
            };
        }
    }
    
    return results;
}

export type VortexResult = {
    viPlus: number;
    viMinus: number;
};

export function calculateVortex(data: OHLCV[], period: number): (VortexResult | null)[] {
    if (data.length < period) return Array(data.length).fill(null);

    const results: (VortexResult | null)[] = Array(data.length).fill(null);
    const trueRange: number[] = [0];
    const vortexMovementPlus: number[] = [0];
    const vortexMovementMinus: number[] = [0];

    for (let i = 1; i < data.length; i++) {
        const high = data[i].high;
        const low = data[i].low;
        const prevHigh = data[i-1].high;
        const prevLow = data[i-1].low;
        const prevClose = data[i-1].close;
        
        const tr = Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
        trueRange.push(tr);
        
        vortexMovementPlus.push(Math.abs(high - prevLow));
        vortexMovementMinus.push(Math.abs(low - prevHigh));
    }
    
    for (let i = period -1; i < data.length; i++) {
        let sumTR = 0;
        let sumVMPlus = 0;
        let sumVMMinus = 0;
        
        for (let j = 0; j < period; j++) {
            sumTR += trueRange[i - j];
            sumVMPlus += vortexMovementPlus[i - j];
            sumVMMinus += vortexMovementMinus[i - j];
        }

        if (sumTR === 0) {
            results[i] = { viPlus: 0, viMinus: 0 };
        } else {
            results[i] = {
                viPlus: sumVMPlus / sumTR,
                viMinus: sumVMMinus / sumTR
            };
        }
    }

    return results;
}

    
