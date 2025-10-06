
"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { SYMBOLS_TO_WATCH } from "@/lib/constants";
import { getSummary, getNewsFeed } from "@/app/actions";
import { type NewsArticle } from '@/app/lib/schemas';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Icons } from "@/components/icons";
import { AlertCircle, ArrowDown, ArrowUp, LineChart, Sparkles, Bot, Bell, Newspaper, Clock, Building2, BarChart, TrendingUp, Search } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { LivePriceList } from './dashboard/live-price-list';
import { ChartPanel } from './dashboard/chart-panel';
import { AlertsTab } from './dashboard/alerts-tab';
import { TradingSignalsSheet } from './dashboard/trading-signals-sheet';
import { cn } from '@/lib/utils';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from './ui/accordion';
import { Input } from './ui/input';

const MAX_HISTORY_POINTS = 720; // Approx 1 hour of data at 5s intervals
const HISTORY_FETCH_BATCH_SIZE = 20;
const ALERT_CHECK_INTERVAL = 5000; // 5 seconds

export type PriceData = {
  current: number;
  change: number;
  previous: number;
};

export type Alert = {
  id: string; // Unique ID
  symbol: string;
  percent: number;
  old: number;
  new: number;
  time: string;
};

type BinanceKlinesResponse = (string | number)[][];

type MiniTicker = {
    s: string; // symbol
    c: string; // close price
};

function DashboardSkeleton() {
    return (
      <main className="flex-grow p-4 sm:p-6 lg:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 xl:grid-cols-4 gap-6 h-full">
          <div className="lg:col-span-1 xl:col-span-1 h-full">
            <Card className="h-full flex flex-col">
              <CardHeader>
                <Skeleton className="h-8 w-3/5" />
                <Skeleton className="h-4 w-2/5" />
                <div className="pt-2">
                  <Skeleton className="h-10 w-full" />
                </div>
              </CardHeader>
              <CardContent className="flex-grow p-0">
                <div className="p-6 pt-0 space-y-4">
                  {[...Array(5)].map((_, i) => (
                    <Skeleton key={i} className="h-20 w-full" />
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
          <div className="lg:col-span-2 xl:col-span-3">
            <Card>
                <CardHeader>
                    <Skeleton className="h-10 w-full" />
                </CardHeader>
                <CardContent className="space-y-4">
                    <Skeleton className="h-10 w-1/3" />
                    <Skeleton className="h-64 w-full" />
                </CardContent>
            </Card>
          </div>
        </div>
      </main>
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
  const [activeTab, setActiveTab] = useState('daily-summary');
  const lastAlertCountRef = useRef(0);
  const [newsFeed, setNewsFeed] = useState<{ loading: boolean, articles: NewsArticle[] }>({ loading: false, articles: [] });
  const [symbolSearch, setSymbolSearch] = useState("");
  const [priceHistory, setPriceHistory] = useState<Record<string, { time: string; price: number }[]>>({});
  const [favorites, setFavorites] = useState<string[]>([]);
  
  // Refs for accurate alert checking
  const latestPricesRef = useRef<Record<string, number>>({});
  const intervalPricesRef = useRef<Record<string, number>>({});
  
  useEffect(() => {
    setIsClient(true);
  }, []);

  const fetchNews = useCallback(async () => {
    setNewsFeed({ loading: true, articles: [] });
    try {
        const topics = ["Meme coin hype", "Solana ecosystem", "Base chain narrative", "AI-related crypto tokens", "Upcoming token unlocks", "Influencer mentions"];
        const result = await getNewsFeed({ topics, sourceUrl: "https://www.binance.com/en/support/announcement/list/48" });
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
  
  const processPriceData = useCallback((data: MiniTicker[]) => {
    if (!isClient) return;
    const currentTime = new Date().toLocaleTimeString('en-US', {
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });

    setPrices(prevPrices => {
        const nextPrices = { ...prevPrices };
        for (const ticker of data) {
            const symbol = ticker.s + '.P';
            if (SYMBOLS_TO_WATCH.includes(symbol)) {
                const newPrice = parseFloat(ticker.c);

                // Update the ref with the absolute latest price
                latestPricesRef.current[symbol] = newPrice;
                
                // Initialize interval ref if it doesn't exist for this symbol
                if (!intervalPricesRef.current[symbol]) {
                    intervalPricesRef.current[symbol] = newPrice;
                }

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
            const symbol = ticker.s + '.P';
            if (SYMBOLS_TO_WATCH.includes(symbol)) {
                const newPrice = parseFloat(ticker.c);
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
  }, [isClient]);

  // Effect for generating alerts based on price changes
  useEffect(() => {
    if (!isClient) return;

    const intervalId = setInterval(() => {
      const currentTime = new Date().toLocaleTimeString('en-US', {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
      });

      const newGeneratedAlerts: { symbol: string; alert: Alert }[] = [];
      
      for (const symbol in latestPricesRef.current) {
          const currentPrice = latestPricesRef.current[symbol];
          const intervalStartPrice = intervalPricesRef.current[symbol];

          if (currentPrice && intervalStartPrice && currentPrice !== intervalStartPrice) {
              const priceChange = ((currentPrice - intervalStartPrice) / intervalStartPrice) * 100;
              
              if (Math.abs(priceChange) >= threshold) {
                  const newAlert: Alert = {
                      id: `${symbol}_${new Date().toISOString()}_${Math.random()}`,
                      symbol,
                      percent: priceChange,
                      old: intervalStartPrice,
                      new: currentPrice,
                      time: currentTime,
                  };
                  newGeneratedAlerts.push({ symbol, alert: newAlert });
              }
          }
          // ALWAYS update the reference price for the next interval
          intervalPricesRef.current[symbol] = currentPrice;
      }

      if (newGeneratedAlerts.length > 0) {
          setAlerts(prevAlerts => {
              const updatedAlerts = { ...prevAlerts };
              newGeneratedAlerts.forEach(({ symbol, alert }) => {
                  if (!updatedAlerts[symbol]) {
                      updatedAlerts[symbol] = [];
                  }
                  // Prevent adding an identical alert
                  const lastAlert = updatedAlerts[symbol][0];
                  if (!lastAlert || lastAlert.old !== alert.old || lastAlert.new !== alert.new) {
                      updatedAlerts[symbol].unshift(alert);
                  }
              });
              return updatedAlerts;
          });
      }
    }, ALERT_CHECK_INTERVAL);

    return () => clearInterval(intervalId);
  }, [isClient, threshold]);

  const fetchInitialHistory = useCallback(async () => {
    const initialHistory: Record<string, { time: string; price: number }[]> = {};

    for (let i = 0; i < SYMBOLS_TO_WATCH.length; i += HISTORY_FETCH_BATCH_SIZE) {
        const batch = SYMBOLS_TO_WATCH.slice(i, i + HISTORY_FETCH_BATCH_SIZE);
        const historyPromises = batch.map(async (symbol) => {
            try {
                const apiSymbol = symbol.replace('.P', '');
                const response = await fetch(`/api/binance/fapi/v1/klines?symbol=${apiSymbol}&interval=1m&limit=60`);
                if (!response.ok) return { symbol, data: [] };

                const data: BinanceKlinesResponse = await response.json();
                const history = data.map(d => ({
                    time: new Date(d[0] as number).toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }),
                    price: Number(d[4]),
                }));
                return { symbol, data: history };
            } catch (error) {
                return { symbol, data: [] };
            }
        });
        
        const results = await Promise.all(historyPromises);
        for (const result of results) {
            if (result) {
                initialHistory[result.symbol] = result.data;
            }
        }
        setPriceHistory(prev => ({...prev, ...initialHistory}));
    }
  }, []);

  
  // This effect runs once on component mount to set isClient to true.
  // It also loads data from localStorage and fetches initial price history.
  useEffect(() => {
    if (!isClient) return;

    try {
        const savedAlerts = localStorage.getItem('cryptoPulseAlerts');
        if (savedAlerts) {
            const parsedAlerts = JSON.parse(savedAlerts);
            Object.keys(parsedAlerts).forEach(symbol => {
                if (Array.isArray(parsedAlerts[symbol])) {
                    parsedAlerts[symbol].forEach((alert: any) => {
                        if (!alert.id || typeof alert.id !== 'string') {
                            alert.id = `${alert.symbol || symbol}_${new Date(alert.time || Date.now()).toISOString()}_${Math.random()}`;
                        }
                    });
                }
            });
            setAlerts(parsedAlerts);
        }
        const savedFavorites = localStorage.getItem('cryptoPulseFavorites');
        if (savedFavorites) {
            setFavorites(JSON.parse(savedFavorites));
        }
    } catch (error) {
        console.error("Failed to load data from localStorage:", error);
    }
    fetchInitialHistory();
  }, [isClient, fetchInitialHistory]);


  const allAlerts = useMemo(() => {
    return Object.values(alerts).flat();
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

  // Save favorites to localStorage
  useEffect(() => {
    if (isClient) {
        localStorage.setItem('cryptoPulseFavorites', JSON.stringify(favorites));
    }
  }, [favorites, isClient]);

  // Price fetching via WebSocket
  useEffect(() => {
    if (!isClient) return;

    const ws = new WebSocket('wss://fstream.binance.com/ws/!miniTicker@arr');

    ws.onopen = () => {
        console.log('WebSocket connection established');
    };

    ws.onmessage = (event) => {
        try {
            const data: MiniTicker[] = JSON.parse(event.data);
            processPriceData(data);
        } catch (error) {
            console.error('Error processing WebSocket message:', error);
        }
    };

    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        toast({
            title: "WebSocket Error",
            description: "Connection to live price feed failed. Please refresh the page.",
            variant: "destructive",
        });
    };

    ws.onclose = () => {
        console.log('WebSocket connection closed');
    };

    return () => {
        ws.close();
    };
}, [isClient, processPriceData, toast]);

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
    if (!isClient) return;
    const totalAlerts = allAlerts.length;
    if (totalAlerts > lastAlertCountRef.current) {
        const latestAlert = [...allAlerts].sort((a, b) => new Date(`1970/01/01 ${b.time}`).getTime() - new Date(`1970/01/01 ${a.time}`).getTime())[0];
        if(latestAlert) {
            showToast({
                title: `🚨 Price Alert: ${latestAlert.symbol.replace('.P', '')}`,
                description: (
                    <div className='flex flex-col'>
                        <span>Change of {latestAlert.percent.toFixed(2)}% detected.</span>
                        <span className='text-xs text-muted-foreground'>Click to see alert history.</span>
                    </div>
                ),
                variant: "default",
                onClick: () => {
                  handleToastClick(latestAlert.symbol);
                }
            });
        }
    }
    lastAlertCountRef.current = totalAlerts;
  }, [allAlerts, showToast, handleToastClick, isClient]);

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

  const handleToggleFavorite = (symbol: string) => {
    setFavorites(prev => 
        prev.includes(symbol) 
            ? prev.filter(s => s !== symbol) 
            : [...prev, symbol]
    );
  };
    
  const alertChartData = useMemo(() => {
    if (!isClient) return [];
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

  }, [alerts, selectedChartSymbol, isClient]);

  const realTimeChartData = useMemo(() => {
    if (!isClient) return [];
    return priceHistory[selectedChartSymbol] || [];
  }, [priceHistory, selectedChartSymbol, isClient]);

  const structuredSummaryData = useMemo(() => {
    if (!isClient) return [];
    const groupedBySymbol = Object.entries(alerts).reduce((acc, [symbol, symbolAlerts]) => {
      acc[symbol] = symbolAlerts;
      return acc;
    }, {} as Record<string, Alert[]>);

    let data = Object.entries(groupedBySymbol)
      .map(([symbol, symbolAlerts]) => ({
        symbol,
        count: symbolAlerts.length,
        alerts: symbolAlerts.sort((a,b) => new Date(`1970/01/01 ${b.time}`).getTime() - new Date(`1970/01/01 ${a.time}`).getTime())
      }))
      .sort((a, b) => b.count - a.count);

    if (symbolSearch) {
      data = data.filter(item => item.symbol.toLowerCase().includes(symbolSearch.toLowerCase()));
    }

    return data;
  }, [alerts, symbolSearch, isClient]);

  return (
      <div className="flex flex-col min-h-screen bg-background">
        <header className="sticky top-0 z-10 flex flex-col sm:flex-row justify-between items-start sm:items-stretch gap-4 p-4 sm:p-6 border-b bg-background/80 backdrop-blur-sm">
            <div className="flex items-center gap-3">
                <Icons.logo className="h-8 w-8 text-primary" />
                <h1 className="text-3xl font-bold text-foreground">Crypto Pulse</h1>
            </div>
            <div className="flex w-full sm:w-auto items-stretch sm:items-center justify-end gap-2">
                <TradingSignalsSheet />

                <Dialog onOpenChange={(open) => open && fetchNews()}>
                    <DialogTrigger asChild>
                        <Button variant="outline" className="aspect-square">
                            <Newspaper className="h-5 w-5" />
                            <span className="sr-only">Open News Feed</span>
                        </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>Crypto Intelligence Feed</DialogTitle>
                            <DialogDescription>
                                AI-generated news and analysis about potential market-moving events.
                            </DialogDescription>
                        </DialogHeader>
                        <ScrollArea className="h-[60vh] mt-4 pr-4">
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
                    </DialogContent>
                </Dialog>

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

        {!isClient ? <DashboardSkeleton /> : (
            <main className="flex-grow p-4 sm:p-6 lg:p-8">
                <div className="grid grid-cols-1 lg:grid-cols-3 xl:grid-cols-4 gap-6 h-full">
                    
                    <div className="lg:col-span-1 xl:col-span-1 h-full">
                        <LivePriceList
                            prices={prices}
                            symbolSearch={symbolSearch}
                            setSymbolSearch={setSymbolSearch}
                            onSymbolClick={handleSymbolClick}
                            favorites={favorites}
                            onToggleFavorite={handleToggleFavorite}
                        />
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
                                    <div className="relative pt-2">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                        <Input
                                            placeholder="Search summarized alerts..."
                                            className="pl-9"
                                            value={symbolSearch}
                                            onChange={(e) => setSymbolSearch(e.target.value)}
                                        />
                                    </div>
                                </CardHeader>
                                <CardContent>
                                    <ScrollArea className="h-[calc(100vh-380px)]">
                                    {structuredSummaryData.length === 0 ? (
                                        <div className="text-center text-muted-foreground py-10 border rounded-md">
                                        {symbolSearch ? `No symbols matching "${symbolSearch}"` : "No alerts triggered yet."}
                                        </div>
                                    ) : (
                                        <Accordion type="multiple" className="w-full space-y-4">
                                            {structuredSummaryData.map(({ symbol, count, alerts }) => (
                                                <AccordionItem value={symbol} key={symbol} className="border-b-0">
                                                    <AccordionTrigger
                                                        className="p-4 rounded-lg hover:bg-muted hover:no-underline transition-colors"
                                                    >
                                                        <div 
                                                            className="flex-1 text-left"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleAlertClick(symbol);
                                                            }}
                                                        >
                                                            <h3 className="font-bold">
                                                                {symbol.replace('.P', '')} ({count} alerts)
                                                            </h3>
                                                        </div>
                                                    </AccordionTrigger>
                                                    <AccordionContent className="p-4 pt-0">
                                                        <div className="space-y-2 text-sm pl-4 border-l-2 border-dashed ml-2">
                                                            {alerts.map((alert) => (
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
                                                    </AccordionContent>
                                                </AccordionItem>
                                            ))}
                                        </Accordion>
                                    )}
                                    </ScrollArea>
                                </CardContent>
                            </Card>
                        </TabsContent>
                        <TabsContent value="ai-summary">
                            <Card>
                                <CardHeader>
                                    <CardTitle>AI Volatility Summary</CardTitle>
                                    <CardDescription>Get a GenAI summary of market action based on all triggered alerts.</CardDescription>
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
                                <ChartPanel 
                                    title="Real-time Price Chart"
                                    description="Live price movements for the selected symbol, updated every 5 seconds."
                                    selectedSymbol={selectedChartSymbol}
                                    onSymbolChange={setSelectedChartSymbol}
                                    chartData={realTimeChartData}
                                    noDataText="Waiting for price data..."
                                />
                        </TabsContent>
                        <TabsContent value="price-history">
                                <ChartPanel 
                                    title="Alert History Chart"
                                    description="Historical price chart based on triggered alerts."
                                    selectedSymbol={selectedChartSymbol}
                                    onSymbolChange={setSelectedChartSymbol}
                                    chartData={alertChartData}
                                    noDataText="Not enough data to display chart. At least 2 alerts are needed."
                                />
                        </TabsContent>
                        <TabsContent value="alerts">
                            <AlertsTab 
                                allAlerts={allAlerts}
                                symbolSearch={symbolSearch}
                                setSymbolSearch={setSymbolSearch}
                                setAlerts={setAlerts}
                                onAlertClick={handleAlertClick}
                            />
                        </TabsContent>
                        </Tabs>
                    </div>
                </div>
            </main>
        )}
      </div>
  );
}

export const formatPriceFixed = (price: number | null) => {
    if (price === null) return 'N/A';
    if (price < 10) {
        return price.toFixed(6);
    }
    return price.toFixed(2);
}

    

    

