
import { z } from 'zod';

// Schemas for generate-news-feed
export const GenerateNewsFeedInputSchema = z.object({
  topics: z.array(z.string()).describe('A list of financial topics to generate news about.'),
  sourceUrl: z.string().optional().describe('An optional URL to source the news from.'),
});
export type GenerateNewsFeedInput = z.infer<typeof GenerateNewsFeedInputSchema>;

export const NewsArticleSchema = z.object({
    headline: z.string().describe('The headline of the news article or social media post.'),
    summary: z.string().describe('A one to two paragraph summary of the news or analysis.'),
    source: z.string().describe('The source of the news, e.g., "CoinDesk", "Decrypt", or a social media handle like "@CryptoCred".'),
    publishedDate: z.string().describe('The publication date of the article in a human-readable format, e.g., "45 minutes ago".'),
});
export type NewsArticle = z.infer<typeof NewsArticleSchema>;

export const GenerateNewsFeedOutputSchema = z.object({
  articles: z.array(NewsArticleSchema).describe('A list of generated news articles.'),
});
export type GenerateNewsFeedOutput = z.infer<typeof GenerateNewsFeedOutputSchema>;


// Schemas for generate-trading-signal
export const GenerateTradingSignalInputSchema = z.object({
  symbol: z.string().describe('The cryptocurrency symbol (e.g., BTCUSDT.P).'),
  timeframe: z.enum(['1m','5m','15m','30m','1h','4h','8h','12h','1d']).default('1h').describe('The timeframe for the analysis (e.g., 1h, 4h, 1d).'),
  strategy: z.enum(["ULTRA_SIGNAL", "SUPER_SIGNAL", "MOON_LANDING", "MACD", "SUPERTREND", "RSI", "ROC", "PSAR", "CHANDELIER_EXIT", "2_EMA_CROSS", "TSI", "Stochastic", "SSL Channel", "DMI (ADX)", "Awesome Oscillator", "VWAP", "Ichimoku", "B-Xtrender", "Vortex Indicator", "STC"]).default("MACD").describe("The trading strategy to use."),
});
export type GenerateTradingSignalInput = z.infer<typeof GenerateTradingSignalInputSchema>;

export const GenerateTradingSignalOutputSchema = z.object({
  signalType: z.enum(["LONG", "SHORT", "NO_SIGNAL"]).describe("The type of signal generated."),
  asset: z.string().describe("The asset for which the signal was generated."),
  timeframe: z.string().describe("The timeframe used for analysis."),
  entry: z.number().nullable().describe("The suggested entry price."),
  tp1: z.number().nullable().describe("The first take-profit target."),
  tp2: z.number().nullable().describe("The second take-profit target."),
  sl: z.number().nullable().describe("The suggested stop-loss price."),
  reason: z.string().describe("A brief explanation of why the signal was or was not generated."),
  timestamp: z.string().describe("The UTC timestamp when the signal was generated."),
});
export type GenerateTradingSignalOutput = z.infer<typeof GenerateTradingSignalOutputSchema>;

// Schemas for generate-all-trading-signals
export const GenerateAllTradingSignalsInputSchema = z.object({
    strategy: GenerateTradingSignalInputSchema.shape.strategy,
    timeframe: GenerateTradingSignalInputSchema.shape.timeframe,
    symbols: z.array(z.string()).describe("A list of symbols to scan."),
});
export type GenerateAllTradingSignalsInput = z.infer<typeof GenerateAllTradingSignalsInputSchema>;

export const GenerateAllTradingSignalsOutputSchema = z.object({
    signals: z.array(GenerateTradingSignalOutputSchema).describe("A list of all trading signals found across all symbols for the given strategy.")
});
export type GenerateAllTradingSignalsOutput = z.infer<typeof GenerateAllTradingSignalsOutputSchema>;


// Schemas for analyze-trading-signal
export const AnalyzeTradingSignalInputSchema = GenerateTradingSignalOutputSchema;
export type AnalyzeTradingSignalInput = z.infer<typeof AnalyzeTradingSignalInputSchema>;

export const AnalyzeTradingSignalOutputSchema = z.object({
  analysis: z.string().describe('A detailed, multi-paragraph analysis of the trading signal, explaining the indicators, potential risks, and market context.'),
});
export type AnalyzeTradingSignalOutput = z.infer<typeof AnalyzeTradingSignalOutputSchema>;
