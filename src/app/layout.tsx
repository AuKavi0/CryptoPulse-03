
import type {Metadata} from 'next';
import { Space_Grotesk } from "next/font/google";
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { cn } from '@/lib/utils';
import { SidebarProvider } from '@/components/ui/sidebar';

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
});

export const metadata: Metadata = {
  title: 'Crypto Pulse',
  description: 'Monitor cryptocurrency prices and get AI-powered trend summaries.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={cn(spaceGrotesk.variable, "dark")} style={{colorScheme: 'dark'}}>
      <head />
      <body className="antialiased bg-background text-foreground">
        <SidebarProvider>
          {children}
        </SidebarProvider>
        <Toaster />
      </body>
    </html>
  );
}

    