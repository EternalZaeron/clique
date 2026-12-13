# Clique

**A private circle of friends who see each other's real Solana trades.**

You and a few friends join a clique. When one of you buys or sells a coin, the trade shows up as a moment in everyone's feed, read straight from the wallet and verified on Solana. Friends react, tip $1 in USDC, or buy the same coin in one tap. Every price comes from CoinGecko.

Built for **Long Tail: Seeker Mobile Apps with CoinGecko Data** (CoinGecko × Superteam, December 2026).

[![CI](https://github.com/EternalZaeron/clique/actions/workflows/ci.yml/badge.svg)](https://github.com/EternalZaeron/clique/actions/workflows/ci.yml)

**[Watch the demo (2:02)](https://youtube.com/shorts/w6obgeXHJRk)** · **[Download the APK](https://github.com/EternalZaeron/clique/releases/latest)** (Android, arm64) · [How CoinGecko is used](#how-coingecko-is-used) · [How Solana Mobile is used](#how-solana-mobile-is-used)

| Moments | A trade | Chat | Week |
| --- | --- | --- | --- |
| ![Feed](docs/screens/feed.webp) | ![Moment](docs/screens/moment.webp) | ![Chat](docs/screens/chat.webp) | ![Week](docs/screens/week.webp) |

The screenshots are the app's built-in demo, which runs without a wallet.

## Built during the hackathon

All of Clique was built during Long Tail. The project was scaffolded on 9 December 2026 with `npx solana-mobile@latest create` (the `expo-kit-uniwind` template), and Clique itself was built on it from 11 December: the app, the server, trade detection, payments, chat and widgets.

## Why

Group chats are full of "I'm in $BONK" and nobody knows whether it's true, when they bought, or how it went. Public copy-trading apps show you strangers. Clique is for the people you actually trust: a handful of friends, real trades only, and nobody's dollar amounts unless they choose to show them.

## What it does

- **Moments from real trades.** Clique watches your wallet. A new buy or sell becomes a moment with the price since you traded, a 48-hour chart marking the entry, 24h change, DEX volume and liquidity.
- **You decide what gets shared.** By default a trade waits in your inbox ("Only you see this until you share"). Turn off "Ask before sharing" and trades post on their own.
- **Sells with a result.** A sell shows how you did against your average buy price.
- **Buy and sell inside the app.** Buy any coin from a friend's moment, or sell what you hold from your profile, through Jupiter. You approve every swap in your own wallet. Pay with USDC or SOL, preset or custom amounts.
- **Tips.** Send a friend $1 in USDC for a good call, straight from wallet to wallet.
- **Chat.** One chat per clique, with GIFs and reactions. Trades go to chat only when someone presses "Send to chat". `/ping` rings everyone's phone for something urgent, and each friend can mute your pings.
- **Week tab.** A leaderboard in percent only, plus what the clique holds and how those coins move. Amounts stay private.
- **Your feed, your rules.** Hide sells, set a minimum trade size, or pick whose trades you see. You can also hide someone straight from their profile.
- **Home-screen widgets.** A friend's latest trade, the clique's mood this week, what the clique holds, and the latest ping.
- **Push notifications** for new moments, tips, pings and big moves in coins the clique holds.
- Up to 10 cliques per wallet and 25 people per clique, joined with an invite code or link.

## How CoinGecko is used

All market and wallet data comes from the CoinGecko API (Pro), called only from our server so the key never ships in the app.

| What you see | Endpoint |
| --- | --- |
| Your trades, turned into moments | `/onchain/networks/solana/wallets/{wallet}/trades` |
| Sell result against your average buy | `/onchain/wallets/{wallet}/pnl` |
| Coin price, 24h change, logo, many at once | `/onchain/networks/solana/tokens/multi/{addresses}` |
| DEX volume and liquidity | `/onchain/networks/solana/pools/{pool}` |
| 48-hour chart on every moment | `/onchain/networks/solana/pools/{pool}/ohlcv/hour` |
| Coin names and images for listed coins | `/search`, `/coins/{id}` |

CoinGecko is credited wherever its data appears: on every chart, the price ticker, coin cards in chat, the Week tab, the buy and sell sheets, and the home-screen widgets.

CoinGecko's wallet trades are merged with the wallet's own Solana transactions, so a swap shows up within seconds, including multi-hop routes. When both sources see the same transaction, CoinGecko's numbers win. Prices are cached briefly on the server so a whole clique shares one lookup.

## How Solana Mobile is used

- **Mobile Wallet Adapter** for sign-in and for every transaction (swaps, tips). Clique never holds funds or keys.
- **Sign in with Solana.** The server issues the sign-in message and checks the signature before creating a session.
- **Seeker Genesis Token and .skr names.** A Seeker owner gets a Seeker badge, and their primary `.skr` name is shown next to the address.
- **Native Android:** home-screen widgets, notification channels with real sounds, and haptics.

## How it's built

```
Android app (Expo, React Native)  ──►  Cloudflare Workers (app, core)  ──►  CoinGecko API
   Mobile Wallet Adapter                  Durable Objects: one per clique        Solana RPC
   Jupiter swaps, USDC tips               (moments, chat, members)               Firebase push
   home-screen widgets                    a one-minute cron for auto-sharing     GIPHY
```

- `src/`: the app. Screens are in `src/screens`, wallet and payments in `src/lib/pay.ts`, widgets in `src/widgets`.
- `server/`: the Worker. Trade detection is in `server/src/coins.ts` and `server/src/chain.ts`, a clique's state in `server/src/circle.ts`.

## Run it yourself

The app (needs Node 20+, JDK 17 and the Android SDK):

```bash
npm install
npx expo prebuild -p android --clean
cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

The server (needs a Cloudflare account and a CoinGecko API key):

```bash
cd server
npm install
cp .env.example .dev.vars   # fill in CG_KEY and SESSION_SECRET
npx wrangler dev
```

Optional server secrets, set with `npx wrangler secret put`: `SOLANA_RPC` (a mainnet RPC URL), `GIPHY_KEY` (chat GIFs) and `FCM_SA` (a Firebase service account for push). No real keys are in the repository.

The app points at the hosted API by default; `.env.example` in the project root shows how to point it elsewhere. Without a wallet it opens a demo clique, so you can look around before connecting.

## License

Apache 2.0
