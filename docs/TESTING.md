# PotLuck manual test checklist

Run this after setting up (README Steps 1–6), and again after each update.
Test on **an Android phone in Chrome** and **a laptop in Chrome**.
Tick each box as you go. If something fails, note the phone model and what you saw.

Tip: load practice data first (**More › Sample data › Load sample data**), and
clear it at the end.

## A. Login and safety

- [ ] Open the app link. The login screen shows the business name and the names to tap.
- [ ] Log in with the right PIN. You land on Home with "Good morning/afternoon/evening, (name)".
- [ ] Log out (**More › Log out**), then enter a **wrong PIN 5 times**. On the 5th try:
      *"Too many wrong PINs. Please try again in 15 minutes."*
- [ ] While locked, even the right PIN is refused.
- [ ] As Admin, go to **More › People and PINs**. That person shows **Locked**; tap them › **Unlock**. They can log in again.
- [ ] Log in as a **Member**. The More tab has no "Settings (Admin)" section.
- [ ] Close the browser and open the link again. You are still logged in (no PIN asked).

## B. Entering a full day (time yourself on a phone: target under 2 minutes)

- [ ] **Add Sales**: choose an item, tap where it was sold (or All), and type how many.
      Only those channels have boxes. Add a few more items. The totals bar
      changes as you type. Cash, GPay or Both is optional (a past day has none on each item; it has *Paid by, for
      this day* at the end instead). Tap **Both**,
      type the GPay part: the cash part fills itself. Tap **Save sales**.
- [ ] The form empties and the sale shows under **Saved for …**. The toast has **Undo**.
      Tap Undo: the sale goes. Save again.
- [ ] Tap a saved line: change how many or Cash/GPay, Save. Delete works too.
- [ ] **Sales › Sales table** shows *How the money came*: cash, GPay, apps, and what is not
      split yet. Split an older day by typing its GPay part; the cash part fills itself.
- [ ] Each channel you tap has its own rate filled in (Shop ₹49, Swiggy ₹59…), with no
      commission %.
- [ ] An item sold in sets also has **Pieces** (0 until you type) and **Piece ₹**.
- [ ] Below the items, **By channel** shows how many were sold and the money for each
      channel and for all channels. It changes as you type.
- [ ] Change a rate (₹39 instead of ₹49) and save. A note shows the normal rate. Reports use ₹39 for that day only; the
      next day is back to ₹49.
- [ ] **More › Menu items**: each item shows its price on every channel. Change the
      Swiggy price; the hint says how much Swiggy keeps and how much you get.
- [ ] **Packing used today** (on Day Sales): tap Carry bag, enter 2, Add. It shows
      "Carry bag × 2, added by you at HH:MM". On Stock, Carry bag goes down by 2.
      Reports › Day says "2 extra packing used". Tap the × to remove it (Undo works).
- [ ] **Expenses › Everyday expense**: add "Vegetables ₹450, paid by Business cash".
- [ ] **Expenses › Monthly bill**: add "Rent ₹12,000 from 2 months ago". Three
      months appear. Change one month's amount (electricity varies).
- [ ] **Expenses › Packing & stock**: buy 100 Parcel boxes for ₹500. "Cost per piece:
      ₹5.00" shows while you type.
- [ ] **Paid by** lists every partner, also one without a login, and Business cash. **Split the
      amount**: ₹10,000, one paid 6000, tap **The rest** for the other. Parts that do not add up
      are refused. The entry and the month report show how much each one paid.
- [ ] **More › Correct old entries**: move the ticked entries from one person to another; see how
      each investment is spread, and tap one to change it.
- [ ] **Make receipt › Add customer**: three customers side by side, each with their own items and
      payment. Save one: the others stay, also after visiting another screen.
- [ ] **Expenses › One-time purchase**: **PotLuck decides** is chosen. Type "Gas stove": 36 months.
      "Carry bags": till March. "Rent advance": not counted as a cost. ₹10,000 over **Other**,
      3 months: ₹3,333.33 a month and the last month ₹3,333.34.
- [ ] **Sales › Other income**: add a catering advance.
- [ ] **Stock › Usage rules**: set Idli plate → 1 Parcel box. Enter 10 Idli plates in
      Day Sales. On the Stock screen, Parcel box goes down by 10.
- [ ] **Stock › Adjust**: remove 2 boxes as "Damaged".
- [ ] Home shows **Today's earning** and the **last 5 entries**, with who added them.
      Tapping one opens its details (who added it, when), with an **Edit** button.

## B2. Logs (history first)

- [ ] **Expenses**: everyday expenses are grouped ("Gas cylinder, 4 entries"). Tap
      Gas cylinder: every gas entry, newest first, with date, time, amount, paid by
      and entered by; totals for this month and all time.
- [ ] Tap **Add Gas cylinder expense**: the form opens with "Gas cylinder" and today's
      date already filled in. Enter an amount and Save: you are back on the log,
      with the new entry on top.
- [ ] Tap an entry: you see "Added by …" with the date and time. Tap **Edit**, change
      the amount, Save. The details now also say "Last changed by …".
- [ ] Tap **Edit** again, then **Delete**. You land on the log; tap **Undo** and the
      entry comes back.
- [ ] Monthly bills: tap Rent. Every month is listed with its amount and who paid.
      Tap a month to change that month only.
- [ ] One-time purchases and **Sales › Other income** work the same way.
- [ ] **Stock**: tap Parcel box. You see purchases, "Used with sales" per day,
      "Packing used (receipt R-…)", extra packing and adjustments, each with who,
      when and how many were left after it.
- [ ] **Expenses › All entries**: choose a person (say Kiran). Only what Kiran paid for
      or entered is listed. Choose "All months" to see older ones. The total matches.

## C. Reports

- [ ] **Reports › Day**: the numbers match what you entered. Open "How was this calculated?".
- [ ] **Reports › Month**: monthly bills are itemised, the stove shows "part 1 of 3",
      and packing used, closing stock value, partner shares and "who paid" all appear.
- [ ] Partner shares add up exactly to the profit (check with a calculator).
- [ ] Change a sale from an **earlier** day. The Month report updates.

## D. Receipts (PDF): please test carefully, this needs real Google

- [ ] **Make Receipt**: type "Idli" and choose it. The rate fills in. Add a free-typed
      line, an offer and UPI. The total in words is correct. On the phone the item
      name has a full-width box, and each line shows its amount.
- [ ] **Packing used** (on Make Receipt): it fills in from the usage rules as you add
      items (4 Idli → 4 Parcel boxes, if that is your rule). Change it: tap − on the
      boxes and add a Carry bag. Make the receipt. The PDF shows **no** packing.
      On Stock, Parcel box and Carry bag went down by what you chose (not by the
      rule as well). Reports › Day says "packing used (receipt R-…)".
- [ ] **Void** that receipt: its packing goes back into stock.
- [ ] Type **Remarks** on two lines: they are printed below the amount in words, in every
      paper size. Without remarks, nothing extra is printed.
- [ ] Payment mode **Cash + UPI**: type the cash part and the UPI part fills itself (and the
      other way round). The PDF prints both. Sales table adds each to Cash and GPay.
- [ ] Make a receipt with payment mode **Swiggy**: no rate, offer or total boxes. The PDF
      shows only items and Qty, and "Order on Swiggy". Its money is typed
      under **Received from apps**.
- [ ] More › Menu items › add Podi Idli with **Count: From Idli**. Today's count lists
      only Idli. Selling Podi Idli takes from Idli's count.
- [ ] Tap **Make receipt (PDF)**. The PDF downloads. Open it:
  - [ ] business name (large, bold, centred), then address and extra details, small and centred
  - [ ] the date, then the **Receipt No.** in a highlighted box
  - [ ] Customer, Phone, Payment mode and Made by as label-left, value-right rows with thin dashed lines
  - [ ] your logo above the business name (if you have one and "Show logo on receipts" is on)
  - [ ] the items (description left; qty, rate and amount right), subtotal, the offer line and a bold Total
  - [ ] the amount in words, the footer, "This is a computer-generated receipt."
  - [ ] no packing anywhere on it
- [ ] Do this on **the Android phone** and on **the laptop**. Did the file download?
      If not, did the **Open** button on the toast work?
- [ ] Try paper sizes **A4** and **80 mm** too.
- [ ] **Compare the two PDF methods**: as Admin, go to **More › Receipt settings** and
      switch between Method 1 (Google Doc) and Method 2 (direct). Re-download the
      same receipt from **Receipts history**. Keep the method that looks better and
      downloads reliably. Note it here: ________
- [ ] Make a receipt with **"Also record these items in sales"** ticked. The items
      appear under Day Sales › "Also from receipts", and stock goes down.
- [ ] **Void** that receipt with a reason. Its sales disappear, and the receipt shows
      "Void" in the history. The next receipt gets the next number (numbers are never reused).

## E. Download and backup

- [ ] **More › Download everything (Excel)**: the .xlsx downloads (phone and laptop).
      Open it. It has Sales, Expenses and the other data tabs, but **no** Users,
      Sessions or Audit tabs.
- [ ] As Admin: **More › Backup › Back up now**. In the owner's Google Drive, the
      folder "PotLuck Backups" has a copy.
- [ ] Turn on **Back up every week**. (In the Apps Script editor › Triggers ⏰ you
      will see one weekly trigger for `weeklyBackup`.)

## F. Two people at once

- [ ] Two people, on two phones, save Day Sales for **the same date at the same moment**
      (one enters Shop, the other Swiggy). Both saves succeed. After **More › Refresh
      data**, both phones show both channels.
- [ ] Two people add expenses at the same time. Both appear.

## G. Admin and housekeeping

- [ ] Delete an expense. Tap **Undo** right away: it comes back.
- [ ] Delete another one. As Admin, restore it from **More › Deleted items**.
- [ ] **More › Activity log** shows who did what, with old and new values.
- [ ] Change a channel's commission. Old sales keep their old %, and new sales use the new %.
- [ ] **More › Sample data › Clear sample data**. Only the "(sample)" entries disappear.

## H. Look and feel

- [ ] Phone (about 360 × 800): bottom tab bar, large text, buttons easy to tap.
- [ ] Laptop (about 1366 × 768): side menu on the left.
- [ ] Empty screens show a friendly message (for example "No expenses yet…").
- [ ] On edit pages only **Save** stays pinned above the tab bar; **Delete** is below it.
- [ ] Amounts line up on the right; side-by-side boxes line up even when one label is longer.

## I. Updating an existing Sheet to 1.1

- [ ] Before updating, download a backup (More › Backup › Back up now).
- [ ] Paste in the new files and deploy a new version. Open the app: everything from
      before is still there. In the Sheet, the **StockAdjust** tab has a new **kind**
      column and **Receipts** has a new **packing** column (added by themselves).
- [ ] Old receipts still open and download. Their packing note says the usage rules apply.

## J. New in 1.2: Home, search and photos

- [ ] Home shows "Good morning/afternoon/evening, (your name)", today's date and a search box.
- [ ] Type **gas** in search: "Gas cylinder" appears; tap it and its log opens.
      Try a receipt number (**R-0001**), a menu item, a person's name and **payout**.
- [ ] Switch the tiles between **Today**, **This week** and **This month**. Profit shows in red if it is a loss.
- [ ] Switch the sales chart between **7 days** and **30 days**.
- [ ] Each quick button opens the right screen (Add Sales, Expense, Stock Purchase, Payout).
- [ ] **View all** on "Recent entries" opens **Every entry**; the filters work.
- [ ] More › **My photo** › Choose a photo: pick a phone photo. It shows as a small circle
      on Home's Partners card and in More › People. **Remove photo** brings back the initials.
- [ ] The Admin can add or remove a photo for someone else (More › People › person).
- [ ] In the Sheet, the **Audit** tab says "(photo)", not the picture, and has no PIN hashes.

## K. Money from Swiggy and Zomato, and reports (2.9)

- [ ] Day Sales: a Swiggy box asks only how many, never a price.
- [ ] Day Sales › **Received from apps**: type an amount for Swiggy, Save app money. The day's
      total and Reports go up by exactly that amount. Type it again: it is corrected, not added.
      Empty the box and save: it is gone.
- [ ] Sales › **App money** lists every amount. Tap one › Edit, and Delete with **Undo**.
- [ ] Reports: **Today**, **Last 7 days**, **This month**, **Last month**, the arrows, and
      **Other dates**. The result, the partner shares, cash, GPay and app money, and each cost
      add up. In "Day by day" the last line equals the result at the top. Tap a date.
- [ ] With a login that is not a partner, Home and Reports ask the Admin. **Make a partner** shares
      equally between everyone; **Not a partner** is not asked again.
- [ ] Open the app a second time: Home shows right after the logo, "Updating…" is at the top, and
      entries made on another phone appear a moment later. Log out: the login screen, no old data.
- [ ] A day without sales shows a **loss**, and how it is shared.
- [ ] Download the PDF: the same numbers.
- [ ] Download the Excel file: it has a **Payouts** tab.

## K2. Partner investments, the hidden main admin and the new look (2.10)

- [ ] Expenses › **Cash from a partner**: add ₹25,000. Profit does not change. More › Partner
      investments shows it under that partner.
- [ ] One-time purchase: type *stools*. **Investment** is chosen by itself, and there is nothing to
      spread. Split the payment: each partner gets their own part. The profit does not change in any month.
      Open it, choose **Expense**: now it is spread, and the profit goes down.
- [ ] Expenses › **All expenses**: choose a partner. Only what they paid shows, with their part of a
      split. Tap a kind: the total under the table equals the sum on that kind.
- [ ] Reports: **Put into the business till now** equals the same table in Partner investments. It is in the PDF too.
- [ ] Reports: **Paid from the wallet** lists what the business's own money paid for, in these dates and till
      now. Split a purchase between a partner and the Wallet: only the business's part is here. The same numbers are in the PDF.
- [ ] Log in as someone else, also as a second Admin: the main admin's name is nowhere (login, People,
      entries, receipts, Activity log). Main admin: log in with **My name is not here**.
- [ ] More › your name › **Show me to the others**: now they see you. Switch it off again.
- [ ] Every form: a big Save at the end, in the middle. A small Save floats in the corner only while the big one
      is more than a whole screen away (Partners at the top, a long Make receipt); on a short form it never shows.
      Tapping it saves. On Day Sales it shows only after items are chosen.
- [ ] On a small phone: the small Save moves to the left when it would hide something to tap (Make receipt, at
      Flat ₹ / Percent %), and Partner investments shows every amount in full.
- [ ] Reports, Expenses and More on a laptop: the left and right columns end on the same line.
- [ ] The login screen: PotLuck logo, business logo, name and people, all in the middle.

## K3. Wallet, stock by weight, profit on each item (2.11)

- [ ] The wallet is at the top of every main screen, and on a laptop on every screen. Tap it.
- [ ] Enter a direct sale: the wallet goes up by it. Add App money: it goes up. An app sale alone: no change.
- [ ] Add an expense paid by **Wallet**: it goes down. The same paid by a partner: no change. Split: only the Wallet's part.
- [ ] Add cash from a partner: the wallet goes up, the profit does not change.
- [ ] Wallet page: the balance after the newest movement equals the big number. Choose a month.
- [ ] Reports: **Wallet** at the end = at the start + came in − went out. The end of one month is the start of the next. The PDF is the same.
- [ ] New stock item: choose **I count the pieces**, **Kilogram**, rate 260, **By the piece**. Add purchase: 0.310. The total is ₹80.60. Save without
      pieces: Stock says **Count the pieces**. Open it, Edit, type 62: one piece costs ₹1.30, and 62 are in stock.
- [ ] Buy it again at another rate: the new rate is filled in next time.
- [ ] Reports: **Stock bought** shows the amount, the quantity and who paid.
- [ ] Menu › an item: **Profit or loss on one** follows the price and the cost to make one as you type. More › **Profit on each item**: a loss is red with a minus.
- [ ] More › People › a member: switch on **Can enter partners' investments**. That person now sees **Cash from a partner** and can add,
      change and delete it. Switch it off: it is gone, and they can only read.

- [ ] Everyday expense: *Vegetables*, amount, and **Notes** *Tomato 2 kg, onion*. The note shows under Vegetables, in All expenses
      and on the entry. Edit it, empty it, save: it is gone. Search *tomato* on Home: the entry is found. Same on a one-time purchase.

## K4. Stock without counting, past days, search in an expense (2.13)

- [ ] New stock item: only the name. Add purchase: Kilogram, 0.5, rate 320: ₹160. Reports: no packing cost yet.
- [ ] Add purchase again: Roll, 2, rate 95. The form says the 0.5 kg is finished. After saving, the report of that day has
      **Packing used** ₹160, and the item page says *Used up* on the first and *In use now* on the second.
- [ ] Delete the second purchase: the ₹160 is no longer a cost.
- [ ] An older item you counted: Stock shows **Stop counting**. An item's own page can change it back.
- [ ] Sales › **Past days**: every day of the month has its amount, and they add up to the month's total. Choose another month.
- [ ] Expenses › an expense with several entries: type a word from the notes. Only those entries stay, with their sum.
- [ ] The same page: the oldest date is on top. Add an expense with an earlier date: it goes to its place by date. Tap
      **New to old**: the newest is on top, also after opening the app again.
- [ ] Scroll down in All expenses, open an entry, change it, save: the list is at the same place. The same after a delete, and with Back.
- [ ] Make receipt on a laptop with 1, 8 and 15 items: the preview never covers **Make receipt**, at any scroll position.

## L. Updating an existing Sheet to 1.2

- [ ] Back up first (More › Backup › Back up now).
- [ ] Paste in the new files and deploy a new version. Open the app: everything from
      before is still there. The Sheet has a new **Payouts** tab, Users has a **photo**
      column.

## M. New in 1.3: logo, offers, channels, wider screens

Logo (as Admin):
- [ ] **More › Business details › Upload logo**: pick a photo from the gallery. It
      appears at once in the top bar (phone) or side menu (laptop), and on the login
      screen after you log out. A round logo stays round; a wide one stays wide.
- [ ] Try a PNG with a see-through background: no white box around it on Home.
- [ ] Tap the logo: you go to Home.
- [ ] **Remove logo**: your initials show in a yellow badge instead.
- [ ] In Google Drive, a folder **PotLuck pictures** holds the logo. The Settings
      tab has only a file ID, no picture.
- [ ] **More › Receipt settings**: untick "Show logo on receipts" and make a receipt:
      no logo. Tick it again: the logo is above the name, in A5, A4 and 80 mm.

Offers on receipts:
- [ ] **Flat ₹ 10** on a ₹237 receipt: "Offer at flat ₹10", −₹10.00, Total ₹227.00,
      and the words say Two Hundred Twenty Seven.
- [ ] **Percent % 10** on 3 × ₹79: "Offer at 10% off", −₹23.70, Total ₹213.30.
- [ ] Change the label to "Diwali offer": the PDF says "Diwali offer 10% off".
- [ ] Type 120 with Percent: a warning, and the receipt is not made.
- [ ] Flat ₹500 on a ₹237 receipt: only ₹237 is taken off; the total is ₹0.00.
- [ ] Download the same receipt again from **Receipts**: it is identical.

Home picture:
- [ ] Home shows a **shop front** drawing with "Make a receipt".
- [ ] **More › Business details › Home picture**: try each drawing, then
      **Upload your own picture**, then **Hide it** (the "Make a receipt" button
      stays), then go back to your own picture (it was kept).

Sales channels (as Admin):
- [ ] **More › Sales channels › Add a channel**: "Instagram", **Direct**. It appears as
      a new column in Day Sales and in "Sales by channel" and "Busiest days" on Home.
- [ ] Add "Amazon" as **App**. **Received from apps** has a box for Amazon but not for Instagram.
- [ ] Use the up/down arrows: the Day Sales columns change order.
- [ ] Untick **In use** on a channel: it leaves Day Sales and Home, but its old
      sales still count in Reports.
- [ ] Try to remove a channel that has sales: PotLuck says to switch it off instead.
      Remove a new, unused one: it goes (Undo brings it back).
- [ ] Try an 11th channel: PotLuck says 10 is the most.
- [ ] Under Day Sales, **+ Add channel** opens the same form and comes back after Save.
- [ ] **On the phone with 5 or more channels**: the item names stay still while the
      boxes scroll sideways; each box is easy to tap.
- [ ] As a Member: no "+ Add channel", and no commission % anywhere.

New business setup (use a fresh copy of the Sheet):
- [ ] Step 1 has **Upload your logo**. Step 4 starts with only "Shop" and buttons
      for Swiggy, Zomato, Instagram, WhatsApp, Phone orders and Other.
- [ ] The last page says **All set!** with your logo; **Open Home** works.

Screen sizes:
- [ ] **Laptop (1366 × 768 or bigger)**: Home in three columns; Day Sales across the
      whole width with Total and Save side by side; Make receipt shows a small
      receipt on the right that updates as you type; Reports show the summary on
      the left and the details on the right; All entries and Stock look like
      tables with amounts lined up on the right.
- [ ] **Tablet (about 768 wide)**: one wide column, nothing cut off.
- [ ] **Phone (360 wide)**: logo and greeting on one line; Sales tabs on one line
      (swipe them sideways); the Save bar never covers the last box; the bottom
      bar shows a yellow pill on the current tab, with space above the gesture bar.

## N. Updating an existing Sheet to 1.3

- [ ] Paste in the changed files **and the new `Files` script file**, deploy a new version.
- [ ] Open the app: everything from before is there. In **More › Sales channels**,
      your shop is **Direct** and Swiggy/Zomato are **Platform / app**.
- [ ] Old receipts still download and say "Discount" where they had one.

## O. New in 2.0: the apps (needs a real phone and a Windows PC)

- [ ] **Android:** install `PotLuck.apk` from the Releases page. "Install unknown
      apps" asks once; allow it for Chrome. The icon is the dark tile with the pot.
- [ ] The welcome screen shows two big choices. *Join a business*: paste a whole
      WhatsApp invite message; PotLuck finds the link and code in it.
- [ ] Paste the **Sheet** link instead of the app link: the message says it is
      the Sheet and points to step 1. Paste random text: "This link doesn't look
      like a PotLuck link — see step 1".
- [ ] Make a receipt: the PDF saves to **Downloads** and a box offers **Open** and
      **Share** (WhatsApp works). Download everything (Excel): same.
- [ ] Tap a link to another site (for example in Help): it opens in Chrome, not
      inside PotLuck.
- [ ] Phone back button: goes back one screen inside PotLuck; on Home it leaves.
- [ ] Close the app fully and open it again: same business, still logged in.
- [ ] **More › Disconnect this device**: back to the welcome screen; the business
      is forgotten.
- [ ] Turn on flight mode and open the app: a friendly "No internet" screen.
- [ ] **Windows:** download `PotLuck.exe`; "Windows protected your PC" › More
      info › Run anyway. The same checks as above (PDF to Downloads, links open
      in the browser, remembered after closing, window size remembered).
- [ ] The normal browser link still works on a phone and a laptop.

## P. New in 2.0: setting up and joining (preview: `npm run dev`, 360×800 and 1366×768)

- [ ] Delete `dev/data.json`, open http://localhost:8787: the **welcome screen**
      with the PotLuck pot.
- [ ] *Start a new business* › five **business type** pictures. Pick one; the next
      step shows "Your data will be saved privately in the Google Drive of: …".
- [ ] Name and optional logo; then your name and a PIN typed twice. 1111 or 1234
      is refused; two different PINs are refused.
- [ ] **Invite your family** shows the code (like `K7MQ-2XPA`), a QR code, Share on
      WhatsApp and Copy. Scan the QR with a phone camera (from the real app):
      it opens the link with `#join=`.
- [ ] Home shows **Getting started** (5 steps). Ticks appear as you do them.
      *Hide this list* hides it for good.
- [ ] Words follow the business type: 3D printing says "Products" and "pieces",
      Education says "Courses" and "students". Change them in Business details › Words.
- [ ] **Joining** (use a second browser, or clear the site data): open the
      `#join=CODE` link › "Join Sunrise Kitchen?" › your own name and PIN twice ›
      "Waiting for the owner to approve you".
- [ ] The owner sees "1 person wants to join" on Home and in More › People.
      **Approve**: the waiting phone opens PotLuck by itself within a few
      seconds. **Reject** (another person): the waiting phone says "Not approved".
- [ ] **Wrong code** (`#join=AAAABBBB`): "This invite doesn't work". After 10
      wrong codes, joining pauses for 15 minutes (even the right code).
- [ ] **Expired code**: More › Invite people › Make a new code, then open the old
      link: "This invite has expired".
- [ ] Switch joining off: the code says joining is switched off; the login screen
      hides "New here? Join with a code".
- [ ] Switch approval off: a new person gets in straight away.
- [ ] **Reset PIN**: More › People › a person › Reset PIN › a link. Open it on
      their phone: "Hello …, choose a new PIN". The old PIN no longer works; the
      new one does; the link works only once.
- [ ] Sign out of all devices: that person's phone goes back to the login screen.
- [ ] The last Admin cannot be made a Member or switched off.
- [ ] Look in the Sheet: no join code, PIN or reset link anywhere (only hashes);
      not in the Activity log either.

## Q. New in 2.0: partners and cash change

- [ ] More › **Partners & profit share**. Switch "Admin is also a partner" on and
      off. Add an investor with **No login**.
- [ ] **Custom %**: type 60 and 25: "Left to share: 15%". Make it 40: "That adds
      up to 100%." Save refuses anything but 100.
- [ ] **By investment**: ₹50,000 / ₹30,000 / ₹20,000 shows 50% / 30% / 20%.
- [ ] "Profit shown in reports" changes as you type; after Save, the Month report
      and the Home Partners card show only partners, and the shares add up to the
      profit to the paisa.
- [ ] Make receipt › **Cash**: "Amount received from customer" with ₹50 ₹100 ₹200
      ₹500 ₹2000 and Exact amount. ₹100 on a ₹49 receipt: "Change to return
      ₹51.00" in large text. ₹20: "Short by ₹29.00" in red, and it asks before
      making the receipt.
- [ ] The PDF (A5, A4 and 80 mm; both PDF methods in Receipt settings) shows
      under Total: "Paid by: Cash / Cash received ₹100.00 / Change returned
      ₹51.00". A UPI receipt shows only "Paid by: UPI".

## R. Updating an existing Sheet to 2.0

- [ ] Paste in the changed files **and the five new files** (Join, Menu, Presets,
      AppQr, AppJoin) and the new `appsscript.json`; deploy a new version; allow
      the new permissions.
- [ ] Open the app: everything from before is there. Everyone can log in with
      their old PIN. The words are still "Menu items" and "sold".
- [ ] More › Partners & profit share lists the people who were partners, with the
      same % and method. The Month report shows the same shares as before.
- [ ] Reload the Sheet: the **PotLuck** menu appears. *Update PotLuck* says it is
      up to date.

## S. The opening animation and the new logo (phone and laptop)

- [ ] Open PotLuck fresh (close the tab or the app first). The ring fades in in
      the middle, turns once, glides into the "o", "P" and "tLuck" slide in, then
      the tagline. About 3 seconds, smooth, no jumps. Then the login screen,
      setup screen or Home.
- [ ] Look closely at the last moment: the ring must not jump or shift when the
      opening ends. It is the same picture as the logo on the login screen.
- [ ] Tap during the opening: it jumps to the end and PotLuck opens.
- [ ] Move between screens, or pull down to reload: no opening again.
- [ ] Slow internet (or turn on flight mode just after tapping the icon, then
      off again): after the opening the logo stays with "Loading…" and the
      coins glow softly. The ring does not spin again.
- [ ] Phone Settings › Accessibility › **Remove animations** (Android) or
      Windows Settings › Accessibility › Visual effects › **Animation effects**
      off: the logo just fades in.
- [ ] Turn the phone sideways: still centred, still fits.
- [ ] The new logo is on the login screen, the setup welcome screen and the
      apps' first screen. A business's own logo still shows next to its name.
- [ ] App icon: the ring on a white rounded tile, on the Android home screen,
      in the app list, on the Windows taskbar and desktop. On Android 12 and
      newer the ring also shows for a moment when the app starts.
- [ ] Browser tab: the ring shows as the tab icon (after the code is on GitHub).
- [ ] Developers: `node tools/brand.js --check` says everything is up to date.
