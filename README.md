# Northstar — Personal OS

Northstar is a responsive, installable personal operating system for iPhone and desktop.

## Current stack
- Static PWA hosted with GitHub Pages
- Supabase Auth + Postgres JSONB storage
- Row Level Security: each signed-in user can access only their own row
- Supabase Edge Function `personal-coach` (JWT required) for the AI mentor
- Google Gemini API is called only from the Edge Function; no provider secret is shipped to the browser

## Supabase project
Northstar uses its own Supabase project: `zyjkbajnikdyycmdyrce`. Do not use the separate school-management project.

## Required setup
1. In Supabase Dashboard → Edge Functions → Secrets, add `Gemini_key` with the Google AI Studio API key. The function also accepts `GEMINI_API_KEY`.
2. In Supabase Auth settings, configure the allowed site URL and redirect URLs for the GitHub Pages origin: `https://cernyv30-ctrl.github.io/lifestyle/`.
3. Register or sign in from the app. If email confirmation is enabled, confirm the address before signing in.
4. Open the GitHub Pages URL and install it on iPhone using Safari → Share → Add to Home Screen.

## Deployment
The existing GitHub Actions workflow publishes the repository root to GitHub Pages on pushes to `main`. The Edge Function must also be deployed to the Northstar Supabase project.

## Notes
- The AI mentor uses the Gemini 2.5 Flash model. Google AI Studio free-tier availability and request limits depend on Google's current quotas and can change.
- The app currently provides sign-in, cloud sync, weekly schedule, sick mode, training overview, pantry/budget input, mental practice, household duties, and AI chat endpoint.
