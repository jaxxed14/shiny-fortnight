# shiny-fortnight

Personal Chrome extensions for Windows. The optional Windows helper checks this public repository once an hour while you are signed in. No Chrome Web Store account, GitHub login or subscription is required to receive updates.

- **Jaxxed** checks online counts and the owner's AI queue. Sign in to the owner account in the extension for usernames and inbox alerts. Online notifications may show usernames on the lock screen. Online alerts use the site's once-per-session visitor timestamp. Switching games does not restart a session. The site starts a new one after 30 minutes away. The first successful read establishes a baseline. Names are best-effort when one new account and one session appear together. If the session feed fails, online alerts pause.
- **Wooting** watches stage and delivery changes in a pinned tab and reopens it if closed. Disable the watch in Check settings before closing it to pause. It refreshes that same tab every five minutes only in the background with a readable stage. Keep the local `Wooting/order.js` file private. It is deliberately absent from GitHub. The personal setup ZIP includes it. For your own build, create it locally with the single line `export const order = 'https://hub.wooting.io/order/view?order_nr=YOUR_ORDER_NUMBER'`.

## Windows setup

1. Extract the personal ZIP to a permanent, private, writable folder on a Windows x64 PC. Keep both extension folders next to the updater. Disable previous copies first.
2. At `chrome://extensions`, enable Developer mode. Click **Load unpacked** twice, selecting **Jaxxed** and **Wooting** separately. New paths have fresh extension storage. Sign in again and set your preferences. If you already used the same paths, use **Reload**.
3. Double-click **Check updates.exe** to verify access. It is an unsigned build from the source here. **Enable hourly updates.cmd** asks for confirmation and registers the current user's scheduled task, starting after one minute. If your PC blocks setup, use manual checks. No administrator account is required by design.
4. Scheduled checks write **status.txt** next to the updater. Chrome checks local versions once a minute while running. Wooting defers its reload during a queue. Chrome may delay checks or require a manual reload. Close and reopen the popup after an update.
5. Run **Disable hourly updates.cmd** before moving or removing the folder. It removes the task named **Jaxxed and Wooting extension checks**. Remove the extensions in Chrome if desired.

## Trust and recovery

Only enable updates if you trust the maintainers of this repository. Anyone able to change main could supply new extension code with existing permissions. Protect the GitHub account and review changes before merging. Downloads use HTTPS, a fixed repository and owner ID, one commit per check, a fixed list of filenames and a higher numeric extension version. The helper refuses manifest changes other than version. It never downloads a replacement for itself, executes downloaded programs or sends local configuration to GitHub.

Each successful update keeps one local backup in a sibling folder ending in `.previous`. To restore it, disable hourly updates, close Chrome, move the current folder aside and rename the backup to its original name. Keep backups private as well.

## Publishing updates

Change the appropriate extension files and increment that folder's manifest version in the same commit on main. For Jaxxed worker changes, edit `source/src`, run `npm ci && npm test` in `source` and include the rebuilt `Jaxxed/worker.js`. Update the Go allowlist and distribute a new helper manually for changes to the file list or permission set. Never commit order.js, private bundles or login information.

Build the Windows helper from the repository root with Go 1.22 or later in PowerShell.

```powershell
$env:GOOS = "windows"
$env:GOARCH = "amd64"
go build -trimpath -buildvcs=false -ldflags="-s -w -H=windowsgui" -o "Check updates.exe" ./updater
```

Run `go test ./updater` and `node --test reload.test.cjs` for updater checks. The additional Wooting tests use Playwright with Linux Chromium and a local order.js. They mock the order page.

## Optional iPhone notifications

[ntfy.sh blocks direct publishing from browsers](https://docs.ntfy.sh/publish/#publishing-from-a-website). Download [Phone Relay for Windows x64](https://github.com/jaxxed14/shiny-fortnight/raw/refs/heads/main/Phone-Relay-Windows-x64.zip), extract it to a permanent folder and run **Start phone alerts.cmd**. Choose Y to start at sign-in. **Stop phone alerts.cmd** removes that shortcut and stops the relay. The unsigned relay is installed separately from the extension updater. Build it from this repository with the same Go command as the updater, replacing the output with "relay/Phone Relay.exe" and the package with ./relay.

The relay listens only on 127.0.0.1 port 47826. It checks Chrome extension origins and accepts up to 20 alerts per minute. Other local programs can imitate those origins. No topic or message is stored by the relay. It sends validated summaries over HTTPS to ntfy.sh.

Open **Phone alerts · ntfy** in either extension. Generate a random topic, subscribe to that exact name on ntfy.sh in the ntfy app and allow notifications on your phone. Enable forwarding, save and use **Test phone alert**. To share the subscription, copy the same topic into the other extension and enable forwarding there too. Settings stay local to each Chrome profile and extension.

Anyone who knows the name of an unreserved public topic can read or publish messages. Keep the name out of screenshots and repositories. The ntfy server receives and may cache alert summaries. Wooting sends stage and delivery changes. Jaxxed sends online times and counts or question counts, with usernames optional and question content excluded.

Keep the PC awake and Chrome running. Phone quiet hours use PC time. Jaxxed also respects its main alert filters and quiet hours. Manual phone tests bypass quiet hours. High priority still respects iOS notification settings. A successful test confirms server acceptance only. Failed phone alerts are not retried and do not cancel desktop alerts.

Run npm test in source to regenerate the shared phone code in both extensions and test forwarding. Run node --test phone-panel.test.cjs from the repository root with Playwright and Linux Chromium for the popup controls.
