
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
        emaArray[i] = (data[i] * k) + (emaArray[i - 1]! * (1 - k));
    }
    return emaArray;
}

export function calculateRSI(data: number[], period: number): (number | null)[] {
    if (data.length < period + 1) return Array(data.length).fill(null);

    const rsiArray: (number | null)[] = Array(data.length).fill(null);
    let avgGain = 0;
    let avgLoss = 0;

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
    
    rsiArray[period] = 100 - (100 / (1 + (avgGain / avgLoss)));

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
        atrArray[i] = (atrArray[i - 1]! * (period - 1) + trArray[i]) / period;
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
