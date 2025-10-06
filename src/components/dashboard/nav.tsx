
"use client";

import { Icons } from "@/components/icons";
import { Sidebar, SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarHeader, SidebarFooter, SidebarTrigger, SidebarContent, SidebarGroup, SidebarGroupLabel } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { getNewsFeed } from "@/app/actions";
import { type NewsArticle } from '@/app/lib/schemas';
import { useToast } from "@/hooks/use-toast";
import { useState, useCallback } from "react";
import { LayoutDashboard, LineChart, Bell, TrendingUp, Newspaper, AlertCircle, Building2, Clock, BarChart, PanelLeft, Moon, Sun } from 'lucide-react';
import { useTheme } from "next-themes";

interface AppNavigationProps {
    activeView: string;
    setActiveView: (view: string) => void;
    threshold: number;
    setThreshold: (value: number) => void;
}

export function AppNavigation({ activeView, setActiveView, threshold, setThreshold }: AppNavigationProps) {
    const { setTheme, theme } = useTheme();
    const [newsFeed, setNewsFeed] = useState<{ loading: boolean, articles: NewsArticle[] }>({ loading: false, articles: [] });
    const { toast } = useToast();

    const fetchNews = useCallback(async () => {
        setNewsFeed({ loading: true, articles: [] });
        try {
            const topics = ["Meme coin hype", "Solana ecosystem", "Base chain narrative", "AI-related crypto tokens", "Upcoming token unlocks", "Influencer mentions"];
            const result = await getNewsFeed({ topics, sourceUrl: "https://www.binance.com/en/support/announcement/list/48" });
            setNewsFeed({ loading: false, articles: result.articles });
        } catch (error) {
            console.error("Error fetching news:", error);
            toast({ title: "Error Fetching News", description: "Could not generate news feed from AI.", variant: "destructive" });
            setNewsFeed({ loading: false, articles: [] });
        }
    }, [toast]);

    return (
        <Sidebar>
            <SidebarHeader>
                <div className="flex items-center gap-2">
                    <Icons.logo className="h-7 w-7 text-primary" />
                    <span className="text-xl font-semibold">Crypto Pulse</span>
                </div>
            </SidebarHeader>
            <SidebarContent>
                <SidebarMenu>
                    <SidebarGroup>
                        <SidebarGroupLabel>Main</SidebarGroupLabel>
                        <SidebarMenuItem>
                            <SidebarMenuButton onClick={() => setActiveView('dashboard')} isActive={activeView === 'dashboard'} tooltip="Dashboard">
                                <LayoutDashboard />
                                <span>Dashboard</span>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                         <SidebarMenuItem>
                            <SidebarMenuButton onClick={() => setActiveView('live-prices')} isActive={activeView === 'live-prices'} tooltip="Live Prices">
                                <LineChart />
                                <span>Live Prices</span>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                        <SidebarMenuItem>
                            <SidebarMenuButton onClick={() => setActiveView('alerts')} isActive={activeView === 'alerts'} tooltip="Price Alerts">
                                <Bell />
                                <span>Price Alerts</span>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarGroup>
                    <SidebarGroup>
                         <SidebarGroupLabel>Charts</SidebarGroupLabel>
                         <SidebarMenuItem>
                            <SidebarMenuButton onClick={() => setActiveView('price-chart')} isActive={activeView === 'price-chart'} tooltip="Real-time Chart">
                                <LineChart />
                                <span>Real-time Chart</span>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                         <SidebarMenuItem>
                            <SidebarMenuButton onClick={() => setActiveView('alert-chart')} isActive={activeView === 'alert-chart'} tooltip="Alert History Chart">
                                <BarChart />
                                <span>Alert History</span>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarGroup>
                    <SidebarGroup>
                         <SidebarGroupLabel>AI Tools</SidebarGroupLabel>
                         <SidebarMenuItem>
                            <Dialog onOpenChange={(open) => open && fetchNews()}>
                                <DialogTrigger asChild>
                                    <SidebarMenuButton tooltip="News Feed">
                                        <Newspaper />
                                        <span>News Feed</span>
                                    </SidebarMenuButton>
                                </DialogTrigger>
                                <DialogContent className="sm:max-w-md">
                                    <DialogHeader>
                                        <DialogTitle>Crypto Intelligence Feed</DialogTitle>
                                        <DialogDescription>AI-generated news and analysis about potential market-moving events.</DialogDescription>
                                    </DialogHeader>
                                    <ScrollArea className="h-[60vh] mt-4 pr-4">
                                        {newsFeed.loading ? (
                                            <div className="space-y-6">{[...Array(3)].map((_, i) => (<div key={i} className="space-y-2"><Skeleton className="h-5 w-4/5" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-16 w-full" /></div>))}</div>
                                        ) : newsFeed.articles.length > 0 ? (
                                            <div className="space-y-6">
                                                {newsFeed.articles.map((article, index) => (
                                                    <div key={index} className="space-y-2 border-b pb-4">
                                                        <h3 className="font-semibold text-lg">{article.headline}</h3>
                                                        <div className="flex items-center text-xs text-muted-foreground gap-4">
                                                            <div className="flex items-center gap-1.5"><Building2 className="h-3 w-3" /><span>{article.source}</span></div>
                                                            <div className="flex items-center gap-1.5"><Clock className="h-3 w-3" /><span>{article.publishedDate}</span></div>
                                                        </div>
                                                        <p className="text-sm text-foreground/80">{article.summary}</p>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : ( <div className="text-center text-muted-foreground py-10"><p>No news available. Try refreshing.</p></div> )}
                                    </ScrollArea>
                                </DialogContent>
                            </Dialog>
                        </SidebarMenuItem>
                        <SidebarMenuItem>
                           <SidebarMenuButton onClick={() => setActiveView('signals')} isActive={activeView === 'signals'} tooltip="Trading Signals">
                                <TrendingUp />
                                <span>Trading Signals</span>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarGroup>
                </SidebarMenu>
            </SidebarContent>
            <SidebarFooter>
                <Card className="shadow-none bg-transparent border-none">
                    <CardHeader className="p-3">
                        <Label htmlFor="threshold-slider" className="text-sm font-medium flex items-center gap-2">
                            <AlertCircle className="h-4 w-4" />
                            <span className="group-[[data-state=expanded]]/sidebar-wrapper:inline group-[[data-state=collapsed]]/sidebar-wrapper:hidden">Alert Threshold: <span className="text-primary font-bold">{threshold.toFixed(1)}%</span></span>
                        </Label>
                    </CardHeader>
                    <CardContent className="p-3 pt-0 group-[[data-state=expanded]]/sidebar-wrapper:inline group-[[data-state=collapsed]]/sidebar-wrapper:hidden">
                        <Slider id="threshold-slider" min={0.1} max={10} step={0.1} value={[threshold]} onValueChange={(value) => setThreshold(value[0])} />
                    </CardContent>
                </Card>
                <div className="flex items-center justify-between p-2">
                    <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                        <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                        <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                        <span className="sr-only">Toggle theme</span>
                    </Button>
                    <SidebarTrigger variant="ghost" size="icon" className="h-10 w-10" aria-label="Toggle Sidebar">
                        <PanelLeft/>
                    </SidebarTrigger>
                </div>
            </SidebarFooter>
        </Sidebar>
    )
}
