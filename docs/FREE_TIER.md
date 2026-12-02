# Free-tier usage and limits
Limits and prices change. Check https://firebase.google.com/pricing and Vercel's current plan page before deploying; do not assume unlimited use.
- **Firestore:** the free plan has daily read/write/delete and storage quotas. Real-time listeners count reads for each changed document; chat and dashboards are the heaviest users. Dashboards and lists cap queries at 300 documents.
- **Authentication (email/password):** generally free at this scale.
- **Storage (uploads):** may require the Blaze (pay-as-you-go) plan for new projects. If you stay on the free plan, uploads will not work; documents/gallery then need an external link. Set a budget alert if you enable Blaze.
- **Vercel:** the free Hobby plan is meant for non-commercial use; confirm that suits your organisation.
- **Push notifications and scheduled reminders** need a server-side component (Cloud Functions, Blaze) and are not included.
- Reduce cost: keep photos compressed (the app does), avoid very large groups of simultaneous chat tabs, archive old chat.
