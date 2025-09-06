
'use server';

/**
 * @fileOverview Generates a financial news feed.
 *
 * - generateNewsFeed - A function that generates a list of news articles.
 * - GenerateNewsFeedInput - The input type for the generateNewsFeed function.
 * - GenerateNewsFeedOutput - The return type for the generateNewsFeed function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const GenerateNewsFeedInputSchema = z.object({
  topics: z.array(z.string()).describe('A list of financial topics to generate news about.'),
});
export type GenerateNewsFeedInput = z.infer<typeof GenerateNewsFeedInputSchema>;

const NewsArticleSchema = z.object({
    headline: z.string().describe('The headline of the news article.'),
    summary: z.string().describe('A one to two paragraph summary of the news article.'),
    source: z.string().describe('The source of the news, e.g., "Bloomberg".'),
    publishedDate: z.string().describe('The publication date of the article in a human-readable format, e.g., "2 hours ago".'),
});
export type NewsArticle = z.infer<typeof NewsArticleSchema>;

const GenerateNewsFeedOutputSchema = z.object({
  articles: z.array(NewsArticleSchema).describe('A list of generated news articles.'),
});
export type GenerateNewsFeedOutput = z.infer<typeof GenerateNewsFeedOutputSchema>;


export async function generateNewsFeed(input: GenerateNewsFeedInput): Promise<GenerateNewsFeedOutput> {
  return generateNewsFeedFlow(input);
}

const newsFeedPrompt = ai.definePrompt({
    name: 'newsFeedPrompt',
    input: { schema: GenerateNewsFeedInputSchema },
    output: { schema: GenerateNewsFeedOutputSchema },
    prompt: `You are a financial news correspondent for Bloomberg.
Your task is to generate a list of 3-5 recent and realistic-sounding news articles based on the following topics: {{jsonStringify topics}}.

For each article, provide:
- A compelling and professional headline.
- A summary of one or two paragraphs.
- The source, which should always be "Bloomberg".
- A recent, human-readable publication date (e.g., "45 minutes ago", "3 hours ago").

Ensure the content is relevant to the current economic climate and sounds authentic.
`,
    config: {
        temperature: 0.7,
    },
});


const generateNewsFeedFlow = ai.defineFlow(
  {
    name: 'generateNewsFeedFlow',
    inputSchema: GenerateNewsFeedInputSchema,
    outputSchema: GenerateNewsFeedOutputSchema,
  },
  async (input) => {
    const { output } = await newsFeedPrompt(input);
    return output!;
  }
);
