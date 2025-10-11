
'use server';

/**
 * @fileOverview Generates a financial news feed.
 *
 * - generateNewsFeed - A function that generates a list of news articles.
 * - GenerateNewsFeedOutput - The return type for the generateNewsFeed function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import { parse } from 'node-html-parser';
import { GenerateNewsFeedInputSchema, GenerateNewsFeedOutputSchema, type GenerateNewsFeedInput, type GenerateNewsFeedOutput } from '@/app/lib/schemas';


const fetchWebPage = ai.defineTool(
    {
        name: 'fetchWebPage',
        description: 'Fetches the text content of a web page.',
        inputSchema: z.object({
            url: z.string().describe('The URL of the web page to fetch.'),
        }),
        outputSchema: z.string(),
    },
    async ({url}) => {
        try {
            const fetch = (await import('node-fetch')).default;
            const response = await fetch(url);
            if (!response.ok) {
                return `Error: Failed to fetch the page. Status code: ${response.status}`;
            }
            const html = await response.text();
            const root = parse(html);
            const textContent = root.querySelector('body')?.innerText || '';
            return textContent.substring(0, 5000); // Limit the content size
        } catch (e: any) {
            return `Error: Could not fetch the web page. ${e.message}`;
        }
    }
);

export async function generateNewsFeed(input: GenerateNewsFeedInput): Promise<GenerateNewsFeedOutput> {
  return generateNewsFeedFlow(input);
}

const newsFeedPrompt = ai.definePrompt({
    name: 'newsFeedPrompt',
    tools: [fetchWebPage],
    input: { schema: GenerateNewsFeedInputSchema },
    output: { schema: GenerateNewsFeedOutputSchema.nullable() },
    prompt: `You are a savvy crypto market analyst scanning the horizon for the next big pump.
Your task is to generate a JSON object containing a list of 5-7 recent and realistic-sounding news articles, social media posts, or analyses.
The JSON object must have a single key: "articles".

{{#if sourceUrl}}
First, use the fetchWebPage tool to get the content from this URL: {{sourceUrl}}.
Base your articles primarily on the information you find there.
{{else}}
Generate articles based on the following topics: {{topics}}.
{{/if}}


For each item in the "articles" array, provide:
- A compelling, attention-grabbing headline.
- A summary of one or two paragraphs explaining why this could lead to a price pump (e.g., new partnership, tokenomics change, celebrity endorsement, rising sentiment).
- A realistic source. This can be a major crypto news outlet (like CoinDesk, Decrypt) or a fictional but plausible influencer handle (e.g., "@WhaleWatcher", "@SmartMoneyETH").
- A recent, human-readable publication date (e.g., "Just now", "15 minutes ago").

Ensure the content is speculative, exciting, and captures the fast-paced, narrative-driven nature of the crypto market.
`,
    config: {
        temperature: 0.8,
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
    if (!output) {
      return { articles: [] };
    }
    return output;
  }
);

    
