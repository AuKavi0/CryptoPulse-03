
"use client";

import { useState, useEffect, useMemo, useCallback, useRef, startTransition } from 'react';
import { SYMBOLS_TO_WATCH } from "@/lib/constants";
import { getSummary, getTradingSignal, getAllTradingSignalsAction, getSignalAnalysis, getNewsFeed } from "@/app/actions";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { ArrowDown, ArrowUp, Sparkles, Search } from 'lucide-react';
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
const ALERT_COOLDOWN_MS = 60000; // 60 seconds
const PROCESSING_INTERVAL_MS = 500; // Process queue every 500ms

export type PriceData = {
  current: number;
  change: number;
  previous: number;
};

export type Alert = {
  id: string;
  symbol: string;
  percent: number;
  old: number;
  new: number;
  time: string;
};

type BinanceKlinesResponse = (string | number)[][];

type BookTickerStream = {
    stream: string;
    data: BookTicker;
};

type BookTicker = {
    s: string; // symbol
    b: string; // best bid price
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
    if (price === null) return 'N/A';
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
        <div className="space-y-6">
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                <Card className="lg:col-span-2">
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
                        <CardTitle>Favorite Assets</CardTitle>
                        <CardDescription>Your pinned assets for quick access.</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {favoritePrices.length > 0 ? (
                            <LivePriceList prices={prices} symbolSearch="" setSymbolSearch={() => {}} onSymbolClick={onSymbolClick} favorites={favorites} onToggleFavorite={onToggleFavorite} filterFavorites={true} />
                        ) : (
                            <div className="text-center text-muted-foreground py-10 border rounded-md"><p>Star assets from the "Live Prices" list to see them here.</p></div>
                        )}
                    </CardContent>
                </Card>
            </div>
            <Card>
                <CardHeader>
                    <CardTitle>Alerts Summary</CardTitle>
                    <CardDescription>Most frequent alerts. Click symbol to see its alert history chart.</CardDescription>
                    <div className="relative pt-2">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input placeholder="Search summarized alerts..." className="pl-9" value={symbolSearch} onChange={(e) => setSymbolSearch(e.target.value)} />
                    </div>
                </CardHeader>
                <CardContent>
                    <ScrollArea className="h-[40vh]">
                        {structuredSummaryData.length === 0 ? (
                            <div className="text-center text-muted-foreground py-10 border rounded-md">{symbolSearch ? `No symbols matching "${symbolSearch}"` : "No alerts triggered yet."}</div>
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
                                                {alerts.map((alert, index) => (
                                                    <div key={`${alert.id}-${index}`} className="flex justify-between items-center">
                                                        <div className="flex items-center gap-2"><span>{alert.time}:</span><span className={cn("font-semibold flex items-center", alert.percent > 0 ? 'text-green-500' : 'text-red-500')}>{alert.percent > 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}{alert.percent.toFixed(2)}%</span></div>
                                                        <span className="text-muted-foreground text-xs">(${formatPriceFixed(alert.old)} → ${formatPriceFixed(alert.new)})</span>
                                                    </div>
                                                ))}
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

  const previousPricesRef = useRef<Record<string, number>>({});
  const lastAlertTimestampsRef = useRef<Record<string, number>>({});
  const thresholdRef = useRef(threshold);
  const dataQueueRef = useRef<BookTicker[]>([]);
  const wsRef = useRef<WebSocket | null>(null);


  useEffect(() => {
    thresholdRef.current = threshold;
  }, [threshold]);
  
  useEffect(() => { setIsClient(true); }, []);
  
  const allAlerts = useMemo(() => Object.values(alerts).flat(), [alerts]);

  const handleToastClick = useCallback((symbol: string) => {
    startTransition(() => {
      setSelectedChartSymbol(symbol);
      setActiveView('alerts');
    });
  }, []);

  const processPriceData = useCallback((data: BookTicker) => {
      dataQueueRef.current.push(data);
  }, []); 

  // Centralized state update and alert processing loop
  useEffect(() => {
    if (!isClient) return;

    const intervalId = setInterval(() => {
      if (dataQueueRef.current.length === 0) return;

      const itemsToProcess = dataQueueRef.current.splice(0, dataQueueRef.current.length);
      const newAlerts: Alert[] = [];
      
      startTransition(() => {
        setPrices(prevPrices => {
            const updatedPrices = { ...prevPrices };
            const updatedHistory: Record<string, {time: string, price: number}[]> = {};

            itemsToProcess.forEach(item => {
                const symbol = item.s + '.P';
                if (!SYMBOLS_TO_WATCH.includes(symbol)) return;

                const newPrice = parseFloat(item.b);
                const currentTime = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
                
                const oldPriceForCalc = updatedPrices[symbol]?.current ?? previousPricesRef.current[symbol];
                
                const change = oldPriceForCalc ? ((newPrice - oldPriceForCalc) / oldPriceForCalc) * 100 : 0;
                
                updatedPrices[symbol] = {
                    current: newPrice,
                    change: change,
                    previous: oldPriceForCalc ?? newPrice,
                };

                // Batch history updates
                if (!updatedHistory[symbol]) updatedHistory[symbol] = priceHistory[symbol] ? [...priceHistory[symbol]] : [];
                updatedHistory[symbol].push({ time: currentTime, price: newPrice });
                if (updatedHistory[symbol].length > MAX_HISTORY_POINTS) {
                    updatedHistory[symbol].shift();
                }

                // Alert logic
                const oldPriceForAlert = previousPricesRef.current[symbol];
                if (oldPriceForAlert && oldPriceForAlert !== newPrice) {
                    const changePercent = ((newPrice - oldPriceForAlert) / oldPriceForAlert) * 100;
                    const now = Date.now();
                    const lastAlertTime = lastAlertTimestampsRef.current[symbol] || 0;

                    if (Math.abs(changePercent) >= thresholdRef.current && (now - lastAlertTime > ALERT_COOLDOWN_MS)) {
                        lastAlertTimestampsRef.current[symbol] = now;
                        const newAlert = {
                            id: `${symbol}_${now}_${Math.random()}`,
                            symbol,
                            percent: changePercent,
                            old: oldPriceForAlert,
                            new: newPrice,
                            time: currentTime,
                        };
                        newAlerts.push(newAlert);
                    }
                }
                previousPricesRef.current[symbol] = newPrice;
            });

            if(Object.keys(updatedHistory).length > 0) {
                setPriceHistory(prevHistory => {
                    const newHistory = {...prevHistory};
                    for(const symbol in updatedHistory) {
                        newHistory[symbol] = updatedHistory[symbol];
                    }
                    return newHistory;
                });
            }
            
            if (newAlerts.length > 0) {
                setAlerts(prevAlerts => {
                    const nextAlertsState = { ...prevAlerts };
                    newAlerts.forEach(alert => {
                        if (!nextAlertsState[alert.symbol]) {
                            nextAlertsState[alert.symbol] = [];
                        }
                        const lastAlert = nextAlertsState[alert.symbol][0];
                        if (!lastAlert || lastAlert.old !== alert.old || lastAlert.new !== alert.new) {
                            nextAlertsState[alert.symbol].unshift(alert);
                        }
                    });
                    return nextAlertsState;
                });
            }
            return updatedPrices;
        });
      });
      
      if (newAlerts.length > 0) {
        newAlerts.forEach(alert => {
          toast({
            title: `🚨 Price Alert: ${alert.symbol.replace('.P', '')}`,
            description: `Change of ${alert.percent.toFixed(2)}% detected.`,
            onClick: () => handleToastClick(alert.symbol)
          });
        });
      }

    }, PROCESSING_INTERVAL_MS);

    return () => clearInterval(intervalId);

  }, [isClient, priceHistory, toast, handleToastClick]);

  const fetchInitialHistory = useCallback(async () => {
    const initialHistory: Record<string, { time: string; price: number }[]> = {};
    const initialPrices: Record<string, PriceData> = {};
    for (let i = 0; i < SYMBOLS_TO_WATCH.length; i += HISTORY_FETCH_BATCH_SIZE) {
        const batch = SYMBOLS_TO_WATCH.slice(i, i + HISTORY_FETCH_BATCH_SIZE);
        const results = await Promise.all(batch.map(async (symbol) => {
            try {
                const apiSymbol = symbol.replace('.P', '');
                const response = await fetch(`/api/binance/fapi/v1/klines?symbol=${apiSymbol}&interval=1m&limit=60`);
                if (!response.ok) return null;
                const data: BinanceKlinesResponse = await response.json();
                const historyData = data.map(d => ({ time: new Date(d[0] as number).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }), price: Number(d[4]) }));
                const currentPrice = historyData.length > 0 ? historyData[historyData.length - 1].price : 0;
                return { symbol, historyData, currentPrice };
            } catch (error) { return null; }
        }));
        results.forEach(result => { 
            if (result) {
                initialHistory[result.symbol] = result.historyData;
                const priceData = { current: result.currentPrice, change: 0, previous: result.currentPrice };
                initialPrices[result.symbol] = priceData;
                previousPricesRef.current[result.symbol] = result.currentPrice;
            }
        });
        setPriceHistory(prev => ({...prev, ...initialHistory}));
        setPrices(prev => ({...prev, ...initialPrices}));
    }
  }, []);

  useEffect(() => {
    if (!isClient) return;
    try {
        const savedAlerts = localStorage.getItem('cryptoPulseAlerts');
        if (savedAlerts) {
            const parsedAlerts = JSON.parse(savedAlerts);
            setAlerts(parsedAlerts);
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

    if (wsRef.current) {
        console.log("DIAGNOSTIC: Closing previous WebSocket connection.");
        wsRef.current.close();
    }

    const streams = SYMBOLS_TO_WATCH.map(s => `${s.replace('.P', '').toLowerCase()}@bookTicker`).join('/');
    const wsUrl = `wss://fstream.binance.com/stream?streams=${streams}`;
    
    console.log("DIAGNOSTIC: Attempting to connect to WebSocket:", wsUrl);
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
        console.log("DIAGNOSTIC: ✅ WebSocket Connected!");
    };

    ws.onmessage = (event) => {
        try {
            const message: BookTickerStream = JSON.parse(event.data);
            if (!message.data || !message.data.s) {
                console.log("DIAGNOSTIC: Received message, but it is not in the expected format:", message);
                return;
            }
            // This is the wrapped message from a combined stream
            // The actual data is in message.data
            processPriceData(message.data);
        } catch (error) {
            console.error("DIAGNOSTIC: Error parsing WebSocket message:", error);
            console.log("DIAGNOSTIC: Raw message data:", event.data);
        }
    };

    ws.onerror = (event) => {
        console.error("DIAGNOSTIC: ❌ WebSocket Error:", event);
    };
    
    ws.onclose = (event) => {
        console.log("DIAGNOSTIC: WebSocket connection closed:", event);
        if (wsRef.current === ws) { 
            wsRef.current = null;
        }
    };

    return () => {
        if (wsRef.current) {
            console.log("DIAGNOSTIC: Closing WebSocket connection on cleanup.");
            wsRef.current.close();
            wsRef.current = null;
        }
    };
}, [isClient, processPriceData]);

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
          if (result.length === 0 || (result.length === 1 && result[0].signalType === 'NO_SIGNAL')) {
              toast({ title: "No Signals Found", description: `Your scan with the ${selectedStrategy} strategy did not yield any actionable trading signals.` });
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
        // This case is handled by handleAnalyzeSignal, but we can ensure isOpen is true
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
      const chartPoints = alerts[selectedChartSymbol].flatMap(a => [
          { time: a.time, price: a.old },
          { time: a.time, price: a.new }
      ]);
      const sortedPoints = chartPoints.sort((a, b) => new Date(`1970/01/01 ${a.time}`).getTime() - new Date(`1970/01/01 ${b.time}`).getTime());
      const uniquePoints = sortedPoints.reduce((acc, current) => {
          if (!acc.find(item => item.time === current.time && item.price === current.price)) {
              acc.push(current);
          }
          return acc;
      }, [] as {time: string, price: number}[]);
      
      return uniquePoints;
  }, [alerts, selectedChartSymbol, isClient]);

  const realTimeChartData = useMemo(() => priceHistory[selectedChartSymbol] || [], [priceHistory, selectedChartSymbol]);

  const structuredSummaryData = useMemo(() => {
    let data = Object.entries(alerts).map(([symbol, symbolAlerts]) => ({ symbol, count: symbolAlerts.length, alerts: symbolAlerts.sort((a, b) => new Date(`1970/01/01 ${b.time}`).getTime() - new Date(`1970/01/01 ${a.time}`).getTime()) })).sort((a, b) => b.count - a.count);
    if (symbolSearch) data = data.filter(item => item.symbol.toLowerCase().includes(symbolSearch.toLowerCase()));
    return data;
  }, [alerts, symbolSearch]);
  
  const favoritePrices = useMemo(() => SYMBOLS_TO_WATCH.filter(s => favorites.includes(s)), [favorites]);

  if (!isClient) return <DashboardSkeleton />;

  const props = {
    summary, handleSummarize, favoritePrices, prices, onSymbolClick: handleSymbolClick, favorites, onToggleFavorite: handleToggleFavorite, structuredSummaryData, symbolSearch, setSymbolSearch, handleAlertClick,
    livePriceProps: { prices, symbolSearch, setSymbolSearch, onSymbolClick: handleSymbolClick, favorites, onToggleFavorite: handleToggleFavorite },
    alertsTabProps: { allAlerts, symbolSearch, setSymbolSearch, setAlerts, onAlertClick: handleAlertClick },
    realTimeChartProps: { title: "Real-time Price Chart", description: "Live price movements for the selected symbol.", selectedSymbol: selectedChartSymbol, onSymbolChange: setSelectedChartSymbol, chartData: realTimeChartData, noDataText: "Waiting for price data..." },
    alertChartProps: { title: "Alert History Chart", description: "Historical price chart based on triggered alerts.", selectedSymbol: selectedChartSymbol, onSymbolChange: setSelectedChartSymbol, chartData: alertChartData, noDataText: "Not enough alert data to display chart." },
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
        handleAnalysisDialogChange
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
