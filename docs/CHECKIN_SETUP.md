# Check-in sheet setup

Takes about 5 minutes. Without this, check-ins still work but are not saved anywhere.

1. Create a new Google Sheet (e.g. "Portfolio check-ins"). Leave it empty.
2. Open Extensions, then Apps Script.
3. Delete the default code and paste in the contents of `scripts/checkin-sheet.gs`. Save.
4. Click Deploy, then New deployment, and choose type "Web app".
5. Set "Execute as" to Me and "Who has access" to Anyone. Click Deploy and approve the permissions.
6. Copy the Web app URL (ends in `/exec`).
7. In Vercel, open the project, then Settings, then Environment Variables. Add `CHECKIN_SHEET_URL` with that URL for Production and Preview. Redeploy.

If you change the script later, use Deploy, then Manage deployments, then Edit, then New version. The URL stays the same.
