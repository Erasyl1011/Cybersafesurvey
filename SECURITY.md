# Security and privacy

## Data collected

- The survey requests no name, email, phone number, class letter, school name or free-text answer.
- A random `crypto.randomUUID()` is kept in this browser's `localStorage` to prevent accidental repeat submissions. The server hashes it with a secret salt stored in Apps Script Properties and only stores that salted hash as a deduplication key. The raw UUID is never written to the spreadsheet or to server logs.
- The sheet stores the required categories, scores, server timestamp, language, completion time and test flag. The Apps Script code does not read or log IP addresses, and `doGet` returns only a service-ready status.
- Browser storage contains the anonymous ID, language/theme preferences, in-progress answers and (when needed) one queued response for retry. Clearing this browser's site data removes those local values.

## Browser protections

- `index.html` sets a Content Security Policy. Scripts are restricted to this site (`script-src 'self'`); there are no inline scripts, `eval`, or third-party scripts. Google Fonts is allowed as a stylesheet/font source. Apps Script hosts are allowed as connection destinations for the survey POST.
- UI screens are built with DOM nodes and `textContent`; untrusted values are never parsed as HTML.
- The server prefixes spreadsheet-bound text beginning with `=`, `+`, `-` or `@` (including values preceded by whitespace) so it cannot become a spreadsheet formula.

## Server checks

- The server accepts an exact set of payload keys and validates category codes, numeric types/ranges, the blank honeypot, UUID shape, completion time and test flag.
- `setup()` stores the chosen spreadsheet ID in Script Properties. Web requests open that specific sheet by ID, rather than relying on an active spreadsheet UI during a POST.
- The server recomputes the 0–5 threat score from the five allowed scenario answers and derives the threat level itself.
- A script lock protects the sequential `Record_ID`, duplicate check and rate counters. CacheService limits one anonymous ID to five accepted submissions per hour and the whole survey to 300 accepted submissions per hour; the salted hash is used for the per-ID key.
- `doGet` never reads or returns survey rows. No endpoint for downloading survey data is provided.

## Owner test retakes

- The server accepts repeat test entries only when the request includes the owner code stored in Apps Script Script Properties. Generate it with `createOwnerRetakeCode()` and revoke it with `disableOwnerRetakes()`.
- Test entries are marked `is_test = TRUE` and excluded from analysis formulas. The code is kept in the active browser tab's `sessionStorage`, omitted from local progress and retry storage, and never written to the sheet.
- This code grants owner test access to anyone who has it; it does not identify a real-world person. Because the survey is anonymous, the normal one-response limit is per browser ID, not per person.

## Keep the spreadsheet private

Keep the Google Sheet's sharing setting **Restricted**. Do not publish the sheet, enable “Anyone with the link” viewing, or share the `Data` tab publicly. Deploy Apps Script as **Execute as: Me** and **Who has access: Anyone** so the static survey can submit rows without granting visitors access to the spreadsheet itself. Only trusted project staff should be spreadsheet editors. The public web app can append validated responses but has no read endpoint.

The static frontend uses a `no-cors` POST because Apps Script does not provide a configurable CORS response header. The browser can detect network failures and queue a retry, but it cannot read the Apps Script JSON response in this mode. After deploying, verify a test submission in the private `Data` tab before sharing the survey.
