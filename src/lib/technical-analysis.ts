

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
    
    let sum = 0;
    for (let i = 0; i < period; i++) {
        sum += data[i];
    }
    emaArray[period - 1] = sum / period;

    for (let i = period; i < data.length; i++) {
        const prevEma = emaArray[i - 1];
        if (prevEma !== null) {
            emaArray[i] = (data[i] * k) + (prevEma * (1 - k));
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
    const signalEma = calculateEMA(validMacdLines, signalPeriod);
    
    const results: (MACDResult | null)[] = Array(data.length).fill(null);
    let signalIndex = 0;
    for (let i = 0; i < data.length; i++) {
        if (macdLine[i] !== null && i >= (slowPeriod-1)) {
             const signal = signalEma[signalIndex];
             if (signal !== null && signal !== undefined) {
                results[i] = {
                    macdLine: macdLine[i]!,
                    signalLine: signal,
                    histogram: macdLine[i]! - signal,
                };
             }
             signalIndex++;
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
    for (let i = 1; i <= period; i++) {
        const change = data[i] - data[i-1];
        if (change > 0) {
            avgGain += change;
        } else {
            avgLoss -= change;
        }
    }
    avgGain /= period;
    avgLoss /= period;
    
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
        if (prevPrice !== 0) {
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
    let superTrend = 0;
    let direction = 1;

    for (let i = atrPeriod; i < data.length; i++) {
        const high = data[i].high;
        const low = data[i].low;
        const close = data[i].close;
        const prevClose = data[i - 1].close;
        const currentAtr = atrResults[i];

        if (currentAtr === null) {
            continue;
        }

        const basicUpperBand = (high + low) / 2 + multiplier * currentAtr;
        const basicLowerBand = (high + low) / 2 - multiplier * currentAtr;
        
        if (i === atrPeriod) {
             finalUpperBand = basicUpperBand;
             finalLowerBand = basicLowerBand;
        } else {
            const prevFinalUpperBand = results[i-1]?.direction === -1 ? results[i-1]?.superTrend : finalUpperBand;
            const prevFinalLowerBand = results[i-1]?.direction === 1 ? results[i-1]?.superTrend : finalLowerBand;
            finalUpperBand = (basicUpperBand < prevFinalUpperBand || prevClose > prevFinalUpperBand) ? basicUpperBand : prevFinalUpperBand;
            finalLowerBand = (basicLowerBand > prevFinalLowerBand || prevClose < prevFinalLowerBand) ? basicLowerBand : prevFinalLowerBand;
        }

        const prevSuperTrend = superTrend;
        
        if (prevSuperTrend === finalUpperBand) {
            direction = close > finalUpperBand ? 1 : -1;
        } else {
             direction = close < finalLowerBand ? -1 : 1;
        }
        
        superTrend = direction === 1 ? finalLowerBand : finalUpperBand;
        
        results[i] = { superTrend, direction };
    }
    return results;
}

export function calculateSAR(data: OHLCV[], start: number, increment: number, max: number): number[] {
    const result: number[] = new Array(data.length).fill(0);
    if (data.length === 0) return result;

    let isUptrend = true;
    let accelerationFactor = start;
    let extremePoint = data[0].high;
    let sar = data[0].low;

    result[0] = sar;

    for (let i = 1; i < data.length; i++) {
        const prevSar = sar;
        const prevExtremePoint = extremePoint;
        const prevIsUptrend = isUptrend;

        if (isUptrend) {
            sar = prevSar + accelerationFactor * (prevExtremePoint - prevSar);
            if (data[i].low < sar) {
                isUptrend = false;
                sar = prevExtremePoint;
                extremePoint = data[i].low;
                accelerationFactor = start;
            } else {
                if (data[i].high > prevExtremePoint) {
                    extremePoint = data[i].high;
                    accelerationFactor = Math.min(max, accelerationFactor + increment);
                }
                sar = Math.min(sar, data[i-1].low, i > 1 ? data[i-2].low : data[i-1].low);
            }
        } else { // Downtrend
            sar = prevSar - accelerationFactor * (prevSar - prevExtremePoint);
             if (data[i].high > sar) {
                isUptrend = true;
                sar = prevExtremePoint;
                extremePoint = data[i].high;
                accelerationFactor = start;
            } else {
                if (data[i].low < prevExtremePoint) {
                    extremePoint = data[i].low;
                    accelerationFactor = Math.min(max, accelerationFactor + increment);
                }
                sar = Math.max(sar, data[i-1].high, i > 1 ? data[i-2].high : data[i-1].high);
            }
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

export function calculateChandelierExit(data: OHLCV[], period: number, multiplier: number): ChandelierExitResult[] {
    const atr = calculateATR(data, period);
    const results: ChandelierExitResult[] = [];

    let longStop = 0;
    let shortStop = 0;
    let direction = 1;

    for (let i = 0; i < data.length; i++) {
        if (atr[i] === null) {
            results.push({ longStop: 0, shortStop: 0, direction: 1 });
            continue;
        }

        const highestHigh = Math.max(...data.slice(Math.max(0, i - period + 1), i + 1).map(d => d.high));
        const lowestLow = Math.min(...data.slice(Math.max(0, i - period + 1), i + 1).map(d => d.low));

        const currentLongStop = highestHigh - atr[i]! * multiplier;
        const currentShortStop = lowestLow + atr[i]! * multiplier;

        if (i > 0) {
            longStop = data[i].close > results[i-1].longStop ? Math.max(currentLongStop, results[i-1].longStop) : currentLongStop;
            shortStop = data[i].close < results[i-1].shortStop ? Math.min(currentShortStop, results[i-1].shortStop) : currentShortStop;
        } else {
            longStop = currentLongStop;
            shortStop = currentShortStop;
        }
        
        const prevDirection = i > 0 ? results[i-1].direction : 1;
        
        if (data[i].close > (i > 0 ? results[i-1].shortStop : shortStop)) {
            direction = 1;
        } else if (data[i].close < (i > 0 ? results[i-1].longStop : longStop)) {
            direction = -1;
        } else {
            direction = prevDirection;
        }

        results.push({ longStop, shortStop, direction });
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

    const doubleSmooth = (src: number[], l: number, s: number) => {
        const firstEma = calculateEMA(src, l);
        // Ensure the array passed to the second EMA is of type number[]
        const secondEmaInput = firstEma.map(v => v === null ? 0 : v); 
        return calculateEMA(secondEmaInput, s);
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
    const signalEma = calculateEMA(validTsiValues, signal);
    
    const results: (TSIResult | null)[] = Array(data.length).fill(null);
    let signalIndex = 0;
    for (let i = 0; i < data.length; i++) {
        if (tsiLine[i] !== null) {
            const currentSignal = signalEma[signalIndex];
            if (currentSignal !== null && currentSignal !== undefined) {
                 results[i] = { tsi: tsiLine[i]!, signal: currentSignal };
            }
            signalIndex++;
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
    const kLineEma = calculateEMA(validStochK, smoothK);
    const dLineEma = calculateEMA(kLineEma.filter(v => v !== null) as number[], smoothD);

    const results: (StochasticResult | null)[] = Array(data.length).fill(null);
    let kIndex = 0;
    let dIndex = 0;
    for(let i = 0; i < data.length; i++) {
        if (stochK[i] !== null) {
            const k = kLineEma[kIndex];
            if (k !== null) {
                 const d = dLineEma[dIndex];
                 if(d !== null && d !== undefined) {
                    results[i] = {k, d};
                    dIndex++;
                 }
            }
            kIndex++;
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
        const s = Array(arr.length).fill(0);
        s[len - 1] = arr.slice(0, len).reduce((a, b) => a + b, 0);
        for (let i = len; i < arr.length; i++) {
            s[i] = s[i-1] - s[i-1]/len + arr[i];
        }
        return s;
    }
    
    const trS = sm(trA, period);
    const pdmS = sm(pdmA, period);
    const ndmS = sm(ndmA, period);

    for (let i = period - 1; i < data.length; i++) {
        if(trS[i] !== 0){
            pdiA[i] = 100 * (pdmS[i] / trS[i]);
            ndiA[i] = 100 * (ndmS[i] / trS[i]);
        }
        if(pdiA[i] + ndiA[i] !== 0) {
             dxA[i] = 100 * (Math.abs(pdiA[i] - ndiA[i]) / (pdiA[i] + ndiA[i]));
        }
    }
    
    const adxS = sm(dxA, adxSmoothing);

    for (let i = period + adxSmoothing - 2; i < data.length; i++) {
        results[i] = { pdi: pdiA[i], ndi: ndiA[i], adx: adxS[i] };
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
