![Stocks for Stream Deck · A six-key candlestick chart with volume and moving averages](./docs/cover.png)

Build a market dashboard on Stream Deck 7.1 or newer. The cover uses the plugin's chart renderer with synthetic prices and an illustrated device.

| Action | Use it for | Keys |
| --- | --- | --- |
| **Market Desk** | Sector rotation, charts, macro data, calendar, alerts, portfolio and fund flows | 14 recommended |
| **Market Wall** | Panoramic chart with a sector heatmap | 1–14 on a standard deck |
| **Risk Radar** | Cross-asset comparisons and risk appetite | 1 per indicator |
| **Stocks** | Individual prices and intraday charts | 1 per symbol |

## Market Desk

On a new page, keep Back in the lower left. Drag **Market Desk** onto the other 14 keys. The first ten keys should form two complete rows of five. Each tile opens a view. Press **Home** at the bottom right to return. You can also select a view and press the preview keys in the inspector. Smaller layouts have a **Page** key from three keys up. The full candle matrix requires the 14-key layout.

| Top row | | | | |
| --- | --- | --- | --- | --- |
| Health | Trend | Breadth | Credit | Volatility |
| Rotation | Macro | Alerts | Calendar | Portfolio |
| Back | Flows | Charts | Theme | Nasdaq status |

- **Rotation** compares each sector ETF with SPY over 20 sessions. Tap Ratio to display the latest five-session relative return minus the preceding five-session relative return in percentage points. Positive relative strength with rising momentum is Leading. Positive strength with falling momentum is Weakening. Negative strength with rising momentum is Improving. Negative strength with falling momentum is Lagging. Zero falls on the nonnegative side. Tap a sector to chart it.
- **Charts** shows completed daily OHLC bars and available volume. Tap the chart for 3×2, 2×2 and 5×1 layouts. Prev and Next cycle through the watchlist. Moving averages use closing prices. The **Theme** key on Desk Home cycles Night, OLED, Mono and Ocean for all four Stocks actions on this installation. The same setting is available in the Desk inspector. Other visible plugin keys follow automatically, and newly opened pages use the saved theme. Native Stream Deck navigation and website icons are separate from plugin graphics.
- **Macro** shows Treasury yields and the 10Y minus 2Y spread from [FRED](https://fred.stlouisfed.org/series/DGS10), plus Yahoo index, futures, crypto and FX data. Tap a value for 1, 5 or 20 observations. The line covers up to 21 closes. Each key uses its own date. Treasury changes are in basis points. Futures rollovers can affect comparisons.
- **Alerts** checks the latest completed observation while Market Desk is visible. It detects 20-session RISK transitions, VIX/VIX3M crossing above one, a five-observation HY spread increase crossing the configured threshold, daily moves, 50/200-day moving average crosses and 52-week extremes. Tap an event to acknowledge it. Silent suppresses badge emphasis. The list is a snapshot, with no background notification service or event archive.
- **Calendar** shows a countdown to scheduled [Fed](https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm), [ECB](https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html), [CPI](https://www.bls.gov/schedule/news_release/cpi.htm) and [US jobs](https://www.bls.gov/schedule/news_release/empsit.htm) announcements. Local times assume the usual policy release hours. Meetings can change. Tap Next for previous quarterly EPS versus estimates. Yahoo earnings dates are indicative. TBD means no usable date or result. Nasdaq status is a cached US market indicator.
- **Flows** shows [ICI estimated weekly ETF net issuance](https://www.ici.org/research/stats/etf_flows) in USD billions. Tap to step through the published weeks. Domestic and world equity are parts of Equity. Taxable and municipal are parts of Bond. The miniature line spans the release history. Use Import for individual ETF data from your own source.

### Personal settings

Select one Market Desk key, open the second menu and save one field at a time. Use decimal points. Settings are shared by all Market Desk pages on this installation.

| Field | Format |
| --- | --- |
| Watchlist | Up to eight symbols such as `SPY, QQQ, AAPL` |
| Alerts | Daily absolute percentage threshold and five-observation credit spread threshold in bp, e.g. `3, 25` |
| Portfolio → Edit | One USD position per line, e.g. `AAPL, 2, 180.25, Technology`. Enter symbol, quantity, unit cost and optional sector. Up to 20 distinct long positions |
| ETF import | One row per observation, e.g. `GLD, 2026-03-16, -12.5`. Enter ticker, date and signed USD millions. Up to 24 rows |

Saving replaces the selected list. An empty portfolio or ETF input clears it. Portfolio totals use current quantities, matched closes and user-entered costs. EUR value requires a matching EUR/USD date. Returns exclude dividends, taxes, fees and realized trades. Update quantities and costs for splits. Tap Reveal to show amounts and Hide to conceal them. Leaving the view resets privacy. Holdings are stored in Stream Deck global settings on the computer, outside exported action settings. This is local storage without additional encryption. The plugin sends symbols to data providers. It does not send your position sizes or costs to those providers.

### Reading Market Health

The score is the rounded mean of four rounded components, each clamped to 0–100. Trend is 50 plus 10 times the SPY percentage return over 20 sessions. Breadth is the percentage of 11 sector ETFs with positive returns over that period. Credit is 50 plus 20 times the percentage change in HYG/IEF. Volatility is 50 plus 200 times one minus VIX/VIX3M. All four use aligned closes. Missing inputs suppress the composite. These experimental weights describe recent market conditions. No predictive performance is implied.

Market Desk refreshes visible views every five minutes and countdowns every minute. Daily price data have a 15-minute cache. Treasury data are cached for an hour, calendars and fund data for six hours. Public feeds can change format or be delayed. No brokerage connection or trade execution is included.

### Market Wall (2.4)

![Market Wall on a 15-key deck, synthetic example](./docs/market-wall.svg)

Create a new page and drag **Market Wall** onto each free key, starting at the top left. On a 15-key deck keep Back in the lower left. The first three adjacent keys display one chart. The remaining eleven show the [US sector ETFs](https://www.ssga.com/us/en/institutional/capabilities/equities/sector-investing/select-sector-etfs) in fixed positions. A single key also works.

| Press | Result |
| --- | --- |
| Left chart key | Cycle 5, 20 and 40 completed sessions across the page |
| Right chart key, if present | Switch the map between adjusted returns and relative performance against SPY |
| Middle chart key | Reset the chart to SPY |
| Sector | Chart that sector. A gold outline marks it. Press it again to return to SPY |

Select any Wall key in Stream Deck to set the chart, period, comparison and **Full row**. The first gap or row boundary ends the chart. Full row removes the three-key cap. Additional chart labels show cumulative performance through the indicated session. After the eleven sectors, larger decks can display twelve additional ETF comparisons. The wall uses visible keys on one device in reading order. Settings are shared on that page.

**RISING** counts displayed sectors with a positive return. **BEAT SPY** counts those outperforming SPY. **PARTIAL** means a sector is missing. In comparison mode, sector percentages and lines show changes in the ETF/SPY ratio. SPY itself always shows its own return. The dashed line marks the starting value. Each mini chart uses its own vertical scale. The bottom bar shows absolute movement up to 6%. The heat tint follows the same scale except on OLED, which keeps the background black.

Yahoo adjusted closes are checked every 15 minutes using SPY dates. The EOD date is the observation date. These are historical returns and do not measure cash flows. Both screenshots in this document use synthetic prices.

### Individual quotes

Choose a view in the property inspector or press the button to cycle through price, day, month and year. Visible quote buttons refresh every five minutes.

![Eight example keys rendered with synthetic prices](./docs/tiles.svg)

## Getting started

Download the `.streamDeckPlugin` file from [Releases](https://github.com/PhantoNull/stock-ticker-stream-deck-plugin/releases) and open it in Stream Deck. Drag **Stocks** onto a key and enter a symbol. The inspector supports English and Italian. It previews the same image as the button and displays the provider's quote time in your local time zone when available.

- **Yahoo** is the default for new buttons. No key is needed. Try `AAPL`, `BTC-USD` or `EURUSD=X`. The chart endpoint is unofficial and can change or throttle requests.
- **Finnhub** requires a personal key. Enter it and press **Save key**. The [Stock Candles endpoint](https://finnhub.io/docs/api) requires Premium access. Market status uses the US exchange.
- Quotes may be delayed. The refresh interval does not indicate the age of the last trade.

### Reading a key

| View | Percentage reference |
| --- | --- |
| Price and D | Previous close. The chart uses intraday samples for the latest session. |
| M and Y | Close before the trailing month or year, falling back to the first available close. |

The dashed line marks the reference price. The dot, clock and moon on the price view indicate regular hours, pre-market and after-hours or closed. No icon means the session is unknown.

If a chart fails, the button shows the same provider's price and **daily change** with a warning. `ACCESS` means the provider denied access. `NO CHART` means history is unavailable. For quote errors, check the key (`API KEY`), symbol (`NO DATA`), request quota (`LIMIT`) or connection (`OFFLINE`).

### Risk Radar (2.3)

Drag **Risk Radar** onto a free key. Select an indicator in the inspector or tap to cycle through the twelve views. Enable **Pin view** to prevent accidental changes. You can still change a pinned view in the inspector. Use multiple keys to compare indicators side by side.

Visible keys check for new data every 15 minutes. The date on each key is the observation date in DD/MM format. The Yahoo views use daily adjusted closes and SPY's US trading calendar. They exclude the current session until 20 minutes after its scheduled close. Missing prices in the 21-session window or a last observation more than five days old suppress that reading. HY OAS uses FRED's own publication dates. No Finnhub token is needed.

Both rows show changes over 5 and 20 sessions or observations. For ratios, the change is the ending ratio divided by its starting value, minus one, expressed as a percentage. Rising volatility ratios and widening credit spreads use the negative color. Other numeric views use the positive color for increases. Night and OLED use mint and pink, Ocean uses cyan and orange, and Mono uses grayscale. The signs always show the numeric direction.

| Key | Interpretation |
| --- | --- |
| RISK | Experimental summary. ON if SPY, CYC / DEF and SPY / GLD each gain over 0.5%. OFF if all three fall more than 0.5%. Otherwise MIX. Each row is independent. |
| CYC / DEF | Equal initial weights within each basket. XLY, XLI and XLF divided by XLP, XLU and XLV. |
| SPY / GLD | US large-cap equities relative to gold. |
| XLY / XLP | Consumer discretionary relative to consumer staples. |
| RSP / SPY | Equal-weight S&P 500 relative to cap-weighted exposure. The EW badge summarizes the 20-session change using the same ±0.5% band. |
| SPY | Standalone performance of the equity benchmark. |
| VIX / VIX3M | Current ratio of 30-day to three-month implied volatility, plus its percentage changes. Above 1, near-term volatility exceeds three-month volatility. [Cboe term structure](https://www.cboe.com/tradable_products/vix/term_structure) |
| HY OAS | ICE BofA US High Yield Index Option-Adjusted Spread, from [FRED BAMLH0A0HYM2](https://fred.stlouisfed.org/series/BAMLH0A0HYM2). The level and both changes are in basis points. One percentage point equals 100 bp. The key uses published weekday values, skipping missing releases and weekend month-end marks. |
| IWM / SPY | Russell 2000 small caps relative to the S&P 500. |
| QQQ / SPY | Nasdaq-100 relative to the S&P 500. |
| Cu / Au | Copper futures (`HG=F`) relative to gold futures (`GC=F`). Contract rolls can affect this reading. |
| HYG / IEF | High yield corporate bonds relative to 7–10 year US Treasuries. Both interest rates and duration affect this ETF ratio. |

The RISK rule is unchanged. The six additional views are independent of it. The rule is an unvalidated heuristic and cannot measure fund subscriptions or redemptions. The sector baskets are a selection, and gold may move for reasons unrelated to investor risk appetite.

The plugin requests spread data directly from FRED only when HY OAS is displayed. The package contains no downloaded market data. See the [ICE Data Indices series notes](https://fred.stlouisfed.org/series/BAMLH0A0HYM2) for usage and redistribution terms.

### Upgrading from 2.0

Earlier builds could write Finnhub keys to local plugin logs and include them in exported profiles, even on Yahoo buttons. Rotate any previously configured key. Review old logs, exports and backups before sharing them.

Starting with 2.1, each button migrates its old key when it first appears. Visit each page and profile before exporting. The token goes to [plugin global settings](https://docs.elgato.com/streamdeck/sdk/guides/settings/) and each button retains a reference. Identical legacy keys and duplicated buttons share a credential. Replacing or forgetting that credential affects every button using it. On another computer, re-enter the key. To remove an unused key on a Yahoo button, temporarily select Finnhub, press **Forget key**, then return to Yahoo.

## Development

Use Node.js 24 and npm. The Stream Deck CLI is installed locally.

```sh
npm ci
npm run check
npm run link
```

Link once on the development machine. Run `npm run watch` while editing, then `npm run restart` to load the new bundle. The development link points to the working tree. Switching branches can change the plugin that Stream Deck loads.

| Command | Result |
| --- | --- |
| `npm test` | Type check, bundle with esbuild and run offline tests, including an SDK WebSocket simulation |
| `npm run check` | Run tests and validate with the Elgato CLI |
| `npm run preview` | Regenerate the quote grid and Market Wall SVGs |
| `node scripts/cover.mjs` | Write the synthetic cover to `release/cover.html`. Capture a 1280 × 560 viewport at 2× density as `docs/cover.png` |
| `npm run pack` | Run all checks and write the installer to `release/` |

### Pull requests and releases

Branch from an updated `master`. Use a short-lived branch and open a pull request. CI audits dependencies and uploads the validated package for seven days. GitHub deletes the remote branch after merge. Use `git fetch --prune` to remove stale tracking references.

For a release, update the version in `package.json`, the lockfile and the four-part manifest version together. After merge, run **Release** with the matching tag (for example `v2.1.0`) or push that tag. Publishing is separate from PR validation.
