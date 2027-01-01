# Android changes

## 1.8.2

- Keep the welcome screen visible until sign-in and the welcome animation finish, including when a notification opens the app.

## 1.8.1

- Review draft service lines, cancel scheduled delivery and track partial or overdue payments in Invoices.
- Exclude deleted invoices and drafts from Wallet totals.

## 1.8.0

- Added Year in Review with a yearly reminder, a year selector, monthly activity and a branded PDF saved using the Android document picker.

## 1.7.0

- Refreshed light and dark themes, navigation, typography, grouped tools, controls, forms and detail sheets.
- Search across workspace features from More. Compose directly from Mail.
- Reuse visible inbox rows, index message headers off the UI thread and defer full message formatting until opened.
- Added Show password to sign-in.

## 1.6.0

- Added a branded sign-in animation, keyboard submission and a brief welcome after a successful login. Android motion preferences are respected.
- Added dashboard shortcuts, due follow-ups, linked metric filters, client task lists and status cards for leads and clients.
- Open an email draft directly from a client or application with a saved email address.
- Excluded sent follow-ups and rejected applications from the due queue.

## 1.5.0

- Updated the native sign-in page, dashboards, navigation, lists, forms, charts and action sheets in both themes.
- Added Wallet breakdown rows and a seven-day activity chart to the weekly report.
- Added local alerts when foreground synchronization brings in newly due tasks or renewals within seven days. Completed and cancelled subscriptions are excluded.
- Check notification channel settings before reporting a successful test. Turning reminders off clears the local snapshot and posted reminders.

## 1.4.1 — November 7, 2026

- Added persistent native connection status, Retry and automatic recovery attempts without rebuilding open forms.
- Added short page reveals and sheet transitions that respect Android animation settings.
- Guarded initial loading against duplicate retry requests.
- Reviewed all 21 preview pages and corrected upload routing, client edits/tasks, calendars, financial forms, category filtering and validation.
- Improved preview typography, form spacing, copy feedback and keyboard-aware navigation.

## 1.4.0 — November 7, 2026

- Refreshed shared native screens with large titles, white backgrounds, soft neutral cards and blue accents.
- Simplified bottom navigation and grouped More links into sections.
- Coordinated search, filters, segmented tabs, forms, action sheets and settings switches.
- Retained separate To do/Completed tasks, client photos, dashboard charts, contextual Add actions and pull-to-refresh.
- Updated the synthetic browser preview and its sample screenshots to match the new direction.
- Explicitly use UTF-8 when compiling Java, preserving symbols across Windows and Linux builds.

This release changes presentation, not backend behavior. Closed-app push and automatic Gmail ingestion still require server setup. Browser previews do not verify physical-phone layout, performance, accessibility services or account integration.
