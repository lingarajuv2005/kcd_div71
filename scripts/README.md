# KCD Div 71 Management System

Static HTML/CSS/JS + Firebase Auth + Cloud Firestore. Host on Vercel. No secrets in the repo.

## 1. Firebase setup
1. Create a NEW Firebase project (separate from any other app). Add a Web app and copy its config into `public/firebase-config.js`.
2. Authentication > Sign-in method > enable **Email/Password**. Do not enable sign-up elsewhere; there is no registration page.
3. Firestore Database > Create (production mode, region asia-south1).
4. Deploy rules: `npm i -g firebase-tools && firebase login && firebase use <project-id> && firebase deploy --only firestore`.

## 2. First Super Admin (one time, in the Console)
1. Authentication > Users > Add user (email + password). Copy the **UID**.
2. Firestore > Start collection `users` > document ID = that UID, fields:
   `name` (string), `role` = `superadmin`, `status` = `active`, `memberId` (string), `email` (string).
3. Log in. The app creates the Division, Senior Leadership and Leadership chat groups automatically.

## 3. Adding users
For each person: create the Auth user in the Console, copy the UID, then in the app open **Members & Users > Add** and enter the UID, designation, post ID and sector ID. Post IDs must match the Post ID created under **Posts** (this also creates that post's chat group). Role changes are Super Admin only (enforced by rules).

## 4. Deploy
Push to GitHub. In Vercel: Import repo, Framework "Other", Output Directory `public`. Add the Vercel domain under Firebase Auth > Settings > Authorized domains.

## 5. Implemented
Login/logout, password reset, role-based navigation and dashboards (counts scoped by role), profile phone edit, and live cloud-synced modules: members/users, wardens directory, confidential records, posts, sectors, duties, duty confirmation, attendance (no duplicates), incidents, training, meetings, notices, documents (links), gallery (links), decisions (approve/reject only SA/DW/DDW), emergency alerts, feedback, support, audit logs (append-only), CSV export, offline banner, real-time group chat (division, senior, leadership, per-post) with search, pin, delete, polls with one-vote-per-user and live results.

## 5b. Batch 1 additions
- Storage: enable Firebase Storage (new projects may require the Blaze plan; set a budget alert), then `firebase deploy --only firestore,storage`. Images are compressed to max 1280px before upload. Files open through an authenticated download, never a public link. Limitation: any signed-in active user who knows a file path can read it; paths are only exposed in Firestore records the user is allowed to see.
- ID cards: Super Admin opens Members > ID card > Issue. QR links to `/verify.html#<random token>`, which shows only name, designation, ID, post and valid/expired status. Replace issues a new token and invalidates the old one. Re-issue ("Refresh details") after a member's details change. Replace `public/logo.svg` with the official logo.
- Notifications: bell in header with unread count, mark read/all read. Created automatically for new duties, trainings, meetings, notices, alerts and decisions. Push notifications are NOT built (needs FCM plus a server-side sender).

## 5c. Batch 2 additions
Chat: reply, edit, delete, pin, read receipts ("Seen by N"), unread markers (*), @mentions (notify), image/document sharing, decision references, group info + member list (volunteers see wardens only), search. Polls: multiple choice, anonymous (vote ID is sha256(uid+poll), so it is pseudonymous: someone with database admin access who knows a UID could still derive it), closing time, demonstration polls (never recorded), poll history, closed-by record. Dashboards: role-specific panels. Profile page with duty/attendance/training history and password reset. Mobile bottom navigation. Wardens Directory records now use the person's Auth UID as document ID (needed for mentions); Training has a participant UID field used by profile history.

## 5d. Batch 3 additions
Reports (filters by date/post/sector, summaries, print, CSV), Settings page, member suspend/activate/reset-access with role and assignment history, duty assignment to individuals with response totals, remind-pending and response change log, training and meeting participants/attendance/completion, decision history with approved-by and date, alert acknowledgements, audit filters and more audit events (role/assignment/status changes, poll create/close, notices, alerts, decisions, settings), notifications for assignments, mentions, polls, decisions, account and ticket updates, sector/role targeting for notices and alerts. Docs: `docs/BACKUP_RECOVERY.md`, `docs/FREE_TIER.md`, `docs/TROUBLESHOOTING.md`; `scripts/backup.js` for local backup/restore.
Limits: sector/role targeting for notices/alerts is a display filter plus notification targeting, not enforced in Security Rules (post scope is). Suspending sets the profile to suspended (blocks app and database access) but does not disable the Auth account itself (that needs the Admin SDK). No scheduled "upcoming duty" reminders or push (need a server component). Chat-message notifications are limited to @mentions.

## 5e. Batch 4 additions
Cloud Functions (`functions/`, Blaze): in-app Create account, real Auth disable on Suspend, private anonymous polls, push for notifications and chat, daily 07:00 IST duty reminders. Push client + service worker. Dropdown/inline filters (designation, post, sector, location, date range, album), unique Member IDs, document access levels enforced by rules, group assignment in duties, feedback/support conversations, load-older chat, unread dot on Chat nav, post-reconnect sync confirmation. Setup automation: `scripts/setup.sh`, `scripts/create-admin.js`. **Start with `docs/SETUP_GUIDE.md`.**

## 6. Remaining limits
Sector/role targeting on notices and alerts is a display filter plus notification targeting (Firestore cannot enforce it in rules without breaking list queries); do not put confidential content in notices. Volunteers see only wardens in chat member lists. Stale push tokens are not pruned. Everything is untested against a live project: run the test list in the setup guide.

## 7. Known limits
- Anonymous polls are not private: votes are stored under the voter's UID.
- Free-tier quotas apply (Firestore reads/writes per day); check current Firebase pricing.
- Only syntax-checked offline. Rules and live behaviour have NOT been tested against a real Firebase project; run the Rules Playground / emulator and test each role before use.

## 8. Test checklist
Sign in as each of the 7 roles; confirm nav, data visibility, that a volunteer cannot read `privateMemberRecords`, cannot edit their role, cannot vote twice, cannot read another post's chat; send a message on two devices and confirm live delivery; go offline and confirm the banner and no false "Saved".
