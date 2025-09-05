"use client";

import { useState, useEffect, useMemo, useCallback } from 'react';
import { SYMBOLS_TO_WATCH } from "@/lib/constants";
import { getSummary } from "@/app/actions";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Icons } from "@/components/icons";
import { AlertCircle, ArrowDown, ArrowUp, Bot, LineChart, Sparkles, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Separator } from './ui/separator';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig } from '@/components/ui/chart';
import { LineChart as RechartsLineChart, CartesianGrid, XAxis, YAxis, Line, Tooltip, Area, AreaChart } from 'recharts';


type PriceData = {
  current: number;
  previous: number;
  change: number;
};

type Alert = {
  percent: number;
  old: number;
  new: number;
  time: string;
};

type KucoinTickerResponse = {
    code: string;
    data: {
        time: number;
        ticker: {
            symbol: string;
            last: string;
        }[];
    };
};


const chartConfig = {
  price: {
    label: "Price",
    color: "hsl(var(--primary))",
  },
} satisfies ChartConfig;


export function Dashboard() {
  const { toast } = useToast();
  const [prices, setPrices] = useState<Record<string, PriceData>>({});
  const [alerts, setAlerts] = useState<Record<string, Alert[]>>({});
  const [threshold, setThreshold] = useState(2.0);
  const [summary, setSummary] = useState<Record<string, { loading: boolean; text: string }>>({});
  const [selectedAlertSymbol, setSelectedAlertSymbol] = useState('all');
  const [selectedChartSymbol, setSelectedChartSymbol] = useState(SYMBOLS_TO_WATCH[0]);
  const [selectedSummarySymbol, setSelectedSummarySymbol] = useState(SYMBOLS_TO_WATCH[0]);
  const [isClient, setIsClient] = useState(false)

  const fetchPrices = useCallback(async () => {
    try {
      const symbolsToFetch = SYMBOLS_TO_WATCH.map(s => s.replace('.P', '-PERP')).join(',');
      const response = await fetch(`https://api-futures.kucoin.com/api/v1/ticker?symbol=${symbolsToFetch}`);
      if (!response.ok) {
        throw new Error('Failed to fetch prices from KuCoin API');
      }
      const data: KucoinTickerResponse = await response.json();

      if (data.code !== '200000') {
        throw new Error('KuCoin API returned an error');
      }
      
      let alertTriggered = false;
      const newAlerts: Record<string, Alert[]> = {};

      setPrices(prevPrices => {
        const newPricesState: Record<string, PriceData> = {};
        const priceMap = new Map(data.data.ticker.map(ticker => [ticker.symbol.replace('-PERP', '.P'), parseFloat(ticker.last)]));

        SYMBOLS_TO_WATCH.forEach(symbol => {
          const newPrice = priceMap.get(symbol);
          if (newPrice !== undefined) {
            const oldPriceData = prevPrices[symbol] || { current: newPrice, previous: newPrice, change: 0 };
            const priceChangeFromPrevious = ((newPrice - oldPriceData.current) / oldPriceData.current) * 100;
            
            newPricesState[symbol] = { current: newPrice, previous: oldPriceData.current, change: priceChangeFromPrevious };

            if (Math.abs(priceChangeFromPrevious) >= threshold && oldPriceData.current !== newPrice) {
              const newAlert: Alert = {
                percent: priceChangeFromPrevious,
                old: oldPriceData.current,
                new: newPrice,
                time: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
              };
              
              if (!newAlerts[symbol]) {
                newAlerts[symbol] = [];
              }
              newAlerts[symbol].unshift(newAlert);
              alertTriggered = true;
              
              toast({
                title: `🚨 Price Alert: ${symbol}`,
                description: `Change of ${priceChangeFromPrevious.toFixed(2)}% detected.`,
                variant: "default",
              });
            }
          }
        });
        return newPricesState;
      });

      if(alertTriggered) {
        setAlerts(prevAlerts => {
          const updatedAlerts = {...prevAlerts};
          for (const symbol in newAlerts) {
            if (!updatedAlerts[symbol]) {
              updatedAlerts[symbol] = [];
            }
            updatedAlerts[symbol].unshift(...newAlerts[symbol]);
          }
          return updatedAlerts;
        });
      }

    } catch (error) {
      console.error(error);
      toast({
        title: "Error Fetching Prices",
        description: "Could not fetch live data from KuCoin.",
        variant: "destructive"
      });
    }
  }, [threshold, toast]);


  useEffect(() => {
    setIsClient(true)
  }, []);

  useEffect(() => {
    if (!isClient) return;
    
    fetchPrices(); // Initial fetch

    const interval = setInterval(() => {
        fetchPrices();
    }, 5000); // Fetch every 5 seconds

    return () => clearInterval(interval);
  }, [fetchPrices, isClient]);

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

    const summaryText = await getSummary({
      symbol: selectedSummarySymbol,
      alerts: alerts[selectedSummarySymbol],
    });

    setSummary(prev => ({ ...prev, [selectedSummarySymbol]: { loading: false, text: summaryText } }));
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

    const uniquePricePoints = Array.from(new Map(pricePoints.map(p => [p.time, p])).values());
    
    return uniquePricePoints;
  }, [alerts, selectedChartSymbol]);

  return (
      <div className="flex flex-col min-h-screen bg-background font-body p-4 sm:p-6 lg:p-8">
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
          <div className="flex items-center gap-3">
            <Icons.logo className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold font-headline text-foreground">Crypto Pulse</h1>
          </div>
          <Card className="w-full sm:w-auto sm:min-w-[300px]">
            <CardHeader className="p-4">
              <Label htmlFor="threshold-slider" className="text-sm font-medium flex items-center gap-2">
                <AlertCircle className="h-4 w-4" />
                Alert Threshold: <span className="text-primary font-bold">{threshold.toFixed(1)}%</span>
              </Label>
            </CardHeader>
            <CardContent className="p-4 pt-0">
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

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 flex-grow">
            <div className="xl:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="md:col-span-2">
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
                            {summary[selectedSummarySymbol]?.loading ? (
                                "Generating..."
                            ) : (
                                <>
                                    <Sparkles className="mr-2 h-4 w-4" /> Generate for {selectedSummarySymbol.replace('.P', '')}
                                </>
                            )}
                        </Button>
                    </CardContent>
                    <CardFooter>
                        {summary[selectedSummarySymbol]?.loading ? (
                            <div className="space-y-2 w-full">
                                <Skeleton className="h-4 w-4/5" />
                                <Skeleton className="h-4 w-full" />
                                <Skeleton className="h-4 w-3/4" />
                            </div>
                        ) : summary[selectedSummarySymbol]?.text ? (
                            <div className="text-sm prose prose-sm prose-invert max-w-none">
                                <p>{summary[selectedSummarySymbol].text}</p>
                            </div>
                        ) : (
                            <div className="text-center text-sm text-muted-foreground py-4 w-full">
                                Generate a summary to see it here.
                            </div>
                        )}
                    </CardFooter>
                </Card>

                <Card className="md:col-span-2">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <LineChart className="h-5 w-5 text-primary" />
                            Price History
                        </CardTitle>
                        <CardDescription>
                            Historical price chart based on triggered alerts for a symbol.
                        </CardDescription>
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
                                    <XAxis
                                        dataKey="time"
                                        tickLine={false}
                                        axisLine={false}
                                        tickMargin={8}
                                        tickFormatter={(value) => value}
                                    />
                                    <YAxis
                                        domain={['dataMin', 'dataMax']}
                                        tickLine={false}
                                        axisLine={false}
                                        tickMargin={8}
                                        tickFormatter={(value: number) => `$${value.toFixed(3)}`}
                                    />
                                    <Tooltip
                                        cursor={{ stroke: 'hsl(var(--border))', strokeWidth: 2, strokeDasharray: "3 3" }}
                                        content={<ChartTooltipContent
                                            formatter={(value) => `$${(value as number).toFixed(4)}`}
                                            labelFormatter={(label) => `Time: ${label}`}
                                        />}
                                    />
                                    <Area type="monotone" dataKey="price" stroke="hsl(var(--primary))" fill="url(#chart-fill)" strokeWidth={2} dot={false} />
                                </AreaChart>
                            </ChartContainer>
                        ) : (
                            <div className="text-center text-sm text-muted-foreground py-10">
                                Not enough data to display chart. At least 2 alerts are needed.
                            </div>
                        )}
                    </CardContent>
                </Card>
            </div>

            <Tabs defaultValue="prices" className="h-full flex flex-col xl:col-span-1">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="prices">Live Prices</TabsTrigger>
                    <TabsTrigger value="alerts">Alerts</TabsTrigger>
                </TabsList>
                <TabsContent value="prices" className="flex-grow">
                    <Card className="h-full">
                        <CardHeader>
                            <CardTitle>Live Prices</CardTitle>
                            <CardDescription>Monitoring {SYMBOLS_TO_WATCH.length} symbols from KuCoin.</CardDescription>
                        </CardHeader>
                        <CardContent className="h-[calc(100vh-380px)] p-0">
                            <ScrollArea className="h-full">
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-4 p-6 pt-0">
                                    {SYMBOLS_TO_WATCH.map(symbol => (
                                        <Card key={symbol} className="bg-card/50">
                                            <CardHeader className="flex flex-row items-center justify-between pb-2">
                                                <CardTitle className="text-lg">{symbol.replace('.P', '')}</CardTitle>
                                                <span className={cn(
                                                    "text-xs flex items-center",
                                                    (prices[symbol]?.change || 0) > 0 ? 'text-green-400' : (prices[symbol]?.change || 0) < 0 ? 'text-red-400' : 'text-muted-foreground'
                                                )}>
                                                    {(prices[symbol]?.change || 0) > 0 ? <ArrowUp className="h-3 w-3 mr-1" /> : (prices[symbol]?.change || 0) < 0 ? <ArrowDown className="h-3 w-3 mr-1" /> : null}
                                                    {(prices[symbol]?.change || 0).toFixed(2)}%
                                                </span>
                                            </CardHeader>
                                            <CardContent>
                                                <div className="text-2xl font-bold">
                                                    ${prices[symbol]?.current.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 }) || '...'}
                                                </div>
                                                <p className="text-xs text-muted-foreground">
                                                  PERP
                                                </p>
                                            </CardContent>
                                        </Card>
                                    ))}
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </Card>
                </TabsContent>
                <TabsContent value="alerts" className="flex-grow">
                    <Card className="h-full">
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
                        <CardContent className="h-[calc(100vh-380px)] p-0">
                            <ScrollArea className="h-full">
                                <div className="p-6 pt-0">
                                    {filteredAlerts.length === 0 ? (
                                        <div className="text-center text-muted-foreground py-10">No alerts triggered yet.</div>
                                    ) : (
                                        <div className="space-y-4">
                                            {filteredAlerts.map((alert, index) => (
                                                <div key={index} className="flex items-start gap-4">
                                                    <span className={cn("flex h-8 w-8 items-center justify-center rounded-full", alert.percent > 0 ? "bg-green-500/20 text-green-400" : "bg-red-500/20 text-red-400")}>
                                                        {alert.percent > 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}
                                                    </span>
                                                    <div className="flex-grow">
                                                        <p className="font-semibold">{alert.symbol.replace('.P','')} <span className="font-normal text-muted-foreground">({alert.time})</span></p>
                                                        <p className="text-sm">
                                                            Change: <span className={cn("font-bold", alert.percent > 0 ? "text-green-400" : "text-red-400")}>{alert.percent.toFixed(2)}%</span>
                                                        </p>
                                                        <p className="text-xs text-muted-foreground">
                                                            ${alert.old.toFixed(4)} → ${alert.new.toFixed(4)}
                                                        </p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </ScrollArea>
                        </CardContent>
                    </Card>
                </TabsContent>
            </Tabs>
        </div>
      </div>
  );
}
