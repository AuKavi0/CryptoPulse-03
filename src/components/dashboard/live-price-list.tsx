

"use client";

import React, { useMemo, useState } from 'react';
import { type PriceData } from '../dashboard';
import { SYMBOLS_TO_WATCH } from '@/lib/constants';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Search, ArrowUp, ArrowDown, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Switch } from '../ui/switch';
import { Label } from '../ui/label';
import { Button } from '../ui/button';

interface LivePriceListProps {
    prices: Record<string, PriceData>;
    symbolSearch: string;
    setSymbolSearch: (value: string) => void;
    onSymbolClick: (symbol: string) => void;
    favorites: string[];
    onToggleFavorite: (symbol: string) => void;
    filterFavorites?: boolean;
    singleSymbol?: string;
}

const formatPrice = (price: number) => {
    if (price < 10) {
      return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 6 });
    }
    return price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

export const PriceItem = React.memo(function PriceItem({
    symbol,
    priceData,
    isFavorite,
    onSymbolClick,
    onToggleFavorite,
    animationDelay,
  }: {
    symbol: string;
    priceData?: PriceData;
    isFavorite: boolean;
    onSymbolClick: (symbol: string) => void;
    onToggleFavorite: (symbol: string) => void;
    animationDelay: string;
  }) {
    return (
        <Card
            className="bg-card/50 transition-transform transform hover:scale-[1.02] hover:shadow-lg animate-fade-in-up"
            style={{ animationDelay }}
        >
            <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div
                    className="flex-grow cursor-pointer hover:text-primary transition-colors"
                    onClick={() => onSymbolClick(symbol)}
                >
                    <CardTitle className="text-base">{symbol.replace('.P', '')}</CardTitle>
                </div>
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(symbol);
                    }}
                    aria-label={`Toggle favorite for ${symbol}`}
                >
                    <Star className={cn(
                        "h-4 w-4 transition-colors",
                        isFavorite ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground hover:text-yellow-400"
                    )} />
                </Button>
                <span className={cn(
                    "text-xs flex items-center font-semibold w-20 justify-end transition-colors duration-300",
                    (priceData?.change || 0) > 0 ? 'text-green-500' : (priceData?.change || 0) < 0 ? 'text-red-500' : 'text-muted-foreground'
                )}>
                    {(priceData?.change || 0) > 0 ? <ArrowUp className="h-3 w-3 mr-1" /> : (priceData?.change || 0) < 0 ? <ArrowDown className="h-3 w-3 mr-1" /> : null}
                    {(priceData?.change || 0).toFixed(2)}%
                </span>
            </CardHeader>
            <CardContent
                className="cursor-pointer"
                onClick={() => onSymbolClick(symbol)}
            >
                <div className="text-xl font-bold">
                    {priceData?.current ? `$${formatPrice(priceData.current)}` : <Skeleton className="h-6 w-24" />}
                </div>
            </CardContent>
        </Card>
    );
});

export function LivePriceList({ prices, symbolSearch, setSymbolSearch, onSymbolClick, favorites, onToggleFavorite, filterFavorites = false, singleSymbol }: LivePriceListProps) {
    const [showFavoritesOnly, setShowFavoritesOnly] = useState(filterFavorites);

    const filteredSymbols = useMemo(() => {
        if (singleSymbol) return [singleSymbol];
        let symbols = (showFavoritesOnly || filterFavorites) ? favorites : SYMBOLS_TO_WATCH;
        if (filterFavorites) return symbols; // For dashboard view, don't use the text search
        return symbols.filter(symbol => 
          symbol.toLowerCase().includes(symbolSearch.toLowerCase())
        );
      }, [symbolSearch, showFavoritesOnly, favorites, filterFavorites, singleSymbol]);
      
    if (filterFavorites) {
        return (
             <div className="grid grid-cols-1 gap-4">
                {filteredSymbols.map((symbol, index) => (
                    <PriceItem
                        key={symbol}
                        symbol={symbol}
                        priceData={prices[symbol]}
                        isFavorite={favorites.includes(symbol)}
                        onSymbolClick={onSymbolClick}
                        onToggleFavorite={onToggleFavorite}
                        animationDelay={`${index * 20}ms`}
                    />
                ))}
            </div>
        )
    }

    return (
        <Card className="h-full flex flex-col">
            <CardHeader>
                <CardTitle>Live Prices</CardTitle>
                <CardDescription>Monitoring {SYMBOLS_TO_WATCH.length} symbols. Click a symbol to see its real-time chart.</CardDescription>
                <div className="flex flex-col gap-2 pt-2">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Search symbols..."
                            className="pl-9"
                            value={symbolSearch}
                            onChange={(e) => setSymbolSearch(e.target.value)}
                        />
                    </div>
                     <div className="flex items-center space-x-2">
                        <Switch id="favorites-only" checked={showFavoritesOnly} onCheckedChange={setShowFavoritesOnly} />
                        <Label htmlFor="favorites-only">Show Favorites Only</Label>
                    </div>
                </div>
            </CardHeader>
            <CardContent className="flex-grow p-0">
                <ScrollArea className="h-[calc(100vh-270px)]">
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 p-6 pt-0">
                        {filteredSymbols.map((symbol, index) => (
                           <PriceItem
                                key={symbol}
                                symbol={symbol}
                                priceData={prices[symbol]}
                                isFavorite={favorites.includes(symbol)}
                                onSymbolClick={onSymbolClick}
                                onToggleFavorite={onToggleFavorite}
                                animationDelay={`${index * 20}ms`}
                           />
                        ))}
                    </div>
                </ScrollArea>
            </CardContent>
        </Card>
    );
}
