# Tyrone Tyler D1 Athletic Training

Booking and training app for Tyrone Tyler's athletes, modeled on Mindbody: class and 1-on-1 booking with waitlists, passes and credits, programs, combine testing progress, and a coach side for check-in, athletes, test logging, business numbers and messages.

Built by Motz Media. Next.js 15 + Supabase (project `ekcqsbdfyachwmueocem`), hosted on Vercel.

## Run locally
```
cp .env.example .env.local   # fill in the publishable key
npm install
npm run dev
```

## Database
`supabase/migrations/001_init.sql` holds the schema, row-level security and booking logic (book, waitlist auto-fill, cancel with 12-hour refund rule, demo checkout, check-in, stats). `002_seed.sql` loads sample sessions, passes, programs and demo accounts.

## Demo
The sign-in screen has Athlete view and Coach view buttons that use the seeded demo accounts. Remove them (`DEMO` in `app/page.tsx`) and delete the sample people before real athletes sign up.

## Not wired yet
- Real payments (checkout is a demo that adds credits): Stripe or Square
- Sending texts for the automations: Twilio
- Push notifications, video demos, App Store builds
