

"use client";

import { useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Combobox } from '@/components/ui/combobox';
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartConfig } from '@/components/ui/chart';
import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis } from 'recharts';
import { type PriceData, formatPriceFixed } from '../dashboard';
import { LivePriceList } from './live-price-list';

const chartConfig = {
  price: {
    label: "Price",
    color: "hsl(var(--chart-1))",
  },
} satisfies ChartConfig;

interface ChartPanelProps {
    title: string;
    description: string;
    selectedSymbol: string;
    onSymbolChange: (symbol: string) => void;
    chartData: { time: string; price: number }[];
    noDataText: string;
    prices: Record<string, PriceData>;
    favorites: string[];
    onToggleFavorite: (symbol: string) => void;
    onSymbolClick: (symbol: string) => void;
    symbolsToWatch: string[];
}

export function ChartPanel({ title, description, selectedSymbol, onSymbolChange, chartData, noDataText, prices, favorites, onToggleFavorite, onSymbolClick, symbolsToWatch }: ChartPanelProps) {
    const chartComboboxItems = useMemo(() => {
        return symbolsToWatch.map(symbol => ({
            value: symbol,
            label: symbol.replace('.P', '')
        }));
    }, [symbolsToWatch]);

    return (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 h-full">
            <Card className="h-full flex flex-col">
                <CardHeader>
                    <CardTitle>{title}</CardTitle>
                    <CardDescription>{description}</CardDescription>
                     <Combobox
                        items={chartComboboxItems}
                        value={selectedSymbol}
                        onChange={onSymbolChange}
                        placeholder="Select a symbol..."
                        searchPlaceholder="Search symbols..."
                        notfoundtext="No symbols found."
                        className="w-full sm:w-[300px] pt-2"
                    />
                </CardHeader>
                <CardContent className="flex-grow">
                    {chartData.length > 1 ? (
                        <ChartContainer config={chartConfig} className="h-[calc(100vh-320px)] w-full">
                            <AreaChart data={chartData} margin={{ top: 5, right: 20, left: -10, bottom: 5 }}>
                                <defs>
                                    <linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="var(--color-price)" stopOpacity={0.8} />
                                        <stop offset="95%" stopColor="var(--color-price)" stopOpacity={0.1} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                                <XAxis dataKey="time" tickLine={false} axisLine={false} tickMargin={8} />
                                <YAxis domain={['dataMin', 'dataMax']} tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(value: number) => `$${formatPriceFixed(value)}`} />
                                <Tooltip content={<ChartTooltipContent formatter={(value) => `$${formatPriceFixed(value as number)}`} labelFormatter={(label) => `Time: ${label}`} />} />
                                <Area type="monotone" dataKey="price" stroke="var(--color-price)" fill="url(#chart-fill)" strokeWidth={2} dot={false} />
                            </AreaChart>
                        </ChartContainer>
                     ) : (
                        <div className="text-center text-sm text-muted-foreground py-10 border rounded-md h-full flex items-center justify-center">
                            <p>{noDataText}</p>
                        </div>
                    )}
                </CardContent>
            </Card>
             <div className="h-full">
                <LivePriceList 
                    symbolsToWatch={symbolsToWatch}
                    prices={prices} 
                    symbolSearch="" 
                    setSymbolSearch={() => {}} 
                    onSymbolClick={onSymbolClick} 
                    favorites={favorites} 
                    onToggleFavorite={onToggleFavorite} 
                    filterFavorites={true}
                    singleSymbol={selectedSymbol}
                />
            </div>
        </div>
    );
}
