# Discord Bot

A Discord bot built with discord.js for server management and monitoring.

## Features

- Server moderation and logging
- Member tracking and monitoring
- Message handling and responses
- Voice channel management
- Custom configuration per server

## Prerequisites

- Node.js (v16 or higher)
- Discord Bot Token
- npm or yarn

## Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd discord-bot
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file with your Discord bot token:
   ```bash
   cp .env.example .env
   ```
   
   Then edit `.env` and add your bot token:
   ```
   BOT_TOKEN=your_token_here
   ```

4. Run the bot:
   ```bash
   npm start
   ```

## Configuration

Edit `config.json` to configure the bot for your servers:
- Add your server ID as a key
- Provide the logging channel ID as the value

Example:
```json
{
  "726783803066023937": "1413145727084920832",
  "1387757105368403978": "1456073121764479007"
}
```

## File Structure

- `discordbot.js` - Main bot file
- `config.json` - Server configuration
- `package.json` - Project dependencies
- `sounds/` - Sound files directory

## License

ISC

## Support

For issues or questions, please open an issue on GitHub.
