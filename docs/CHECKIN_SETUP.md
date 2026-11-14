# Check-in sheet setup

Takes about 5 minutes. Without this, check-ins still work but are not saved anywhere.

1. Create a new Google Sheet (e.g. "Portfolio check-ins"). Leave it empty.
2. Open Extensions, then Apps Script.
3. Delete the default code and paste in the contents of `scripts/checkin-sheet.gs`. Save.
4. Click Deploy, then New deployment, and choose type "Web app".
5. Set "Execute as" to Me and "Who has access" to **Anyone**. Click Deploy and approve the permissions.
   It must be "Anyone", not "Anyone with Google account" or "Only myself". Otherwise Google answers the site with a sign-in page instead of saving the row, and every check-in is lost.
6. Copy the Web app URL (ends in `/exec`).
7. In Vercel, open the project, then Settings, then Environment Variables. Add `CHECKIN_SHEET_URL` with that URL for Production and Preview. Redeploy.

If you change the script later, use Deploy, then Manage deployments, then Edit, then New version. The URL stays the same.

## Verify it works

Do this once after setup, and again after any change to the script or its deployment. Visitors are always let in, even when saving fails, so the site itself won't show a problem.

1. Open the deployed site in a private window, so it treats you as a new visitor, and check in with test answers (e.g. the name "Test").
2. Confirm a new row with those answers appears in the Sheet within a few seconds. Delete it afterwards.
3. In Vercel, open the project's Logs and filter for `checkin:`. Nothing should be there for your test.
   - `checkin: CHECKIN_SHEET_URL is not set…` (a warning): the variable is missing for this environment, or the site wasn't redeployed after adding it.
   - `checkin: the Sheet didn't save this check-in (…)` (an error): the brackets say why. `not JSON: <!DOCTYPE html>…` almost always means the web app isn't deployed with access set to "Anyone". `HTTP 404` means the URL is wrong or the deployment was deleted. `not saved: {"ok":false,…}` is the script's own error message.
