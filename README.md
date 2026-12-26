# PotLuck

<img src="assets/brand/potluck-wordmark.svg" alt="PotLuck. Made with love, shared with family." width="360">

> **New here? Start with the [step-by-step setup guide](docs/SETUP-GUIDE.md).**
> It shows the owner how to set up once, and the family how to join, with pictures.
> Downloads: [Releases page](https://github.com/Lakshmi-Raghavan/potluck/releases/latest).
> For the family: [a one-page "how to join"](docs/FAMILY-CARD.md) to print or send on WhatsApp.

PotLuck is a free, simple bookkeeping app for small family-run businesses. It
was first made for a takeaway kitchen, and works the same for a craft stall, a
home bakery, a tailoring shop or anyone who sells things in a few places. It
runs on free Google tools.
The family uses it from a phone or laptop browser. The data stays in one Google
Sheet in the owner's Google Drive, and nobody else ever sees that Sheet.

What it does:

- **Day Sales**: choose the date, then add only the items you sold. For each item tap
  where it was sold (your shop, Instagram, WhatsApp, Swiggy… up to 10, or All) and
  type how many and, if you like, whether it was paid in Cash, GPay or both (for a
  past day, once for the day's total instead). The rate is filled in and
  can be changed for that day. Save sales adds them to the day and empties the form for
  the next item; what is saved is listed below, and a tap on a line changes it. The
  **Sales table** shows the total split into cash, GPay and app money, and lets you
  split older days by typing the GPay or the cash part.
- **Expenses**, four kinds:
  - everyday expenses (count on that day)
  - monthly bills like rent (added automatically each month)
  - packing stock (boxes, covers), which becomes an expense only as it is used
  - one-time purchases like a stove, which can be spread over several months
- **Stock**: when you enter sales, packing stock goes down automatically. It is
  costed at the average price you paid (weighted average).
- **Reports**: a Day view ("today's earning") and a Month view (profit, and each
  partner's share), each with a plain-words "How was this calculated?".
- **Receipts**: a neat, till-style PDF receipt (A5, A4 or 80 mm roll) with your
  logo, an optional offer ("Offer at 10% off") and numbers that never repeat. You can also note which boxes and covers you packed it in
  (for stock only; this is never printed). A customer can pay part in cash and part by
  UPI: choose **Cash + UPI**, type one part and the other fills itself. **Remarks** (an advance paid, a balance
  due) are printed below the amount in words. For an online order, choose **Swiggy** or
  **Zomato** as the payment mode: the receipt shows only the items and how many, and
  the sale has no money until you type what the app paid (on the receipt, or as a
  payout for many days in Sales › Payouts).
- **Items made from another** (Podi Idli and Sambar Idli from Idli): in the menu item,
  set **Count** to "From Idli". Selling them takes from Idli's count, so you type the
  count only once.
- **Home dashboard** with search, the money at a glance and partner photos.
- **App payouts** (Swiggy, Zomato or any app that pays you later): type the
  statement, see it checked, and get confirmed or estimated money in every report.
- **History first**: tapping an expense, bill, income or stock item shows its
  log (every entry, newest first, with who entered it). Editing starts from there.
- **Download everything** as an Excel file, plus an optional weekly backup.
- PIN login for each family member, an activity log, Undo after every save, and
  deleted entries that can be brought back.
- **Family joins with a code** (2.0): the owner sends a WhatsApp link or shows
  a QR code; each person picks their own name and PIN on their own phone.
- **Partners & profit share** (2.0): equal, custom % or by amount invested, with
  partners who may have no login (an investor).
- **Cash change** (2.0): type what the customer gave and see the change to
  return; it is printed on the receipt.

It costs nothing to run. There are no paid services, no outside servers, no
API keys and no tracking.

### Get PotLuck

- **Apps for Android and Windows:** download them free from the
  [Releases page](https://github.com/Lakshmi-Raghavan/potluck/releases/latest),
  under **Assets**:
  - Android: **PotLuck-2.0.1.apk** (the number is the version)
  - Windows: **PotLuck-Setup-2.0.1.exe** (installs PotLuck), or
    **PotLuck-2.0.1-portable.exe** (runs without installing)

  Installing them is explained in [Install on Android](#install-on-android) and
  [Install on Windows](#install-on-windows) below.
- **No app?** PotLuck also works in any browser from the business's own link.
- **The code** is here on GitHub, free to use under the MIT licence. It holds no
  business data: each business's data stays in its owner's own Google Sheet.

### The opening screen and the new logo

When you open PotLuck, the new logo plays a short opening (about 3 seconds)
while your data loads in the background, so it adds no waiting time:

1. The ring of coins fades in in the middle of the screen and turns once.
2. It glides into its place as the "o" of PotLuck, while "P" and "tLuck" slide in.
3. "Made with love, shared with family" appears, and PotLuck opens.

- **Tap anywhere** to skip to the end.
- If your data takes longer than the opening, the logo stays with a calm
  "Loading…" line and the coins gently glowing, until it is ready.
- It plays once each time you open PotLuck, never when moving between screens.
- If your phone has **Reduce motion** (or "Remove animations") switched on, the
  logo simply fades in.
- The same opening is in the Android and Windows apps. The ring is the app icon
  on Android and Windows and the icon on the browser tab.
- Your business's own logo still shows inside the app as before. The PotLuck
  logo is only the app's own name and picture.

### What's new in version 2.0

1. **Apps for Android and Windows**, free from the Releases page (see below).
   PDF receipts and Excel files save to Downloads, with Open and Share
   (WhatsApp) on Android. Links to other sites open in your normal browser. The
   phone's back button goes back inside PotLuck. The app remembers your business
   and keeps you logged in for 30 days. **More › Disconnect this device** makes
   it forget the business. Opening PotLuck from a browser link still works.
2. **A welcome screen** with two big choices: *Start a new business* or *Join a
   business*.
3. **What kind of business?** Restaurant / Food, 3D printing / Making things,
   Education / Classes, Shop / Retail, or Other. This only fills in starting
   words (Menu items / Products / Courses, plates / pieces / students), example
   expenses, stock items, channels and the Home picture. Change any of it in
   **More › Business details › Words**.
4. **Joining with a code.** No more typing PINs for other people. See
   [Add your family with a join code](#add-your-family-with-a-join-code).
5. **Getting started** checklist on the owner's Home (can be hidden).
6. **Partners & profit share** (More, Admin only). Partners are now their own
   list, separate from logins. People who were partners before 2.0 become
   partners automatically with the same %.
7. **Cash change** on Make Receipt, printed under Total.
8. **A PotLuck menu in the Sheet**: *Make my app link* and *Update PotLuck*.

<p>
<img src="docs/screenshots/welcome.jpg" alt="The welcome screen: Start a new business or Join a business" width="200">
<img src="docs/screenshots/business-type.jpg" alt="What kind of business? Five picture boxes" width="200">
<img src="docs/screenshots/join-code.jpg" alt="Invite your family: join code, QR code and Share on WhatsApp" width="200">
<img src="docs/screenshots/cash-receipt.jpg" alt="A cash receipt: Paid by Cash, cash received ₹100.00, change returned ₹51.00" width="200">
</p>

### Install on Android

There is no Play Store version (a Play Store account costs a one-time fee of
about ₹2,000, and PotLuck is free with no paid accounts). So you install it
straight from GitHub. Android calls this an "unknown app"; that only means it
did not come from the Play Store.

1. On the phone, open the
   [Releases page](https://github.com/Lakshmi-Raghavan/potluck/releases/latest)
   in Chrome and tap **PotLuck-2.0.1.apk** under **Assets**. It is small.
   If Chrome says **File might be harmful**, tap **Download anyway**.
2. Tap the downloaded file (or open **Files › Downloads**).
3. The first time, Android says **"For your security, your phone is not allowed
   to install unknown apps from this source."** Tap **Settings**, switch on
   **Allow from this source**, then press Back.
4. Tap **Install**. If **Google Play Protect** asks, tap **More details ›
   Install anyway** (it says this for any app not from the Play Store).
5. Open **PotLuck**. Choose *Start a new business* or *Join a business*.

Needs Android 8 or newer.

### Install on Windows

1. From the [Releases page](https://github.com/Lakshmi-Raghavan/potluck/releases/latest),
   download **PotLuck-Setup-2.0.1.exe**. If Edge or Chrome warns ("isn't
   commonly downloaded"), click **… › Keep › Keep anyway**.
2. Double-click it. Because the file is not signed with a paid code-signing
   certificate, Windows shows a blue box: **"Windows protected your PC"**.
   Click **More info**, then **Run anyway**.
3. Click **Install**, then **Finish**. PotLuck is in the Start menu (and on the
   desktop). No administrator password is needed; it installs for you only.
   Uninstall from **Settings › Apps**.

Prefer no installing? Download **PotLuck-2.0.1-portable.exe** instead: it is the
app itself in one file. Put it anywhere and double-click it.

PotLuck for Windows uses the Microsoft Edge WebView2 part that comes with
Windows 10 and 11. Its settings and login are kept in
`%LOCALAPPDATA%\PotLuck`.

### How updates reach people

- **The screens and rules** (almost every change) live in the owner's Google
  Apps Script. When the owner clicks **PotLuck › Update PotLuck** in the Sheet,
  everyone gets the new version the next time they open PotLuck: in the apps,
  in a browser, on every phone. Nobody needs to download anything.
- **The apps themselves** (the small Android and Windows wrappers) change
  rarely. When they do, a new Release appears on GitHub and you download and
  install it the same way as above, over the old one. Your login is kept.
  More › the version line at the bottom shows what you have.

### Set up a new business

The owner does this once, on a laptop, signed in to the Google account that
should keep the data. About 10 minutes.

1. **Make your own copy of PotLuck.** Open the template link from the PotLuck
   app (*Start a new business › Step 1*) and click **Make a copy**. This makes a
   Google Sheet in *your* Drive, with PotLuck inside it. Nobody else can see it.
   (No template link? Follow [section 1](#1-set-it-up-no-coding-needed) instead:
   it is the same, by hand.)
2. **Make your PotLuck link (the "Deploy").** In your copy of the Sheet, click
   **Extensions › Apps Script**, then **Deploy › New deployment**. Click the
   gear next to *Select type* and choose **Web app**. Set **Execute as: Me**
   and **Who has access: Anyone**, then click **Deploy**.
3. Google asks for permission the first time (see Step 4 of section 1 for what
   the screens look like and why it is safe).
4. Copy the **Web app URL** (it starts with
   `https://script.google.com/macros/s/` and ends in `/exec`), then click **Done**.
5. In the PotLuck app, paste the link into *Start a new business*. (In a browser,
   just open the link.) PotLuck checks it: a link to the Sheet itself, or to the
   script editor, gets a message telling you which step went wrong.
6. PotLuck shows **"Your data will be saved privately in the Google Drive of:
   you@gmail.com"**. Then three short steps: what kind of business, its name and
   logo (optional), and your name with a 4-digit PIN typed twice.
7. The **Invite your family** screen opens. See the next part.

Lost the link later? In the Sheet, click **PotLuck › Make my app link**: it
shows the same link again. (That menu can also try to make the link by itself,
but on many Google accounts Google doesn't allow it, even with the "Google Apps
Script API" setting switched on. When it can't, it shows the steps above.)

### Add your family with a join code

1. The owner opens **More › Invite people** (it also opens right after setup).
   It shows a **join code** like `K7MQ-2XPA`, a **QR code**, **Share on
   WhatsApp** and **Copy**.
2. Send the WhatsApp message to each person, or let them scan the QR with their
   phone camera. If they have the PotLuck app, they choose *Join a business*
   and paste the whole message (the app needs the link inside it, not only the
   code).
3. On their phone they see **"Join Sunrise Kitchen?"** with your logo. They type
   **their own name** and **choose their own 4-digit PIN** (twice). The owner
   never creates or knows anyone's PIN.
4. They see **"Waiting for the owner to approve you"**. The owner sees them on
   **Home** and in **More › People**, with **Approve** and **Reject**. As soon as
   the owner approves, the person's phone opens PotLuck by itself.
5. **Approval** can be switched off in More › Invite people (then people get in
   straight away; keep it on unless you trust everyone with the link).

Good to know:

- **One code per business.** **Make a new code** stops the old code, link and QR
  at once; people who already joined stay in. Someone with an old invite is told
  it has expired. Joining can also be switched off.
- **Wrong codes are limited**, like wrong PINs: after 10 wrong tries in 15
  minutes, joining pauses for 15 minutes.
- **Forgot a PIN?** The owner opens **More › People ›** the person **› Reset
  PIN**. This makes a one-time link (works for 24 hours) to send them; they
  choose a new PIN on their own phone. The owner never sees it.
- In **More › People** the owner can also rename someone, change their role,
  switch them off, or sign them out on every device.
- The family never needs a Google account and never sees the Sheet.

### What each person does on their phone

- **Owner:** installs the app (or opens the link), sets up the business once,
  invites people, approves them on Home, and sets partner shares.
- **Everyone else:** installs the app (or taps the WhatsApp link), taps *Join*,
  types their name and PIN, waits a moment for approval, and then uses PotLuck
  as before: Sales, Expenses, Stock, Reports and receipts.

### What's new in version 1.3

1. **Your logo.** Add it in setup step 1, or later in More › Business details
   (change or remove it there too). Any shape works: it is never stretched or
   cut, and see-through PNGs stay see-through. A big photo is shrunk on the
   phone first (longest side 400 px). It shows at the top of the side menu on a
   laptop, top left on a phone, on the login screen and on the receipt (turn that
   off in More › Receipt settings › "Show logo on receipts"). Tap it to go Home.
   No logo? Your business initials are shown in a badge instead.
2. **Offers on receipts.** The old "Discount" box is now an **Offer**: a label you
   can change (it starts as "Offer at"), and **Flat ₹** or **Percent %**. Flat 10
   prints "Offer at flat ₹10"; Percent 10 prints "Offer at 10% off" (10% of the
   subtotal, rounded to the paisa). The total never goes below ₹0, and the words
   ("Rupees … Only") use the final total. Downloading the receipt again gives the
   same receipt.
3. **No commission % on the sales screens.** Day Sales and the dashboard show
   only names and money. The Admin still sees and changes the % in More › Sales
   channels. The sums are the same as before.
4. **A Home picture for any business.** The cook is replaced by a shop front. In
   More › Business details › Home picture, choose a drawing (shop front,
   handmade and crafts, delivery bag, home kitchen), upload your own picture, or
   hide it. The "Make a receipt" button stays.
5. **Any sales channels, up to 10.** Each one is **Direct** (the money comes
   straight to you: counter, Instagram, WhatsApp, phone orders, with an optional
   fee %) or **Platform / app** (an app that pays you later with a statement,
   with the payout and estimate rates). In More › Sales channels the Admin adds,
   renames, reorders (the arrows), switches off and removes channels. A channel
   that already has sales can only be switched off, so past reports stay right.
   The Admin also gets **+ Add channel** under Day Sales. New businesses start
   with just "Shop" and quick-add buttons for Swiggy, Zomato, Instagram,
   WhatsApp, Phone orders and Other. On a phone, the Day Sales item names stay
   still while the boxes scroll sideways.
6. **Uses the whole laptop screen.** Up to 1600 px wide: Day Sales across the
   whole width, forms with their summary on the right (the receipt preview, how
   a one-time purchase is spread), reports with the summary on the left and the
   details on the right, and lists as tables with amounts lined up on the right.
   Tablets get an in-between layout. On a phone: logo and greeting in one line,
   tabs that scroll instead of wrapping, and a clearer bar at the bottom.
7. **Words for any business**: "sold" instead of "plates", "Direct sales" and
   "Apps and platforms" instead of "Counter" and "Delivery apps".

Updating from 1.2 is safe, and Google asks for no new permission (PotLuck
already used Drive for PDFs and downloads). The first time anyone opens 1.3,
PotLuck adds a **kind** column to Channels (your shop becomes Direct, the
others Platform / app; change any of them in More › Sales channels) and three
offer columns to Receipts. Old receipts still say "Discount".

### What's new in version 1.2

1. **A new Home, like a dashboard.** A greeting and a **search box** at the top:
   type "gas", "R-0012", "kiran" or "swiggy" and tap a result to jump straight to
   that screen or entry. Below it:
   - three coloured tiles (Sales, Expenses, Profit) with a **Today / This week /
     This month** switch
   - a sales line chart (7 or 30 days)
   - sales by channel, marked Confirmed or Estimate for Swiggy and Zomato
   - each partner's share this month
   - the latest entries ("View all" opens **Every entry**)
   - quick buttons: Add Sales, Add Expense, Add Stock Purchase, Add Payout
   - a "Busiest days" grid
   - the low-stock warning

   The other screens use the same soft, rounded look. On a laptop the side menu
   is a slim dark bar.
2. **Partner photos.** Everyone starts with a coloured circle with their initials.
   Each person can add their own photo (**More › My photo**). The Admin can add
   one for anyone (**More › People**). The phone shrinks it to a small 128 × 128
   picture before sending, and it is kept in the private Sheet. See
   "Why not the Gmail photo?" below.
3. **Swiggy and Zomato payouts** (**Sales › Payouts**, or **Add Payout** on Home).
   Copy the lines from the payout statement: A (customer paid), commission,
   payment collection, C, GST deduction, TDS, GST @18%, E (ads) and F (other).
   PotLuck works out B, D and the net payout as you type and shows them, like
   the statement. Type the amount that reached the bank, and it tells you if
   anything doesn't match. You don't need to type minus signs: charges and taxes
   are always taken off. For F, tap **+ Added** or **− Taken off**.
4. **Estimates until the payout arrives.** Each delivery app has its usual rates
   under **More › Sales channels**. Until a payout covering a day is entered,
   PotLuck estimates that day's delivery money from Day Sales with those rates,
   and labels it **Estimate**. Once the payout is in, those days show
   **Confirmed**.
5. **Month report:** separate **Counter sales** and **Delivery apps** blocks, the
   A–F totals for the month, and **Taxes held back (may be claimable — ask your
   accountant)**, which shows TDS, GST deduction and GST @18%. PotLuck only adds
   up what the statements say; it does not work out tax.

Updating from 1.1 is safe. The first time anyone opens 1.2, PotLuck adds a
**Payouts** tab, a **photo** column in Users and four rate columns in Channels. It
sets "GST on fees" to 18% for Swiggy and Zomato; all other rates start at 0.
**Please copy your real rates from a recent statement** (More › Sales channels ›
Swiggy) so the estimates are close.

#### Why not the Gmail photo?

The app runs as the Sheet owner, so it can only see the owner's own Google
account. It cannot read Kiran's or Meera's Gmail photo unless each of them signs
in to Google *inside* the app and gives it permission. That would also mean the
app becomes visible to their Google accounts. So PotLuck uses an initials circle
or a photo you choose.

**A free way that keeps the family out of the Sheet (proposal, not built):** a
second, tiny Apps Script page that runs "as the person using it". Each person
opens it once and taps **Use my Google photo**. It reads only their own profile
photo and hands a small copy back to PotLuck. It never opens the Sheet. The cost
is one more link and one more Google permission screen per person. Say if you
want it.

### What's new in version 1.1

1. **Swiggy and Zomato prices are set once, per menu item.** Set them in the setup
   wizard (Step 5) or in **More › Menu items**. Day Sales shows each price under its
   box and each channel's commission at the top. A breakdown under the grid shows
   plates, gross, commission and net per channel, and the total. To change a price
   for one day only, tap **Change prices for this day only** on Day Sales.
2. **Packing used on a receipt.** Make Receipt has a "Packing used" section (only
   for you, never printed). It is filled in from your usage rules; change it if you
   packed differently. Saving takes those items from stock (shown in reports as
   "packing used (receipt R-0007)"). Voiding the receipt puts them back. Day Sales
   also has **Packing used today**, for extra boxes or bags that the rules miss.
3. **A cleaner receipt**: bold business name, the receipt number in a highlighted
   box, label-and-value rows, the amount in words and lots of white space. It looks
   the same with both PDF methods.
4. **Logs.** Everyday expenses, one-time purchases and other income are grouped by
   what they were for ("Gas cylinder"). Tap one to see every entry, the total for
   this month and for all time, and a big **Add gas cylinder expense** button.
   Tap an entry to see who added it and who last changed it, then **Edit**.
   Monthly bills and stock items have the same kind of log. **Expenses › All
   entries** lists every expense, with a filter by person and by month.
5. **Tidier screens** on phones and laptops.

Updating from 1.0 is safe: the first time anyone opens 1.1, PotLuck adds the two
new columns it needs to the Sheet by itself. Old entries keep working.

---

## Contents

1. [Set it up (no coding needed)](#1-set-it-up-no-coding-needed)
2. [Share it with the family](#2-share-it-with-the-family)
3. [Updating to a new version](#3-updating-to-a-new-version)
4. [Setting up with clasp (for developers)](#4-setting-up-with-clasp-for-developers)
5. [Honest limits of free Google tools](#5-honest-limits-of-free-google-tools)
6. [How the money is worked out](#6-how-the-money-is-worked-out)
7. [Choices made while building](#7-choices-made-while-building)
8. [Safety and privacy](#8-safety-and-privacy)
9. [For developers: tests and local preview](#9-for-developers-tests-and-local-preview)

---

## 1. Set it up (no coding needed)

This takes about 15 minutes. Do it on a **laptop**, signed in to the Google
account that should own the data (the "owner"). You only do this once.

### Step 1: Create the Sheet

1. Go to **https://sheets.new**. A blank Google Sheet opens.
2. Click **Untitled spreadsheet** (top left) and name it `PotLuck data`.

### Step 2: Open the script editor

1. In the Sheet's menu, click **Extensions › Apps Script**. A new tab opens with
   a code editor.
2. Click **Untitled project** (top left) and name it `PotLuck`.
3. On the left, click the **gear icon (Project Settings)**. Tick
   **"Show 'appsscript.json' manifest file in editor"**.
4. On the left, click the **< > icon (Editor)** to go back to the files.

### Step 3: Copy in the files

You will copy 22 files from the `src` folder of this project into the editor.
To open each file on GitHub, click it, then click **Raw**. Select all
(Ctrl+A), copy (Ctrl+C), and paste (Ctrl+V) into the editor.

**a) The settings file.** Click `appsscript.json` in the editor. Delete
everything in it and paste in the contents of `src/appsscript.json`.

**b) Script files.** The editor already has one script file called `Code.gs`.
Delete everything in it and paste in `src/Code.js`.

Then, for each name below, click **+** (next to "Files") › **Script**. Type the
name exactly as shown (the editor adds `.gs` itself), then paste in the matching
file:

| Type this name | Paste this file |
|---|---|
| `Auth` | `src/Auth.js` |
| `Calc` | `src/Calc.js` |
| `Db` | `src/Db.js` |
| `Export` | `src/Export.js` |
| `Files` | `src/Files.js` |
| `Handlers` | `src/Handlers.js` |
| `Join` | `src/Join.js` |
| `Menu` | `src/Menu.js` |
| `Presets` | `src/Presets.js` |
| `Receipt` | `src/Receipt.js` |
| `Sample` | `src/Sample.js` |

**c) Page files.** For each name below, click **+** › **HTML**. Type the name
exactly as shown (the editor adds `.html` itself). Delete what is in the new
file, then paste in the matching file:

| Type this name | Paste this file |
|---|---|
| `Index` | `src/Index.html` |
| `Styles` | `src/Styles.html` |
| `AppCore` | `src/AppCore.html` |
| `AppEntry` | `src/AppEntry.html` |
| `AppReports` | `src/AppReports.html` |
| `AppMore` | `src/AppMore.html` |
| `AppQr` | `src/AppQr.html` |
| `AppJoin` | `src/AppJoin.html` |
| `Splash` | `src/Splash.html` |

Press **Ctrl+S** to save everything.

### Step 4: Create the tabs and give permission

1. In the toolbar at the top of the editor, find the drop-down that shows a
   function name. Choose **`initialize`**.
2. Click **▶ Run**.
3. A box says **"Authorization required"**. Click **Review permissions** and
   choose your Google account.
4. You will see **"Google hasn't verified this app"**. This is normal: you wrote
   this app yourself, so Google has not reviewed it. Click **Advanced**, then
   **Go to PotLuck (unsafe)**, then **Allow**.

   The app asks to:
   - see and edit this spreadsheet (your data),
   - create files in your Drive (temporary receipts, the Excel copy and backups),
   - create Google Docs (for the receipt PDF),
   - connect to Google itself (to turn the data into an Excel file) and to
     GitHub (only when you click *Update PotLuck*, to fetch the new version),
   - show the PotLuck menu in the Sheet, and see your email address (only to
     show "Your data will be saved in the Google Drive of …"),
   - manage this script's own versions and links (for *Make my app link* and
     *Update PotLuck*).

   It sends nothing anywhere else.
5. At the bottom, the log says **"PotLuck is ready."** Go back to your Sheet: it
   now has tabs such as Sales and Expenses. **You never need to open these tabs.**
   The family only uses the app.

### Step 5: Publish the app

1. In the editor, click **Deploy** (top right) › **New deployment**.
2. Next to "Select type", click the **gear** › **Web app**.
3. Fill in:
   - **Description**: `PotLuck`
   - **Execute as**: **Me** (your account)
   - **Who has access**: **Anyone**
4. Click **Deploy**. If Google asks for permission again, allow it the same way as before.
5. Copy the **Web app URL** (it ends in `/exec`). This is your app's address.

> "Anyone" means anyone with the link can open the app's login page. Nobody can
> see any data without a name and PIN. Keep the link within the family.

### Step 6: First-run setup

Open the Web app URL (or paste it into the PotLuck app). Choose **Start a new
business**, then:

1. **What kind of business?** Tap one of the five pictures.
2. **Your business**: name, logo (optional) and address (optional).
3. **You, the owner**: your name and a 4-digit PIN, typed twice.

Then **Invite your family** opens (see
[Add your family with a join code](#add-your-family-with-a-join-code)). On
Home, the **Getting started** list takes you through partner shares, your
items, sales channels and your first receipt. Receipt details (FSSAI, GST
number, footer) are in **More › Business details**.

> **Tip:** to practise first, go to **More › Sample data › Load sample data**.
> When you're ready for real entries, use **Clear sample data**. It removes
> only the sample rows.

---

## 2. Share it with the family

Use **More › Invite people** (see
[Add your family with a join code](#add-your-family-with-a-join-code)). Each
person can use the Android or Windows app, or simply the link in a browser.
They stay logged in on that device for 30 days (or until **More › Log out**).

Without the app, on Android you can still open the link in **Chrome** and tap
**⋮ › Add to Home screen**. That shortcut opens in the browser.

---

## 3. Updating to a new version

**The easy way (2.0 and later):** in your Sheet, click **PotLuck › Update
PotLuck**. It fetches the newest version from GitHub's Releases page, shows the
version numbers and asks first. Your data is not touched and the link stays the
same. It needs Google's Apps Script API, which many Google accounts can't use
(even with the setting at https://script.google.com/home/usersettings switched
on). If PotLuck says it can't update itself, nothing was changed: update by hand
as below. If Google asks for permission again afterwards, allow it: a new
version can need a new permission.

**By hand** (or when updating from 1.3, which has no menu yet):

1. Paste the changed files into the editor (as in Step 3) and press Ctrl+S.
   Version 2.0 adds five files (Join, Menu, Presets, AppQr, AppJoin) and a new
   `appsscript.json`.
2. Click **Deploy › Manage deployments**, then click the **pencil (Edit)**.
3. Under **Version**, choose **New version**, then click **Deploy**.
4. Reload the Sheet once so the **PotLuck** menu appears.

The web address stays the same, and nobody needs to log in again. If a new
version needs new columns in the Sheet, the app adds them by itself the first
time it is opened (it never removes or changes your data).

---

## 4. Setting up with clasp (for developers)

[clasp](https://github.com/google/clasp) is Google's free command-line tool for
Apps Script. It copies all the files for you.

```powershell
npx @google/clasp login
```

1. Turn on the Apps Script API: https://script.google.com/home/usersettings
2. Create the Sheet and open Extensions › Apps Script (Steps 1–2 above).
3. In the editor, go to **Project Settings** and copy the **Script ID**.
4. Copy `.clasp.json.example` to `.clasp.json` and paste your Script ID into it.
   (`.clasp.json` is listed in `.gitignore`, so it is never committed.)
5. Push the code:

```powershell
npm run push
```

6. In the editor, run `initialize` once (Step 4), then deploy (Step 5).

---

## 5. Honest limits of free Google tools

| Limit | What PotLuck does about it |
|---|---|
| Each trip to the server takes 1–3 seconds. | After login the app loads all data once and works from memory. Saves update the screen at once and finish in the background. Reports are worked out on the phone. |
| "Add to Home screen" opens in the browser, not as a standalone app. | Nothing can be done for free. It still has its own icon. |
| Google shows a small grey bar on top: *"This application was created by a Google Apps Script user"*. | Google adds this to every free web app and it can't be hidden. It is harmless. |
| Converting HTML to PDF does not let us choose the paper size. | By default, receipts are built as a temporary Google Doc with the exact paper size (A5, A4 or 80 mm), exported as PDF, then moved to the Bin. The direct HTML method can be chosen in More › Receipt settings. **Please test both on your phones and keep whichever looks better** (see `docs/TESTING.md`). |
| A free Google account can create about 250 Google Docs a day. | That is far more receipts a day than a takeaway kitchen will make. If you ever hit it, switch to the direct method in More › Receipt settings. |
| Temporary receipt Docs and Excel copies go to the owner's Drive **Bin**. | Google empties the Bin after 30 days. They take almost no space. |
| Only one save can happen at a time. | Saves wait their turn (a few seconds at most), so four people can save together safely. |
| Downloading a file from inside an Apps Script page works in Chrome, but some phone browsers block it. | After a download, a toast offers an **Open** button as a fallback. Please test on your phones (see `docs/TESTING.md`). |
| Backups copy the whole spreadsheet, which includes the script and the PIN hashes. | Backups stay private in the owner's Drive. The Excel download never includes people, PINs or the activity log. |

---

## 6. How the money is worked out

All of these calculations are in one file, `src/Calc.js`, and covered by the tests.

- **Sales line**: gross = quantity × price; commission = gross × channel %;
  net = gross − commission. Each line keeps the price and commission % it was
  saved with, so changing a price later never changes old sales.
- **Today's earning** = net sales + other income − everyday expenses − packing
  used today. *Before rent and other monthly costs.*
- **Monthly profit** = net sales + other income − everyday expenses − packing used
  − monthly bills − this month's part of one-time purchases.
- **One-time purchase spread over N months**: amount ÷ N each month. By default it
  is spread over the financial year, 1 April to 31 March; in the first year from the
  month the business started (More › Business details, or the month of the first
  sale). If you choose the number of months yourself, it starts in the purchase month. The last month takes any paisa left over from rounding
  (₹10,000 over 3 months = ₹3,333.33 + ₹3,333.33 + ₹3,333.34).
- **Packing stock, weighted average**: every purchase, use and adjustment is
  replayed in date order each time. On a single day the order is: purchases,
  then use from sales, then adjustments. Running balances are never stored, so
  correcting an old entry always gives the right answer.
  - Example: buy 100 boxes for ₹500 (₹5 each) and sell 40 plates. Packing cost
    is ₹200, 60 boxes are left, and they are worth ₹300.
  - Then buy 100 more for ₹600. The new average is (₹300 + ₹600) ÷ 160 = ₹5.625.
- **Below zero**: if more is used than was bought (a purchase wasn't entered),
  PotLuck allows it, costs it at the last average, and shows *"Stock is below
  zero. Add your purchase."*
- **Packing on a receipt**: if you choose the packing on a receipt, those items
  are taken from stock on the receipt's date, and the usage rules are *not* also
  applied to that receipt's lines, so nothing is counted twice. Voiding the
  receipt puts the packing back. Receipts made before version 1.1 still use the rules.
- **Extra packing on Day Sales** is taken from stock on that day and counted as
  packing used (not as damaged or wasted). It works alongside the usage rules.
- **Single pieces** (an item sold in sets, like 3 idlis): type them under
  *Single pieces* in Day Sales, or *Single pcs* on a receipt. One piece costs the set
  price ÷ pieces in a set, unless the item has its own piece price. Usage rules do
  not take a box for single pieces; add one by hand if you used it.
- **Taken home**: pieces in Today's count minus pieces sold, at the normal shop price.
  It is not a sale, so it is never part of sales, profit, loss or partner shares. It has
  its own report (Reports › Taken home) and its own PDF.
- **Damaged or wasted stock** (a minus adjustment) counts as packing used. A recount
  that finds extra pieces brings that cost back. This way, what you paid for
  packing always equals packing used plus what is still on the shelf.
- **Swiggy / Zomato payout**: Net payout = A + B + C + D + E + F, where
  B = commission + payment collection and D = GST deduction + TDS + GST @18%.
  Commission, payment collection, C, GST deduction, TDS, GST @18% and E are always
  stored as minus amounts (typing 1,770 or −1,770 gives the same result). F keeps
  the sign you choose. A is always plus.
  - Example: A ₹5,900, commission −₹1,770, GST @18% −₹318.60, TDS −₹59, F −₹10.
    B = −₹1,770; D = −₹377.60; net = ₹3,742.40.
- **Estimate (no payout yet)**, from that day's delivery sales and the app's rates:
  commission = each line's own commission %; payment collection = A × payment %;
  GST @18% = (commission + payment collection) × GST-on-fees %; TDS = A × TDS %;
  GST deduction = A × GST-deduction %. Estimates have no C, E or F.
- **Which days a payout covers**: every day from "period from" to "to". Those
  days use the payout, not the estimate, so nothing is counted twice. Days with
  no payout use the estimate.
- **A payout that crosses two months is split by days.** 28 Nov to 4 Dec is 7
  days: 3/7 goes to November and 4/7 to December. Every line (A to F) is split
  the same way, and the parts always add up to the exact payout. (A simpler rule
  would be "the whole payout belongs to the month it was paid in". It is easier
  to explain, but a month's profit would then jump around. It is a one-line
  change if you prefer it.)
- **Money from sales** = counter sales + delivery money (confirmed payouts +
  estimates). Today's earning and monthly profit both start from this.
- **Partner shares**: equal by default, custom percentages that must add up
  to 100%, or by amount invested (each partner's money put in ÷ all money put
  in). Only partners share; a login is not a partner unless it is on the
  partners list. Any paisa left over goes to the last partner, so shares add up
  exactly. A loss is shared the same way.
- **Cash change**: amount received − total, in paise. Shown as "Change to
  return", or "Short by" when the customer gave less.

---

## 7. Choices made while building

The brief said to make sensible choices and list them. Here they are; each can
be changed.

1. **Login screen shows names to tap** (then a PIN). This is easier than typing a
   name. The catch: anyone with the link can see the first names. The PIN still
   protects all the data.
2. **"Paid by" lists the partners**, also those without a login. One amount can be
   **split** between several people. More › **Correct old entries** (Admin) changes who
   paid on many entries at once. It also includes "Business cash (from the takings)"** as well as each
   person, because many expenses are paid from the day's cash.
3. **Other income** (catering advances, for example) counts in today's earning
   and monthly profit, shown as its own line.
4. **Day Sales adds, it never replaces.** Each Save sales adds new lines to the
   day, so two people can enter sales at once. To correct a saved line, tap it
   in the list under Day Sales.
5. **A receipt offer**, when the receipt is also recorded in sales, is saved
   as a separate "Offer on receipt R-…" sales line. This keeps sales totals
   equal to the money received.
6. **Deleting a monthly bill template deletes all its months.** To stop a bill
   from now on (you moved out, say), set an **end month** instead.
7. **Anyone can undo their own delete** (the Undo button). Only the Admin can
   restore other people's deleted entries, under More › Deleted items.
8. **Only the Admin changes sales channels** (commission is a business setting).
   Everyone can add or edit menu items, stock items and usage rules.
9. **Members cannot change their own PIN.** The Admin sets PINs, as the brief said.
10. **Receipt PDFs** default to the Google Doc method, which gives the most
    reliable paper size. The other method is one setting away.
11. **Reports are worked out on the phone** from the loaded data, with the same
    `Calc.js` code the server uses. This is fast and needs no extra server trips.
12. **The PIN hash is SHA-256 with a random salt per person.** A 4–6 digit PIN can
    be guessed by anyone who gets a copy of the Sheet. The Sheet stays private in
    the owner's Drive, and the app locks a person out for 15 minutes after 5 wrong
    PINs.
13. **Logs group entries by their words, ignoring capitals and spaces at the
    ends.** "Gas cylinder" and "gas cylinder " are one group; "Gas" is another.
14. **"Last changed by"** is shown only when an entry was saved again after it
    was first added.
15. **The Google Doc receipt method** draws the dashed lines with dash characters
    and the number box with square corners (Google Docs cannot draw rounded or
    dashed borders). The other method draws them exactly.
16. **The receipt style** follows the written description in the 1.1 brief. The
    sample image mentioned in the brief did not arrive, so it was not used.
17. **Date boxes** show the date the way the phone's language setting does
    (for example 16/12/2026 on an Indian English phone). Everything PotLuck
    writes itself uses DD-MM-YYYY.
18. **The dashboard reference image was used for style only**: pastel tiles,
    white space, thin borders, slim dark side menu. The Home drawings (shop front,
    crafts, delivery bag, home kitchen) are original, drawn in code.
19. **Default payout rates**: only "GST on fees" has a default (18%, as on the
    statements). Payment collection, TDS and GST deduction start at 0, because
    they differ by app and by restaurant. Copy them from a real statement.
20. **Anyone can add or change a payout** (like any other entry). Only the Admin
    changes the rates, like commission.
21. **A payout must have a period of at most 92 days** and an amount for A. If
    two payouts for the same app cover the same days, the form warns you; both
    would be counted.
22. **Photos are stored as small JPEG pictures in the Users tab**. They are
    never copied to the activity log (it just says "(photo)"), and Users is never
    included in the Excel download. Login shows initials only, because the login
    screen is shown before anyone has entered a PIN.
23. **Fixed in 1.2:** changing a person in More › People used to copy their PIN
    hash into the activity log. It no longer does. The PIN itself was never
    stored or logged.
24. **The logo and your own Home picture are kept in your Google Drive**, in a
    private folder called "PotLuck pictures". The Settings tab only stores the
    file's ID and size, never the picture. The page gets the picture after it
    loads and keeps a copy on the phone, so it is fetched again only when it
    changes. A replaced picture goes to the Drive bin.
25. **Pictures are checked on the server**: only real PNG or JPEG files under
    2 MB are kept. The phone shrinks big photos first, so a 10 MB camera photo
    is fine to choose.
26. **The logo can be seen before login** (so the login screen can show it).
    It is the only thing that can.
27. **The initials badge uses the yellow from the side menu**, not the charcoal
    accent, so it shows up on the dark menu. A logo picture sits on a small white
    plate there, so dark logos stay visible.
28. **A percent offer is worked out on the subtotal and rounded to the paisa**
    (12.5% of ₹99.99 is ₹12.50). It is never more than the subtotal.
29. **Up to 10 channels**, because more would not fit Day Sales on a phone. Two
    channels cannot have the same name.
30. **A channel with sales or payouts cannot be removed, only switched off.**
    Removing it would leave old sales with no channel in the reports. A switched-off
    channel leaves Day Sales and the dashboard, but its sales still count.
31. **Receipts are recorded in one Direct channel** (ticked "Receipts are recorded
    here"). It cannot be a platform or be removed until another one is ticked.
32. **Sample data adds an "Instagram (sample)" channel and a sample logo** (only
    if you have no logo). Clear sample data removes both.
33. **The join code is 8 letters and numbers** (no 0/O or 1/I/L, so it can be
    read aloud). Google gives the app no central server, so a short code alone
    cannot find a business. So the **WhatsApp link and QR are the main way**:
    they carry the business's own link with the code after `#join=`. In the app,
    pasting the WhatsApp message works too. A typed code is the backup, used on
    the login screen of a business you have already opened once.
34. **The code is stored hashed** in the Settings tab. The owner must be able to
    show the same code again, so a readable copy is kept in the script's private
    *Script Properties*: never in the Sheet, the Excel download, backups or logs.
35. **Wrong codes are counted for the whole business**, because Google Apps
    Script does not tell the app who is asking (no address or device). 10 wrong
    in 15 minutes pauses joining for everyone for 15 minutes; logins with a PIN
    are not affected.
36. **The Admin can no longer set a PIN for anyone.** A forgotten PIN is reset
    with a one-time link (24 hours) that the person opens on their own phone.
    The link logs them out everywhere until they choose the new PIN.
37. **Easy PINs (1111, 1234…) are refused** when choosing a new one. Old PINs
    of 5 or 6 digits keep working.
38. **The Admin is not a partner by default.** A business set up before 2.0
    keeps whoever was in the shares, Admin included.
39. **By amount invested** works out each % from the amounts (₹50,000 and
    ₹30,000 and ₹20,000 → 50%, 30%, 20%). If nobody has an amount yet, shares
    are equal. Removed partners are switched off, not erased.
40. **Cash change is worked out in paise**, so ₹100 for ₹48.99 is exactly
    ₹51.01. If the customer gave too little, PotLuck shows "Short by" in red and
    asks before making the receipt (you may have agreed to take less). Only cash
    receipts save the amount received.
41. **The QR code maker was written for PotLuck** (`src/AppQr.html`), following
    the public QR standard. The plan was to copy a small open-source file
    (MIT), but downloading it was not approved, so there is no outside code at
    all. The tests read every code back to check it.
42. **Starter stock items have no low-stock warning** until you set one, so a
    new business does not start with "Running low" alerts.
43. **Words** (Menu items / Products / Courses…) change on screens only. The
    Excel download and the Sheet keep their usual column names.
44. **The logo is drawn inside the page** (not loaded as a picture file), so the
    opening starts with the very first frame and works with no internet delay.
    The shapes are copied exactly from `assets/brand` by `tools/brand.js`; the
    letters path is only split into "P" and "tLuck" so they can slide in from
    each side (no shape changes).
45. **Only movement and fading are animated** (CSS transform and opacity), the
    cheapest kind for a phone. The last frame is simply the real logo; a test
    checks the maths, and screenshots of the last frame matched the original
    logo file to within the smoothing of a few edge pixels.
46. **The opening plays once per opening of PotLuck** (a browser tab, or the
    app), not again after a reload in the same tab or when moving between
    screens.
47. **The app icon has the ring on a white rounded tile**, so the dark green
    stays visible on a dark Windows taskbar, a dark browser tab bar or a dark
    Android wallpaper.
48. **The browser tab icon comes from the PotLuck project on GitHub.** Google's
    web-app page only accepts a tab icon as a web address, so it points to
    `assets/brand/icon-64.png` in this public project. It is a picture only:
    nothing about you or your business is sent. If GitHub cannot be reached, the
    tab simply has no icon. Inside the Android and Windows apps there is no tab,
    so this does not apply.

---

## 8. Safety and privacy

- All data lives in the owner's Google Sheet. The family never opens it.
- No data is placed in the page itself. Everything is fetched after login.
- Every request checks the login token, and for Admin tasks the role, **on the
  server**.
- Login tokens are random. Only a hash of each token is stored, and it expires
  after 30 days.
- PINs are stored salted and hashed, never as typed, and never written to logs.
- Five wrong PINs lock that person out for 15 minutes. The Admin can unlock them sooner.
- All text is put on screen as plain text, never as HTML. Text that starts with
  `=`, `+`, `-` or `@` is stored with a leading apostrophe, so it can't act as a
  spreadsheet formula.
- Every add, change, delete and restore is written to the activity log (who,
  when, old value and new value).
- Deletes are "soft": the row is hidden, not destroyed.
- Join codes and PIN reset links are stored only as salted hashes, limited
  like PINs, and never written to logs. New people choose their own PIN.
- The Android and Windows apps only open PotLuck's own pages and Google's
  sign-in pages; every other link opens in your normal browser.

---

## 9. For developers: tests and local preview

You need [Node.js](https://nodejs.org) 18 or newer. There are no npm packages to install.

```powershell
npm test
```

This runs the unit tests for the money module and end-to-end server tests.
The server tests use stand-ins for Google's services (`dev/fakes.js`).

```powershell
npm run dev
```

Then open http://localhost:8787 to click through the whole app on your laptop,
with no Google account needed. Data is kept in `dev/data.json`; delete that file
to start fresh. In this preview, receipts open as a web page and "Excel" is a
`.json` file. The real PDF and Excel need Google.
http://localhost:8787/receipt shows the latest receipt's layout.

### Files

| File | What it does |
|---|---|
| `src/Code.js` | Entry points: the web page, the single `api()` door, and `initialize`. |
| `src/Calc.js` | All money calculations. Pure JavaScript, shared by server and browser, and unit tested. |
| `src/Db.js` | Reads and writes the Sheet tabs (one read per tab per request). |
| `src/Auth.js` | PINs, lockout, sessions. |
| `src/Handlers.js` | What the app can ask the server to do, with validation and the audit log. |
| `src/Receipt.js` | Receipts and PDF generation (two methods). |
| `src/Export.js` | Excel download and weekly backup. |
| `src/Files.js` | The logo and Home picture: checked, kept in a private Drive folder. |
| `src/Sample.js` | Practice data (load and clear). |
| `src/Join.js` | Join codes, approval, PIN reset links, Invite. |
| `src/Presets.js` | Starting words and examples for each kind of business; moving old partners over. |
| `src/Menu.js` | The PotLuck menu in the Sheet: Make my app link, Update PotLuck. |
| `src/AppJoin.html` | Welcome, setup, joining, waiting for approval, Invite and Home cards. |
| `src/AppQr.html` | The QR code maker (written for PotLuck, no outside code). |
| `src/Splash.html` | PotLuck's own logo and its opening animation (also copied into `apps/shared/welcome.html`). |
| `assets/brand/` | The logo files (`potluck-wordmark.svg`, `potluck-symbol.svg`) and the icon pictures made from them. |
| `tools/brand.js` | Copies the logo shapes into `src/Splash.html`, the apps' welcome page and the Android icon. |
| `tools/make-icons.js` | Draws the Windows icon and the tab icon from the ring (needs Edge or Chrome). |
| `apps/` | The Android app (`apps/android`, Java), the Windows app (`apps/windows`, C#) and their shared welcome screen (`apps/shared`). Built free by GitHub Actions. |
| `tools/bundle-script.js` | Packs `src/` into `potluck-script.json` for *Update PotLuck*. |
| `src/Index.html`, `Styles.html` | The page and its look. |
| `src/AppCore.html` | App frame: login, setup wizard, navigation, saving with Undo, Home. |
| `src/AppEntry.html` | Sales, Expenses, Monthly bills, Stock screens. |
| `src/AppReports.html` | Day and Month reports, receipts. |
| `src/AppMore.html` | More tab and the Admin settings. |
| `tests/` | `calc.test.js` (money rules), `payouts.test.js` (app payouts), `backend.test.js` (server flows), `v13.test.js` (logo, Home picture, offers, channels), `join.test.js` (joining, approval, PIN reset), `partners.test.js` (profit share), `qr.test.js` (QR codes), `receipt-doc.test.js` (receipts, cash change), `brand.test.js` (logo), `release.test.js` (releases and the guide). |
| `dev/` | Local preview server and Google stand-ins (never deployed). |
| `docs/TESTING.md` | Manual test checklist for phones and laptops. |
| `docs/SETUP-GUIDE.md`, `docs/FAMILY-CARD.md`, `docs/guide/` | The step-by-step setup guide, the one-page family card, and their pictures (from the local preview, made-up names). |
| `docs/releases/` | The notes for each release, in plain words. |
| `.github/workflows/release.yml` | Builds and publishes a release when a version tag is pushed. |
| `apps/windows/installer.iss` | The Windows installer recipe (Inno Setup, free). |

### Changing the logo

1. Replace `assets/brand/potluck-wordmark.svg` and/or `potluck-symbol.svg`
   (keep the ring as a `<g transform="translate(115.82 84.16) scale(0.45)">`
   inside the wordmark, as now).
2. Run `node tools/brand.js` (the shapes in the page, the apps and the Android icon).
3. Run `node tools/make-icons.js` (the Windows icon and the tab icon).
4. Run `npm test`: it fails if any copy is out of date.

### How to make a new release

A "release" is a page on GitHub with the app files for people to download.
GitHub builds the files for you, for free.

1. **Change the version number** in two places, for example to `2.0.1`:
   - `src/Code.js`: the line `var APP_VERSION = '2.0.1';`
   - `package.json`: the line `"version": "2.0.1",`
2. **Write what changed** in `docs/releases/v2.0.1.md`, in plain words
   (copy `docs/releases/v2.0.0.md` and change it). Say "new app" if people need
   to download the app again.
3. Run `npm test`. Everything must pass.
4. **Save and send it to GitHub**: commit, then push `main`.
5. **Make the tag** (the label that starts the build):

   ```
   git tag v2.0.1
   git push origin v2.0.1
   ```

6. **Wait about 10 minutes.** Watch it on the
   [Actions page](https://github.com/Lakshmi-Raghavan/potluck/actions): a
   green tick means done, a red cross means something failed and nothing was
   published.
7. **Download** from the [Releases page](https://github.com/Lakshmi-Raghavan/potluck/releases/latest)
   and try it.

What GitHub does: it runs the tests first and stops if any fail. It checks
that the tag (`v2.0.1`) matches `APP_VERSION`. Then it builds
`PotLuck-2.0.1.apk`, `PotLuck-Setup-2.0.1.exe` (made with the free Inno Setup),
`PotLuck-2.0.1-portable.exe` and `potluck-script.json` (used by *PotLuck ›
Update PotLuck*), and publishes them as **PotLuck v2.0.1** with your notes plus
the guide and template links.

**The Android signing key.** Android only installs an update if it is signed
with the same key as the app already on the phone. The key is kept as two
GitHub secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`), never
in the code, plus a backup copy you keep safe (see `signing/README-KEEP-SAFE.txt`
on the computer that made it). If the key is lost, nobody can update the
Android app: everyone would have to uninstall and install again.

### Planned for later (not in Phase 1)

The data layer is modular, so these can be added later: returning partners'
capital before splitting profit (the "paid by" data is already kept for it),
work and pay tracking, GST invoicing, other languages, and more than one
business per app.

## License

MIT. See [LICENSE](LICENSE).
