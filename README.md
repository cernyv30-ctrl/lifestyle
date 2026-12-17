# Northstar — Personal OS

Northstar is a responsive, installable personal operating system for iPhone and desktop.

## Current stack
- Static PWA hosted with GitHub Pages
- Supabase Auth + Postgres JSONB storage
- Row Level Security: each signed-in user can access only their own row
- Supabase Edge Function `personal-coach` (JWT required) for the AI mentor
- OpenAI API is called only from the Edge Function; no provider secret is shipped to the browser

## Supabase project
The app uses the existing Supabase project `lxlhigekxydfpnjajefx`. Its existing school-management tables were left untouched. Northstar stores its state in the isolated `public.lifestyle_user_data` table.

## Required setup
1. In Supabase Dashboard → Edge Functions → Secrets, add `OPENAI_API_KEY` with an OpenAI API key.
2. In Supabase Auth settings, configure the allowed site URL and redirect URLs for the GitHub Pages origin.
3. Register or sign in from the app. If email confirmation is enabled, confirm the address before signing in.
4. Open the GitHub Pages URL and install it on iPhone using Safari → Share → Add to Home Screen.

## Deployment
The existing GitHub Actions workflow publishes the repository root to GitHub Pages on pushes to `main`.

## Notes
- The AI mentor is deployed, but will return a configuration error until `OPENAI_API_KEY` is added to Supabase Edge Function secrets.
- The app currently provides the first functional shell: sign-in, cloud sync, weekly schedule, sick mode, training overview, pantry/budget input, mental practice, household duties, and AI chat endpoint.
- The weekly schedule is carried over from the previous HTML app. Fine-grained block editing, meal-plan generation, push notifications, and persistent conversation history are follow-up work.
