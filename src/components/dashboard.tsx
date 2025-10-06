
"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { SYMBOLS_TO_WATCH } from "@/lib/constants";
import { getSummary } from "@/app/actions";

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
import { useSidebar } from './ui/sidebar';

const MAX_HISTORY_POINTS = 720;
const HISTORY_FETCH_BATCH_SIZE = 20;
const ALERT_CHECK_INTERVAL = 5000;
const ALERT_COOLDOWN_MS = 60000; // 60 seconds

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

type MiniTicker = {
    s: string;
    c: string;
};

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
        return <TradingSignalsSheet />;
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
                                {structuredSummaryData.map(({ symbol, count, alerts }) => (
                                    <AccordionItem value={symbol} key={symbol} className="border-b-0">
                                        <AccordionTrigger className="p-4 rounded-lg hover:bg-muted hover:no-underline transition-colors">
                                            <div className="flex-1 text-left" onClick={(e) => { e.stopPropagation(); handleAlertClick(symbol); }}>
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
  
  const lastAlertCountRef = useRef(0);
  const latestPricesRef = useRef<Record<string, number>>({});
  const intervalPricesRef = useRef<Record<string, number>>({});
  const lastAlertTimestampsRef = useRef<Record<string, number>>({});
  
  useEffect(() => { setIsClient(true); }, []);

  const processPriceData = useCallback((data: MiniTicker[]) => {
    if (!isClient) return;
    const currentTime = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setPrices(prevPrices => {
        const nextPrices = { ...prevPrices };
        for (const ticker of data) {
            const symbol = ticker.s + '.P';
            if (SYMBOLS_TO_WATCH.includes(symbol)) {
                const newPrice = parseFloat(ticker.c);
                latestPricesRef.current[symbol] = newPrice;
                if (!intervalPricesRef.current[symbol]) intervalPricesRef.current[symbol] = newPrice;
                const oldPrice = prevPrices[symbol] ? prevPrices[symbol].current : newPrice;
                if (oldPrice !== newPrice) {
                    nextPrices[symbol] = { current: newPrice, change: ((newPrice - oldPrice) / oldPrice) * 100, previous: oldPrice };
                } else if (!prevPrices[symbol]) {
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
                if (!nextHistory[symbol]) nextHistory[symbol] = [];
                nextHistory[symbol].push({ time: currentTime, price: newPrice });
                if (nextHistory[symbol].length > MAX_HISTORY_POINTS) nextHistory[symbol].shift();
            }
        }
        return nextHistory;
    });
  }, [isClient]);

  useEffect(() => {
    if (!isClient) return;
    const intervalId = setInterval(() => {
      const now = Date.now();
      const currentTime = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const newGeneratedAlerts: Alert[] = [];

      for (const symbol in latestPricesRef.current) {
          const lastAlertTime = lastAlertTimestampsRef.current[symbol] || 0;
          if (now - lastAlertTime < ALERT_COOLDOWN_MS) continue; // Skip if in cooldown

          const currentPrice = latestPricesRef.current[symbol];
          const intervalStartPrice = intervalPricesRef.current[symbol];

          if (currentPrice && intervalStartPrice && currentPrice !== intervalStartPrice) {
              const priceChange = ((currentPrice - intervalStartPrice) / intervalStartPrice) * 100;
              if (Math.abs(priceChange) >= threshold) {
                  newGeneratedAlerts.push({ id: `${symbol}_${now}`, symbol, percent: priceChange, old: intervalStartPrice, new: currentPrice, time: currentTime });
                  lastAlertTimestampsRef.current[symbol] = now; // Update timestamp
              }
          }
          intervalPricesRef.current[symbol] = currentPrice;
      }

      if (newGeneratedAlerts.length > 0) {
          setAlerts(prevAlerts => {
              const updatedAlerts = { ...prevAlerts };
              newGeneratedAlerts.forEach(alert => {
                  if (!updatedAlerts[alert.symbol]) updatedAlerts[alert.symbol] = [];
                  updatedAlerts[alert.symbol].unshift(alert);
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
        if (savedAlerts) setAlerts(JSON.parse(savedAlerts));
        const savedFavorites = localStorage.getItem('cryptoPulseFavorites');
        if (savedFavorites) setFavorites(JSON.parse(savedFavorites));
    } catch (error) { console.error("Failed to load from localStorage:", error); }
    fetchInitialHistory();
  }, [isClient, fetchInitialHistory]);
  
  const allAlerts = useMemo(() => Object.values(alerts).flat(), [alerts]);
  
  useEffect(() => { if (isClient) localStorage.setItem('cryptoPulseAlerts', JSON.stringify(alerts)); }, [alerts, isClient]);
  useEffect(() => { if (isClient) localStorage.setItem('cryptoPulseFavorites', JSON.stringify(favorites)); }, [favorites, isClient]);

  useEffect(() => {
    if (!isClient) return;
    const ws = new WebSocket('wss://fstream.binance.com/ws/!miniTicker@arr');
    ws.onmessage = (event) => processPriceData(JSON.parse(event.data));
    ws.onerror = () => toast({ title: "WebSocket Error", variant: "destructive" });
    return () => ws.close();
  }, [isClient, processPriceData, toast]);

  const handleAlertClick = (symbol: string) => { setSelectedChartSymbol(symbol); setActiveView('alert-chart'); };
  const handleSymbolClick = (symbol: string) => { setSelectedChartSymbol(symbol); setActiveView('price-chart'); };
  const handleToastClick = useCallback((symbol: string) => { setSelectedChartSymbol(symbol); setActiveView('alerts'); }, []);

  useEffect(() => {
    if (!isClient || allAlerts.length <= lastAlertCountRef.current) return;
    const latestAlert = [...allAlerts].sort((a, b) => new Date(`1970/01/01 ${b.time}`).getTime() - new Date(`1970/01/01 ${a.time}`).getTime())[0];
    if (latestAlert) toast({ title: `🚨 Price Alert: ${latestAlert.symbol.replace('.P', '')}`, description: `Change of ${latestAlert.percent.toFixed(2)}% detected.`, onClick: () => handleToastClick(latestAlert.symbol) });
    lastAlertCountRef.current = allAlerts.length;
  }, [allAlerts, toast, handleToastClick, isClient]);

  const handleSummarize = async () => {
    if (allAlerts.length === 0) { toast({ title: "No data to summarize", variant: "destructive" }); return; }
    setSummary({ loading: true, text: '' });
    try {
      const result = await getSummary({ alerts: allAlerts });
      setSummary({ loading: false, text: result });
    } catch (e) { setSummary({ loading: false, text: 'Failed to generate summary.' }); }
  };

  const handleToggleFavorite = (symbol: string) => { setFavorites(prev => prev.includes(symbol) ? prev.filter(s => s !== symbol) : [...prev, symbol]); };
  
  const alertChartData = useMemo(() => {
      if (!isClient || !alerts[selectedChartSymbol] || alerts[selectedChartSymbol].length < 1) return [];
      const chartPoints = alerts[selectedChartSymbol].flatMap(a => [
          { time: a.time, price: a.old },
          { time: a.time, price: a.new }
      ]);
      // Sort and deduplicate points that might share the exact same timestamp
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

    