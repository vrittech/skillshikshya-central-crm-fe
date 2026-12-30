# Calls module review notes

## Scope

US-1 adds filtered totals, connect rate, daily activity and the top callers.
US-2 adds URL-backed filters, date presets, sorting and pagination. US-3 uses
a side sheet for call details. US-4 downloads the server-generated CSV.
US-5 uses the existing duration parser, preview, field errors, balance message
and query invalidation. The examples 4:19, 4.19, 4m19s, 259, 4.5 and 7:89
were checked against the frontend parser.

US-6 remains outstanding. Branch privacy has not been verified or changed in
this work. Do not treat the module as ready for branch-restricted deployment.
The staff branch selector and the requested branch-specific tests are also
outstanding. Backend tests and browser visual checks still need a working
local environment. Spreadsheet application verification remains outstanding.

## Review steps

Run the backend tests with `python manage.py test` and start the Django API.
Run `npm install`, `npm run build`, `npm run lint` and `npm run dev` in the
frontend. Open Calls, change the date and direction filters, sort the table,
open a call, and export the filtered results. Log a call using `4.19` and
confirm the preview and remaining balance. Check the page at 390 px and in
both themes. Open the CSV in a spreadsheet application with Nepali text.

## Follow-up

Add an automated browser test for URL restoration and filtered exports. It
would catch regressions across the page and API integration.

## AI assistance

AI drafted the page and API changes. The initial implementation used a dialog
and a browser-side, paginated CSV export. Those were replaced with the specified
side sheet and server-side streaming export after comparison with the task.
The browser-side export approach was rejected because it required many requests
for large reports.
