# Bóveda

A year's money, month by month, on the phone: the Finance Book workbook as an app, in Nova's shapes and motion and
its own colours (silk in a banknote's green and gold, ecru, old gold for what's chosen, and a colour for each kind of money; the car's lights in its motion, and beside them each screen putting itself together a piece at a
time: titles wiping in, figures rolling in digit by digit, rows arriving one after another, and
figures that change rolling from the old amount to the new). English and Spanish, following the phone.

**Colours, 60 / 30 / 10.** Muted and earthy, each taken from the owner's own palette. The ground is dark (60%): the page
a cool green near black (`#010504`), its cards (`#040D0A`) and buttons a step or two up from it. Ecru is its opposite in lightness (30%, with the
open section's money colour), for words and figures only: no card, bar or button is filled with it. The tab bar is the
cards' ground, and a switch's chosen cell a lighter step (`#2A3C36`). Old gold (`#745D2B`) is the accent (10% at most): the chosen piece of a page's switch, the one filled button;
its paler step (`#C2A25F`) draws lines and words on the ground (how far the pay period has run). Clay (`#C18B68`) is kept for
whatever runs short, and is never a kind of money.

**The picture.** Every page opens on a picture (`assets/ground.webp`, drawn by `tools/light.js`: silk falling in long folds, near black that opens into the icon's cool, deep green, meets a line of soft yellow, and turns gold in the heart of each fold, all neighbours on the wheel, under the sprayed grain of Paper's [Grain Gradient](https://shaders.paper.design/grain-gradient)), corner to corner from the very top of the screen,
under the status bar. No page has a title or keeps room for one: the first thing stands right under the clock, and the round buttons
are on the switch's line. The picture ends halfway down that line (Planner: the switch of sections under the chart, whose card stands on the picture; Settings: its Back up now
button), where the solid page
rises over it; nothing is see-through, and charts stay in their cards below. As in Koma, the page goes up over it and
the picture drifts after it a fifth as far (with reduced motion it goes with the page). What passes under the clock stretches up,
runs together and sinks into the dark, each easing in, in a strip 22 px taller than the status bar (`.page-shade`). It stands
still while a page comes in (`.stage` in `css/app.css`). Where the phone can, it is alive: the folds sway under a grain that holds still, never the same twice
(`js/light.js`; the sections' totals have it too); it rests when out of sight or when the phone's animations are off.

**Shapes.** Nova's rules as its repository now has them: one curve, 12 px, for every shape that stands on its own (a card,
a tile, a switch, a box); half of it inside a card or a dialog, and never less than 4; a line's twelve months and the
payday's days are groups, 4 px apart, with one outline. Buttons are pills and discs, small marks and a chart's bars square. No borders: only
guides (between rows, an axis). A switch's chosen piece slides to the word tapped, its words written as sentences; a
box being typed in lightens. Type has seven sizes: 44, 34, 22, 16, 14, 12 and 11.
Each weight has one job: Book is what's read; Medium the main amounts, what's typed, and small capitals (a tag, a tab);
Demibold a title, a section, what's chosen and a sum of rows; Bold a button, and nothing else. Capitals name a fixed part of the app (a title, a section, a tab,
a tag); everything read is a sentence. A button is always in capitals, and holds words or an icon, never both. Nova's four checkers
(`tools/check-*.js` there) pass on every page and dialog.

A section's total is lit by two soft swirls over the whole card, swaying where they are, quieter behind the words and the bar:
the same shape for every kind of money, only its colours change. `node tools/light.js` draws them still (`assets/veil-*.webp`),
by the shaders and colours of `js/light.js`.

Each kind of money has one family, in the charts and on its section's total: sand for income, silver for expenses and the
money to spend from, emerald for savings, burgundy for debt, heather for funds. Each line, account or fund is a step of its
family; with more of them than the family has colours, they take colours in between (`FAMILY` in `js/app.js`). Charts
stay on the cards' ground. The three in the planner's chart (silver, emerald, burgundy) are the "platinum" set: the emerald a little lighter and the burgundy deeper, so they are told apart by brightness too; its bars
are lit from the foot, with the silk's grain, and hold still (`bars` in `js/light.js`; `assets/bars-*.webp` while they grow). All twelve scales, 100 to 900, are at the top of `css/app.css`; a number is close to one lightness in
every one, so families can be swapped step for step.

**The lock.** The Android app opens with your fingerprint. The vault's door (`js/vault.js`, the icon's in full, made
solid with WebGL in `js/door.js`; flat where the phone can't) stands in a dark room, under one lamp, on a polished floor, with slow shafts of green light thrown over the wall and the floor and on the door's edges, a warm light inside the vault that shows through the gap round the door, and all of the door mirrored in the floor as it is at that moment, red, green or opening, all with the app's grain, over the whole app, above the sensor (`js/lock.js`; the asking
and whether it is locked are Android's, in `MainActivity`, which listens to the sensor itself so that no window covers the door, and leaves
it to the phone's own sheet where it can't). A fingerprint in the middle of the lower half is the lock's one button: a quick tap asks for the phone's PIN. The right finger turns the light round the door green,
turns the wheel, draws the rods back and swings the door open while the vault fades and the page comes in, its amounts rolling; a wrong one makes the light blink red, and nothing moves. It locks when the app opens and after
more than a minute away. The phone's PIN, pattern or password always works too; on a phone with no screen lock there is
nothing to ask, so it opens. Settings turns it off. While it is on, the list of recent apps shows no figures (Android 13 and later).

**Install:** [Budgetwise.apk](https://github.com/daveroz/Budgetwise/releases/download/latest/Budgetwise.apk), the
newest build, signed with the same key every time, so each one installs over the last.

Since 2.0 it is a native Android app (`native/`, in Kotlin), with no web page inside. It installs over 1.0 and carries on with what that one
kept on the phone: the figures, the lock's setting and the Drive connection.

The app was called Monthwise, then Budgetwise, both until the end of 2026. Inside it keeps its first name where a change
would lose something: its package (`app.monthwise`), so it installs over either as an update; what it keeps on the phone;
and the backups' own mark, so older backup files still restore. A Monthwise or Budgetwise folder in Google Drive is found
and renamed Bóveda on the next backup. The repository and the APK's file keep the name Budgetwise, so its link still works.

| Page | What it holds | From the workbook |
|---|---|---|
| **Planner** | One planner a year, as many years as you like (a switch of years at the top, a strip that scrolls from the fifth, **+** for a new one, empty or a copy of another). The year's budget capacity in twelve columns, each one its month's whole income, filled by expenses, savings and debt (in the style of a car's velocity bar: lit at its foot and dark toward its value with a thin line there, one light fixed to the axis so the same height looks the same in every month, a rust zone above 100% with no line drawn there, an axis ticked every 10% with no figures, so the chosen month's share above its column is the one number on the plot); under it, how much of the chosen month's income is assigned and what is left over. Then income, expenses, savings and debt one at a time, picked in a switch as on Balance: the group's total and its share of the income, a bar with a part for each line, and every line with its square the colour of its part (a saving also shows what it has put away from January up to the chosen month, that month included, in place of "Changes by month"); tap one to change it: the twelve months three across (two on phones under 360 px), each box with its month and weeks inside it, and above them one amount that **=** puts in every month and **−** / **+** take away from or add to every month, with an undo; every month's amount at one size, small enough for the longest to show whole. | *Planner* and *Planner 2027* |
| **Spending** | Three pay periods: the one running now, the one before it (its bills still count in what is free until they are ticked off, as a water bill paid after its month ends), and the next one (for a payday that comes early, as December's does, while this period's bills and budgets are still open): what is free to use until payday and how far through the period today is; each tracked expense's budget as a tile, with what is left; the bills to tick off once paid. **Add expense** floats at the bottom. | *Expense Control* |
| **Balance** | What is free to use until payday (what you have to spend, less the budgets left and the bills not yet paid; tap it for the sum, and for the switch that counts the next pay period too when its pay comes early, until its payday; while it does, the card shows on that period's Spending page as well); accounts; savings pots and their December estimates; funds; the salary over the years. An account, a pot or a fund takes an amount away or adds it, with an undo. | *Balance Tracker* |
| **Settings** | One backups card (Google Drive and backup files); a payday section with the next payday beside its title, moved off a weekend as set, with the day of the month (tapped on a grid of 1–31) and the weekend rule as rows. (The debt capacity share is set where it is shown, under Planner › Debt.) | |

## The workbook's formulas, as the app works them out

All of it is in [`js/model.js`](js/model.js), tested in [`tests/model.test.js`](tests/model.test.js).

- **Pay periods.** "January" is the money paid on 25 January, spent until the February payday. A payday on a
  Saturday or Sunday moves to the Friday before (Settings: or the Monday after, or not at all).
- **Weeks.** A month's weeks are the Sundays from its payday to the next, both counted:
  `NETWORKDAYS.INTL(payday, next payday, "1111110")`. 2026 has 5, 4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 5.
- **Lines.** Each line is one of three kinds:
  - *Amount*: a figure per month, or a sum as in a spreadsheet (`1200000+350000`,
    `ROUNDUP(480000+(95000*1.19),-3)`), kept as typed and shown worked out;
  - *Weekly*: so much each time × times a week × the month's weeks, rounded up to the thousand if asked
    (`=ROUNDUP((B3*3)*B5,-3)`);
  - *Same as*: another line's amounts (an allowance, spent as it comes in).
- **Totals.** Income, expenses, savings and debt, each as a share of income; left over = income − (expenses +
  savings + debt); debt capacity = (salary − expenses) × 35% (Settings), and its share of the salary.
- **Budgets.** A tracked expense's budget is the planner's amount for that month, unless you set your own for the
  period. Left = budget − what was spent. One change from the workbook: an envelope
  spent past its budget counts as nothing left, rather than taking its overspend out of the others.
- **Balance.** What you have = spending accounts + savings accounts − card debt (investments such as term deposits
  are kept apart). Set aside = savings + what is left in the budgets + bills not ticked off (the last pay period's, this one's, and the next one's while it is switched on). The last period's budgets close with it; its bills stay owed until ticked. A bill paid every few months holds, between payments, every month's share since the last payment. Free = what you have − set aside.
- **Savings pots.** By December = saved + what it counts on (an account, a fund, the latest salary, an amount) +
  the planner's savings line for the paydays still ahead this year.
- **Salaries.** In date order; an estimate is the one before it plus a rise (15%).

## Bringing in the workbook

Your figures never go into this repository. To start the app with them, turn the workbook into a backup file on
your computer and restore it in the app (Settings, **Restore from a file**):

```sh
pip install openpyxl
python3 tools/import_workbook.py Finance_Book.xlsx budgetwise-backup.json
node tests/check_import.js budgetwise-backup.json     # every figure against the workbook's own
```

The importer reads both planner sheets, Expense Control (tracked expenses, budgets you changed, what was spent) and
Balance Tracker (accounts, pots, funds, salaries, bills already paid). `check_import.js` works out every figure the
app shows and compares it with what the workbook saved: 983 of them for Finance Book.

## Google Drive backups

Like a chat app: connect a Google account once (Settings, **Connect Google Drive**), pick how often (daily, weekly,
monthly) and whether only on Wi-Fi, and a copy of everything goes to a **Bóveda** folder in that Drive, replacing
the last one (Drive keeps earlier versions for 30 days: right-click, *Manage versions*). It runs on its own, with the
app closed. On a new phone, install the app, connect the same account, and it offers the backup before anything
replaces it. Android's own phone backup keeps a copy too.

Everything sits in one **Backups** card: when the last backup went sits beside the section's title, quietly (the
round button at the head of the page backs up now); in the card, its size or what went wrong, then three rows: **Automatic backups** (how often and on which network, in one dialog), **Save
a backup file**, and **Restore** (from Google Drive or from a file). Who is signed in, and **Disconnect**, sit under the
card. Until Drive is connected, **Connect Google Drive** leads the card; in a browser, it holds the file rows only.

Every page also has a round back-up button at the top right (on the Planner, beside the +): it backs up to Drive at
once, shows a tick when the copy has landed, and says why if it failed. Until Drive is connected it opens Settings; in a
browser it saves a backup file.

The app asks for `drive.file` only: it sees the files it made, nothing else in the Drive.

**One-time setup in Google Cloud.** Google only lets an app into Drive once it knows the app. This takes ten
minutes, once, and the same project serves the trip planner too:

1. Go to [console.cloud.google.com](https://console.cloud.google.com), sign in, and create a project (for example
   "My apps").
2. *APIs & Services → Library*: find **Google Drive API** and press **Enable**.
3. *Google Auth Platform* (or *OAuth consent screen*): **Get started**; app name "Bóveda" (one set up as
   "Monthwise" or "Budgetwise" works as it is), your email as support and contact; audience **External**. Under *Data access*,
   **Add or remove scopes** and add `https://www.googleapis.com/auth/drive.file`. Under *Audience*, press **Publish
   app** (it goes straight to *In production*: `drive.file` needs no review by Google). Left in *Testing*, only test
   users can connect and Google asks again every week.
4. *Clients* (or *Credentials → Create credentials → OAuth client ID*): type **Android**.
   - Bóveda: package name `app.monthwise` (from its first name, Monthwise)
   - Trip planner: another Android client, package name `app.tripplanner`

   Both apps are signed with the same key, so both take the same SHA-1:
   `91:9B:91:9C:A5:92:C2:3E:43:61:96:1D:FE:1B:06:EE:3E:AA:04:28`. (Google still wants a client per package name.)

   No client secret or file to download: Google recognises the app by its package and signing key. If the setup is
   missing, the app's Settings say so and show the package name and SHA-1 to type in. Each build's summary on the
   Actions tab shows the SHA-1 too.

## Building

GitHub Actions builds the APK on every push ([`.github/workflows/build.yml`](.github/workflows/build.yml)): it runs
the tests, signs the APK and, on `main`, publishes it to the *latest* release. One repository secret signs it:

- **SIGNING_KEYSTORE_BASE64**: the very same secret as the trip planner's
  ([daveroz/Finance_App](https://github.com/daveroz/Finance_App)): the keystore's password, a colon, then the
  keystore in base64, on one line. One key signs both apps; the build reads the key's name from the keystore, so
  nothing else needs setting. The keystore is kept outside the repository, never in it. Add it under *Settings →
  Secrets and variables → Actions → New repository secret*.

Without it, builds are signed with a throwaway key: they install, but not over a signed one, and Google Drive won't
know them.

One more secret unlocks Futura 100, the app's typeface: a licensed font, so it is never readable in the repository.
`.github/futura100.tar.enc` holds its five Latin cuts (Text Book, Medium, Demibold and Bold, and Medium for figures) locked
with AES-256, and **FUTURA100_KEY** (one short line) is the key the build uses to unlock them into the APK. The build
checks each font comes out whole. Without the key the APK shows Jost, as the web app does.

## Working on it

```sh
python3 -m http.server 8080      # the web app at http://localhost:8080 (backups to a file; Drive is in the APK)
npm test                         # the formulas and the translations
android/gradlew -p native testDebugUnitTest assembleRelease   # the Android app (needs Python's fonttools and brotli, and Node)
node tools/icon.js              # the app icon, the lock's door, made simpler, in white and gold, Android and web (needs Playwright and its Chromium)
```

- `native/`: the Android app. In `app/src/main/kotlin/app/monthwise`: `model/` the arithmetic, what is kept and the translations; `ui/` the pages,
  dialogs and motion; `light/` the silk; `lock/` the vault; `MainActivity.kt` what is asked of the phone. Its tests check every figure against
  the web app's. The build takes the light's stills, the vault's solids and shaders, the icons and the Drive backups from the folders below.
- `js/`, `css/`: the web app, the design's model. `js/model.js`: the arithmetic; `js/store.js`: what is kept, and backups; `js/app.js`: the pages;
  `js/i18n.js`: English and Spanish; `js/motion.js`, `js/morph.js`: Nova's motion and patching.
- `android/`: version 1.0's app around the page (a WebView serving the bundled files), no longer published, and what the Android app still
  takes from it: the Drive backups (`DriveBackup.java`, their schedule in `BackupJob.java`), the icons and the system windows' words.
- `vendor/nova/icons/icons.js`: Nova's line icons, from [Nova_Visuals](https://github.com/daveroz/Nova_Visuals).
- `vendor/paper/`: the noise, licence and notice of [Paper Shaders](https://github.com/paper-design/shaders) (Copyright 2026 Paper, Apache License 2.0).
  `js/light.js` has its Grain Gradient's grain, changed as it says there.
- Fonts: Futura 100 (TypeTogether, licensed: in the repository only locked, unlocked into the APK by its key, see above;
  `fonts/futura100-*` is ignored); Jost (SIL Open Font License, `fonts/JOST-OFL.txt`) where Futura 100 is missing.
