# Hikayat Al Balad

https://github.com/LayanAHM/hikayat-al-balad.git   Connect this project to Lovable Cloud (Supabase) for real authentication and a real database.
DO NOT change the design, layout, colors, fonts, texts, or any screen. Only add the backend logic behind the existing UI.

1) Authentication (keep the existing login screen exactly as it is):
- Sign up and log in with USERNAME + PASSWORD only (no email field in the UI).
  Internally, map the username to a fake email like `username@hikayat.app` for Supabase Auth, and turn off email confirmation.
- Show a clear error if the username is already taken or the password is wrong.
- "Continue as guest" = Supabase anonymous sign-in.
- If a guest later creates an account, convert the SAME anonymous user into a permanent account (updateUser with email + password) so their visited landmarks and progress are kept, not lost.
- Returning users continue from where they stopped.

2) Database tables:
- profiles: id (= auth user id), username (unique), preferred_language, created_at
- progress: user_id, landmark_id, visited_at  (one row per visited landmark)
- route_state: user_id, start_mode ("beginning" or "nearest"), minutes, current_index
- ratings: user_id, stars (1–5), comment (optional, only when stars ≤ 3), created_at

3) Security (very important):
- Enable Row Level Security on ALL tables.
- Each user can read and write ONLY their own rows (user_id = auth.uid()).
- No public read access to other users' data.

4) Gemini API key:
- Store the Gemini key as a Supabase secret and call Gemini (voice + "اسأل المرشد" chat) ONLY from a Supabase Edge Function.
- The key must never appear in the frontend code or in GitHub.

5) Wire the existing UI:
- The ✓ on landmark cards, the account page, the route page, and the end-of-tour rating must read/write from these tables.
- Everything must keep working on mobile screens and in all 6 languages.

Before changing anything, tell me the list of changes you plan to make.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/2cd66fb7-3f54-4b71-afb1-6e1dde6345eb).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
