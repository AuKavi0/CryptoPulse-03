
"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { SYMBOLS_TO_WATCH } from "@/lib/constants";
import { getSummary, getTradingSignal, getAllTradingSignalsAction, getSignalAnalysis, getNewsFeed } from "@/app/actions";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ArrowDown, ArrowUp, Sparkles, Search, TrendingUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './ui/accordion';
import { Input } from './ui/input';

import { AppNavigation } from './dashboard/nav';
import { LivePriceList } from './dashboard/live-price-list';
import { AlertsTab } from './dashboard/alerts-tab';
import { ChartPanel } from './dashboard/chart-panel';
import { TradingSignalsSheet } from './dashboard/trading-signals-sheet';
import { NewsFeedTab } from './dashboard/news-feed-tab';
import { type GenerateTradingSignalInput, type GenerateTradingSignalOutput, type NewsArticle } from '@/app/lib/schemas';

const MAX_HISTORY_POINTS = 720;
const HISTORY_FETCH_BATCH_SIZE = 20;
const ALERT_INTERVAL_MS = 5000; // Check for alerts every 5 seconds

// This must be outside the component to be a stable reference
const lastAlertTimestamps: Record<string, number> = {};

export type PriceData = {
  current: number;
  change: number; // Change since last interval check
  previous: number; // Price at last interval check
  price5sAgo: number; // Price ~5s ago
};

export type Alert = {
  id: string;
  symbol: string;
  percent: number;
  old: number;
  new: number;
  time: string;
  reason?: string; // For signals
};

type BinanceKlinesResponse = (string | number)[][];

type TradeMessage = {
    s: string; // Symbol
    p: string; // Price
};

// Types for Trading Signals
type Strategy = NonNullable<GenerateTradingSignalInput['strategy']>;
type Timeframe = NonNullable<GenerateTradingSignalInput['timeframe']>;

export type SignalWithAnalysis = GenerateTradingSignalOutput & {
    analysisText?: string | null;
};

export type SignalState = {
    loading: boolean;
    data: SignalWithAnalysis[] | null;
    error: string | null;
}

export type AnalysisState = {
    signal: SignalWithAnalysis | null;
    analysisText: string | null;
    loading: boolean;
    isOpen: boolean;
};

export type NewsFeedState = {
    loading: boolean;
    articles: NewsArticle[];
}

export const formatPriceFixed = (price: number | null) => {
    if (price === null || isNaN(price)) return 'N/A';
    if (price < 10) {
        return price.toFixed(6);
    }
    return price.toFixed(2);
};

function DashboardSkeleton() {
    return (
      <main className="flex-grow p-4 sm:p-6 lg:p-8">
        <div className="flex gap-6 h-full">
            <Skeleton className="w-64 h-full hidden md:block" />
            <div className="flex-grow space-y-6">
                <Skeleton className="h-48 w-full" />
                <Skeleton className="h-96 w-full" />
            </div>
        </div>
      </main>
    );
}

function MainContent({ activeView, ...props }: any) {
  switch (activeView) {
    case 'dashboard':
      return <DashboardView {...props} />;
    case 'live-prices':
      return <LivePriceList {...props.livePriceProps} />;
    case 'alerts':
      return <AlertsTab {...props.alertsTabProps} />;
    case 'price-chart':
      return <ChartPanel {...props.realTimeChartProps} />;
    case 'alert-chart':
      return <ChartPanel {...props.alertChartProps} />;
    case 'signals':
        return <TradingSignalsSheet {...props.tradingSignalsProps} />;
    case 'news':
        return <NewsFeedTab {...props.newsFeedProps} />;
    default:
      return <DashboardView {...props} />;
  }
}

function DashboardView({ summary, handleSummarize, favoritePrices, prices, onSymbolClick, favorites, onToggleFavorite, structuredSummaryData, symbolSearch, setSymbolSearch, handleAlertClick }) {
    return (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6">
            <div className="space-y-6">
                <Card>
                    <CardHeader>
                        <CardTitle>AI Volatility Summary</CardTitle>
                        <CardDescription>A GenAI-powered summary of market action based on all triggered alerts.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Button onClick={handleSummarize} disabled={summary.loading}>
                            {summary.loading ? "Generating..." : <><Sparkles className="mr-2 h-4 w-4" /> Generate Summary</>}
                        </Button>
                    </CardContent>
                    <CardContent>
                        {summary.loading ? (
                            <div className="space-y-2"><Skeleton className="h-4 w-4/5" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-3/4" /></div>
                        ) : summary.text ? (
                            <div className="text-sm prose prose-sm max-w-none bg-muted rounded-md p-4"><p>{summary.text}</p></div>
                        ) : (
                            <div className="text-center text-sm text-muted-foreground py-4 border rounded-md">Generate a summary to see it here.</div>
                        )}
                    </CardContent>
                </Card>
                 <Card>
                    <CardHeader>
                        <CardTitle>Alerts & Signals Summary</CardTitle>
                        <CardDescription>Most frequent alerts and signals. Click a symbol to see its history chart.</CardDescription>
                        <div className="relative pt-2">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input placeholder="Search summarized alerts..." className="pl-9" value={symbolSearch} onChange={(e) => setSymbolSearch(e.target.value)} />
                        </div>
                    </CardHeader>
                    <CardContent>
                        <ScrollArea className="h-[40vh]">
                            {structuredSummaryData.length === 0 ? (
                                <div className="text-center text-muted-foreground py-10 border rounded-md">{symbolSearch ? `No symbols matching "${symbolSearch}"` : "No alerts or signals triggered yet."}</div>
                            ) : (
                                <Accordion type="multiple" className="w-full space-y-4">
                                    {structuredSummaryData.map(({ symbol, count, alerts }, idx) => (
                                        <AccordionItem value={symbol} key={`${symbol}-${idx}`} className="border-b-0">
                                            <AccordionTrigger className="p-4 rounded-lg hover:bg-muted hover:no-underline transition-colors [&>svg]:ml-auto">
                                                <div 
                                                    className="flex-1 text-left cursor-pointer"
                                                    onClick={(e) => { e.stopPropagation(); handleAlertClick(symbol); }}
                                                >
                                                    <h3 className="font-bold">{symbol.replace('.P', '')} ({count} alerts)</h3>
                                                </div>
                                            </AccordionTrigger>
                                            <AccordionContent className="p-4 pt-0">
                                                <div className="space-y-2 text-sm pl-4 border-l-2 border-dashed ml-2">
                                                    {alerts.map((alert, index) => {
                                                        const isSignal = alert.percent === -9999;
                                                        const isLongSignal = isSignal && alert.old > 0;

                                                        return (
                                                            <div key={`${alert.id}-${index}`} className="flex justify-between items-center">
                                                                {isSignal ? (
                                                                    <div className="flex items-center gap-2">
                                                                        <TrendingUp className="h-4 w-4 text-blue-500"/>
                                                                        <span className={cn("font-semibold", isLongSignal ? 'text-green-500' : 'text-red-500')}>{alert.reason}</span>
                                                                        <span className="text-muted-foreground text-xs">({alert.time})</span>
                                                                    </div>
                                                                ) : (
                                                                    <>
                                                                        <div className="flex items-center gap-2"><span>{alert.time}:</span><span className={cn("font-semibold flex items-center", alert.percent > 0 ? 'text-green-500' : 'text-red-500')}>{alert.percent > 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}{alert.percent.toFixed(2)}%</span></div>
                                                                        <span className="text-muted-foreground text-xs">(${formatPriceFixed(alert.old)} → ${formatPriceFixed(alert.new)})</span>
                                                                    </>
                                                                )}
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            </AccordionContent>
                                        </AccordionItem>
                                    ))}
                                </Accordion>
                            )}
                        </ScrollArea>
                    </CardContent>
                </Card>
            </div>
             <div className="h-full">
                <Card className="h-full flex flex-col">
                    <CardHeader>
                        <CardTitle>Favorite Assets</CardTitle>
                        <CardDescription>Your pinned assets for quick access.</CardDescription>
                    </CardHeader>
                    <CardContent className="flex-1 min-h-0">
                        {favoritePrices.length > 0 ? (
                            <ScrollArea className="h-full">
                                <LivePriceList prices={prices} symbolSearch="" setSymbolSearch={() => {}} onSymbolClick={onSymbolClick} favorites={favorites} onToggleFavorite={onToggleFavorite} filterFavorites={true} />
                            </ScrollArea>
                        ) : (
                            <div className="text-center text-muted-foreground py-10 border rounded-md h-full flex items-center justify-center">
                                <p>Star assets from the "Live Prices" list to see them here.</p>
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

export function Dashboard() {
  const { toast } = useToast();
  const [prices, setPrices] = useState<Record<string, PriceData>>({});
  const [alerts, setAlerts] = useState<Record<string, Alert[]>>({});
  const [threshold, setThreshold] = useState(0.5);
  const [summary, setSummary] = useState<{ loading: boolean; text: string }>({ loading: false, text: '' });
  const [selectedChartSymbol, setSelectedChartSymbol] = useState(SYMBOLS_TO_WATCH[0]);
  const [isClient, setIsClient] = useState(false);
  const [symbolSearch, setSymbolSearch] = useState("");
  const [priceHistory, setPriceHistory] = useState<Record<string, { time: string; price: number }[]>>({});
  const [favorites, setFavorites] = useState<string[]>([]);
  const [activeView, setActiveView] = useState('dashboard');
  
  // State for Trading Signals
  const [signalState, setSignalState] = useState<SignalState>({ loading: false, data: null, error: null });
  const [analysisState, setAnalysisState] = useState<AnalysisState>({ signal: null, analysisText: null, loading: false, isOpen: false });
  const [selectedStrategy, setSelectedStrategy] = useState<Strategy>("SUPER_SIGNAL");
  const [selectedTimeframe, setSelectedTimeframe] = useState<Timeframe>("1h");
  const [selectedSignalSymbol, setSelectedSignalSymbol] = useState(SYMBOLS_TO_WATCH[0]);

  // State for News Feed
  const [newsFeed, setNewsFeed] = useState<NewsFeedState>({ loading: false, articles: [] });

  const thresholdRef = useRef(threshold);
  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);
  
  useEffect(() => { setIsClient(true); }, []);
  
  const allAlerts = useMemo(() => Object.values(alerts).flat(), [alerts]);

  const alertCountRef = useRef(0);

  const handleToastClick = (symbol: string) => {
    setSelectedChartSymbol(symbol);
    setActiveView('alerts');
  };

  useEffect(() => {
    if (!isClient || allAlerts.length <= alertCountRef.current) return;

    const newAlerts = allAlerts.slice(allAlerts.length - alertCountRef.current);
    
    newAlerts.reverse().forEach(alert => {
        const isSignal = alert.percent === -9999;
        toast({
            title: isSignal ? `💡 Trading Signal: ${alert.symbol.replace('.P', '')}` : `🚨 Price Alert: ${alert.symbol.replace('.P', '')}`,
            description: isSignal ? alert.reason : `Change of ${alert.percent.toFixed(2)}% detected.`,
            onClick: () => handleToastClick(alert.symbol)
        });
    });
    
    alertCountRef.current = allAlerts.length;
  }, [allAlerts, isClient]);

  const processPriceData = (trade: TradeMessage) => {
    const newPrice = parseFloat(trade.p);
    if (isNaN(newPrice) || newPrice <= 0) return;

    const symbol = trade.s + '.P';
    const currentTime = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });

    setPrices(prevPrices => {
      const oldPriceData = prevPrices[symbol];
      if (!oldPriceData) {
        return {
          ...prevPrices,
          [symbol]: { current: newPrice, change: 0, previous: newPrice, price5sAgo: newPrice }
        };
      }
      return { ...prevPrices, [symbol]: { ...oldPriceData, current: newPrice } };
    });

    setPriceHistory(prevHistory => {
        const symbolHistory = prevHistory[symbol] ? [...prevHistory[symbol]] : [];
        symbolHistory.push({ time: currentTime, price: newPrice });
        if (symbolHistory.length > MAX_HISTORY_POINTS) {
            symbolHistory.shift();
        }
        return { ...prevHistory, [symbol]: symbolHistory };
    });
  };

  useEffect(() => {
    if (!isClient) return;
  
    const alertInterval = setInterval(() => {
      const now = Date.now();
      const currentTime = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  
      setPrices(prevPrices => {
        const newPrices = { ...prevPrices };
        for (const symbol in newPrices) {
          const priceData = newPrices[symbol];
          const { current, price5sAgo } = priceData;
  
          if (price5sAgo > 0) {
            const change = ((current - price5sAgo) / price5sAgo) * 100;
            const lastAlertTime = lastAlertTimestamps[symbol] || 0;
  
            if (Math.abs(change) >= thresholdRef.current && (now - lastAlertTime > ALERT_INTERVAL_MS)) {
              lastAlertTimestamps[symbol] = now;
              const newAlert: Alert = {
                id: `${symbol}_${now}_${Math.random()}`,
                symbol,
                percent: change,
                old: price5sAgo,
                new: current,
                time: currentTime,
              };
  
              setAlerts(prevAlerts => {
                const symbolAlerts = prevAlerts[symbol] || [];
                const lastAlert = symbolAlerts[0];
                 if (!lastAlert || lastAlert.old !== newAlert.old || lastAlert.new !== newAlert.new) {
                    const updatedSymbolAlerts = [newAlert, ...symbolAlerts];
                    return { ...prevAlerts, [symbol]: updatedSymbolAlerts };
                }
                return prevAlerts;
              });
            }
             newPrices[symbol] = { ...priceData, change, previous: price5sAgo, price5sAgo: current };
          } else {
             newPrices[symbol] = { ...priceData, price5sAgo: current };
          }
        }
        return newPrices;
      });
    }, ALERT_INTERVAL_MS);
  
    return () => clearInterval(alertInterval);
  }, [isClient]);

  const fetchInitialHistory = useCallback(async () => {
    const initialHistory: Record<string, { time: string; price: number }[]> = {};
    for (let i = 0; i < SYMBOLS_TO_WATCH.length; i += HISTORY_FETCH_BATCH_SIZE) {
        const batch = SYMBOLS_TO_WATCH.slice(i, i + HISTORY_FETCH_BATCH_SIZE);
        const results = await Promise.all(batch.map(async (symbol) => {
            try {
                const apiSymbol = symbol.replace('.P', '');
                const response = await fetch(`/api/binance/fapi/v1/klines?symbol=${apiSymbol}&interval=1m&limit=60`);
                if (!response.ok) return null;
                const data: BinanceKlinesResponse = await response.json();
                return { symbol, data: data.map(d => ({ time: new Date(d[0] as number).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }), price: Number(d[4]) })) };
            } catch (error) { return null; }
        }));
        results.forEach(result => { if (result) initialHistory[result.symbol] = result.data; });
        setPriceHistory(prev => ({...prev, ...initialHistory}));
    }
  }, []);

  useEffect(() => {
    if (!isClient) return;
    try {
        const savedAlerts = localStorage.getItem('cryptoPulseAlerts');
        if (savedAlerts) {
            const parsedAlerts = JSON.parse(savedAlerts);
            setAlerts(parsedAlerts);
            alertCountRef.current = Object.values(parsedAlerts).flat().length;
        }
        const savedFavorites = localStorage.getItem('cryptoPulseFavorites');
        if (savedFavorites) setFavorites(JSON.parse(savedFavorites));
    } catch (error) { console.error("Failed to load from localStorage:", error); }
    fetchInitialHistory();
  }, [isClient, fetchInitialHistory]);
  
  useEffect(() => { if (isClient) localStorage.setItem('cryptoPulseAlerts', JSON.stringify(alerts)); }, [alerts, isClient]);
  useEffect(() => { if (isClient) localStorage.setItem('cryptoPulseFavorites', JSON.stringify(favorites)); }, [favorites, isClient]);

  useEffect(() => {
    if (!isClient) return;

    const sockets: WebSocket[] = [];
    const callback = (event: MessageEvent) => {
        const trade = JSON.parse(event.data) as TradeMessage;
        processPriceData(trade);
    };

    SYMBOLS_TO_WATCH.forEach(symbol => {
        try {
            const streamName = symbol.replace('.P', '').toLowerCase() + '@trade';
            const ws = new WebSocket(`wss://fstream.binance.com/ws/${streamName}`);
            
            ws.onmessage = callback;

            ws.onerror = (errorEvent) => {
                console.log(`WebSocket error for ${symbol}:`, JSON.stringify(errorEvent, ["message", "name", "type", "code"]));
            };
            
            sockets.push(ws);
        } catch (error) {
            console.error(`Failed to create WebSocket for ${symbol}:`, error);
        }
    });

    return () => {
        sockets.forEach(ws => ws.close());
    };
}, [isClient]);


  const handleAlertClick = (symbol: string) => { setSelectedChartSymbol(symbol); setActiveView('alert-chart'); };
  const handleSymbolClick = (symbol: string) => { setSelectedChartSymbol(symbol); setActiveView('price-chart'); };

  const handleSummarize = async () => {
    if (allAlerts.length === 0) { toast({ title: "No data to summarize", variant: "destructive" }); return; }
    setSummary({ loading: true, text: '' });
    try {
      const result = await getSummary({ alerts: allAlerts });
      setSummary({ loading: false, text: result });
    } catch (e) { setSummary({ loading: false, text: 'Failed to generate summary.' }); }
  };

  const handleToggleFavorite = (symbol: string) => { setFavorites(prev => prev.includes(symbol) ? prev.filter(s => s !== symbol) : [...prev, symbol]); };
  
  const handleScan = async () => {
      setSignalState({ loading: true, data: null, error: null });
      try {
          let result: SignalWithAnalysis[];
          if (selectedStrategy === 'ULTRA_SIGNAL') {
              const singleResult = await getTradingSignal({ symbol: selectedSignalSymbol, strategy: selectedStrategy, timeframe: selectedTimeframe });
              result = [singleResult];
          } else {
              const allResults = await getAllTradingSignalsAction({ strategy: selectedStrategy, timeframe: selectedTimeframe });
              result = allResults.signals;
          }
          setSignalState({ loading: false, data: result, error: null });

          if (result.length > 0) {
            const newSignalAlerts: Record<string, Alert[]> = {};
            const now = Date.now();

            result.forEach((signal, index) => {
                if (signal.signalType !== 'NO_SIGNAL' && signal.entry) {
                    const signalAlert: Alert = {
                        id: `signal_${now}_${index}`,
                        symbol: signal.asset,
                        percent: -9999, // Special value to identify a signal
                        old: signal.signalType === 'LONG' ? signal.entry : -signal.entry, // Use sign to denote LONG/SHORT
                        new: 0, // Not used for signals
                        time: new Date(signal.timestamp).toLocaleTimeString('en-US', { hour12: false }),
                        reason: signal.reason,
                    };
                    if (!newSignalAlerts[signal.asset]) {
                        newSignalAlerts[signal.asset] = [];
                    }
                    newSignalAlerts[signal.asset].push(signalAlert);
                }
            });

            if (Object.keys(newSignalAlerts).length > 0) {
                 setAlerts(prevAlerts => {
                    const newAlertsState = JSON.parse(JSON.stringify(prevAlerts));
                    for (const symbol in newSignalAlerts) {
                        if (newAlertsState[symbol]) {
                            newAlertsState[symbol] = [...newSignalAlerts[symbol], ...newAlertsState[symbol]];
                        } else {
                            newAlertsState[symbol] = newSignalAlerts[symbol];
                        }
                    }
                    return newAlertsState;
                });
            }
        }
        
        const foundSignalsCount = result.filter(s => s.signalType !== 'NO_SIGNAL').length;
        if (foundSignalsCount === 0) {
            toast({ title: "No Signals Found", description: `Your scan with the ${selectedStrategy} strategy did not yield any actionable trading signals.` });
        } else {
            toast({ title: "Scan Complete", description: `Found ${foundSignalsCount} new trading signal(s).` });
        }
      } catch (e: any) {
          console.error("Error generating trading signal(s):", e);
          const errorMessage = e.message || "An unknown error occurred.";
          setSignalState({ loading: false, data: null, error: errorMessage });
          toast({ title: "Error Scanning Signals", description: errorMessage, variant: "destructive" });
      }
  };

  const handleAnalyzeSignal = async (signalToAnalyze: SignalWithAnalysis) => {
      setAnalysisState({ signal: signalToAnalyze, analysisText: null, loading: true, isOpen: true });
      try {
          const analysisResult = await getSignalAnalysis(signalToAnalyze);
          setAnalysisState(prev => ({ ...prev, analysisText: analysisResult.analysis, loading: false }));
      } catch (e: any) {
          console.error("Error getting signal analysis:", e);
          toast({ title: "Analysis Failed", description: "Could not generate AI analysis for this signal.", variant: "destructive" });
          setAnalysisState({ signal: null, analysisText: null, loading: false, isOpen: false });
      }
  };
  
  const handleAnalysisDialogChange = (isOpen: boolean) => {
    if (!isOpen) {
        setAnalysisState({ signal: null, analysisText: null, loading: false, isOpen: false });
    } else {
        setAnalysisState(prev => ({ ...prev, isOpen: true }));
    }
  };

  const handleFetchNews = useCallback(async () => {
    setNewsFeed(prev => ({ ...prev, loading: true }));
    try {
        const topics = ["Meme coin hype", "Solana ecosystem", "Base chain narrative", "AI-related crypto tokens", "Upcoming token unlocks", "Influencer mentions"];
        const result = await getNewsFeed({ topics, sourceUrl: "https://www.binance.com/en/support/announcement/list/48" });
        if (result.articles.length === 0) {
          setNewsFeed({ loading: false, articles: [] });
          toast({ title: "No News Found", description: "The AI didn't find any relevant news this time. Try again later.", variant: "default" });
        } else {
          setNewsFeed({ loading: false, articles: result.articles });
        }
    } catch (error) {
        console.error("Error fetching news:", error);
        toast({ title: "Error Fetching News", description: "Could not generate news feed from AI.", variant: "destructive" });
        setNewsFeed({ loading: false, articles: [] });
    }
  }, [toast]);

  const alertChartData = useMemo(() => {
      if (!isClient || !alerts[selectedChartSymbol] || alerts[selectedChartSymbol].length < 1) return [];
      const validAlerts = alerts[selectedChartSymbol].filter(a => a.old > 0 && a.new > 0 && a.percent !== -9999);
      
      const chartPoints = validAlerts.flatMap(a => [
          { time: a.time, price: a.old },
          { time: a.time, price: a.new }
      ]);
      
      if (chartPoints.length === 0) return [];

      const sortedPoints = chartPoints.sort((a, b) => new Date(`1970/01/01 ${a.time}`).getTime() - new Date(`1970/01/01 ${b.time}`).getTime());
      
      const uniquePoints = sortedPoints.reduce((acc, current) => {
          if (!acc.find(item => item.time === current.time && item.price === current.price)) {
              acc.push(current);
          }
          return acc;
      }, [] as {time: string, price: number}[]);
      
      return uniquePoints;
  }, [alerts, selectedChartSymbol, isClient]);

  const realTimeChartData = useMemo(() => {
    if (!priceHistory[selectedChartSymbol]) return [];
    return priceHistory[selectedChartSymbol].filter(p => p.price > 0);
  }, [priceHistory, selectedChartSymbol]);

  const structuredSummaryData = useMemo(() => {
    let data = Object.entries(alerts).map(([symbol, symbolAlerts]) => ({ 
        symbol, 
        count: symbolAlerts.length, 
        alerts: symbolAlerts
            .sort((a, b) => new Date(`1970/01/01 ${b.time}`).getTime() - new Date(`1970/01/01 ${a.time}`).getTime()) 
    })).sort((a, b) => b.count - a.count);
    
    if (symbolSearch) data = data.filter(item => item.symbol.toLowerCase().includes(symbolSearch.toLowerCase()));
    
    return data;
  }, [alerts, symbolSearch]);
  
  const favoritePrices = useMemo(() => SYMBOLS_TO_WATCH.filter(s => favorites.includes(s)), [favorites]);

  if (!isClient) return <DashboardSkeleton />;

  const props = {
    summary, handleSummarize, favoritePrices, prices, onSymbolClick: handleSymbolClick, favorites, onToggleFavorite: handleToggleFavorite, structuredSummaryData, symbolSearch, setSymbolSearch, handleAlertClick,
    livePriceProps: { prices, symbolSearch, setSymbolSearch, onSymbolClick: handleSymbolClick, favorites, onToggleFavorite: handleToggleFavorite },
    alertsTabProps: { allAlerts, symbolSearch, setSymbolSearch, setAlerts, onAlertClick: handleAlertClick },
    realTimeChartProps: { title: "Real-time Price Chart", description: "Live price movements for the selected symbol.", selectedSymbol: selectedChartSymbol, onSymbolChange: setSelectedChartSymbol, chartData: realTimeChartData, noDataText: "Waiting for price data...", prices, favorites, onToggleFavorite: handleToggleFavorite, onSymbolClick: handleSymbolClick },
    alertChartProps: { title: "Alert History Chart", description: "Historical price chart based on triggered alerts.", selectedSymbol: selectedChartSymbol, onSymbolChange: setSelectedChartSymbol, chartData: alertChartData, noDataText: "Not enough alert data to display chart for this symbol.", prices, favorites, onToggleFavorite: handleToggleFavorite, onSymbolClick: handleSymbolClick },
    tradingSignalsProps: {
        signalState,
        analysisState,
        selectedStrategy,
        selectedTimeframe,
        selectedSymbol: selectedSignalSymbol,
        setSelectedStrategy,
        setSelectedTimeframe,
        setSelectedSymbol: setSelectedSignalSymbol,
        handleScan,
        handleAnalyzeSignal,
        setAnalysisState,
        handleAnalysisDialogChange,
        prices,
        favorites,
        onToggleFavorite: handleToggleFavorite,
        onSymbolClick: handleSymbolClick,
    },
    newsFeedProps: {
        newsFeed,
        fetchNews: handleFetchNews,
    }
  };

  return (
    <div className="flex h-screen bg-background">
        <AppNavigation activeView={activeView} setActiveView={setActiveView} threshold={threshold} setThreshold={setThreshold} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
            <MainContent activeView={activeView} {...props} />
        </main>
    </div>
  );
}
