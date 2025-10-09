
"use client";

import { type Alert } from "../dashboard";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Search, Trash2, ArrowUp, ArrowDown, TrendingUp } from "lucide-react";
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { formatPriceFixed } from "../dashboard";

interface AlertsTabProps {
    allAlerts: Alert[];
    symbolSearch: string;
    setSymbolSearch: (value: string) => void;
    setAlerts: (alerts: Record<string, Alert[]>) => void;
    onAlertClick: (symbol: string) => void;
}

export function AlertsTab({ allAlerts, symbolSearch, setSymbolSearch, setAlerts, onAlertClick }: AlertsTabProps) {

    const filteredAlerts = useMemo(() => {
        let alertsToFilter = allAlerts;
        
        if (symbolSearch) {
          alertsToFilter = alertsToFilter.filter(alert =>
            alert.symbol.toLowerCase().includes(symbolSearch.toLowerCase())
          );
        }
        
        return alertsToFilter.sort((a, b) => new Date(`1970/01/01 ${b.time}`).getTime() - new Date(`1970/01/01 ${a.time}`).getTime());
      }, [allAlerts, symbolSearch]);

    return (
        <Card className="h-full flex flex-col">
            <CardHeader>
                <CardTitle>Price Alerts & Signals</CardTitle>
                <CardDescription>All significant price movements and generated trading signals. Click an item to see its chart.</CardDescription>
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
            <CardContent className="flex-grow">
                <ScrollArea className="h-[calc(100vh-270px)]">
                    {filteredAlerts.length === 0 ? (
                        <div className="text-center text-muted-foreground py-10 border rounded-md">No alerts or signals triggered yet.</div>
                    ) : (
                        <div className="space-y-4">
                            {filteredAlerts.map((alert, index) => {
                                const isSignal = alert.percent === -9999;
                                const isLongSignal = isSignal && alert.old > 0;
                                const isShortSignal = isSignal && alert.old < 0;

                                return (
                                <div 
                                    key={`${alert.id}-${index}`}
                                    className="flex items-start gap-4 p-3 rounded-md hover:bg-muted cursor-pointer transition-colors animate-fade-in-up"
                                    style={{ animationDelay: `${index * 50}ms` }}
                                    onClick={() => onAlertClick(alert.symbol)}
                                >
                                     <span className={cn(
                                        "flex h-8 w-8 items-center justify-center rounded-full", 
                                        isSignal && "bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400",
                                        !isSignal && alert.percent > 0 && "bg-green-100 dark:bg-green-900/50 text-green-600 dark:text-green-400",
                                        !isSignal && alert.percent < 0 && "bg-red-100 dark:bg-red-900/50 text-red-600 dark:text-red-400"
                                    )}>
                                        {isSignal ? <TrendingUp className="h-4 w-4" /> : (alert.percent > 0 ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />)}
                                    </span>
                                    <div className="flex-grow">
                                        <p className="font-semibold">{alert.symbol.replace('.P','')} <span className="font-normal text-muted-foreground">({alert.time})</span></p>
                                        {isSignal ? (
                                            <>
                                                <p className={cn("text-sm font-bold", isLongSignal ? "text-green-500" : "text-red-500")}>
                                                    {alert.reason}
                                                </p>
                                                <p className="text-xs text-muted-foreground">
                                                     Entry: ${formatPriceFixed(Math.abs(alert.old))}
                                                </p>
                                            </>
                                        ) : (
                                            <>
                                                <p className="text-sm">
                                                    Change: <span className={cn("font-bold", alert.percent > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400")}>{alert.percent.toFixed(2)}%</span>
                                                </p>
                                                <p className="text-xs text-muted-foreground">
                                                    ${formatPriceFixed(alert.old)} → ${formatPriceFixed(alert.new)}
                                                </p>
                                            </>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                        </div>
                    )}
                </ScrollArea>
            </CardContent>
        </Card>
    );
}
