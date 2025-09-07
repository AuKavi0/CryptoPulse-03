
"use client";

import { useMemo } from 'react';
import { type PriceData } from '../dashboard';
import { SYMBOLS_TO_WATCH } from '@/lib/constants';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Search, ArrowUp, ArrowDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LivePriceListProps {
    prices: Record<string, PriceData>;
    symbolSearch: string;
    setSymbolSearch: (value: string) => void;
    onSymbolClick: (symbol: string) => void;
}

const formatPrice = (price: number) => {
    if (price < 10) {
      return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
    }
    return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export function LivePriceList({ prices, symbolSearch, setSymbolSearch, onSymbolClick }: LivePriceListProps) {
    const filteredSymbols = useMemo(() => {
        return SYMBOLS_TO_WATCH.filter(symbol => 
          symbol.toLowerCase().includes(symbolSearch.toLowerCase())
        );
      }, [symbolSearch]);
      
    return (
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
                                onClick={() => onSymbolClick(symbol)}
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
    );
}
