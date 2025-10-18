

"use client";

import { useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Search, TrendingUp, Target, ShieldX, Sparkles, ArrowDown, ArrowUp } from 'lucide-react';
import { type GenerateTradingSignalInput, type GenerateTradingSignalOutput } from '@/app/lib/schemas';
import { cn } from '@/lib/utils';
import { formatPriceFixed, type SignalState, type AnalysisState, type SignalWithAnalysis, type PriceData } from '../dashboard';
import { Tooltip, TooltipProvider, TooltipTrigger, TooltipContent } from '@/components/ui/tooltip';
import { Skeleton } from '../ui/skeleton';
import { Combobox } from '../ui/combobox';
import { PriceItem } from './live-price-list';

type Strategy = NonNullable<GenerateTradingSignalInput['strategy']>;
type Timeframe = NonNullable<GenerateTradingSignalInput['timeframe']>;

interface TradingSignalsSheetProps {
    signalState: SignalState;
    analysisState: AnalysisState;
    selectedStrategy: Strategy;
    selectedTimeframe: Timeframe;
    selectedSymbol: string;
    setSelectedStrategy: (value: Strategy) => void;
    setSelectedTimeframe: (value: Timeframe) => void;
    setSelectedSymbol: (value: string) => void;
    handleScan: () => void;
    handleAnalyzeSignal: (signal: SignalWithAnalysis) => void;
    setAnalysisState: (state: AnalysisState) => void;
    handleAnalysisDialogChange: (isOpen: boolean) => void;
    prices: Record<string, PriceData>;
    favorites: string[];
    onToggleFavorite: (symbol: string) => void;
    onSymbolClick: (symbol: string) => void;
    symbolsToWatch: string[];
}

const STRATEGIES: { value: Strategy, label: string, description: string }[] = [
    { value: "MOON_LANDING", label: "Moon Landing", description: "MACD multi-timeframe resonance strategy. Scans ONE selected symbol." },
    { value: "ULTRA_SIGNAL", label: "Ultra Signal (17x Combo)", description: "High-conviction signal requiring 70% consensus from 17 indicators. Scans ONE symbol." },
    { value: "SUPER_SIGNAL", label: "Super Signal (3x Combo)", description: "High-conviction signal using EMA Cross, MACD, and SuperTrend. Scans ALL symbols." },
    { value: "MACD", label: "MACD Crossover", description: "Trend-following momentum indicator. Scans ALL symbols." },
    { value: "SUPERTREND", label: "SuperTrend", description: "Trend-following indicator based on ATR. Scans ALL symbols." },
    { value: "RSI", label: "RSI Crossover", description: "Momentum oscillator for speed/change of price. Scans ALL symbols." },
    { value: "ROC", label: "Rate of Change", description: "Momentum indicator measuring percentage price change. Scans ALL symbols." },
    { value: "PSAR", label: "Parabolic SAR", description: "Trend-following indicator for direction and reversals. Scans ALL symbols." },
    { value: "CHANDELIER_EXIT", label: "Chandelier Exit", description: "Volatility-based trailing stop-loss using ATR. Scans ALL symbols." },
    { value: "2_EMA_CROSS", label: "2 EMA Cross", description: "Classic trend strategy using 50/200 EMA crossover. Scans ALL symbols." },
    { value: "TSI", label: "True Strength Index", description: "Momentum oscillator for trends and overbought/oversold conditions. Scans ALL symbols." },
    { value: "Stochastic", label: "Stochastic", description: "Momentum indicator comparing closing price to a price range. Scans ALL symbols." },
    { value: "SSL Channel", label: "SSL Channel", description: "Baseline indicator using moving averages of highs/lows. Scans ALL symbols." },
    { value: "DMI (ADX)", label: "DMI (ADX)", description: "Identifies trend strength and direction. Scans ALL symbols."},
    { value: "Awesome Oscillator", label: "Awesome Oscillator", description: "Momentum indicator reflecting the difference between two MAs. Scans ALL symbols."},
    { value: "VWAP", label: "VWAP Crossover", description: "Volume-Weighted Average Price benchmark crossover. Scans ALL symbols."},
    { value: "Ichimoku", label: "Ichimoku (Tenkan/Kijun Cross)", description: "Comprehensive indicator for trend, support, and resistance. Scans ALL symbols." },
    { value: "B-Xtrender", label: "B-Xtrender", description: "Complex indicator using RSI and EMAs for trend definition. Scans ALL symbols." },
    { value: "Vortex Indicator", label: "Vortex Indicator", description: "Identifies the start of new trends. Scans ALL symbols." },
    { value: "STC", label: "STC (Schaff Trend Cycle)", description: "Cyclical oscillator that identifies up and down trends. Scans ALL symbols." }
];

const TIMEFRAMES: { value: Timeframe, label: string }[] = [
    { value: '1m', label: '1 Minute' }, { value: '5m', label: '5 Minutes' }, { value: '15m', label: '15 Minutes' },
    { value: '30m', label: '30 Minutes' }, { value: '1h', label: '1 Hour' }, { value: '4h', label: '4 Hours' },
    { value: '8h', label: '8 Hours' }, { value: '12h', label: '12 Hours' }, { value: '1d', label: '1 Day' },
];

export function TradingSignalsSheet({
    signalState,
    analysisState,
    selectedStrategy,
    selectedTimeframe,
    selectedSymbol,
    setSelectedStrategy,
    setSelectedTimeframe,
    setSelectedSymbol,
    handleScan,
    handleAnalyzeSignal,
    setAnalysisState,
    handleAnalysisDialogChange,
    prices,
    favorites,
    onToggleFavorite,
    onSymbolClick,
    symbolsToWatch
}: TradingSignalsSheetProps) {
    const symbolComboboxItems = useMemo(() => symbolsToWatch.map(symbol => ({ value: symbol, label: symbol.replace('.P', '') })), [symbolsToWatch]);
    
    const selectedStrategyDescription = STRATEGIES.find(s => s.value === selectedStrategy)?.description;
    const isSingleSymbolStrategy = selectedStrategy === 'ULTRA_SIGNAL' || selectedStrategy === 'MOON_LANDING';
    const scanButtonText = isSingleSymbolStrategy 
        ? <> <Search className="mr-2 h-4 w-4" /> Scan {selectedSymbol.replace('.P','')} </>
        : <> <Search className="mr-2 h-4 w-4" /> Scan All Symbols </>;

    const noSignalsMessage = signalState.data?.[0]?.reason || "Trading conditions were not met.";

    const formatSignalTime = (timestamp: string) => {
        return new Date(timestamp).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });
    };

    return (
        <Card className="h-full flex flex-col">
            <CardHeader>
                <CardTitle>AI Trading Signal Generator</CardTitle>
                <CardDescription>Scan symbols for potential bullish (LONG) or bearish (SHORT) signals based on a technical strategy.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {isSingleSymbolStrategy && (
                        <div>
                            <Label htmlFor="symbol-select">Symbol</Label>
                            <Combobox items={symbolComboboxItems} value={selectedSymbol} onChange={setSelectedSymbol} placeholder="Select a symbol..." searchPlaceholder="Search symbols..." notfoundtext="No symbols found." className="w-full" />
                        </div>
                    )}
                    <div>
                        <Label htmlFor="timeframe-select">Timeframe</Label>
                        <Select value={selectedTimeframe} onValueChange={(value) => setSelectedTimeframe(value as Timeframe)}>
                            <SelectTrigger id="timeframe-select" className="w-full"><SelectValue placeholder="Select a timeframe" /></SelectTrigger>
                            <SelectContent>{TIMEFRAMES.map(tf => <SelectItem key={tf.value} value={tf.value} disabled={selectedStrategy === 'MOON_LANDING' && !['15m','30m','1h','4h'].includes(tf.value)}>{tf.label}</SelectItem>)}</SelectContent>
                        </Select>
                    </div>
                    <div className={cn(!isSingleSymbolStrategy ? 'sm:col-span-2' : '')}>
                        <Label htmlFor="strategy-select">Strategy</Label>
                        <Select value={selectedStrategy} onValueChange={(value) => setSelectedStrategy(value as Strategy)}>
                            <SelectTrigger id="strategy-select" className="w-full"><SelectValue placeholder="Select a strategy" /></SelectTrigger>
                            <SelectContent>
                                <TooltipProvider>
                                    {STRATEGIES.map(strat => (
                                        <Tooltip key={strat.value} delayDuration={300}>
                                            <TooltipTrigger asChild><SelectItem value={strat.value}>{strat.label}</SelectItem></TooltipTrigger>
                                            <TooltipContent side="right" align="start" className="max-w-xs"><p>{strat.description}</p></TooltipContent>
                                        </Tooltip>
                                    ))}
                                </TooltipProvider>
                            </SelectContent>
                        </Select>
                    </div>
                </div>
                {selectedStrategyDescription && <p className="text-xs text-muted-foreground bg-muted p-2 rounded-md">{selectedStrategyDescription}</p>}
                <Button onClick={handleScan} disabled={signalState.loading} className="w-full">{signalState.loading ? "Scanning..." : scanButtonText}</Button>
            </CardContent>
            <CardContent className="flex-grow overflow-hidden relative">
                <ScrollArea className="h-full pr-6">
                    {signalState.loading ? (
                        <div className="flex items-center justify-center h-full"><p className="text-muted-foreground">Scanning market data... This may take a moment.</p></div>
                    ) : signalState.error ? (
                        <div className="text-center text-destructive py-10 border border-destructive/50 rounded-md"><p>Error: {signalState.error}</p></div>
                    ) : signalState.data && signalState.data.length > 0 && signalState.data[0].signalType !== 'NO_SIGNAL' ? (
                        <div className="space-y-6">
                            {signalState.data.map((signal, index) => (
                                <div key={`${signal.asset}-${index}`} className="grid grid-cols-1 md:grid-cols-[1fr_240px] gap-4 items-start">
                                    <Card className={cn("w-full", signal.signalType === "LONG" && "bg-green-900/20 border-green-500", signal.signalType === "SHORT" && "bg-red-900/20 border-red-500")}>
                                        <CardHeader>
                                            <CardTitle className="flex items-center justify-between">
                                                <div className="flex flex-col gap-1">
                                                    <span>{signal.asset.replace('.P', '')} ({signal.timeframe})</span>
                                                    <span className="text-xs font-normal text-muted-foreground">
                                                        Generated: {formatSignalTime(signal.timestamp)}
                                                    </span>
                                                </div>
                                                <Badge variant={signal.signalType === "LONG" ? "default" : "destructive"} className={cn(signal.signalType === "LONG" && "bg-green-500 text-white", signal.signalType === "SHORT" && "bg-red-500 text-white")}>
                                                    {signal.signalType === "LONG" ? <ArrowUp className="mr-1 h-4 w-4"/> : <ArrowDown className="mr-1 h-4 w-4"/>}
                                                    {signal.signalType.replace('_', ' ')}
                                                </Badge>
                                            </CardTitle>
                                            <CardDescription className={cn("text-sm", signal.signalType === "LONG" && "text-green-400", signal.signalType === "SHORT" && "text-red-400", signal.signalType !== "NO_SIGNAL" && "text-foreground/80")}>{signal.reason}</CardDescription>
                                        </CardHeader>
                                        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <div className="flex flex-col gap-1.5 p-4 rounded-md bg-background/50"><Label className="text-muted-foreground">Entry Price</Label><p className="font-bold text-lg">${formatPriceFixed(signal.entry)}</p></div>
                                            <div className="flex flex-col gap-1.5 p-4 rounded-md bg-background/50"><Label className="text-muted-foreground flex items-center"><ShieldX className="mr-2 h-4 w-4 text-red-500" />Stop Loss</Label><p className="font-bold text-lg">${formatPriceFixed(signal.sl)}</p></div>
                                            <div className="flex flex-col gap-1.5 p-4 rounded-md bg-background/50 md:col-span-2"><Label className="text-muted-foreground flex items-center"><Target className="mr-2 h-4 w-4 text-green-500" />Take Profit Targets</Label><div className="flex gap-4"><p><span className="text-xs text-muted-foreground">TP1:</span> ${formatPriceFixed(signal.tp1)}</p><p><span className="text-xs text-muted-foreground">TP2:</span> ${formatPriceFixed(signal.tp2)}</p></div></div>
                                        </CardContent>
                                        <CardFooter><Button variant="secondary" size="sm" onClick={() => handleAnalyzeSignal(signal)}><Sparkles className="mr-2 h-4 w-4" />Analyze Signal</Button></CardFooter>
                                    </Card>
                                     <PriceItem
                                        key={signal.asset}
                                        symbol={signal.asset}
                                        priceData={prices[signal.asset]}
                                        isFavorite={favorites.includes(signal.asset)}
                                        onSymbolClick={onSymbolClick}
                                        onToggleFavorite={onToggleFavorite}
                                        animationDelay={`${index * 20}ms`}
                                    />
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center text-sm text-muted-foreground py-10 w-full border rounded-md h-full flex items-center justify-center"><p className='max-w-md'>{signalState.data ? noSignalsMessage : "Select a strategy and click 'Scan' to search for trading signals."}</p></div>
                    )}
                </ScrollArea>
                <Dialog open={analysisState.isOpen} onOpenChange={handleAnalysisDialogChange}>
                    {analysisState.signal && (
                        <DialogContent className="sm:max-w-2xl">
                            <DialogHeader>
                                <DialogTitle>AI Analysis: {analysisState.signal.asset.replace('.P', '')}</DialogTitle>
                                <DialogDescription>
                                    Strategy: {STRATEGIES.find(s => s.value === selectedStrategy)?.label || 'Unknown'} &bull; Timeframe: {analysisState.signal.timeframe}
                                </DialogDescription>
                            </DialogHeader>
                            <ScrollArea className="h-[60vh] mt-4 pr-4">
                                {analysisState.loading ? (
                                    <div className="space-y-4">
                                        <Skeleton className="h-4 w-3/4" />
                                        <Skeleton className="h-4 w-full" />
                                        <Skeleton className="h-4 w-full" />
                                        <Skeleton className="h-4 w-1/2" />
                                        <br />
                                        <Skeleton className="h-4 w-full" />
                                        <Skeleton className="h-4 w-full" />
                                    </div>
                                ) : (
                                    <div 
                                        className="prose prose-sm dark:prose-invert max-w-none text-foreground/90" 
                                        dangerouslySetInnerHTML={{ __html: analysisState.analysisText?.replace(/\n/g, '<br />') || '' }} 
                                    />
                                )}
                            </ScrollArea>
                        </DialogContent>
                    )}
                </Dialog>
            </CardContent>
        </Card>
    );
}
