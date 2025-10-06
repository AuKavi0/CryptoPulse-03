
"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Building2, Clock, Sparkles } from "lucide-react";
import { type NewsFeedState } from "../dashboard";

interface NewsFeedTabProps {
    newsFeed: NewsFeedState;
    fetchNews: () => void;
}

export function NewsFeedTab({ newsFeed, fetchNews }: NewsFeedTabProps) {
    return (
        <Card className="h-full flex flex-col">
            <CardHeader>
                <CardTitle>Crypto Intelligence Feed</CardTitle>
                <CardDescription>AI-generated news and analysis about potential market-moving events.</CardDescription>
            </CardHeader>
            <CardContent>
                <Button onClick={fetchNews} disabled={newsFeed.loading}>
                    {newsFeed.loading ? "Fetching News..." : <><Sparkles className="mr-2 h-4 w-4" /> Generate News Feed</>}
                </Button>
            </CardContent>
            <CardContent className="flex-grow">
                <ScrollArea className="h-[calc(100vh-320px)] pr-4">
                    {newsFeed.loading ? (
                        <div className="space-y-6">{[...Array(3)].map((_, i) => (<div key={i} className="space-y-2"><Skeleton className="h-5 w-4/5" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-16 w-full" /></div>))}</div>
                    ) : newsFeed.articles.length > 0 ? (
                        <div className="space-y-6">
                            {newsFeed.articles.map((article, index) => (
                                <div key={index} className="space-y-2 border-b pb-4 last:border-b-0">
                                    <h3 className="font-semibold text-lg">{article.headline}</h3>
                                    <div className="flex items-center text-xs text-muted-foreground gap-4">
                                        <div className="flex items-center gap-1.5"><Building2 className="h-3 w-3" /><span>{article.source}</span></div>
                                        <div className="flex items-center gap-1.5"><Clock className="h-3 w-3" /><span>{article.publishedDate}</span></div>
                                    </div>
                                    <p className="text-sm text-foreground/80">{article.summary}</p>
                                </div>
                            ))}
                        </div>
                    ) : ( <div className="text-center text-muted-foreground py-10 border rounded-md flex items-center justify-center h-full"><p>Click the button to generate an AI-powered news feed.</p></div> )}
                </ScrollArea>
            </CardContent>
        </Card>
    );
}

    