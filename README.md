# Stocks for Stream Deck

Track one instrument per button on Stream Deck 7.1 or newer. Choose a view in the property inspector or press the button to cycle through price, day, month and year. Visible buttons refresh every five minutes.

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

### Risk Radar (2.2)

Drag **Risk Radar** onto a free key. Tap to cycle views, or use several keys and leave each on a different view. This action uses Yahoo daily adjusted closes independently of any Finnhub key. It checks for new data every 15 minutes while visible, excludes the current session until 20 minutes after the scheduled close, and shows the data date as DD/MM. Missing observations in the last 21 SPY sessions or prices over five days old suppress the signal.

Both rows show changes over 5 and 20 trading sessions. For ratios, the change is the ending ratio divided by its starting value, minus one, expressed as a percentage.

| Key | Interpretation |
| --- | --- |
| RISK | Experimental summary. ON if SPY, CYC / DEF and SPY / GLD each gain over 0.5%. OFF if all three fall more than 0.5%. Otherwise MIX. Each row is independent. |
| CYC / DEF | Equal initial weights within each basket. XLY, XLI and XLF divided by XLP, XLU and XLV. |
| SPY / GLD | US large-cap equities relative to gold. |
| XLY / XLP | Consumer discretionary relative to consumer staples. |
| RSP / SPY | Equal-weight S&P 500 relative to cap-weighted exposure. The EW badge summarizes the 20-session change using the same ±0.5% band. |
| SPY | Standalone performance of the equity benchmark. |

The rule describes relative price moves. It is an unvalidated heuristic and cannot measure fund subscriptions or redemptions. The sector baskets are a selection, and gold may move for reasons unrelated to investor risk appetite.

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
| `npm run preview` | Regenerate the sample grid from the SVG renderer |
| `npm run pack` | Run all checks and write the installer to `release/` |

### Pull requests and releases

Branch from an updated `master`. Use a short-lived branch and open a pull request. CI audits dependencies and uploads the validated package for seven days. GitHub deletes the remote branch after merge. Use `git fetch --prune` to remove stale tracking references.

For a release, update the version in `package.json`, the lockfile and the four-part manifest version together. After merge, run **Release** with the matching tag (for example `v2.1.0`) or push that tag. Publishing is separate from PR validation.
