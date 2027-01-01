# Jeff VA web workspace audit

Reviewed revision `fb538eb`. This review covers 13 workspace routes, including both dashboard views and eight Career Tools sections. It uses the supplied dashboard screenshot, local Chrome with sample records, and source inspection.

## Fix first

1. **Make the Applications filter obvious.** Reopening Applications selects Applied and the current week. Older applications can disappear from view, and All only clears the stage constraint. Preserve the last filters during navigation, label the stage button “All stages” and show “X shown of Y total” with a visible “Clear filters” action. Verify with a rejected application from last month and a new application today.
2. **Distinguish submissions from tracker records.** With two applications submitted in one week and one converted to a client, the Application Dashboard showed 1 under Applications, 2 in weekly progress and 2 in the pipeline. The weekly report also showed 2. Keep historical submissions in the report. Label the smaller count “Applications in tracker” and explain that converted clients appear under Clients. Label the chart “Outcomes including clients”.
3. **Explain incomplete income estimates.** In the supplied screenshot, 2 active clients plus 1 ended client correctly account for all 3 rows. Only one active client has a rate. The $1,000 estimate therefore covers one client. Use “Estimated monthly billing” with “Rates available for 1 of 2 active clients”. For no rates, show “No rates set”. Hourly estimates currently use four weeks per month.
4. **Separate disconnected from empty.** With Gmail disconnected and no saved messages, the inbox showed “No emails received yet”. The app cannot establish that from its local cache. Use “No saved emails. Connect Gmail to sync.” Keep previously saved messages visible.

## Page-by-page notes

| Page | Finding and recommendation |
| --- | --- |
| Client Dashboard | See item 3. Use “Ended contracts” for the count card. The screenshot's left edge cuts into navigation icons. This was not reproduced as page overflow locally. |
| Application Dashboard | See item 2. The report button passed the contrast check after the theme settled. |
| Weekly report | Explain that totals include applications that became clients. Remove the repeated uppercase “Weekly report” above the same heading. |
| Daily Tasks | Replace the empty 0/0 indicator with “No tasks yet” or hide the indicator until tasks exist. The date, status and History controls were present. |
| Email inbox | See item 4. Match the page heading to “Email inbox”. Explain what the 0/40 AI counter measures. |
| Industry news | Match the “News” heading to “Industry news”. When quota data is unavailable, use “Usage unavailable” in place of “-- / 100”. |
| Social Trends | The direct route has no dedicated sidebar entry. The news category “Social media trends” filters articles. If the separate tracker is intended for users, add “Open trend tracker” on News. |
| Career tools | See the section notes below. |
| Active Clients | The page also shows All and Ended. Use “Clients” for the page and reserve “Active” for the filter. Keep the sidebar count explicitly tied to active clients. |
| Applications | See item 1. Make the current week and stage visible alongside the results count. |
| To Apply | The empty state, dates and tabs describe reminders. Consider “Application reminders” for the heading and sidebar to match “Add reminder”. |
| Wallet | The sample PHP 500 entry matched the account and total. Use “Other income” where Salary is counted separately. Replace “Balance after” with “After pending payments”. |
| Subscriptions | Active includes subscriptions expiring soon. Add “Includes expiring soon” to Active so users know the cards overlap. |
| Account and Settings | A sample email account with incomplete identity metadata displayed Google. Use “Unknown” if the provider cannot be determined. The Supabase Connected label relies on configuration and browser connectivity. Use “Configured” until a service check succeeds. |

Across routes, the browser title stayed “Jeff VA” apart from notification counts. Include the page name, for example “Wallet | Jeff VA”, so multiple open tabs are distinguishable.

### Career Tools

| Section | Recommendation |
| --- | --- |
| Cover letter | No obvious label mismatch in the initial view. |
| Contract PDF Maker | No obvious label mismatch in the initial view. PDF content was outside this review. |
| Reusable scripts | No obvious label mismatch in the initial view. |
| Email templates | Rename “Proceed application” to “Share contact details with hiring team” to describe the template's purpose. |
| My documents | Use the same heading inside the page instead of “Saved documents”. |
| Saved links | Replace “Google Docs, Sheets, and other softcopy links” with “Saved links”. Move examples into helper text. |
| Invoice history | No obvious label mismatch in the initial view. No invoices were sent. |
| Salary calculator | No obvious label mismatch in the initial view. Live exchange rates were not verified. |

## Verification and limits

- Local route checks used 1407 × 740, 768 × 820 and 390 × 820. No page-level horizontal overflow at tablet or phone width and no JavaScript errors in the sampled route walkthrough. This does not rule out clipping inside individual panels.
- The unmodified `node scripts/test-workspace-qa.cjs` run timed out in the dashboard interaction group. A second run with the annual popup snoozed in the test fixture reported 1.06:1 for the report button immediately after switching themes.
- An isolated rerun of the dashboard group with the popup snoozed and a 1.2-second settling interval passed, including report preview, search and notifications. Contrast ratios were 6.19:1 for the report button, 8.37:1 for the selected tab, 7.20:1 for a status badge and 9.11:1 for the metric icon. Make the test wait for theme transitions to finish and handle the annual dialog explicitly. The full suite did not pass unchanged.
- The public production dashboard returned matching asset version tags. Browser control failed before attaching to the signed-in session. Live account data, delivery, service availability, Android, public pages and every individual dialog were outside verified coverage. No production records or settings were changed.

## Source references

Paths relative to `src/frontend/js/modules/`.

- `pages/06a-view-router.js` lines 156–163 reset Applications filters.
- `01-core.js` around line 1335, `pages/07a-dashboard-page.js` lines 3–18 and `pages/12-weekly-report.js` around line 92 define tracker and weekly counts.
- `pages/07a-dashboard-page.js` lines 160–176 and 393–419 calculate and display income.
- `pages/17-subscriptions-page.js` lines 47–56 define subscription categories.
- `01-core.js` lines 219–224 and 287–312 determine account and service labels.
- `04-gmail.js` line 32 contains the application template name.
