# KCD Div 71 Management System: Setup and User Guide

Two paths. **Path A (free)** gives everything except file uploads, push notifications, reminders, private anonymous polls and in-app account creation. **Path B (Blaze plan)** adds those. Start with Path A; you can add Path B later.

## 1. What you need
- A Google account (this will own the Firebase project; use an organisation account, not a personal one you may lose).
- A computer with **Node.js 20+** (https://nodejs.org) and **Git**.
- A free GitHub account and a Vercel account (sign in with GitHub).

## 2. Path A: automatic setup (about 15 minutes)
1. Unzip the project and open a terminal in the folder.
2. Run: `bash scripts/setup.sh` (on Windows use Git Bash or WSL).
3. Follow the prompts. The script: signs you in to Firebase, creates the project, registers the web app and writes `public/firebase-config.js`, creates the Firestore database (Mumbai), deploys the Security Rules and indexes, and creates your first Super Admin.
4. One step is manual (the script pauses and tells you): Firebase Console > Authentication > Get started > Email/Password > Enable.
5. When asked for the service-account key: Console > Project settings > Service accounts > Generate new private key. Save it **outside** the project folder. Never upload it to GitHub or share it.

If the script fails on any step, do that step by hand in the Firebase Console (create project, add Web app, copy config into `public/firebase-config.js`, create Firestore in production mode, then `npx firebase-tools deploy --only firestore`). The first Super Admin can also be made by hand: Authentication > Add user, copy the UID, then Firestore > `users` > document ID = UID with fields `name`, `email`, `role`=`superadmin`, `status`=`active`, `memberId`.

## 3. Publish the website
1. Create a **private** GitHub repository and push this folder (`git init`, `git add .`, `git commit`, `git remote add`, `git push`). The `.gitignore` already excludes keys.
2. Vercel > Add New > Project > import the repo. Framework: **Other**. Output Directory: **public** (already set by `vercel.json`). Deploy.
3. Firebase Console > Authentication > Settings > Authorized domains > add your `*.vercel.app` domain (and any custom domain).
4. Open the site and sign in as the Super Admin.

## 4. First-time configuration (Super Admin)
Do these in order:
1. **Posts:** add each post (Post ID such as `P1`, name, location). This automatically creates that post's chat group.
2. **Sectors:** add each sector (Sector ID such as `P1-S01`, parent Post ID).
3. **Add people.** Path A: Firebase Console > Authentication > Add user (email + temporary password), copy the UID, then in the app: Members & Users > Add: UID, name, Member ID, designation, Post ID, Sector ID, email, status `active`. Give the person their email and temporary password privately and ask them to use "Send password reset email" to set their own. (Path B has a one-click **Create account** button instead.)
4. **Wardens Directory:** add an entry for every warden using the same UID (name, designation, post, sector). This is the public directory; C-Form numbers go only in **Confidential Records**.
5. **ID cards:** Members > ID card > Issue card. Replace `public/logo.svg` with the official logo before issuing.
6. **Settings:** set organisation name, helpline, and an optional dashboard announcement.
7. Post/sector IDs on every person must exactly match the Post/Sector IDs you created, otherwise they will not see their data or chat groups.

## 5. Using the app, by role
- **Everyone:** Dashboard, My Profile (update phone/address/photo, reset password, see own duty, attendance and training history), My ID Card, Chat & Groups, notifications bell, Notices, Meetings, Training, Documents, Gallery, Emergency Alerts (tap **Acknowledge**), Feedback, Help & Support (tap **Conversation** to reply), Duties (tap **Accept / Decline / Clarify**).
- **Super Admin:** everything, including Members & Users (add/edit, Suspend/Activate, Reset access, History), Posts, Sectors, Confidential Records, Audit Logs (filter by type/date), Settings, approving decisions.
- **DW / DDW (identical):** division-wide duties, attendance, incidents, training, meetings, notices, alerts, reports, decisions (they can approve/reject), confidential warden details.
- **PW / DPW (identical):** the same within their own post: create duties and assign individuals or groups (Duties > Assign / responses), mark attendance, review incidents, training/meeting rosters, notices, alerts, post reports, post-level polls.
- **SW:** sector view: duties, mark attendance, submit incidents, gallery uploads, sector reports.
- **Volunteer:** own profile and ID, respond to duties, own attendance, submit incidents, chat, polls, alerts, feedback and support.
- **Chat:** pick a group; type a message; attach a file; Reply, Pin (staff), Edit/Delete own; **Mention** a person; reference a decision; **Group info** shows members; staff can start a **New poll** (multiple choice, closing time, demonstration label); **Poll history**; **Load older**. Polls never approve decisions; official decisions are approved in the Decision Register.
- **Reports:** choose a report, dates, post/sector, Run, then Print or CSV.

## 6. Path B: Blaze plan features
Switch the project to **Blaze** (pay-as-you-go) in the Firebase Console and set a **budget alert**. Check current pricing and free allowances at https://firebase.google.com/pricing.
1. **File uploads:** Console > Storage > Get started (Mumbai). Then `npx firebase-tools deploy --only storage --project <id>`.
2. **Cloud Functions** (in-app account creation, real suspension of logins, private anonymous polls, push for chat/notifications, daily duty reminders): `cd functions && npm install && cd .. && npx firebase-tools deploy --only functions --project <id>`. Then set `functions:true` in `public/firebase-config.js` and redeploy the site.
3. **Push notifications:** Console > Project settings > Cloud Messaging > Web Push certificates > Generate key pair. Put the public key in `public/firebase-config.js` as `vapidKey` and set `push:true`. Each person then opens My Profile > **Enable push on this device** and allows notifications. iPhones only support web push for sites added to the Home Screen.

## 7. Day-to-day and safety
- Never share the Super Admin password. Use Suspend (not delete) for people who leave.
- Run `scripts/backup.js` weekly (see `docs/BACKUP_RECOVERY.md`).
- If something fails, see `docs/TROUBLESHOOTING.md`. Costs and limits: `docs/FREE_TIER.md`.

## 8. Test before real use
Create one test account per designation (Super Admin, DW, DDW, PW, DPW, SW, Volunteer) in a **test** Firebase project and check:
1. Each sees only their own menu and data; a Volunteer cannot open Confidential Records, Audit Logs or another post's chat.
2. A user cannot change their own role (try in the browser console: it must be refused).
3. A message sent in Post 1 Group appears live for that post's wardens only; the Main Division Group reaches everyone.
4. Two devices, same account: same chats, duties, notifications.
5. Poll: vote once; second vote refused; closed poll refuses votes; demonstration poll records nothing.
6. Decision: a PW cannot approve; DW/DDW/Super Admin can.
7. Duplicate attendance for the same duty and person overwrites, not duplicates.
8. Go offline: banner appears; reconnect: "All changes are saved to the cloud."
9. Duty Assign / responses totals match actual responses.
10. Documents with access level 3 are invisible to volunteers.
