# Apps Script setup

This sets up the web app that the AI-Proposal app uses to read the catalog and log sent offers.

## 1. Add the script
1. Open the **Transaction Log** spreadsheet.
2. Click **Extensions → Apps Script**.
3. Replace the default code with the contents of `Code.gs`, then save.

## 2. Deploy
1. Click **Deploy → New deployment → Web app**.
2. **Execute as:** Me.
3. **Who has access:** Anyone. The app calls this URL without signing in, so this setting is required.
4. Click **Deploy**, approve the permissions the first time, and copy the **Web app URL** (it ends in `/exec`).

## 3. Connect the app
- **Catalog URL** (in the app's catalog settings): paste the Web app URL. The app reads the catalog as JSON through it.
- **Totals webhook URL** (in the app's sent-totals settings): paste the same Web app URL. Sent offers are appended to the Transaction Log.

## Security note
"Anyone" means anyone who has the URL can read the catalog and write rows to the Transaction Log. Keep the URL private. Add rate limits or a shared secret later.

## Sheet requirements
- **Catalog** tab: headers `Item_Code … Standard_Scope_Note, VAT_Percent`. Prices are formulas based on `Currency_Rates`.
- **Transaction Log** tab: headers in row 7 (column names must match exactly). Data starts on row 8.
- Share the sheet with the account that deploys the script, so it can read and write.

## After changing the code
Use **Deploy → Manage deployments → Edit (pencil) → New version → Deploy**. The URL stays the same.

