
# Crypto Pulse: AI-Powered Crypto Monitoring Dashboard

Welcome to Crypto Pulse, a comprehensive, real-time cryptocurrency monitoring dashboard designed to provide traders and enthusiasts with an edge in the fast-paced crypto market. This application combines live data feeds, customizable alerts, and powerful AI-driven analysis into a single, intuitive interface.

## Key Features

### 1. Live Price Tracking & Data Efficiency
- **Real-time Data**: Connects directly to the Binance API to stream live prices for over 400 cryptocurrency perpetual symbols.
- **Efficient WebSocket Strategy**: The application uses an individual `@trade` stream for each symbol. This is a highly efficient approach, as the WebSocket only sends a data packet when a trade actually occurs, meaning a price change has happened. This avoids a constant "firehose" of redundant data, significantly reducing internet bandwidth consumption.
- **Searchable List**: The main view includes a live-updating list of all monitored symbols, which can be instantly filtered using the search bar.

#### Estimated Data Usage
Based on the efficient `@trade` stream, the estimated data consumption is very low. A single trade message is approximately 150 bytes. Even with a high-end average assumption of one trade every few seconds per symbol, the total monthly data usage is estimated to be in the range of **15-30 GB per month**. Actual usage will vary with market volatility and is often lower.

### 2. Customizable Price Change Alerts
- **Threshold Slider**: A simple slider in the header allows you to set a percentage threshold (e.g., 0.5%).
- **Automatic Alerts**: The app automatically generates and displays an alert whenever a symbol's price moves more than your set threshold within a 5-second interval.
- **Local Storage**: All triggered alerts are saved to your browser's local storage, so your session data persists.

### 3. Interactive Charts
- **Real-time Chart**: Click any symbol in the live price list to view a chart displaying its price movements over the last hour.
- **Alert History Chart**: Click on any alert in the "Price Alerts" or "Daily Summary" tabs to see a historical chart constructed from all the price points of previously triggered alerts for that specific symbol.

### 4. AI-Powered Analysis & Summaries

- **AI Daily Summary**:
  - With a single click, you can ask a GenAI model to analyze all the price alerts generated throughout the day.
  - It returns a concise, human-readable paragraph summarizing the day's most significant market movements and volatility.

- **Financial News Feed**:
  - A slide-out panel provides an AI-generated feed of financial news summaries.
  - The AI acts as a correspondent, generating relevant news based on key economic indicators that influence the market (e.g., Federal Reserve policy, inflation data).

- **Advanced Trading Signal Generator**:
  - This is the application's most powerful feature. It moves beyond simple price changes to perform sophisticated technical analysis.
  - A server-side Genkit flow scans all 400+ symbols simultaneously, calculating indicators like **EMA (Exponential Moving Average)**, **RSI (Relative Strength Index)**, **ATR (Average True Range)**, and **Volume**.
  - It identifies potential **`LONG`** (buy) or **`SHORT`** (sell) signals based on proven trading strategies (e.g., EMA crossovers confirmed by RSI and volume).
  - Results are presented in a clean, actionable format, including the suggested **entry price**, two **take-profit targets**, and a calculated **stop-loss level**.

## Deployment on Replit

You can deploy this application on Replit by following these steps:

1.  **Import Project**: Import this project into your Replit account.
2.  **Add Secrets**: The application requires a Gemini API key to power its AI features.
    *   In the Replit sidebar, go to the **"Secrets"** tab (it looks like a padlock).
    *   Add a new secret with the key `GEMINI_API_KEY` and paste your Google AI Studio API key as the value.
3.  **Run the Application**:
    *   Click the **"Run"** button. Replit will automatically install the dependencies and start the development server.
    *   For a production deployment, use Replit's deployment features. The `.replit` file is already configured to use the correct build and start commands (`npm run build` and `npm run start`).

Your application should now be running and accessible via the Replit webview URL.
