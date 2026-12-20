# Kandha Covering — Android Billing App

Offline billing software for a small covering shop, built with React Native (TypeScript). It is an app-only
implementation: there is no backend, no server and no cloud account. All data stays on the phone.

| | |
|---|---|
| App name | Kandha Covering |
| Package id | `com.kandhacovering` |
| Version | 1.0.0 |
| Platform | Android 7.0 (API 24) or newer, ARM phones (`arm64-v8a`, `armeabi-v7a`) |
| Framework | React Native 0.88, React 19, TypeScript |
| Storage | SQLite on the phone (Android built-in) |
| Export | Excel `.xlsx` |

## Features

- **Dashboard**: today's sales, number of bills, 7-day sales chart, recent bills, storage meter
- **New Bill**: several items per bill, quantity buttons, automatic bill number, date/time and totals
- **Daily Sales**: totals and bill details for any date
- **Previous Bills**: search by bill number, item name or date; delete with confirmation
- **Excel export** for a date range, saved where you choose, then open or share the file
- **Storage warning** that asks you to export and clear old records when space runs out
- **Safe removal**: records are removed only after a successful export **and** your confirmation
- **Device activation**: the app works only on phones the owner has activated

## Quick start

```powershell
git clone https://github.com/Naveen3873/app-billing-software-react-native-v1.git
cd app-billing-software-react-native-v1
npm install
npm test
```

Then read [Files that are not in this repository](#files-that-are-not-in-this-repository) before building, and
[Commands](#5-commands-windows-powershell-on-macoslinux-use-gradlew-instead-of-gradlewbat) to build and install the app.

A step-by-step guide for shop staff (Word document) is in
[docs/Kandha_Covering_Operations_Guide.docx](docs/Kandha_Covering_Operations_Guide.docx).

## Files that are not in this repository

These are excluded by `.gitignore`. The first three are secrets: **never commit them, and keep a backup**.

| File | What it is | How to get it |
|---|---|---|
| `tools/keys/activation-private.json` | Owner's private key for activation codes | Copy it from your backup. Only if you have no key yet: `npm run activation:init` |
| `android/app/kandha-release.keystore` | Release signing key | Copy it from your backup, or create it (section 5) |
| `android/keystore.properties` | Passwords for the signing key | Create it (section 5) |
| `android/local.properties` | Path of the Android SDK on this PC | Create it (section 4) |
| `node_modules/` | Libraries | `npm install` |
| `build/`, `*.apk` | Build output | Build it (section 5) |

> **Do not run `activation:init` on a second PC if you already have a key.** It replaces the public key in
> `src/config/activationKey.ts`. Apps built after that reject every activation code issued with the old key.

---

## 1. Where bills are stored (permanent storage on the phone)

Every bill is saved **permanently** in an SQLite database in the app's private storage on the phone
(`/data/data/com.kandhacovering/databases/kandha_covering_bills.db`). It uses Android's built-in SQLite, so no extra
library is needed.

- Bills **stay saved** when the app is closed, swiped away or killed by Android, when the phone restarts, and when the
  app is updated (installed over the old version with the same signing key).
- A bill is shown as saved only after the database confirms the write. If the phone is full, the bill is **not** saved
  and the storage warning opens.
- Bills are removed **only** when you:
  1. tap **Delete Bill** in Previous Bills (asks for confirmation), or
  2. choose **Yes, Remove Records** after a successful Excel export (removes only the exported bills of that date range).
- **Uninstalling the app** or **Settings → Apps → Kandha Covering → Storage → Clear storage** deletes the database.
  Export first. Clearing only the app **cache** does not touch the bills, and the app itself never clears the cache.
- The data is not copied to Google backup or to a new phone (backup is switched off, which also protects the device
  registration). To move bills, export them to Excel.

The bill-number sequence is also saved, so bill numbers never repeat, even after exported bills are removed.

## 2. Storage warning and Excel export

The app checks storage at start-up, whenever it comes back to the foreground, every 2 minutes and after every saved
bill. The warning appears when **any** of these is true:

- the phone's free space is below 200 MB (or below 2% of total on small phones);
- the saved billing data reaches the app limit of **100 MB** (roughly 150,000+ bills; change `APP_DATA_LIMIT_BYTES` in
  `src/services/storageMonitor.ts`);
- a bill could not be saved, or an Excel file could not be written, because the phone is full.

It shows:

> Storage Space Full! Please export your sales records to Excel and then clear the stored billing data to free up space.

with **Generate Excel File** and **Cancel** (Cancel hides the automatic warning for 15 minutes).

**Generate Excel File** → choose From Date and To Date → **Generate Excel File** → Android's "Save to" screen opens
(choose Downloads/Documents, keep or change the name) → success screen shows the file name and location with
**Open File** / **Share File**, then asks:

> Excel file generated successfully. Do you want to remove the exported billing records from the phone storage?

- **Yes, Remove Records** → a second confirmation → the app re-checks that the saved file exists and is complete,
  then removes only the exported bills of that date range → "Exported records removed successfully."
- **No, Keep Records** → nothing is removed (bills are marked as exported).

If the export fails or is cancelled, nothing is removed.

File name: `Kandha_Covering_Sales_YYYY-MM-DD.xlsx` (date of export).

| Sheet | Contents |
|---|---|
| **Sales Summary** | Shop Name, From Date, To Date, Total Number of Bills, Total Sales Amount, Generated On |
| **Sales Details** | Bill No, Date, Time, Item Name, Quantity, Rate, Total — one row per item, plus a **Total Sales** row (SUM formula) |

Bold, coloured headings, set column widths, `dd-mm-yyyy` dates, `hh:mm AM/PM` times, `"₹"#,##0.00` currency, filter on the header row.

## 3. Device registration — how it works and its limits

An APK file cannot be permanently locked to one phone's hardware by itself: Android gives apps no
permanent hardware serial number (IMEI and serial are blocked for normal apps since Android 10), and a fresh install on
a second phone looks exactly like a first install. So this app uses an **offline registration service run by the
shop owner**:

1. **First launch** — the app creates a random installation id and an AES-256 key inside the **Android Keystore**, and
   stores the encrypted installation record in app-private storage. It shows a **request code**, e.g. `1A2B-3C4D-5E6F-7A8B`.
   The request code is a one-way SHA-256 hash of the app-scoped Android ID; the raw identifier is never shown or stored.
2. **Owner activates** — on the owner's PC: `node tools/activation.js sign 1A2B-3C4D-5E6F-7A8B`. The tool signs the
   request code with the owner's **private Ed25519 key** (kept only on the PC) and prints an activation code
   `KC1-…`. Send it to the phone (WhatsApp/SMS/email) and paste it into the app.
3. **App verifies** the signature with the **public key** built into the APK and stores the activation encrypted with the
   Keystore key.
4. **Every launch** re-checks: the record decrypts with this phone's Keystore key, the request code still matches this
   phone, and the signature is valid. Otherwise billing is blocked.

If the APK (or its activation code, or a copy of its data) is used on another phone, the request code differs and the
Keystore key is missing, so the app shows:

> This Kandha Covering application is registered to another device and cannot be used here.

and no billing screen can be opened. The owner can still activate that phone deliberately by issuing a code for it.

**Limitations (be aware):**

- The Android ID used for the request code is per phone **and per app signing key**, and changes after a
  **factory reset**. Activate the phone with the **same signed APK you will use every day** (debug and release builds
  have different keys and therefore different request codes). After a factory reset, issue a new activation code.
- Uninstalling the app or "Clear storage" removes the registration; the same phone gets the same request code again, so
  the old activation code for that phone still works.
- All checks run on the phone. A determined attacker who modifies the APK could remove them. This scheme stops
  casual sharing of the APK, not reverse engineering.
- Keep `tools/keys/activation-private.json` secret and backed up. If you lose it, run
  `node tools/activation.js init --force`, rebuild the APK, and re-activate every phone.

The repository contains only the **public** key (`src/config/activationKey.ts`). The matching private key is not included.
If you are setting up your own copy of the project, run `npm run activation:init` before building.

## 4. Requirements

| Tool | Version |
|---|---|
| Node.js | 22.11 or newer |
| JDK | 17 |
| Android SDK | Platform 37, Build-Tools 37.0.0, NDK 27.1.12297006, CMake 3.22.1 (Gradle installs missing ones once licences are accepted) |
| Phone | Android 7.0 (API 24) or newer |

Set the SDK location either with the `ANDROID_HOME` environment variable or in `android/local.properties`:

```
sdk.dir=E:/Android/Sdk
```

## 5. Commands (Windows PowerShell; on macOS/Linux use `./gradlew` instead of `.\gradlew.bat`)

### Install dependencies

```powershell
cd app-billing-software-react-native-v1
npm install
```

### Run on a physical Android phone (development)

1. On the phone: Settings → About phone → tap **Build number** 7 times → Developer options → enable **USB debugging**.
2. Connect with USB and accept the "Allow USB debugging" prompt.

```powershell
adb devices                 # the phone must be listed as "device"
npx react-native start      # terminal 1: Metro bundler
npx react-native run-android  # terminal 2: builds, installs and opens the app
```

### Generate a debug APK (JavaScript bundled inside, runs without a PC)

```powershell
cd android
.\gradlew.bat assembleDebug -PbundleInDebug=true
# output: android\app\build\outputs\apk\debug\app-debug.apk
```

(Plain `assembleDebug` produces an APK that needs Metro running on the PC.)

### Generate a signed release APK

1. Create your release key once (keep the file and passwords safe — you need them for every update):

   ```powershell
   cd android\app
   keytool -genkeypair -v -storetype PKCS12 -keystore kandha-release.keystore -alias kandha -keyalg RSA -keysize 2048 -validity 10000
   ```

2. Create `android\keystore.properties` (git-ignored):

   ```properties
   KC_STORE_FILE=kandha-release.keystore
   KC_STORE_PASSWORD=your-store-password
   KC_KEY_ALIAS=kandha
   KC_KEY_PASSWORD=your-key-password
   ```

3. Build:

   ```powershell
   cd android
   .\gradlew.bat assembleRelease
   # output: android\app\build\outputs\apk\release\app-release.apk
   ```

   Without `keystore.properties` the release build is signed with the debug key (fine for testing, not for daily use).
   To build a smaller APK for one phone type, add `-PreactNativeArchitectures=arm64-v8a`.

### Install on the registered phone and activate it

```powershell
adb install -r android\app\build\outputs\apk\release\app-release.apk
```

(or copy the APK to the phone and open it; allow "Install unknown apps" for your file manager.)

Open the app → note the **request code** → on the PC:

```powershell
npm run activation:sign -- 1A2B-3C4D-5E6F-7A8B
```

Send the activation code to the phone (for example on WhatsApp), paste it into the activation-code box and tap
**Activate**. Pasting is recommended: the `adb shell input text` command that the tool prints can drop characters from
a code this long.

`adb install -r` keeps the app data, so updates signed with the same key do not need re-activation.

### Tests and checks

```powershell
npm test            # billing, date filtering, Excel file contents, export/removal safety,
                    # storage warning logic, device verification
npm run typecheck
```

## 6. Manual test checklist on the phone

1. **Registration**: fresh install shows the request code; a wrong code is rejected; a code made for another request
   code shows the "registered to another device" message; the correct code opens the dashboard; restart → opens directly.
2. **Billing**: add 2–3 items, check line totals and bill total, save; bill number increments; dashboard totals update.
3. **Previous Bills**: search by full/partial bill number, filter by date, delete a bill (confirm prompt).
4. **Daily Sales**: tap days in the date strip, or pick any date with the calendar button.
5. **Export**: choose a range, save to Downloads, open the file in Excel/Sheets, check both sheets.
   Then try **No, Keep Records**, and on a second export **Yes, Remove Records** — only bills in the range disappear.
   Cancel the Save dialog → "Export cancelled", nothing removed.
6. **Storage warning**: in a debug build, long-press the Storage card on the dashboard to simulate low storage;
   the warning appears within a few seconds (or immediately after returning to the app).
7. **Permanent storage**: create bills, swipe the app away (or restart the phone), reopen → all bills are still there
   and the next bill number continues.

## 7. Project structure

```
App.tsx                         registration gate + navigation root
src/data/salesStore.ts          bill store: saves to the database first, then updates the screen (totals, search, range filter, removal)
src/services/excelBuilder.ts    .xlsx workbook generation (xlsx-js-style)
src/services/exportService.ts   export workflow + verified removal of exported records
src/services/storageMonitor.ts  free-space checks and warning rules
src/services/deviceRegistration.ts  activation verification (Ed25519, tweetnacl)
src/services/billStorage.ts     opens the SQLite bill database at start-up
src/native/NativeKandha.ts      TurboModule spec (codegen)
src/navigation/                 React Navigation stack + storage watcher
src/components/ui.tsx           design system: gradient headers, cards, buttons, fields, chips, stepper
src/theme.ts                    colours, gradients, shadows ("Emerald & Gold")
src/screens/                    Home, NewBill, DailySales, PreviousBills, ExcelExport,
                                StorageWarning, ExportConfirmation, DeviceRegistration
android/app/src/main/java/com/kandhacovering/KandhaNativeModule.kt
                                SAF save/open/share, StatFs, Keystore registration, prefs, database calls
android/app/src/main/java/com/kandhacovering/BillsDatabase.kt
                                SQLite bill database (Android built-in)
tools/activation.js             owner's activation tool (key pair, sign, verify)
__tests__/                      Jest tests
testUtils/fakeDb.ts             fake phone database used by the tests
docs/                           operations guide for the shop (Word document)
```

Libraries: React Native 0.88, React Navigation 7 (native stack), `@react-native-community/datetimepicker`
(native Android date dialog), `xlsx-js-style` (Excel with styles), `tweetnacl` (signature check),
`react-native-svg` + `lucide-react-native` (icons).
No network, analytics or cloud services are used.

## 8. Project status

- The automated tests cover billing totals, bill numbering, search, date filtering, Excel contents, export and removal
  safety, storage warnings and activation codes.
- Checked on an Android 15 emulator: activation, creating and saving a bill, and bills surviving a forced app close.
- Still to be checked on a real phone: saving, opening and sharing the Excel file, removing exported records, and the
  storage warning. Use the checklist in section 6.
