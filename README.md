# BorrowCircle

Campus-exclusive marketplace for students to buy, sell, rent, and borrow reusable academic items.

## Current slice

This starter implements registration, login/logout, account status, and an admin verification queue. Registration is limited to the configured college email domain. New accounts require manual approval before they can use marketplace features. The marketplace is the post-login landing page, currently a placeholder for the next phase.

## Run locally

1. Install Node.js 20+ and PostgreSQL.
2. Create a database named `borrowcircle`.
3. Copy `.env.example` to `.env`; set a unique `SESSION_SECRET`, college email domain, and admin email.
4. Run `npm install`.
5. Run `npm run start` and open `http://localhost:3000`.

Registration always creates a student account. After that person registers, provision the first admin directly in PostgreSQL using the account's verified email:

```sql
UPDATE users SET role = 'admin', verification_status = 'verified'
WHERE email = 'staff@college.edu';
```

Do this only for an account whose identity you have checked.

## First-time database setup

Run the SQL in `backend/migrations/001_initial.sql` against the database. The app does not auto-run schema changes.

## Next phase

Build listing creation, manual listing review, and marketplace browsing after this account flow is reviewed.
