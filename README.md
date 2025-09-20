# P2P Auto Trader

A professional automated cryptocurrency trading system with intelligent price competition algorithms for the Remitano P2P platform. This sophisticated trading bot continuously monitors competitor prices and dynamically adjusts your buy/sell offers to maintain optimal market positioning.

## 🚀 Features

- **Automated Price Competition**: Monitors competitor prices and adjusts your offers accordingly
- **Multi-Currency Support**: Supports BTC, ETH, LTC, XRP, BCH, BNB, and USDT
- **Stay Active Functionality**: Keeps your session alive to avoid being moved to the back of the queue
- **Smart Price Calculation**: Uses margin-based pricing with safety limits
- **Real-time Monitoring**: Continuous monitoring with configurable refresh intervals
- **Error Handling**: Robust error handling with automatic retries

## 📋 Prerequisites

- Node.js (>= 14.0.0)
- npm or pnpm
- Remitano account with API access
- Active P2P offers on Remitano

## 🛠 Installation

1. Clone the repository:
```bash
git clone https://github.com/yojimboshi/p2p-auto-trader.git
cd p2p-auto-trader
```

2. Install dependencies:
```bash
npm install
# or
pnpm install
```

3. Set up environment variables:
Create a `.env` file in the root directory with your Remitano API credentials:

```env
# Remitano API Credentials
REMITANO_API_KEY=your_api_key_here
REMITANO_API_SECRET=your_api_secret_here
REMITANO_API_TOKEN=your_api_token_here

# Remitano Login URL (for stay active functionality)
REMITANO_LOGIN_URL=https://remitano.com/my/login/YOUR_LOGIN_TOKEN_HERE
```

## 🔧 Configuration

### Competitor Lists

The system uses hardcoded competitor lists in `src/caller.js` for targeted price competition:

- **`namelists`**: Competitor usernames to compete against for sell orders
- **`namelistb`**: Competitor usernames to compete against for buy orders

```javascript
// Hardcoded competitor tracking lists
var namelists = [
  "competitor1",
  "competitor2", 
  "competitor3"
  // Add actual competitor usernames you want to track
];

var namelistb = [
  "buycompetitor1",
  "buycompetitor2"
  // Add actual buy competitor usernames
];
```

### Data Persistence

The system uses lightweight JSON file storage for exchange rate limits:

- **`src/save.js`**: Stores main trading limits (AskLimit, BidLimit)
- **`src/saveU.js`**: Stores USDT-specific trading limits

These files automatically save your configured price limits between sessions without requiring a database. Example structure:
```json
{"AskLimit":4.66,"BidLimit":4.43}
```

### Trading Parameters

Key configuration parameters in the main script:

- **`pMargin`**: Profit margin percentage (default: 0.035 = 3.5%)
- **`maxAskLimit`**: Maximum selling price
- **`minBidLimit`**: Minimum buying price
- **`closeTime`**: Trading stop time (24-hour format, e.g., 2330 = 11:30 PM)

## 🚀 Usage

### Main Trading Bot

Start the main price competition bot:

```bash
npm start
# or
node src/index.js
```

The bot will:
1. Ask for your price limits (lowest sell rate, highest buy rate)
2. Ask if you want to enable autotrading
3. Start monitoring and adjusting prices automatically

### USDT-Specific Trading

For USDT-only trading:

```bash
npm run usdt
# or
node src/usdt.js
```

### Stay Active Feature

To keep your session active and avoid queue repositioning:

```bash
npm run stay-active
# or
node src/stayActive.js
```

This script:
- Logs into your Remitano account automatically
- Rotates between different P2P pages every 9 minutes
- Keeps your offers visible and prevents queue demotion

## 🔄 How It Works

### Price Competition Algorithm

1. **Data Fetching**: Retrieves your current offers and competitor offers
2. **Competitor Analysis**: Analyzes competitor prices from your configured lists
3. **Price Calculation**: Calculates optimal prices based on:
   - Lowest competitor sell price (for your sell offers)
   - Highest competitor buy price (for your buy offers)
   - Your configured profit margins
   - Safety limits (min/max prices)
4. **Price Updates**: Updates your offers via Remitano API
5. **Repeat**: Continues monitoring with configurable intervals

### Competitor Selection Criteria

The bot only considers competitors that:
- Are online and active (`online_or_auto: true`)
- Use local bank payment method
- Have sufficient volume (configurable minimums)
- Are in your competitor lists (`namelists` or `namelistb`)
- Are not your own offers

### Safety Features

- **Price Limits**: Enforces minimum and maximum price boundaries
- **Error Handling**: Graceful handling of API errors and network issues
- **Timeout Protection**: Request timeouts to prevent hanging
- **Validation**: Input validation for all price calculations

## 📊 Monitoring & Data Management

The bot provides real-time feedback:

- **Competitor Information**: Shows which competitors are being tracked from hardcoded lists
- **Price Adjustments**: Logs all price changes with before/after values
- **Persistent Storage**: Automatically saves/loads exchange rate limits from JSON files
- **Error Messages**: Clear error reporting for troubleshooting
- **Session Status**: Countdown timers and status updates

### Lightweight Data Storage

Instead of using a database, the system employs simple JSON file persistence:

- **Automatic Save**: Price limits are automatically saved when you configure them
- **Session Recovery**: Previous limits are loaded on startup
- **No Database Required**: Simple file-based storage keeps the system lightweight
- **Manual Override**: You can manually edit the JSON files if needed

## 🛡 Security Notes

- Never commit your API credentials to version control
- Use environment variables for all sensitive data
- Regularly rotate your API keys
- Monitor your trading activity regularly
- Set appropriate price limits to prevent unexpected trades

## 🔧 Troubleshooting

### Common Issues

1. **API Authentication Errors**
   - Verify your API credentials are correct
   - Check if your API keys have expired
   - Ensure proper permissions are set

2. **No Competitors Found**
   - Update hardcoded competitor lists in `src/caller.js`
   - Check if competitors are online and active
   - Verify competitors have sufficient volume
   - Ensure competitor usernames are spelled correctly

3. **Price Not Updating**
   - Check your price limits aren't too restrictive
   - Verify you have active offers on Remitano
   - Check for API rate limiting

### Debug Mode

For additional logging, you can modify the console output in the source files to get more detailed information about the bot's decision-making process.

## 📝 File Structure

```
├── src/
│   ├── index.js          # Main trading bot (multi-currency)
│   ├── usdt.js           # USDT-specific trading bot
│   ├── caller.js         # Hardcoded competitor lists and currency definitions
│   ├── remitano-client.js # Remitano API client
│   ├── API.js            # Alternative API implementation
│   ├── stayActive.js     # Session keep-alive functionality
│   ├── save.js           # Main trading limits storage (JSON)
│   └── saveU.js          # USDT trading limits storage (JSON)
├── package.json          # Dependencies and scripts
├── .gitignore           # Git ignore rules (excludes save files)
└── README.md            # This file
```

## ⚠️ Disclaimer

This bot is for educational and personal use only. Cryptocurrency trading involves risk, and automated trading can amplify both profits and losses. Use at your own risk and always monitor your trading activity. The authors are not responsible for any financial losses incurred through the use of this software.

## 📄 License

ISC License - see package.json for details.

## 🤝 Contributing

Feel free to submit issues, feature requests, or pull requests to improve this bot.