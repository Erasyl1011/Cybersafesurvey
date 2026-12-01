# CyberSafe School

An anonymous, multilingual student survey and short threat recognition game. The site is plain HTML, CSS and JavaScript with no build step. Responses use fixed English codes so answers from English, Russian and Kazakh speakers can be analyzed in the same Google Sheet.

**Fake rows are for testing formulas and charts only. Never present fake rows as real survey results.** Delete them with `deleteTestRows()` before collecting or presenting real responses.

## Run locally

1. Open a terminal in this project folder.
2. Start a local static server: `python -m http.server 8000`
3. Visit `http://localhost:8000/`.
4. To preview the flow without sending anything, use `http://localhost:8000/?demo=1`. At the end, the complete payload is printed in the browser console and is not sent to Google.

The project uses ES modules and JSON translation files, so opening `index.html` directly as a `file:` URL will not work in most browsers. Internet access is only needed for the optional Google Font and Google Apps Script connection.

## Connect Google Sheets

1. Create a new Google Sheet for the survey.
2. Open **Extensions > Apps Script**.
3. Replace the editor contents with [`backend/Code.gs`](backend/Code.gs), then save.
4. Choose `setup` and run it from the editor to save this spreadsheet's ID in Script Properties, create the `Data` header/filter/validation, and sort existing responses newest first. Approve the requested spreadsheet permissions.
5. Choose **Deploy > New deployment > Web app**.
6. Set **Execute as: Me** and **Who has access: Anyone**, then deploy and approve the permissions. The sheet itself stays **Restricted**; the web app runs with the owner's access and has no read endpoint.
7. Copy the Web app URL ending in `/exec` into `APPS_SCRIPT_URL` in [`config.js`](config.js).
8. If you already have a deployment, editing local files does not update it. In Apps Script choose **Deploy > Manage deployments > Edit (pencil) > New version > Deploy** to publish the latest code.
9. Open the `/exec` URL in a browser. The current code should show `{"service":"CyberSafe School","status":"ready"}` after `setup()` has run. `setup_required` means the sheet ID has not been saved by `setup()` yet.
10. Reload the site from its hosted HTTPS URL, submit one response, then check the private `Data` tab.

The frontend sends a simple `text/plain` POST in `no-cors` mode to avoid a browser preflight. Google Apps Script does not expose a readable response in that mode, so the page labels it **unconfirmed** and keeps the same response queued for retry. Check the private `Data` tab to confirm it was saved. The server deduplicates retries using the salted anonymous ID. Apps Script returns JSON status (`ok`, `duplicate`, or `error`) for clients that can read it.

The server creates the `Data` sheet on first use if needed. It generates sequential `Record_ID` values under a script lock, timestamps each row on the server, validates all categories and numbers, recalculates the threat score from the five scenario answers, rejects submissions under 20 seconds, rejects a filled honeypot, and uses a salted anonymous-ID hash for duplicate checking and rate limits. CacheService caps accepted submissions at five per anonymous ID and 300 per hour overall. The raw anonymous ID is never written to the sheet. `doGet` returns only a health status. No name, email, phone, class letter, school name, IP address or tracking cookie is collected. The browser stores a random UUID, language/theme preferences and the in-progress answers in `localStorage` so a survey can resume and accidental resubmission can be prevented. See [SECURITY.md](SECURITY.md) for the privacy and deployment controls.

Keep the Google Sheet sharing setting **Restricted**. Apps Script can run as the owner and accept anonymous submissions without making the spreadsheet public. Give spreadsheet access only to trusted project staff.

## Owner test retakes

The public survey allows one real response per anonymous browser ID. To repeat the survey as its owner, deploy the updated `backend/Code.gs`, then run `createOwnerRetakeCode()` from the Apps Script editor and copy the code from its execution log. In the survey, open **Owner retakes**, enter that code, and start a test run. Test responses are saved with `is_test = TRUE` and excluded from the analysis formulas.

The code is stored in Apps Script Script Properties, never in this repository or the spreadsheet. The browser keeps it only in the current tab session. Run `createOwnerRetakeCode()` again to replace it, or `disableOwnerRetakes()` to revoke it. Anyone who obtains the code can create test responses, so keep it private.

The survey is anonymous and cannot identify a person across devices. Regular submissions are deduplicated by browser ID; clearing site data can create a new ID. Enforcing one response per person would require account sign-in or collecting an identifier.

## Data columns

Each submitted respondent is one row. New responses appear immediately below the header, so the newest is at the top and older responses shift down. `Record_ID` is the primary key and stays unique regardless of row order.

| Column | Type and allowed values |
| --- | --- |
| `Record_ID` | Server-generated ID: `R001`, `R002`, … |
| `timestamp` | Server date and time |
| `language` | `en`, `ru`, `kk` |
| `grade` | `7`, `8`, `9`, `10`, `11` |
| `hours_online` | Number, 0–12, half-hour increments |
| `main_platform` | `instagram`, `tiktok`, `youtube`, `telegram`, `whatsapp`, `games`, `other` |
| `password_habit` | `unique`, `few`, `everywhere`, `manager` |
| `uses_2fa` | `yes`, `no`, `not_sure` |
| `public_wifi` | `often`, `sometimes`, `never` |
| `got_scam_message` | `yes`, `no`, `not_sure` |
| `threat_score` | Integer, 0–5 |
| `threat_level` | `Low`, `Medium`, `High` |
| `reaction_to_link` | `ignore`, `delete`, `ask`, `report`, `click` |
| `self_rating` | Integer, 1–5 |
| `game_score` | Nonnegative integer; 0 when the game is skipped |
| `completion_time_sec` | Integer seconds, at least 20 |
| `is_test` | Boolean; real responses are `FALSE` |

The honeypot and anonymous UUID are validation/deduplication inputs only; neither is a sheet column. Scenario choices are scored into `threat_score` rather than stored as five extra columns, keeping the dataset aligned with the required 10-question schema.

## Analysis, fake rows and charts

Reload the spreadsheet after saving the script. Use **Cybersafe > Create analysis sheet** to create the live `Analysis` sheet. It includes:

- A total valid response count (`COUNTIFS`).
- Category counts (`COUNTIF`) and four multi-condition examples (`COUNTIFS`).
- `SUMIF` and `AVERAGEIF` tables for total/average online hours per platform, game score per grade, and threat score per password habit.
- Three chart summary tables and automatically generated charts: threat level counts, average threat score by 2FA answer, and most-used platform.
- Empty **Findings (3)** and **Recommendations (2)** spaces for the students to complete from their real data.

Every analysis formula excludes rows with `is_test = TRUE`; formula cells have comments explaining their calculation. Use **Cybersafe > Create charts** to rebuild the charts after editing chart data. To check formulas and chart formatting, run `addTestRows(30)` from the Apps Script editor. The fake rows are marked `TRUE`. Run `deleteTestRows()` to remove them. The ID sequence continues after deleted IDs rather than reusing them.

## Download and present

- To download the database, open the `Data` sheet and choose **File > Download > Comma-separated values (.csv)**.
- To copy a chart into a report, click the chart menu (three dots) and choose **Copy chart**, then paste into Google Docs. Choose **Link to spreadsheet** if the chart should update with new responses.
- Do not include the test rows in research findings. Keep the `is_test` column visible when filtering or sorting.

## Edit questions and translations

- The fixed 10-question order, answer codes and threat scoring are in [`data/questions.js`](data/questions.js). Keep answer codes aligned with `ALLOWED` in `backend/Code.gs` if you change a choice.
- Game messages and mistake explanations are in [`data/game-items.js`](data/game-items.js). The file has at least 25 entries, each translated in all three languages.
- All interface and scenario text is in [`i18n/en.json`](i18n/en.json), [`i18n/ru.json`](i18n/ru.json) and [`i18n/kk.json`](i18n/kk.json). Keep the same keys in each file.
- Please ask a native Kazakh speaker and a native Russian speaker to proofread the translations before the school publishes the survey.

## Deploy to GitHub Pages

1. Push the project files to a GitHub repository.
2. In repository settings, open **Pages**, select the intended branch and folder (usually `/ (root)`), and save.
3. Wait for GitHub Pages to publish, then open the HTTPS site URL.
4. Add the Apps Script `/exec` URL to `config.js` before publishing if responses should go to Sheets. Do not commit private credentials; the Web App URL is public by design and accepts validated anonymous survey submissions.

## Кратко по-русски

Анонимный опрос состоит ровно из 10 вопросов, мини-игры и страницы результата. Для локального запуска выполните `python -m http.server 8000` и откройте `http://localhost:8000/`. Для отправки ответов разверните `backend/Code.gs` как веб-приложение Apps Script и вставьте URL `/exec` в `config.js`. Лист `Analysis` создаётся через меню таблицы **Cybersafe** и содержит формулы и диаграммы. **Тестовые строки нельзя выдавать за настоящие результаты опроса.** Перед публикацией попросите носителя языка проверить казахский и русский переводы.
