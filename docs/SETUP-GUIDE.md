# PotLuck: how to set up and connect your devices

Short steps, one thing at a time. Each step has the words you will see on
the screen, in **bold**.

- **A.** [Owner: set up once](#a-owner-set-up-once) (about 15 minutes, on a laptop)
- **B.** [Family: join](#b-family-join) (about 3 minutes, on a phone)
- **C.** [More than one phone or computer](#c-more-than-one-phone-or-computer)
- **D.** [Common problems](#d-common-problems)
- **E.** [A short page for the family](#e-a-short-page-for-the-family) (to print or send on WhatsApp)

Downloads are on the **Releases page**:
https://github.com/Lakshmi-Raghavan/potluck/releases/latest

---

## A. Owner: set up once

You are the **owner**: the business data is kept in **your** Google Drive.
Use a laptop, and the Google account that should keep the data.

### A1. Download the right file

1. Open the Releases page: https://github.com/Lakshmi-Raghavan/potluck/releases/latest
2. Scroll down to **Assets**.
3. Pick your file:
   - Android phone: **PotLuck-2.0.1.apk** (the numbers change with each version)
   - Windows computer: **PotLuck-Setup-2.0.1.exe**
   - Windows, without installing: **PotLuck-2.0.1-portable.exe** (just double-click it to run)
4. Tap or click it. It downloads.

You can also use PotLuck without any download: just open your PotLuck link
(A4) in Chrome or Edge. The apps are nicer: you stay logged in, and receipts
save straight to Downloads.

### A2. Install it

PotLuck is free and not in the Play Store, and it is not signed with a paid
certificate. So your phone or computer shows a warning the first time. This is
normal for free apps from outside the store.

**On Windows**

1. Open your **Downloads** folder. Double-click **PotLuck-Setup-2.0.1.exe**.
2. If the browser warned while downloading (**"isn't commonly downloaded"**),
   click **…**, then **Keep**, then **Keep anyway**.
3. A blue box says **"Windows protected your PC"**. Click **More info**.
4. Click **Run anyway**.
5. The installer opens. Leave **Put a PotLuck icon on the desktop** ticked.
   Click **Install**.
6. Click **Finish**. PotLuck opens.

No administrator password is needed. To remove it later: **Settings › Apps ›
PotLuck › Uninstall**.

**On Android**

1. Open the Releases page in **Chrome** and tap **PotLuck-2.0.1.apk**.
2. If Chrome says **"File might be harmful"**, tap **Download anyway**.
3. Tap **Open** (or open **Files › Downloads** and tap the file).
4. Android says **"your phone is not allowed to install unknown apps from this
   source"**. Tap **Settings**.
5. Switch on **Allow from this source**. Press **Back**.
6. Tap **Install**.
7. If **Google Play Protect** asks, tap **More details**, then **Install anyway**.
8. Tap **Open**.

Android 8 or newer is needed.

### A3. Make your own copy of PotLuck (the Google Sheet)

1. Open PotLuck. Tap **Start a new business**.

   <img src="guide/app-start.png" alt="PotLuck's first screen: Start a new business, Join a business" width="260">

2. Under step 1, click **Open the template**.
   (Or open this link: **[Make a copy of PotLuck](https://docs.google.com/spreadsheets/d/1O5xpmVlVdIltBfBmBg1T95KcX8O6YNOHfalEMd3WnOc/copy)**.)
3. Google asks **"Would you like to make a copy?"** Click **Make a copy**.
4. Your own copy of the Sheet opens. It is in your Google Drive. Nobody else
   can see it.
5. Wait about 10 seconds. A new menu, **PotLuck**, appears at the top, after **Help**.

### A4. Make your PotLuck link (the "Deploy", done once)

About 2 minutes, on a laptop.

1. In your copy of the Sheet, click **Extensions › Apps Script**. A new tab opens.
2. Top right, click the blue **Deploy** button, then **New deployment**.
3. Next to **Select type**, click the **gear** icon. Choose **Web app**.
4. **Description**: type `PotLuck`.
5. **Execute as**: choose **Me** (your email).
   This means PotLuck saves everything into your Drive.
6. **Who has access**: choose **Anyone** (not "Anyone with Google account").
   This means your family can open PotLuck with their PIN, without a Google
   account. They still cannot see your Sheet.
7. Click **Deploy**.
8. Google asks for permission. Click **Authorise access** and choose your
   Google account.
9. If it says **"Google hasn't verified this app"**: click **Advanced**, then
   **Go to PotLuck (unsafe)**. (It says this because PotLuck is your own copy,
   not a store app. You are giving permission to yourself.) Click **Allow**.
10. Under **Web app**, click **Copy** next to the **URL**. It starts with
    `https://script.google.com/macros/s/` and ends with `/exec`.
11. Click **Done**.

Lost the link later? In your Sheet, click **PotLuck › Make my app link**. It
shows the same link again.

> **Why not the PotLuck menu?** Earlier versions said to use
> **PotLuck › Make my app link** and switch on the "Google Apps Script API"
> setting. On many Google accounts that never works, even with the setting on,
> because Google also wants a switch that a normal account can't reach. The
> steps above always work and make exactly the same link.

Do this only once. A **new** deployment makes a **new** link, and every phone
would have to be connected again (see D4).

### A5. Paste the link into the app

1. Go back to PotLuck (**Start a new business**).
2. Scroll to the bottom: **Paste your PotLuck link here**.
3. Paste the link. Tap **Continue**.

   <img src="guide/owner-paste-link.png" alt="The box Paste your PotLuck link here, with a link in it, and Continue" width="260">

4. PotLuck shows **"Is this the right Google account?"** with your email.
   If it is right, tap **Yes, set up my business**.

### A6. Name your business, then yourself

1. **What kind of business?** Tap one (for example **Restaurant / Food**).
   PotLuck moves on by itself.

   <img src="guide/business-type.png" alt="Choose your kind of business" width="260">

2. Type the **business name**. Add a **logo** if you like (you can skip it).
   Tap **Next**.
3. Type **your name**.
4. Choose a **4-digit PIN**. Type it again.
5. Tap **Finish**. PotLuck opens on **Invite your family**.

### A7. Invite your family

1. You see a **join code**, a **QR code**, **Share on WhatsApp** and **Copy**.
   (Later: **More › Invite people**.)

   <img src="guide/owner-invite.png" alt="Invite people: QR code, join code and Share on WhatsApp" width="260">

2. Tap **Share on WhatsApp**. Choose your family group or each person. Send.
3. Or let someone **scan the QR code** with their phone camera.

### A8. Approve each person

1. When someone joins, **Home** shows **"1 person wants to join"**.
2. Check the name. Tap **Approve**. (Tap **Reject** if you don't know them.)

   <img src="guide/owner-approve.png" alt="Home: 1 person wants to join, with Reject and Approve" width="260">

3. Their phone opens PotLuck by itself. Done.

You can also approve in **More › People**.

---

## B. Family: join

You need: the WhatsApp message from the owner (or their QR code), and a phone.
You do **not** need a Google account.

### B1. Install PotLuck (or skip it)

- **Android app:** follow the Android steps in [A2](#a2-install-it).
- **Windows app:** follow the Windows steps in [A2](#a2-install-it).
- **No install:** just tap the link in the WhatsApp message. PotLuck opens in
  Chrome. Everything works the same.

### B2. Open the invite

**With the app installed:**

1. In WhatsApp, **press and hold** the owner's message. Tap **Copy**.
2. Open **PotLuck**. Tap **Join a business**.
3. Press and hold in the box. Tap **Paste**. Tap **Continue**.

   <img src="guide/app-join.png" alt="Join a business: paste the whole invite message here" width="260">

4. Tap **Yes, join**.

**Without the app:** tap the link in the message, or scan the owner's QR code
with your phone camera.

### B3. Your name and your own PIN

1. **Your name**: type the name the family knows you by.
2. **Choose a PIN (4 digits)**: pick 4 numbers you will remember.
3. **Type the PIN again**.
4. Tap **Join** and the business name (for example **Join Sunrise Kitchen**).

   <img src="guide/family-join.png" alt="Join Sunrise Kitchen? Your name, choose a PIN, type the PIN again" width="260">

Nobody else is told your PIN, not even the owner.

### B4. Wait for the owner, then you're in

1. You see **"Waiting for the owner to approve you"**. You can close PotLuck
   and come back later.

   <img src="guide/family-waiting.png" alt="Waiting for the owner to approve you" width="260">

2. When the owner taps **Approve**, PotLuck opens by itself:
   **"You are in! Welcome…"**

   <img src="guide/family-in.png" alt="PotLuck Home with You are in! Welcome to Sunrise Kitchen" width="260">

---

## C. More than one phone or computer

### C1. Add a second phone or computer for the same person

Do **not** join again (your name is already taken, so it is refused).
Log in instead:

1. Install PotLuck on the new device (see [A2](#a2-install-it)).
2. Tap **My business is already set up**.
3. Paste the **PotLuck link** (the owner finds it in **More › Invite people**,
   or copy the link part of the WhatsApp invite).
4. Tap **Open**, then **Open** again.
5. Tap **your name**. Type **your PIN**.

   <img src="guide/login.png" alt="Login: Who is this? with the names, and My name is not here" width="260">

In a browser, just open the PotLuck link and tap your name.

**Owner, is your name missing?** The person who set PotLuck up is hidden from the others,
unless they are also a partner. Tap **My name is not here**, type your name, then your PIN. To be
shown in the list, open **More ›** your name and switch on **Show me to the others**.

### C2. Everyone sees the same data

- All data lives in one place: the owner's Google Sheet.
- What someone saves shows on every other device **after a refresh**:
  - tap **More › Refresh data**, or
  - close PotLuck and open it again, or
  - just come back to PotLuck after 2 minutes away: it refreshes by itself.

### C3. Two people saving at the same time

That is safe. If two people press **Save** at the same moment, the saves wait
their turn. Nothing is lost or mixed up.

### C4. Staying logged in, and logging out

- After you log in, PotLuck remembers you on that device for **30 days**.
- To log out: **More › Log out**.

  <img src="guide/more-logout.png" alt="More screen: Refresh data and Log out" width="260">

- To make the app forget the business completely (for example before giving
  the phone away): **More › Disconnect this device**.

### C5. A lost phone, or someone who left (owner)

1. Open **More › People**.
2. Tap the person.
3. Lost phone: tap **Sign out of all devices**. They can log in again on their
   new phone with their PIN.
4. Someone who left: switch off **Can log in**, then tap **Save**.
   Their old entries stay.

   <img src="guide/owner-person.png" alt="A person's page: Can log in, Reset PIN, Save" width="260">

---

## D. Common problems

### D1. Forgot your PIN

1. Ask the owner.
2. Owner: **More › People ›** the person **› Reset PIN › Make the link**.
3. Owner: tap **Share on WhatsApp** and send the link to that person only.
4. The person opens the link and chooses a new PIN. The link works once, for 24 hours.

### D2. "Too many wrong PINs"

After 5 wrong PINs, that person is locked for **15 minutes**. Wait 15
minutes and try again. (The owner can also tap **Unlock** on the person's page.)

### D3. The join code does not work

- Check that you used the **newest** message from the owner.
- Owner: open **More › Invite people** and check that joining is switched on.
- Still not working? Owner: tap **Make a new code** and send the new message.
  The old code stops working. People who already joined stay in.

### D4. PotLuck can't connect

- **"No internet"**: check Wi-Fi or mobile data. Tap **Try again**.
- **It worked before, now it won't open the business**: the owner probably made a
  **new deployment**, which gives a new link. On each device:
  1. **More › Disconnect this device** (or, if PotLuck won't open, tap
     **Connect a different business**).
  2. **My business is already set up**. Paste the **new** link. Log in.

  To avoid this, the owner should update with **PotLuck › Update PotLuck**,
  which keeps the same link.

### D5. Updates: when do I download again?

- **The screens update themselves.** When the owner clicks
  **PotLuck › Update PotLuck** in the Sheet, everyone gets the new screens the
  next time they open PotLuck. Nothing to download.
- **A new app file is needed only sometimes**, when the release notes on the
  Releases page say "new app". Then download the new **.apk** or
  **PotLuck-Setup-….exe** and install it over the old one, the same way as A2.
  Your login is kept.
- The version you have is at the bottom of **More** (for example
  **PotLuck 2.0.1** and **Android app 2.0.1**).

### D6. Where are my receipts and Excel files?

- **Android app:** in **Files › Downloads**. After saving, PotLuck shows
  **Saved to Downloads** with **Open** and **Share** (for example to WhatsApp).
- **Windows:** in your **Downloads** folder.
- **Browser:** wherever your browser saves downloads (usually Downloads).

### D7. The small Google line at the top

In a browser, Google shows a small line at the top:
**"This application was created by a Google Apps Script user"**.

Google shows this on every app made with Google Apps Script. It tells you the
app was made by a person (here: the owner's own copy), not by Google. It is
normal and safe. You can't remove it.

---

## E. A short page for the family

Print [this page](FAMILY-CARD.md), or copy the text below and send it on WhatsApp.

```text
*PotLuck: how to join* 🍲

1. Install PotLuck (Android): open
   https://github.com/Lakshmi-Raghavan/potluck/releases/latest
   and tap the file ending in .apk.
   If the phone warns: Settings › Allow from this source › Back › Install.
   If Play Protect asks: More details › Install anyway.
   (Or skip this and just tap my invite link.)

2. Copy my invite message (press and hold › Copy).
   Open PotLuck › Join a business › paste › Continue › Yes, join.

3. Type your name. Choose your own 4-digit PIN. Type it again. Tap Join.

4. Wait a moment. When I approve you, PotLuck opens by itself.

Next time: open PotLuck, tap your name, type your PIN.

Forgot your PIN? Ask me. I send you a reset link and you choose a new PIN.
5 wrong PINs = locked for 15 minutes.
```
