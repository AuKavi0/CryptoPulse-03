
"use client";

import { useState, useMemo } from 'react';
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, TrendingUp, Target, ShieldX, Sparkles, ArrowLeft, ArrowDown, ArrowUp } from 'lucide-react';
import { type GenerateTradingSignalInput, type GenerateTradingSignalOutput } from '@/app/lib/schemas';
import { getTradingSignal, getSignalAnalysis, getAllTradingSignalsAction } from '@/app/actions';
import { useToast } from "@/hooks/use-toast";
import { cn } from '@/lib/utils';
import { formatPriceFixed } from '../dashboard';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Skeleton } from '../ui/skeleton';
import { Combobox } from '../ui/combobox';
import { SYMBOLS_TO_WATCH } from '@/lib/constants';

type Strategy = NonNullable<GenerateTradingSignalInput['strategy']>;
type Timeframe = NonNullable<GenerateTradingSignalInput['timeframe']>;

type SignalWithAnalysis = GenerateTradingSignalOutput & {
    analysisLoading?: boolean;
    analysisText?: string | null;
};

type AnalysisState = {
    signal: SignalWithAnalysis | null;
    analysisText: string | null;
    loading: boolean;
};

type SignalState = {
    loading: boolean;
    data: SignalWithAnalysis[] | null;
    error: string | null;
}

type View = 'list' | 'analysis';

const STRATEGIES: { value: Strategy, label: string, description: string }[] = [
    { value: "ULTRA_SIGNAL", label: "Ultra Signal (17x Combo)", description: "An extremely high-conviction signal requiring a 70% consensus from all 17 available technical indicators. Scans ONE symbol." },
    { value: "SUPER_SIGNAL", label: "Super Signal (3x Combo)", description: "A high-conviction signal requiring agreement from three indicators: 2 EMA Cross (trend), MACD (momentum), and SuperTrend (volatility). Scans ALL symbols." },
    { value: "MACD", label: "MACD Crossover", description: "A trend-following momentum indicator that shows the relationship between two moving averages of a security's price. Scans ALL symbols." },
    { value: "SUPERTREND", label: "SuperTrend", description: "A trend-following indicator based on Average True Range (ATR) that helps identify the primary trend. Scans ALL symbols." },
    { value: "RSI", label: "RSI Crossover", description: "A momentum oscillator that measures the speed and change of price movements. Signal on midline crossover. Scans ALL symbols." },
    { value: "ROC", label: "Rate of Change", description: "A momentum-based technical indicator that measures the percentage change in price between the current price and the price a certain number of periods ago. Scans ALL symbols." },
    { value: "PSAR", label: "Parabolic SAR", description: "A trend-following indicator used to determine trend direction and potential reversals in price. Scans ALL symbols." },
    { value: "CHANDELIER_EXIT", label: "Chandelier Exit", description: "A volatility-based indicator that sets a trailing stop-loss based on the Average True Range (ATR). Scans ALL symbols." },
    { value: "2_EMA_CROSS", label: "2 EMA Cross", description: "A classic trend-following strategy based on the crossover of two Exponential Moving Averages (50 and 200). Scans ALL symbols." },
    { value: "TSI", label: "True Strength Index", description: "A momentum oscillator good for identifying trends and overbought/oversold conditions. Scans ALL symbols." },
    { value: "Stochastic", label: "Stochastic", description: "A momentum indicator comparing a particular closing price of a security to a range of its prices over a certain period of time. Scans ALL symbols." },
    { value: "SSL Channel", label: "SSL Channel", description: "A baseline indicator that uses moving averages of highs and lows to determine trend. Scans ALL symbols." },
    { value: "DMI (ADX)", label: "DMI (ADX)", description: "Directional Movement Index. Identifies trend strength and direction. Scans ALL symbols."},
    { value: "Awesome Oscillator", label: "Awesome Oscillator", description: "A momentum indicator reflecting the difference between two moving averages. Scans ALL symbols."},
    { value: "VWAP", label: "VWAP Crossover", description: "Volume-Weighted Average Price. Signals based on price crossing this benchmark. Scans ALL symbols."},
    { value: "Ichimoku", label: "Ichimoku (Tenkan/Kijun Cross)", description: "A comprehensive indicator identifying trend, support, and resistance. Signal on Tenkan/Kijun cross. Scans ALL symbols." },
    { value: "B-Xtrender", label: "B-Xtrender", description: "A complex indicator using RSI and EMAs to define short and long-term trends. Scans ALL symbols." },
    { value: "Vortex Indicator", label: "Vortex Indicator", description: "A trend-following indicator that identifies the start of new trends by comparing positive and negative price movements. Scans ALL symbols." },
    { value: "STC", label: "STC (Schaff Trend Cycle)", description: "A cyclical oscillator that identifies up and down trends by tracking the cycle of an asset. Scans ALL symbols." }
];

const TIMEFRAMES: { value: Timeframe, label: string }[] = [
    { value: '1m', label: '1 Minute' },
    { value: '5m', label: '5 Minutes' },
    { value: '15m', label: '15 Minutes' },
    { value: '30m', label: '30 Minutes' },
    { value: '1h', label: '1 Hour' },
    { value: '4h', label: '4 Hours' },
    { value: '8h', label: '8 Hours' },
    { value: '12h', label: '12 Hours' },
    { value: '1d', label: '1 Day' },
];

export function TradingSignalsSheet() {
    const { toast } = useToast();
    const [signalState, setSignalState] = useState<SignalState>({ loading: false, data: null, error: null });
    const [selectedStrategy, setSelectedStrategy] = useState<Strategy>("SUPER_SIGNAL");
    const [selectedTimeframe, setSelectedTimeframe] = useState<Timeframe>("1h");
    const [selectedSymbol, setSelectedSymbol] = useState(SYMBOLS_TO_WATCH[0]);
    const [currentView, setCurrentView] = useState<View>('list');
    const [analysisState, setAnalysisState] = useState<AnalysisState>({ signal: null, analysisText: null, loading: false });

    const symbolComboboxItems = useMemo(() => {
        return SYMBOLS_TO_WATCH.map(symbol => ({
            value: symbol,
            label: symbol.replace('.P', '')
        }));
    }, []);

    const handleScan = async () => {
        setSignalState({ loading: true, data: null, error: null });
        setCurrentView('list');
        setAnalysisState({ signal: null, analysisText: null, loading: false });
        try {
            let result: SignalWithAnalysis[] = [];
            if (selectedStrategy === 'ULTRA_SIGNAL') {
                const singleResult = await getTradingSignal({ symbol: selectedSymbol, strategy: selectedStrategy, timeframe: selectedTimeframe });
                result = [singleResult];
            } else {
                const allResults = await getAllTradingSignalsAction({ strategy: selectedStrategy, timeframe: selectedTimeframe });
                result = allResults.signals;
            }
            setSignalState({ loading: false, data: result, error: null });
            if (result.length === 0 || (result.length === 1 && result[0].signalType === 'NO_SIGNAL')) {
                toast({
                    title: "No Signals Found",
                    description: `Your scan with the ${selectedStrategy} strategy did not yield any actionable trading signals.`,
                });
            }
        } catch (e: any) {
            console.error("Error generating trading signal(s):", e);
            const errorMessage = e.message || "An unknown error occurred.";
            setSignalState({ loading: false, data: null, error: errorMessage });
            toast({
                title: "Error Scanning Signals",
                description: errorMessage,
                variant: "destructive"
            });
        }
    };

    const handleAnalyzeSignal = async (signalToAnalyze: SignalWithAnalysis) => {
        if (signalToAnalyze.analysisText) {
            setAnalysisState({ signal: signalToAnalyze, analysisText: signalToAnalyze.analysisText, loading: false });
            setCurrentView('analysis');
            return;
        }

        setAnalysisState({ signal: signalToAnalyze, analysisText: null, loading: true });
        setCurrentView('analysis');

        try {
            const analysisResult = await getSignalAnalysis(signalToAnalyze);
            const analysisText = analysisResult.analysis;

            setSignalState(prev => {
                if (!prev.data) return prev;
                const updatedData = prev.data.map(s => 
                    s.asset === signalToAnalyze.asset && s.reason === signalToAnalyze.reason 
                    ? { ...s, analysisText, analysisLoading: false } 
                    : s
                );
                return { ...prev, data: updatedData };
            });

            setAnalysisState({ signal: signalToAnalyze, analysisText, loading: false });

        } catch (e: any) {
            console.error("Error getting signal analysis:", e);
            toast({
                title: "Analysis Failed",
                description: "Could not generate AI analysis for this signal.",
                variant: "destructive"
            });
            setCurrentView('list');
            setAnalysisState({ signal: null, analysisText: null, loading: false });
        }
    };
    
    const selectedStrategyDescription = STRATEGIES.find(s => s.value === selectedStrategy)?.description;

    const handleOpenChange = (open: boolean) => {
        if (!open) {
            setCurrentView('list');
            setAnalysisState({ signal: null, analysisText: null, loading: false });
            setSignalState({ loading: false, data: null, error: null });
        }
    };

    const scanButtonText = selectedStrategy === 'ULTRA_SIGNAL' 
        ? <> <Search className="mr-2 h-4 w-4" /> Scan {selectedSymbol.replace('.P','')} </>
        : <> <Search className="mr-2 h-4 w-4" /> Scan All Symbols </>;

    const noSignalsMessage = signalState.data?.[0]?.reason || "Trading conditions were not met.";

    return (
        <Dialog onOpenChange={handleOpenChange}>
            <DialogTrigger asChild>
                <Button variant="outline" className="aspect-square">
                    <TrendingUp className="h-5 w-5" />
                    <span className="sr-only">Open Trading Signal Generator</span>
                </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl h-[90vh] flex flex-col">
                {currentView === 'list' && (
                    <>
                        <DialogHeader>
                            <DialogTitle>Trading Signal Generator</DialogTitle>
                            <DialogDescription>
                                Scan symbols for potential bullish (LONG) or bearish (SHORT) signals based on a technical strategy.
                            </DialogDescription>
                        </DialogHeader>
                        <div className="py-4 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {selectedStrategy === 'ULTRA_SIGNAL' && (
                                    <div>
                                        <Label htmlFor="symbol-select">Symbol</Label>
                                        <Combobox
                                            items={symbolComboboxItems}
                                            value={selectedSymbol}
                                            onChange={setSelectedSymbol}
                                            placeholder="Select a symbol..."
                                            searchPlaceholder="Search symbols..."
                                            notfoundtext="No symbols found."
                                            className="w-full"
                                        />
                                    </div>
                                )}
                                <div>
                                    <Label htmlFor="timeframe-select">Timeframe</Label>
                                    <Select value={selectedTimeframe} onValueChange={(value) => setSelectedTimeframe(value as Timeframe)}>
                                        <SelectTrigger id="timeframe-select" className="w-full">
                                            <SelectValue placeholder="Select a timeframe" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {TIMEFRAMES.map(tf => (
                                                <SelectItem key={tf.value} value={tf.value}>{tf.label}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className={cn(selectedStrategy !== 'ULTRA_SIGNAL' ? 'sm:col-span-2' : '')}>
                                    <Label htmlFor="strategy-select">Strategy</Label>
                                    <Select value={selectedStrategy} onValueChange={(value) => setSelectedStrategy(value as Strategy)}>
                                        <SelectTrigger id="strategy-select" className="w-full">
                                            <SelectValue placeholder="Select a strategy" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <TooltipProvider>
                                                {STRATEGIES.map(strat => (
                                                    <Tooltip key={strat.value} delayDuration={300}>
                                                        <TooltipTrigger asChild>
                                                            <SelectItem value={strat.value}>{strat.label}</SelectItem>
                                                        </TooltipTrigger>
                                                        <TooltipContent side="right" align="start" className="max-w-xs">
                                                            <p>{strat.description}</p>
                                                        </TooltipContent>
                                                    </Tooltip>
                                                ))}
                                            </TooltipProvider>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                            {selectedStrategyDescription && (
                                <p className="text-xs text-muted-foreground bg-muted p-2 rounded-md">{selectedStrategyDescription}</p>
                            )}
                            <Button onClick={handleScan} disabled={signalState.loading} className="w-full">
                                {signalState.loading ? "Scanning..." : scanButtonText}
                            </Button>
                        </div>
                        <div className="flex-grow overflow-hidden">
                            <ScrollArea className="h-full pr-6">
                                {signalState.loading ? (
                                    <div className="flex items-center justify-center h-full">
                                        <p className="text-muted-foreground">Scanning market data... This may take a moment.</p>
                                    </div>
                                ) : signalState.error ? (
                                    <div className="text-center text-destructive py-10 border border-destructive/50 rounded-md">
                                        <p>Error: {signalState.error}</p>
                                    </div>
                                ) : signalState.data && signalState.data.length > 0 && signalState.data[0].signalType !== 'NO_SIGNAL' ? (
                                    <div className="space-y-4">
                                        {signalState.data.map((signal, index) => (
                                            <Card key={`${signal.asset}-${index}`} className={cn(
                                                "w-full",
                                                signal.signalType === "LONG" && "bg-green-900/20 border-green-500",
                                                signal.signalType === "SHORT" && "bg-red-900/20 border-red-500",
                                            )}>
                                                <CardHeader>
                                                    <CardTitle className="flex items-center justify-between">
                                                        <span>{signal.asset.replace('.P', '')} ({signal.timeframe})</span>
                                                        <Badge variant={
                                                            signal.signalType === "LONG" ? "default" : signal.signalType === "SHORT" ? "destructive" : "secondary" 
                                                        } className={cn(
                                                            signal.signalType === "LONG" && "bg-green-500 text-white",
                                                            signal.signalType === "SHORT" && "bg-red-500 text-white",
                                                        )}>
                                                            {signal.signalType === "LONG" ? <ArrowUp className="mr-1 h-4 w-4"/> : <ArrowDown className="mr-1 h-4 w-4"/>}
                                                            {signal.signalType.replace('_', ' ')}
                                                        </Badge>
                                                    </CardTitle>
                                                    <CardDescription className={cn(
                                                        "text-sm",
                                                        signal.signalType === "LONG" && "text-green-400",
                                                        signal.signalType === "SHORT" && "text-red-400",
                                                        signal.signalType !== "NO_SIGNAL" && "text-foreground/80"
                                                    )}>{signal.reason}</CardDescription>
                                                </CardHeader>
                                                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                    <div className="flex flex-col gap-1.5 p-4 rounded-md bg-background/50">
                                                        <Label className="text-muted-foreground">Entry Price</Label>
                                                        <p className="font-bold text-lg">${formatPriceFixed(signal.entry)}</p>
                                                    </div>
                                                    <div className="flex flex-col gap-1.5 p-4 rounded-md bg-background/50">
                                                        <Label className="text-muted-foreground flex items-center"><ShieldX className="mr-2 h-4 w-4 text-red-500" />Stop Loss</Label>
                                                        <p className="font-bold text-lg">${formatPriceFixed(signal.sl)}</p>
                                                    </div>
                                                    <div className="flex flex-col gap-1.5 p-4 rounded-md bg-background/50 md:col-span-2">
                                                        <Label className="text-muted-foreground flex items-center"><Target className="mr-2 h-4 w-4 text-green-500" />Take Profit Targets</Label>
                                                        <div className="flex gap-4">
                                                            <p><span className="text-xs text-muted-foreground">TP1:</span> ${formatPriceFixed(signal.tp1)}</p>
                                                            <p><span className="text-xs text-muted-foreground">TP2:</span> ${formatPriceFixed(signal.tp2)}</p>
                                                        </div>
                                                    </div>
                                                </CardContent>
                                                <CardFooter>
                                                    <Button variant="secondary" size="sm" onClick={() => handleAnalyzeSignal(signal)} disabled={analysisState.loading && analysisState.signal?.asset === signal.asset}>
                                                        {analysisState.loading && analysisState.signal?.asset === signal.asset ? "Analyzing..." : <><Sparkles className="mr-2 h-4 w-4" />Analyze Signal</>}
                                                    </Button>
                                                </CardFooter>
                                            </Card>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-center text-sm text-muted-foreground py-10 w-full border rounded-md h-full flex items-center justify-center">
                                        <p className='max-w-md'>
                                            {signalState.data ? noSignalsMessage : "Select a strategy and click 'Scan' to search for trading signals."}
                                        </p>
                                    </div>
                                )}
                            </ScrollArea>
                        </div>
                    </>
                )}
                {currentView === 'analysis' && (
                     <>
                        <DialogHeader>
                            <DialogTitle>AI Analysis: {analysisState.signal?.asset.replace('.P', '')} ({analysisState.signal?.signalType})</DialogTitle>
                            <DialogDescription>
                                Strategy: {STRATEGIES.find(s => s.value === selectedStrategy)?.label || 'Unknown'} &bull; Timeframe: {analysisState.signal?.timeframe}
                            </DialogDescription>
                        </DialogHeader>
                        <ScrollArea className="max-h-full flex-grow pr-6">
                            {analysisState.loading ? (
                                <div className="space-y-2 pt-2">
                                    <Skeleton className="h-4 w-full" />
                                    <Skeleton className="h-4 w-4/5" />
                                    <Skeleton className="h-4 w-full" />
                                    <Skeleton className="h-4 w-3/4 mt-4" />
                                    <Skeleton className="h-4 w-full" />
                                </div>
                            ) : (
                                <div className="prose prose-sm dark:prose-invert max-w-none text-foreground/90"
                                    dangerouslySetInnerHTML={{ __html: analysisState.analysisText?.replace(/\n/g, '<br />') || '' }}
                                />
                            )}
                        </ScrollArea>
                        <div className="pt-4">
                             <Button variant="outline" onClick={() => setCurrentView('list')}>
                                <ArrowLeft className="mr-2 h-4 w-4" />
                                Back to Signals
                            </Button>
                        </div>
                    </>
                )}
            </DialogContent>
        </Dialog>
    );
}
