# repAIr

Start the local site with `node server.js`, then open http://127.0.0.1:4173/.

## Supabase account setup

repAIr uses its own Supabase project, `ywvhkyjlwgeeoxlhvjpq`, in the Youth Power Circle organization. Its accounts and database are separate from the `youth-power-circle` website project. The production site URL and public/local login and profile return URLs have been configured.

1. Create or select the repAIr Supabase project. Enable the Email provider and Confirm email under Authentication.
2. Put the project URL and public publishable key (or legacy anon key) in `auth-config.js`. This file is intentionally public. Never use a secret or service-role key.
3. Under Authentication → URL Configuration set the Site URL to `https://repair-henna.vercel.app` and allow these redirect URLs:
   - `https://repair-henna.vercel.app/login.html**`
   - `https://repair-henna.vercel.app/profile.html**`
   - `http://127.0.0.1:4173/login.html**`
   - `http://127.0.0.1:4173/profile.html**`
4. Configure an email sender/SMTP in Supabase for public signups. Supabase’s default sender limits delivery to authorized recipients and is suitable for testing only.
5. Deploy and verify a signup with a real inbox, confirmation link, incorrect-password rejection, signin, signout, and a reset email. Email delivery cannot be verified without a configured project and inbox.

The login page includes Sign in, Sign up, resend confirmation, and email password recovery. Authenticated pages verify the session with Supabase; the old browser demo flag no longer unlocks them. Profile username/email/password updates use Supabase Auth. Photos and repair preferences remain browser-local and are stored per user ID. Email-update preferences do not subscribe users to a mailing service.

The workspace, published catalog and diagnosis flow support temporary guest access.
Guest personal items, draft and repair history stay in the browser. Account pages and
shared catalog submissions require membership. Set `REPAIR_GUEST_AI=off` on the server
to pause unsigned AI requests. Guest AI limits apply per running server instance.

Workspace HTML is a static shell, not private server content. Any future API containing personal repairs or items must verify Supabase access tokens server-side or use database row-level security; browser routing alone does not protect data.

Run `node --experimental-vm-modules --test tests/auth.test.mjs` for authentication checks.

## AI diagnosis

The full-page flow is Find the object → Find the issue → Your solution. Users can search the shared catalog, upload or take up to four photos with captions, or explain an unidentified problem. AI identification requires the user to confirm or correct the object before diagnosis. Diagnosis follows one question/check at a time; a solution includes uncertainty, tools, parts, rough estimates, verification, and safety stops. Drafts and photos stay in a per-user IndexedDB store in this browser. Saved plans appear in My repairs and My items on this device.

For local development, set `KEYGEN_URL` and `KEYGEN_TOKEN` in the ignored `.env` file and run `node --env-file=.env server.js` with Node 20.6 or newer. For Vercel, set both values in the project's server environment variables and redeploy. The optional `OPENAI_MODEL` defaults to `gpt-5.6-luna`. The server retrieves temporary OpenAI keys from MindDo.

`POST /api/diagnose` validates a Supabase bearer session server-side before contacting OpenAI. The request is limited to four resized images, a bounded history, and 3.5 MB. It has a per-process six-requests/minute/user guard, a timeout and output-token cap; the guard is best-effort on serverless instances, not a shared/global quota. Set a provider usage budget before public launch; add a persistent per-user quota for higher traffic. Requests use `store:false`; photos/notes are sent to OpenAI only when the user requests AI analysis. A missing key returns a real setup error, never a simulated diagnosis.

Run `node --test tests/repair-ai.test.cjs` for API validation, authorization, image and AI-response checks.
## Catalog moderator access

Only a Supabase project administrator can assign catalog moderators. In the
repAIr project, find the account's user ID in Authentication → Users, then run
the following in the SQL editor with that verified ID:

```sql
insert into public.repair_catalog_moderators (user_id)
values ('REPLACE_WITH_VERIFIED_USER_UUID')
on conflict do nothing;
```

The account will see **Moderation** in its workspace sidebar after refreshing.
Moderators can submit entries through the catalog form and approve their own
submissions from the moderation queue.
