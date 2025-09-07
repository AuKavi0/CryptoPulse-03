

"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { SYMBOLS_TO_WATCH } from "@/lib/constants";
import { getSummary, getNewsFeed, getAllTradingSignals } from "@/app/actions";
import { type GenerateNewsFeedOutput, type NewsArticle } from '@/ai/flows/generate-news-feed';
import { type GenerateTradingSignalOutput } from '@/ai/flows/generate-trading-signal';


import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Icons } from "@/components/icons";
import { AlertCircle, ArrowDown, ArrowUp, LineChart, Sparkles, Trash2, Bot, Bell, Newspaper, Clock, Building2, Search, BarChart, TrendingUp, Target, ShieldX } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig } from '@/components/ui/chart';
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Input } from '@/components/ui/input';
import { Combobox } from '@/components/ui/combobox';
import { Badge } from '@/components/ui/badge';

const MAX_HISTORY_POINTS = 720; // Approx 1 hour of data at 5s intervals


type PriceData = {
  current: number;
  change: number;
  previous: number;
};

type Alert = {
  id: string; // Unique ID
  percent: number;
  old: number;
  new: number;
  time: string;
};

type BinanceTickerResponse = {
    symbol: string;
    price: string;
}[];

type BinanceKlinesResponse = (string | number)[][];


type AllSignalsState = {
    loading: boolean;
    data: GenerateTradingSignalOutput[] | null;
    error: string | null;
};

const chartConfig = {
  price: {
    label: "Price",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;

const formatPrice = (price: number) => {
    if (price < 10) {
      return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
    }
    return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const formatPriceFixed = (price: number | null) => {
    if (price === null) return 'N/A';
    if (price < 10) {
        return price.toFixed(6);
    }
    return price.toFixed(2);
}

export function Dashboard() {
  const { toast } = useToast();
  const [prices, setPrices] = useState<Record<string, PriceData>>({});
  const [alerts, setAlerts] = useState<Record<string, Alert[]>>({});
  const [threshold, setThreshold] = useState(0.5);
  const [summary, setSummary] = useState<{ loading: boolean; text: string }>({ loading: false, text: '' });
  const [selectedChartSymbol, setSelectedChartSymbol] = useState(SYMBOLS_TO_WATCH[0]);
  const [isClient, setIsClient] = useState(false);
  const [activeTab, setActiveTab] = useState('daily-summary');
  const lastAlertCountRef = useRef(0);
  const [newsFeed, setNewsFeed] = useState<{ loading: boolean, articles: NewsArticle[] }>({ loading: false, articles: [] });
  const [symbolSearch, setSymbolSearch] = useState("");
  const [priceHistory, setPriceHistory] = useState<Record<string, { time: string; price: number }[]>>({});
  const [allSignals, setAllSignals] = useState<AllSignalsState>({ loading: false, data: null, error: null });


  const fetchNews = useCallback(async () => {
    setNewsFeed({ loading: true, articles: [] });
    try {
        const topics = ["Federal Reserve Board", "Bureau of Labor Statistics (BLS)", "Federal Reserve Economic Data", "US economic policy", "inflation data", "employment rates"];
        const result = await getNewsFeed({ topics });
        setNewsFeed({ loading: false, articles: result.articles });
    } catch (error) {
        console.error("Error fetching news:", error);
        toast({
            title: "Error Fetching News",
            description: "Could not generate news feed from AI.",
            variant: "destructive",
        });
        setNewsFeed({ loading: false, articles: [] });
    }
  }, [toast]);
  
  const processPriceData = useCallback((data: BinanceTickerResponse) => {
    const currentTime = new Date().toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });

    setPrices(prevPrices => {
        const nextPrices = { ...prevPrices };
        for (const ticker of data) {
            const symbol = ticker.symbol + '.P';
            if (SYMBOLS_TO_WATCH.includes(symbol)) {
                const newPrice = parseFloat(ticker.price);
                const oldPriceData = prevPrices[symbol];
                const oldPrice = oldPriceData ? oldPriceData.current : newPrice;

                if (oldPrice !== newPrice) {
                    const priceChange = ((newPrice - oldPrice) / oldPrice) * 100;
                    nextPrices[symbol] = { current: newPrice, change: priceChange, previous: oldPrice };
                } else if (!oldPriceData) {
                    nextPrices[symbol] = { current: newPrice, change: 0, previous: newPrice };
                }
            }
        }
        return nextPrices;
    });

    setPriceHistory(prevHistory => {
        const nextHistory = { ...prevHistory };
        for (const ticker of data) {
            const symbol = ticker.symbol + '.P';
            if (SYMBOLS_TO_WATCH.includes(symbol)) {
                const newPrice = parseFloat(ticker.price);
                if (!nextHistory[symbol]) {
                    nextHistory[symbol] = [];
                }
                nextHistory[symbol].push({ time: currentTime, price: newPrice });
                if (nextHistory[symbol].length > MAX_HISTORY_POINTS) {
                    nextHistory[symbol].shift();
                }
            }
        }
        return nextHistory;
    });
  }, []);

  // Effect for generating alerts based on price changes
  useEffect(() => {
      const newGeneratedAlerts: { symbol: string; alert: Alert }[] = [];
      const currentTime = new Date().toLocaleTimeString('en-US', {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
      });

      for (const symbol in prices) {
          const priceData = prices[symbol];
          if (priceData.previous !== priceData.current && Math.abs(priceData.change) >= threshold) {
              const newAlert: Alert = {
                  id: `${symbol}_${new Date().toISOString()}_${Math.random()}`,
                  percent: priceData.change,
                  old: priceData.previous,
                  new: priceData.current,
                  time: currentTime,
              };
              newGeneratedAlerts.push({ symbol, alert: newAlert });
          }
      }

      if (newGeneratedAlerts.length > 0) {
          setAlerts(prevAlerts => {
              const updatedAlerts = { ...prevAlerts };
              newGeneratedAlerts.forEach(({ symbol, alert }) => {
                  if (!updatedAlerts[symbol]) {
                      updatedAlerts[symbol] = [];
                  }
                  // Prevent adding an identical alert (same old and new price)
                  const lastAlert = updatedAlerts[symbol][0];
                  if (!lastAlert || lastAlert.old !== alert.old || lastAlert.new !== alert.new) {
                      updatedAlerts[symbol].unshift(alert);
                  }
              });
              return updatedAlerts;
          });
      }
  }, [prices, threshold]);



  const fetchPrices = useCallback(async () => {
    try {
      const symbolsParam = JSON.stringify(SYMBOLS_TO_WATCH.map(s => s.replace('.P', '')));
      const response = await fetch(`https://fapi.binance.com/fapi/v1/ticker/price?symbols=${symbolsParam}`);
      if (!response.ok) {
        throw new Error('Failed to fetch prices from Binance API');
      }
      const data: BinanceTickerResponse = await response.json();
      processPriceData(data);
    } catch (error) {
      console.error(error);
      toast({
        title: "Error Fetching Prices",
        description: "Could not fetch data from Binance API.",
        variant: "destructive",
      });
    }
  }, [processPriceData, toast]);

    const fetchInitialHistory = useCallback(async () => {
        console.log("Fetching initial 1-hour history for all symbols...");
        const historyPromises = SYMBOLS_TO_WATCH.map(async (symbol) => {
            try {
                const apiSymbol = symbol.replace('.P', '');
                // Fetch 1-minute klines for the last hour (60 points)
                const response = await fetch(`https://fapi.binance.com/fapi/v1/klines?symbol=${apiSymbol}&interval=1m&limit=60`);
                if (!response.ok) return { symbol, data: [] };

                const data: BinanceKlinesResponse = await response.json();
                const history = data.map(d => ({
                    time: new Date(d[0] as number).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }),
                    price: Number(d[4]), // Closing price
                }));
                return { symbol, data: history };
            } catch (error) {
                console.warn(`Could not fetch initial history for ${symbol}`, error);
                return { symbol, data: [] };
            }
        });

        const results = await Promise.all(historyPromises);
        const initialHistory: Record<string, { time: string; price: number }[]> = {};
        for (const result of results) {
            if (result) {
                initialHistory[result.symbol] = result.data;
            }
        }
        setPriceHistory(initialHistory);
        console.log("Initial history fetched and set.");
    }, []);

  
  useEffect(() => {
    setIsClient(true);
    try {
        const savedAlerts = localStorage.getItem('cryptoPulseAlerts');
        if (savedAlerts) {
            const parsedAlerts = JSON.parse(savedAlerts);
            // Ensure every loaded alert has a unique ID
            Object.keys(parsedAlerts).forEach(symbol => {
                if (Array.isArray(parsedAlerts[symbol])) {
                    parsedAlerts[symbol].forEach((alert: Alert) => {
                        if (!alert.id) {
                            alert.id = `${symbol}_${new Date().toISOString()}_${Math.random()}`;
                        }
                    });
                }
            });
            setAlerts(parsedAlerts);
        }
    } catch (error) {
        console.error("Failed to load alerts from localStorage:", error);
    }
  }, []);

  const allAlerts = useMemo(() => {
    return Object.entries(alerts).flatMap(([symbol, symbolAlerts]) =>
      symbolAlerts.map(alert => ({ ...alert, symbol }))
    );
  }, [alerts]);

  const showToast = useCallback((...args: Parameters<typeof toast>) => {
    toast(...args);
  }, [toast]);

  // Save alerts to localStorage whenever they change
  useEffect(() => {
    if (isClient) {
        try {
            localStorage.setItem('cryptoPulseAlerts', JSON.stringify(alerts));
        } catch (error) {
            console.error("Failed to save alerts to localStorage:", error);
        }
    }
  }, [alerts, isClient]);

    useEffect(() => {
        if (!isClient) return;

        // Fetch initial history once, then start the 5-second polling for live prices.
        fetchInitialHistory();
        
        const interval = setInterval(fetchPrices, 5000);
        return () => clearInterval(interval);
    }, [isClient, fetchInitialHistory, fetchPrices]);

  const handleAlertClick = (symbol: string) => {
    setSelectedChartSymbol(symbol);
    setActiveTab('price-history');
  };
  
  const handleSymbolClick = (symbol: string) => {
    setSelectedChartSymbol(symbol);
    setActiveTab('real-time-chart');
  };

  const handleToastClick = useCallback((symbol: string) => {
    setSelectedChartSymbol(symbol);
    setActiveTab('alerts');
  }, []);

  useEffect(() => {
    const totalAlerts = allAlerts.length;
    if (totalAlerts > lastAlertCountRef.current) {
        const latestAlert = allAlerts.sort((a, b) => new Date(`1970/01/01 ${b.time}`).getTime() - new Date(`1970/01/01 ${a.time}`).getTime())[0];
        if(latestAlert) {
            showToast({
                title: `🚨 Price Alert: ${latestAlert.symbol}`,
                description: `Change of ${latestAlert.percent.toFixed(2)}% detected.`,
                variant: "default",
                onClick: () => {
                  handleToastClick(latestAlert.symbol);
                }
            });
        }
    }
    lastAlertCountRef.current = totalAlerts;
  }, [allAlerts, showToast, handleToastClick]);

  const handleSummarize = async () => {
    if (allAlerts.length === 0) {
      toast({
        title: "No data to summarize",
        description: `No alerts have been recorded yet.`,
        variant: "destructive",
      });
      return;
    }

    setSummary({ loading: true, text: '' });

    try {
      const summaryText = await getSummary({
        alerts: allAlerts,
      });
      setSummary({ loading: false, text: summaryText });
    } catch (error) {
      console.error("Error generating summary:", error);
      setSummary({ loading: false, text: 'Failed to generate summary.' });
    }
  };
  
  const filteredAlerts = useMemo(() => {
    let alertsToFilter = allAlerts;
    
    // Filter by the search term
    if (symbolSearch) {
      alertsToFilter = alertsToFilter.filter(alert =>
        alert.symbol.toLowerCase().includes(symbolSearch.toLowerCase())
      );
    }
    
    return alertsToFilter.sort((a, b) => new Date(`1970/01/01 ${b.time}`).getTime() - new Date(`1970/01/01 ${a.time}`).getTime());
  }, [alerts, allAlerts, symbolSearch]);
  
  const alertChartData = useMemo(() => {
    const symbolAlerts = alerts[selectedChartSymbol] || [];
    if (symbolAlerts.length < 2) return [];
  
    const pricePoints = symbolAlerts
      .flatMap(alert => [
        { time: alert.time, price: alert.old },
        { time: alert.time, price: alert.new }
      ])
      .sort((a, b) => new Date(`1970/01/01 ${a.time}`).getTime() - new Date(`1970/01/01 ${b.time}`).getTime());

    const uniquePricePoints = Array.from(new Map(pricePoints.map(p => [p.time, p])).values());

    return uniquePricePoints;

  }, [alerts, selectedChartSymbol]);

  const realTimeChartData = useMemo(() => {
    return priceHistory[selectedChartSymbol] || [];
  }, [priceHistory, selectedChartSymbol]);

  const structuredSummaryData = useMemo(() => {
    const groupedBySymbol = Object.entries(alerts).reduce((acc, [symbol, symbolAlerts]) => {
      acc[symbol] = symbolAlerts.map(alert => ({...alert, symbol}));
      return acc;
    }, {} as Record<string, (Alert & {symbol: string})[]>);

    return Object.entries(groupedBySymbol)
      .map(([symbol, symbolAlerts]) => ({
        symbol,
        count: symbolAlerts.length,
        alerts: symbolAlerts.sort((a,b) => new Date(`1970/01/01 ${b.time}`).getTime() - new Date(`1970/01/01 ${a.time}`).getTime())
      }))
      .sort((a, b) => b.count - a.count);
  }, [alerts]);


  const filteredSymbols = useMemo(() => {
    return SYMBOLS_TO_WATCH.filter(symbol => 
      symbol.toLowerCase().includes(symbolSearch.toLowerCase())
    );
  }, [symbolSearch]);

  const chartComboboxItems = useMemo(() => {
      return SYMBOLS_TO_WATCH.map(symbol => ({
          value: symbol,
          label: symbol.replace('.P', '')
      }));
  }, []);

  const handleScanAllSignals = async () => {
    setAllSignals({ loading: true, data: null, error: null });
    try {
        const results = await getAllTradingSignals();
        setAllSignals({ loading: false, data: results, error: null });
    } catch (e: any) {
        console.error("Error generating trading signals:", e);
        setAllSignals({ loading: false, data: null, error: e.message || "An unknown error occurred." });
        toast({
            title: "Error Scanning Signals",
            description: e.message || "Could not scan for trading signals.",
            variant: "destructive"
        });
    }
  };


  return (
      <div className="flex flex-col min-h-screen bg-background">
        <header className="sticky top-0 z-10 flex flex-col sm:flex-row justify-between items-start sm:items-stretch gap-4 p-4 sm:p-6 border-b bg-background/80 backdrop-blur-sm">
            <div className="flex items-center gap-3">
                <Icons.logo className="h-8 w-8 text-primary" />
                <h1 className="text-3xl font-bold text-foreground">Crypto Pulse</h1>
            </div>
            <div className="flex w-full sm:w-auto items-stretch sm:items-center justify-end gap-2">
                <Sheet>
                    <SheetTrigger asChild>
                        <Button variant="outline" className="aspect-square">
                            <TrendingUp className="h-5 w-5" />
                            <span className="sr-only">Open Trading Signal Generator</span>
                        </Button>
                    </SheetTrigger>
                    <SheetContent className="w-full sm:max-w-2xl">
                        <SheetHeader>
                            <SheetTitle>Trading Signal Generator</SheetTitle>
                            <SheetDescription>
                                Scan all monitored symbols for potential bullish (LONG) or bearish (SHORT) signals based on technical indicators.
                            </SheetDescription>
                        </SheetHeader>
                        <div className="py-4">
                            <Button onClick={handleScanAllSignals} disabled={allSignals.loading} className="w-full">
                                {allSignals.loading ? "Scanning for Signals..." : <><Search className="mr-2 h-4 w-4" /> Scan All Symbols</>}
                            </Button>
                        </div>
                         <ScrollArea className="h-[calc(100vh-200px)]">
                            {allSignals.loading ? (
                                 <div className="flex items-center justify-center py-10">
                                     <p className="text-muted-foreground">Scanning market data for all symbols... This may take a minute.</p>
                                 </div>
                            ) : allSignals.error ? (
                                <div className="text-center text-destructive py-10 border border-destructive/50 rounded-md">
                                    <p>Error: {allSignals.error}</p>
                                </div>
                            ) : allSignals.data ? (
                                allSignals.data.length > 0 ? (
                                    <div className="space-y-4">
                                    {allSignals.data.map((signal) => (
                                        <Card key={signal.asset} className={cn(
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
                                                        {signal.signalType.replace('_', ' ')}
                                                    </Badge>
                                                </CardTitle>
                                                <CardDescription className={cn(
                                                    signal.signalType === "LONG" && "text-green-400",
                                                    signal.signalType === "SHORT" && "text-red-400",
                                                )}>{signal.reason}</CardDescription>
                                            </CardHeader>
                                            {signal.signalType !== "NO_SIGNAL" && (
                                                <>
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
                                                </>
                                            )}
                                        </Card>
                                    ))}
                                    </div>

                                ) : (
                                    <div className="text-center text-sm text-muted-foreground py-10 w-full border rounded-md">
                                        No active signals found after scanning all symbols.
                                    </div>
                                )
                            ) : (
                                <div className="text-center text-sm text-muted-foreground py-10 w-full border rounded-md">
                                    Click "Scan All Symbols" to search for trading signals.
                                </div>
                            )}
                        </ScrollArea>
                    </SheetContent>
                </Sheet>

                <Sheet onOpenChange={(open) => open && fetchNews()}>
                    <SheetTrigger asChild>
                        <Button variant="outline" className="aspect-square">
                            <Bell className="h-5 w-5" />
                            <span className="sr-only">Open News Feed</span>
                        </Button>
                    </SheetTrigger>
                    <SheetContent className="w-full sm:max-w-md">
                        <SheetHeader>
                            <SheetTitle>Financial News Feed</SheetTitle>
                            <SheetDescription>
                                AI-generated news summaries from sources like Bloomberg, based on economic indicators.
                            </SheetDescription>
                        </SheetHeader>
                        <ScrollArea className="h-[calc(100vh-120px)] mt-4 pr-4">
                            {newsFeed.loading ? (
                                <div className="space-y-6">
                                    {[...Array(3)].map((_, i) => (
                                        <div key={i} className="space-y-2">
                                            <Skeleton className="h-5 w-4/5" />
                                            <Skeleton className="h-4 w-1/2" />
                                            <Skeleton className="h-16 w-full" />
                                        </div>
                                    ))}
                                </div>
                            ) : newsFeed.articles.length > 0 ? (
                                <div className="space-y-6">
                                    {newsFeed.articles.map((article, index) => (
                                        <div key={index} className="space-y-2 border-b pb-4">
                                            <h3 className="font-semibold text-lg">{article.headline}</h3>
                                            <div className="flex items-center text-xs text-muted-foreground gap-4">
                                                <div className="flex items-center gap-1.5">
                                                    <Building2 className="h-3 w-3" />
                                                    <span>{article.source}</span>
                                                </div>
                                                <div className="flex items-center gap-1.5">
                                                    <Clock className="h-3 w-3" />
                                                    <span>{article.publishedDate}</span>
                                                </div>
                                            </div>
                                            <p className="text-sm text-foreground/80">{article.summary}</p>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-center text-muted-foreground py-10">
                                    <p>No news available. Try refreshing.</p>
                                </div>
                            )}
                        </ScrollArea>
                    </SheetContent>
                </Sheet>

                <Card className="sm:min-w-[300px] shadow-none">
                    <CardHeader className="p-3">
                        <Label htmlFor="threshold-slider" className="text-sm font-medium flex items-center gap-2">
                            <AlertCircle className="h-4 w-4" />
                            Alert Threshold: <span className="text-primary font-bold">{threshold.toFixed(1)}%</span>
                        </Label>
                    </CardHeader>
                    <CardContent className="p-3 pt-0">
                        <Slider
                            id="threshold-slider"
                            min={0.1}
                            max={10}
                            step={0.1}
                            value={[threshold]}
                            onValueChange={(value) => setThreshold(value[0])}
                        />
                    </CardContent>
                </Card>
            </div>
        </header>

        <main className="flex-grow p-4 sm:p-6 lg:p-8">
            <div className="grid grid-cols-1 lg:grid-cols-3 xl:grid-cols-4 gap-6 h-full">
                
                <div className="lg:col-span-1 xl:col-span-1 h-full">
                    <Card className="h-full flex flex-col">
                        <CardHeader>
                            <CardTitle>Live Prices</CardTitle>
                            <CardDescription>Monitoring {SYMBOLS_TO_WATCH.length} symbols.</CardDescription>
                            <div className="relative pt-2">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Search symbols..."
                                    className="pl-9"
                                    value={symbolSearch}
                                    onChange={(e) => setSymbolSearch(e.target.value)}
                                />
                            </div>
                        </CardHeader>
                        <CardContent className="flex-grow p-0">
                            <ScrollArea className="h-[calc(100vh-295px)]">
                                <div className="grid grid-cols-1 gap-4 p-6 pt-0">
                                    {filteredSymbols.map(symbol => (
                                        <Card 
                                            key={symbol} 
                                            className="bg-card/50 cursor-pointer hover:bg-muted transition-colors"
                                            onClick={() => handleSymbolClick(symbol)}
                                        >
                                            <CardHeader className="flex flex-row items-center justify-between pb-2">
                                                <CardTitle className="text-base">{symbol.replace('.P', '')}</CardTitle>
                                                <span className={cn(
                                                    "text-xs flex items-center font-semibold",
                                                    (prices[symbol]?.change || 0) > 0 ? 'text-green-500' : (prices[symbol]?.change || 0) < 0 ? 'text-red-500' : 'text-muted-foreground'
                                                )}>
                                                    {(prices[symbol]?.change || 0) > 0 ? <ArrowUp className="h-3 w-3 mr-1" /> : (prices[symbol]?.change || 0) < 0 ? <ArrowDown className="h-3 w-3 mr-1" /> : null}
                                                    {(prices[symbol]?.change || 0).toFixed(2)}%
                                                </span>
                                            </CardHeader>
                                            <CardContent>
                                                <div className="text-xl font-bold">
                                                    {prices[symbol]?.current ? `$${formatPrice(prices[symbol].current)}` : <Skeleton className="h-6 w-24" />}
                                                </div>
                                            </CardContent>
                                        </Card>
                                    ))}
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </Card>
                </div>

                <div className="lg:col-span-2 xl:col-span-3">
                   <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                      <TabsList className="grid w-full grid-cols-5">
                        <TabsTrigger value="daily-summary"><Newspaper className="mr-2 h-4 w-4" /> Daily Summary</TabsTrigger>
                        <TabsTrigger value="ai-summary"><Bot className="mr-2 h-4 w-4" /> AI Summary</TabsTrigger>
                        <TabsTrigger value="real-time-chart"><LineChart className="mr-2 h-4 w-4" /> Real-time Chart</TabsTrigger>
                        <TabsTrigger value="price-history"><BarChart className="mr-2 h-4 w-4" /> Alert History Chart</TabsTrigger>
                        <TabsTrigger value="alerts"><Bell className="mr-2 h-4 w-4" /> Price Alerts</TabsTrigger>
                      </TabsList>
                      <TabsContent value="daily-summary">
                        <Card>
                            <CardHeader>
                                <CardTitle>Daily Price Change Summary</CardTitle>
                                <CardDescription>Sorted by most frequent alerts. Click to see alert-based price history.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <ScrollArea className="h-[calc(100vh-320px)]">
                                {structuredSummaryData.length === 0 ? (
                                    <div className="text-center text-muted-foreground py-10 border rounded-md">No alerts triggered yet.</div>
                                ) : (
                                    <div className="space-y-4">
                                    {structuredSummaryData.map(({ symbol, count, alerts }) => (
                                        <div 
                                            key={symbol}
                                            className="p-4 rounded-lg hover:bg-muted cursor-pointer transition-colors"
                                            onClick={() => handleAlertClick(symbol)}
                                        >
                                          <h3 className="font-bold">
                                              {symbol.replace('.P', '')} ({count} alerts)
                                          </h3>
                                          <hr className="my-2 border-dashed" />
                                          <div className="space-y-2 text-sm">
                                              {alerts.sort((a,b) => new Date(`1970/01/01 ${a.time}`).getTime() - new Date(`1970/01/01 ${b.time}`).getTime()).map((alert) => (
                                                  <div key={alert.id} className="flex justify-between items-center">
                                                      <div className="flex items-center gap-2">
                                                          <span>{alert.time}:</span>
                                                          <span className={cn(
                                                              "font-semibold flex items-center",
                                                              alert.percent > 0 ? 'text-green-500' : 'text-red-500'
                                                          )}>
                                                            {alert.percent > 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                                                            {alert.percent.toFixed(2)}%
                                                          </span>
                                                      </div>
                                                      <span className="text-muted-foreground text-xs">
                                                          (${formatPriceFixed(alert.old)} → ${formatPriceFixed(alert.new)})
                                                      </span>
                                                  </div>
                                              ))}
                                          </div>
                                        </div>
                                    ))}
                                    </div>
                                )}
                                </ScrollArea>
                            </CardContent>
                        </Card>
                      </TabsContent>
                      <TabsContent value="ai-summary">
                        <Card>
                            <CardHeader>
                                <CardTitle>AI Daily Summary</CardTitle>
                                <CardDescription>Get a GenAI summary of today's market volatility based on all triggered alerts.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Button onClick={handleSummarize} disabled={summary.loading} className="w-full sm:w-auto">
                                    {summary.loading ? "Generating..." : <><Sparkles className="mr-2 h-4 w-4" /> Generate Summary of All Alerts</>}
                                </Button>
                            </CardContent>
                            <CardContent>
                                {summary.loading ? (
                                    <div className="space-y-2 w-full">
                                        <Skeleton className="h-4 w-4/5" />
                                        <Skeleton className="h-4 w-full" />
                                        <Skeleton className="h-4 w-3/4" />
                                    </div>
                                ) : summary.text ? (
                                    <div className="text-sm prose prose-sm max-w-none bg-muted rounded-md p-4">
                                        <p>{summary.text}</p>
                                    </div>
                                ) : (
                                    <div className="text-center text-sm text-muted-foreground py-4 w-full border rounded-md">
                                        Generate a summary to see it here.
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                      </TabsContent>
                       <TabsContent value="real-time-chart">
                        <Card>
                            <CardHeader>
                                <CardTitle>Real-time Price Chart</CardTitle>
                                <CardDescription>Live price movements for the selected symbol, updated every 5 seconds.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <Combobox
                                    items={chartComboboxItems}
                                    value={selectedChartSymbol}
                                    onChange={setSelectedChartSymbol}
                                    placeholder="Select a symbol..."
                                    searchPlaceholder="Search symbols..."
                                    notfoundtext="No symbols found."
                                    className="w-full sm:w-[300px]"
                                />
                                {realTimeChartData.length > 1 ? (
                                    <ChartContainer config={chartConfig} className="h-[250px] w-full">
                                        <AreaChart data={realTimeChartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                                            <defs>
                                                <linearGradient id="chart-fill-realtime" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.8} />
                                                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0.1} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                                            <XAxis dataKey="time" tickLine={false} axisLine={false} tickMargin={8} />
                                            <YAxis domain={['dataMin', 'dataMax']} tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(value: number) => `$${formatPriceFixed(value)}`} />
                                            <Tooltip content={<ChartTooltipContent formatter={(value) => `$${formatPriceFixed(value as number)}`} labelFormatter={(label) => `Time: ${label}`} />} />
                                            <Area type="monotone" dataKey="price" stroke="hsl(var(--primary))" fill="url(#chart-fill-realtime)" strokeWidth={2} dot={false} />
                                        </AreaChart>
                                    </ChartContainer>
                                 ) : (
                                    <div className="text-center text-sm text-muted-foreground py-10 border rounded-md">
                                        Waiting for price data...
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                      </TabsContent>
                      <TabsContent value="price-history">
                        <Card>
                            <CardHeader>
                                <CardTitle>Alert History Chart</CardTitle>
                                <CardDescription>Historical price chart based on triggered alerts.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <Combobox
                                    items={chartComboboxItems}
                                    value={selectedChartSymbol}
                                    onChange={setSelectedChartSymbol}
                                    placeholder="Select a symbol..."
                                    searchPlaceholder="Search symbols..."
                                    notfoundtext="No symbols found."
                                    className="w-full sm:w-[300px]"
                                />
                                {alertChartData.length > 1 ? (
                                    <ChartContainer config={chartConfig} className="h-[250px] w-full">
                                        <AreaChart data={alertChartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                                            <defs>
                                                <linearGradient id="chart-fill-alert" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.8} />
                                                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0.1} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                                            <XAxis dataKey="time" tickLine={false} axisLine={false} tickMargin={8} />
                                            <YAxis domain={['dataMin', 'dataMax']} tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(value: number) => `$${formatPriceFixed(value)}`} />
                                            <Tooltip content={<ChartTooltipContent formatter={(value) => `$${formatPriceFixed(value as number)}`} labelFormatter={(label) => `Time: ${label}`} />} />
                                            <Area type="monotone" dataKey="price" stroke="hsl(var(--primary))" fill="url(#chart-fill-alert)" strokeWidth={2} dot={false} />
                                        </AreaChart>
                                    </ChartContainer>
                                 ) : (
                                    <div className="text-center text-sm text-muted-foreground py-10 border rounded-md">
                                        Not enough data to display chart. At least 2 alerts are needed.
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                      </TabsContent>
                      <TabsContent value="alerts">
                        <Card>
                            <CardHeader>
                                <CardTitle>Price Alerts</CardTitle>
                                <CardDescription>Significant price movements based on your threshold. Click to see alert-based price history.</CardDescription>
                                <div className="flex items-center gap-2 pt-2">
                                    <div className="relative w-full">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            placeholder="Search all alerts..."
                                            className="pl-9 w-full"
                                            value={symbolSearch}
                                            onChange={(e) => {
                                                setSymbolSearch(e.target.value);
                                            }}
                                        />
                                    </div>
                                    <Button variant="outline" size="icon" onClick={() => setAlerts({})} aria-label="Clear All Alerts">
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </div>
                            </CardHeader>
                            <CardContent>
                                <ScrollArea className="h-80">
                                    {filteredAlerts.length === 0 ? (
                                        <div className="text-center text-muted-foreground py-10 border rounded-md">No alerts triggered yet.</div>
                                    ) : (
                                        <div className="space-y-4">
                                            {filteredAlerts.map((alert) => (
                                                <div 
                                                    key={alert.id}
                                                    className="flex items-start gap-4 p-2 rounded-md hover:bg-muted cursor-pointer transition-colors"
                                                    onClick={() => handleAlertClick(alert.symbol)}
                                                >
                                                    <span className={cn("flex h-8 w-8 items-center justify-center rounded-full", alert.percent > 0 ? "bg-green-100 dark:bg-green-900/50 text-green-600 dark:text-green-400" : "bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400")}>
                                                        {alert.percent > 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                                                    </span>
                                                    <div className="flex-grow">
                                                        <p className="font-semibold">{alert.symbol.replace('.P','')} <span className="font-normal text-muted-foreground">({alert.time})</span></p>

                                                        <p className="text-sm">
                                                            Change: <span className={cn("font-bold", alert.percent > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400")}>{alert.percent.toFixed(2)}%</span>
                                                        </p>
                                                        <p className="text-xs text-muted-foreground">
                                                            ${formatPriceFixed(alert.old)} → ${formatPriceFixed(alert.new)}
                                                        </p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </ScrollArea>
                            </CardContent>
                        </Card>
                      </TabsContent>
                    </Tabs>
                </div>
            </div>
        </main>
      </div>
  );
}


    

    














    