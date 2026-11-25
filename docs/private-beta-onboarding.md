# Private beta onboarding

Enable PRIVATE_BETA=true only on the isolated beta deployment. BETA_OWNER_EMAILS is a comma-separated list of approved workspace creators. Workspace owners generate email-bound teammate links in Settings and send the link to the intended recipient. Invitations expire after seven days. The recipient opens the link and proves control of that address. A teammate returning later can use email sign-in on the private beta page.

## Preview setup

Use branch-specific Vercel variables for the isolated Supabase project. Verify the database connection, Auth URL and keys, email sender, AI credentials and outbound integrations before exercising any hosted flows. Apply drizzle/0009_beta_invitations.sql to an existing beta database. For a fresh database clean-setup.sql includes the table. Use a separate bootstrap administrator address. A newly registered workspace requires its own AI key for analysis.

Enable email authentication, new-user signup and email confirmation on the beta Auth project. Set BETA_APP_ORIGIN to the stable preview origin. Allow the preview /beta/confirm callback including its invite query in Auth redirect settings. In both the Confirm signup and Magic Link email templates, use `{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}` as the link target, and include `{{ .Token }}` as the code for manual entry. The callback takes the tester back to the workspace setup or teammate invitation they started. Configure custom SMTP for external testers. Configure the recovery email separately with its recovery token hash and the beta /auth/confirm callback. Check that every email uses the preview domain.

## Hosted acceptance

Register two allowlisted testers in separate browsers. Verify the email codes, interrupt setup once, and retry. Check that each has one organisation, workspace and owner membership. Invite another email and test acceptance, wrong account, expiry and second use. Exercise password recovery using a mailbox you control.

Import two synthetic sources in team A, analyse and review the items, then inspect the resulting theme and its supporting quotes. Verify team B's screens, writes and export are restricted to team B. Sample exploration is excluded from real-feedback activation. Record external email delivery, account recovery, AI analysis, and isolation results before inviting real customers.

## Measuring the first insight

Insight Hub approves feedback items that support a theme. To count workspaces that reached a theme backed by approved customer feedback, run the following read-only query against the beta database. Seed the beta with empty workspaces. Sample imports are marked on the source.

```sql
SELECT DISTINCT f.workspace_id
FROM feedback_items f
JOIN sources s ON s.id = f.source_id AND s.workspace_id = f.workspace_id
JOIN themes t ON t.id = f.theme_id AND t.workspace_id = f.workspace_id
WHERE f.review_status = 'approved'
  AND coalesce(s.meta->>'sample', 'false') <> 'true';
```
