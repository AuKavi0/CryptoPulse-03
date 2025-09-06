
"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { SYMBOLS_TO_WATCH } from "@/lib/constants";
import { getSummary } from "@/app/actions";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Icons } from "@/components/icons";
import { AlertCircle, ArrowDown, ArrowUp, LineChart, Sparkles, Trash2, Bot, Bell } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig } from '@/components/ui/chart';
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"


type PriceData = {
  current: number;
  change: number;
};

type Alert = {
  percent: number;
  old: number;
  new: number;
  time: string;
};

type BinanceTickerResponse = {
    symbol: string;
    price: string;
}[];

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
    return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
};

const formatPriceFixed = (price: number) => {
    if (price < 10) {
        return price.toFixed(6);
    }
    return price.toFixed(4);
}

export function Dashboard() {
  const { toast } = useToast();
  const [prices, setPrices] = useState<Record<string, PriceData>>({});
  const pricesRef = useRef<Record<string, PriceData>>(prices);

  const [alerts, setAlerts] = useState<Record<string, Alert[]>>({});
  const [threshold, setThreshold] = useState(0.5);
  const [summary, setSummary] = useState<Record<string, { loading: boolean; text: string }>>({});
  const [selectedAlertSymbol, setSelectedAlertSymbol] = useState('all');
  const [selectedChartSymbol, setSelectedChartSymbol] = useState(SYMBOLS_TO_WATCH[0]);
  const [selectedSummarySymbol, setSelectedSummarySymbol] = useState(SYMBOLS_TO_WATCH[0]);
  const [isClient, setIsClient] = useState(false);
  const [activeTab, setActiveTab] = useState('summary');
  const alertQueue = useRef<{ symbol: string, alert: Alert }[]>([]);
  
  useEffect(() => {
    pricesRef.current = prices;
  }, [prices]);

  const processPriceData = useCallback((data: BinanceTickerResponse) => {
    const newPriceData = new Map(data.map(ticker => [ticker.symbol + '.P', parseFloat(ticker.price)]));
    
    setPrices(prevPrices => {
      const nextPrices: Record<string, PriceData> = { ...prevPrices };
      const newGeneratedAlerts: { symbol: string, alert: Alert }[] = [];

      SYMBOLS_TO_WATCH.forEach(symbol => {
          const newPrice = newPriceData.get(symbol);
          if (newPrice !== undefined) {
              const oldPriceData = pricesRef.current[symbol];
              const oldPrice = oldPriceData ? oldPriceData.current : newPrice;
              
              if (oldPrice !== newPrice) {
                  const priceChange = ((newPrice - oldPrice) / oldPrice) * 100;
                  
                  nextPrices[symbol] = { current: newPrice, change: priceChange };

                  if (Math.abs(priceChange) >= threshold && oldPriceData) {
                      const newAlert = {
                          percent: priceChange,
                          old: oldPrice,
                          new: newPrice,
                          time: new Date().toLocaleTimeString('en-US', { hour12: true, hour: 'numeric', minute: '2-digit', second: '2-digit' }),
                      };
                      newGeneratedAlerts.push({ symbol, alert: newAlert });
                  }
              } else if (!oldPriceData) {
                  nextPrices[symbol] = { current: newPrice, change: 0 };
              }
          }
      });
      
      pricesRef.current = nextPrices;
      
      if (newGeneratedAlerts.length > 0) {
        alertQueue.current.push(...newGeneratedAlerts);
      }
      
      return nextPrices;
    });

  }, [threshold]);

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
  
  useEffect(() => {
    setIsClient(true);
  }, []);

  useEffect(() => {
    if (!isClient) return;

    const interval = setInterval(fetchPrices, 5000);
    return () => clearInterval(interval);
  }, [fetchPrices, isClient]);

  useEffect(() => {
      if (alertQueue.current.length > 0) {
          const alertsToShow = [...alertQueue.current];
          alertQueue.current = [];
          
          setAlerts(prevAlerts => {
              const updatedAlerts = { ...prevAlerts };
              alertsToShow.forEach(({ symbol, alert }) => {
                  if (!updatedAlerts[symbol]) {
                      updatedAlerts[symbol] = [];
                  }
                  updatedAlerts[symbol].unshift(alert);
              });
              return updatedAlerts;
          });

          alertsToShow.forEach(({symbol, alert}) => {
              toast({
                title: `🚨 Price Alert: ${symbol}`,
                description: `Change of ${alert.percent.toFixed(2)}% detected.`,
                variant: "default",
                onClick: () => setActiveTab('alerts'),
              });
          });
      }
  }, [prices, toast]);

  const handleSummarize = async () => {
    if (!selectedSummarySymbol || !alerts[selectedSummarySymbol] || alerts[selectedSummarySymbol].length === 0) {
      toast({
        title: "No data to summarize",
        description: `No alerts recorded for ${selectedSummarySymbol} yet.`,
        variant: "destructive",
      });
      return;
    }

    setSummary(prev => ({ ...prev, [selectedSummarySymbol]: { loading: true, text: '' } }));

    try {
      const summaryText = await getSummary({
        symbol: selectedSummarySymbol,
        alerts: alerts[selectedSummarySymbol],
      });
      setSummary(prev => ({ ...prev, [selectedSummarySymbol]: { loading: false, text: summaryText } }));
    } catch (error) {
      console.error("Error generating summary:", error);
      setSummary(prev => ({ ...prev, [selectedSummarySymbol]: { loading: false, text: 'Failed to generate summary.' } }));
    }
  };
  
  const filteredAlerts = useMemo(() => {
    if (selectedAlertSymbol === 'all') {
      return Object.entries(alerts)
        .flatMap(([symbol, symbolAlerts]) => 
          symbolAlerts.map(alert => ({ ...alert, symbol }))
        )
        .sort((a, b) => new Date(`1970/01/01 ${b.time}`).getTime() - new Date(`1970/01/01 ${a.time}`).getTime());
    }
    return (alerts[selectedAlertSymbol] || []).map(alert => ({...alert, symbol: selectedAlertSymbol}));
  }, [alerts, selectedAlertSymbol]);

  const chartData = useMemo(() => {
    const symbolAlerts = alerts[selectedChartSymbol] || [];
    if (symbolAlerts.length < 2) return [];
  
    const pricePoints = symbolAlerts
      .flatMap(alert => [
        { time: alert.time, price: alert.old },
        { time: alert.time, price: alert.new }
      ])
      .sort((a, b) => new Date(`1970/01/01 ${a.time}`).getTime() - new Date(`1970/01/01 ${b.time}`).getTime());

    // De-duplicate points with the same time, keeping the last one
    const uniquePricePoints = Array.from(new Map(pricePoints.map(p => [p.time, p])).values());

    return uniquePricePoints;

  }, [alerts, selectedChartSymbol]);

  return (
      <div className="flex flex-col min-h-screen bg-background font-body">
        <header className="sticky top-0 z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-4 sm:p-6 border-b bg-background/80 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <Icons.logo className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold font-headline text-foreground">Crypto Pulse</h1>
          </div>
          <Card className="w-full sm:w-auto sm:min-w-[300px] shadow-none">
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
        </header>

        <main className="flex-grow p-4 sm:p-6 lg:p-8">
            <div className="grid grid-cols-1 lg:grid-cols-3 xl:grid-cols-4 gap-6 h-full">
                
                <div className="lg:col-span-1 xl:col-span-1 h-full">
                    <Card className="h-full flex flex-col">
                        <CardHeader>
                            <CardTitle>Live Prices</CardTitle>
                            <CardDescription>Monitoring {SYMBOLS_TO_WATCH.length} symbols.</CardDescription>
                        </CardHeader>
                        <CardContent className="flex-grow p-0">
                            <ScrollArea className="h-[calc(100vh-240px)]">
                                <div className="grid grid-cols-1 gap-4 p-6 pt-0">
                                    {SYMBOLS_TO_WATCH.map(symbol => (
                                        <Card key={symbol} className="bg-card/50">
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
                      <TabsList className="grid w-full grid-cols-3">
                        <TabsTrigger value="summary"><Bot className="mr-2 h-4 w-4" /> AI Summary</TabsTrigger>
                        <TabsTrigger value="chart"><LineChart className="mr-2 h-4 w-4" /> Price History</TabsTrigger>
                        <TabsTrigger value="alerts"><Bell className="mr-2 h-4 w-4" /> Price Alerts</TabsTrigger>
                      </TabsList>
                      <TabsContent value="summary">
                        <Card>
                            <CardHeader>
                                <CardTitle>AI Daily Summary</CardTitle>
                                <CardDescription>Get a GenAI summary of a symbol's volatility today.</CardDescription>
                            </CardHeader>
                            <CardContent className="flex flex-col sm:flex-row gap-4">
                                <Select value={selectedSummarySymbol} onValueChange={setSelectedSummarySymbol}>
                                    <SelectTrigger className="flex-grow">
                                        <SelectValue placeholder="Select a symbol" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {SYMBOLS_TO_WATCH.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                <Button onClick={handleSummarize} disabled={summary[selectedSummarySymbol]?.loading} className="w-full sm:w-auto">
                                    {summary[selectedSummarySymbol]?.loading ? "Generating..." : <><Sparkles className="mr-2 h-4 w-4" /> Generate Summary</>}
                                </Button>
                            </CardContent>
                            <CardContent>
                                {summary[selectedSummarySymbol]?.loading ? (
                                    <div className="space-y-2 w-full">
                                        <Skeleton className="h-4 w-4/5" />
                                        <Skeleton className="h-4 w-full" />
                                        <Skeleton className="h-4 w-3/4" />
                                    </div>
                                ) : summary[selectedSummarySymbol]?.text ? (
                                    <div className="text-sm prose prose-sm max-w-none bg-muted rounded-md p-4">
                                        <p>{summary[selectedSummarySymbol].text}</p>
                                    </div>
                                ) : (
                                    <div className="text-center text-sm text-muted-foreground py-4 w-full border rounded-md">
                                        Generate a summary to see it here.
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                      </TabsContent>
                      <TabsContent value="chart">
                        <Card>
                            <CardHeader>
                                <CardTitle>Price History</CardTitle>
                                <CardDescription>Historical price chart based on triggered alerts.</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <Select value={selectedChartSymbol} onValueChange={setSelectedChartSymbol}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="Select a symbol" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {SYMBOLS_TO_WATCH.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                                {chartData.length > 1 ? (
                                    <ChartContainer config={chartConfig} className="h-[250px] w-full">
                                        <AreaChart data={chartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                                            <defs>
                                                <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.8} />
                                                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0.1} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                                            <XAxis dataKey="time" tickLine={false} axisLine={false} tickMargin={8} />
                                            <YAxis domain={['dataMin', 'dataMax']} tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(value: number) => `$${formatPriceFixed(value)}`} />
                                            <Tooltip content={<ChartTooltipContent formatter={(value) => `$${formatPriceFixed(value as number)}`} labelFormatter={(label) => `Time: ${label}`} />} />
                                            <Area type="monotone" dataKey="price" stroke="hsl(var(--primary))" fill="url(#chart-fill)" strokeWidth={2} dot={false} />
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
                                <CardDescription>Significant price movements based on your threshold.</CardDescription>
                                <div className="flex items-center gap-2 pt-2">
                                    <Select value={selectedAlertSymbol} onValueChange={setSelectedAlertSymbol}>
                                        <SelectTrigger className="flex-grow">
                                            <SelectValue placeholder="Select Symbol" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">All Symbols</SelectItem>
                                            {SYMBOLS_TO_WATCH.map(s => <SelectItem key={s} value={s}>{s.replace('.P','')}</SelectItem>)}
                                        </SelectContent>
                                    </Select>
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
                                            {filteredAlerts.map((alert, index) => (
                                                <div key={index} className="flex items-start gap-4">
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
