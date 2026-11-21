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

Workspace HTML is a static shell, not private server content. Any future API containing personal repairs or items must verify Supabase access tokens server-side or use database row-level security; browser routing alone does not protect data.

Run `node --experimental-vm-modules --test tests/auth.test.mjs` for authentication checks.
