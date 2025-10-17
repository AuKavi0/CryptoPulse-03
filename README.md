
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

You can deploy this application on Replit by following these steps. The most common method is to import it from a GitHub repository.

### 1. Create a GitHub Repository and Push Your Code
Before you can import the project into Replit, your project code must exist in a GitHub repository.

1.  **Sign in to GitHub**: Go to [github.com](https://github.com) and sign in.
2.  **Create a New Repository**:
    *   Click the **"+"** icon in the top-right corner and select **"New repository"**.
    *   Give your repository a name (e.g., `crypto-pulse-dashboard`).
    *   Choose whether to make it public or private.
    *   **Do not** initialize it with a README, .gitignore, or license file, as your project already has these.
    *   Click **"Create repository"**.
3.  **Upload Your Project Files**:
    *   On the next page, GitHub will show you a URL for your new repository. Copy this URL (it will look like `https://github.com/your-username/your-repo-name.git`).
    *   Open the **built-in terminal** in your development environment. It's usually located in a tab at the bottom of the screen. When you open it, you'll already be in the correct project directory.
    *   Run the following commands one by one in the terminal:
        ```bash
        # Initialize a new git repository in your project folder
        git init -b main

        # Add all the files to be tracked by git
        git add .

        # Create your first commit (a snapshot of your code)
        git commit -m "Initial commit"

        # Link your local repository to the one you created on GitHub
        # Replace the URL with the one you copied from GitHub
        git remote add origin https://github.com/your-username/your-repo-name.git

        # Push your code to the GitHub repository
        git push -u origin main
        ```

### 2. Import Project from GitHub into Replit

1.  **Log into Replit**: Go to `replit.com` and log into your account.

2.  **Create a New Repl**: On your Replit dashboard, click the **`+ Create Repl`** button, which is usually at the top-left of the page.

3.  **Import from GitHub**: A "Create a new Repl" modal will appear. In the top-right of this modal, click the **`Import from GitHub`** button.

4.  **Connect and Select Repository**:
    *   If you haven't connected your GitHub account to Replit yet, you will be prompted to do so.
    *   Once connected, paste the URL of your GitHub repository into the "GitHub URL" field.
    *   Replit will analyze the repository. It should automatically detect that this is a Next.js project and select the correct template.

5.  **Create the Repl**: Click the **`Import from GitHub`** button at the bottom of the modal. Replit will clone your repository and set up the environment.

### 3. Add Secrets
The application requires a Gemini API key to power its AI features.

*   In the Replit sidebar on the left, click the **"Secrets"** tab (it looks like a padlock).
*   Add a new secret with the key `GEMINI_API_KEY` and paste your Google AI Studio API key as the value.

### 4. Run the Application
*   Once the project is imported and the secret is set, click the main **"Run"** button at the top of the screen.
*   Replit will automatically run `npm install` to get all the packages.
*   It will then start the application in development mode. You can view the live app in the "Webview" panel.

### 5. Deploy for Production
For a live, public URL, you'll need to deploy your application.

*   In the top-right of your Repl, click the **`Deploy`** button.
*   Follow the on-screen instructions. Replit will use the build and start commands configured in the `.replit` file (`npm run build` and `npm run start`) to create a production-ready deployment.

Your application should now be deployed and accessible via a public Replit URL.
