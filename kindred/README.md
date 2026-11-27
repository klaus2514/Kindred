# kindred.

A responsive dating-platform MVP starter built with Next.js 14, React 18, TypeScript, Tailwind CSS and Framer Motion.

## Included in this project

- Public landing page with Kindred branding and responsive sections.
- Login and signup pages using **Google OAuth only** (NextAuth v4).
- NextAuth API route, JWT session configuration and session provider.
- Protected `/discover` and `/onboarding` routes.
- Discovery screen with demo profiles and local like/pass interactions.
- Cinematic Vibes onboarding concept with photographic community panels, animated central orb, selection states, detail preview, confirmation overlay and responsive styling.
- Reduced-motion CSS handling.

## Run locally

Use Node.js 18.17+ (Node.js 20 LTS recommended).

```bash
npm install --include=optional
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Google OAuth setup

Kindred uses Google OAuth only. It does not use password-based authentication.

1. Open Google Cloud Console and create an OAuth 2.0 Client ID of type **Web application**.
2. Add this authorized JavaScript origin: `http://localhost:3000`.
3. Add this authorized redirect URI: `http://localhost:3000/api/auth/callback/google`.
4. Copy `.env.example` to `.env.local` in the project root.
5. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and a strong random `NEXTAUTH_SECRET`.
6. Keep `NEXTAUTH_URL=http://localhost:3000` for local development.
7. Restart the dev server after changing environment variables.

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Do not commit `.env.local` or share OAuth client secrets. For deployment, add the production domain and callback URI in Google Cloud Console and configure matching environment variables with the hosting provider.

## Current behaviour and MVP boundaries

- Google OAuth is configured through NextAuth v4 using JWT sessions. Actual sign-in requires valid Google credentials in `.env.local`.
- `/discover` and `/onboarding` are protected by NextAuth middleware.
- Signup sends the user to `/onboarding`; login sends the user to `/discover`.
- The Vibes categories are Sober Living, Eco-Conscious, Plant-Based and Neurodivergent Community. Multiple selections are supported in the UI.
- Vibe selections and onboarding preferences are currently client-side state only. The confirmation dialog is a visual step; it does not save a profile or advance to a completed onboarding flow yet.
- There is no MongoDB integration or persistent Kindred user/profile record yet. Google authentication identifies the account, but first-time-user detection and profile persistence remain future work.
- Discovery still uses demo profiles. Likes/pass interactions are local UI behaviour; real matching, chat, notifications, moderation, subscriptions and admin tools are not implemented.
- Community photography loads from Unsplash URLs and therefore requires an internet connection. Replace with licensed/local assets before production.

## Project structure

```text
kindred/
├── .env.example
├── middleware.ts
├── package.json
├── next.config.mjs
└── src/
    ├── app/
    │   ├── api/auth/[...nextauth]/route.ts
    │   ├── discover/page.tsx
    │   ├── login/page.tsx
    │   ├── onboarding/page.tsx
    │   ├── signup/page.tsx
    │   ├── globals.css
    │   ├── layout.tsx
    │   └── page.tsx
    ├── components/
    └── lib/auth.ts
```
