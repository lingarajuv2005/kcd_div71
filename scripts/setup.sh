#!/usr/bin/env bash
# Guided setup. Needs Node.js 20+ and a Google account. Run from the project folder:  bash scripts/setup.sh
set -e
command -v node >/dev/null || { echo "Install Node.js 20+ from https://nodejs.org first."; exit 1; }
FB="npx --yes firebase-tools"
echo "== 1/6 Sign in to Firebase (a browser window opens) =="; $FB login
read -rp "Choose a NEW unique project ID (lowercase, e.g. kcd-div71-blr): " PID
echo "== 2/6 Creating project =="; $FB projects:create "$PID" --display-name "KCD Div 71"
echo "== 3/6 Registering web app and writing public/firebase-config.js =="
$FB apps:create web "KCD Div 71 Web" --project "$PID" || true
$FB apps:sdkconfig web --project "$PID" > /tmp/kcd_sdk.txt
node -e '
const t=require("fs").readFileSync("/tmp/kcd_sdk.txt","utf8"),m=t.match(/\{[\s\S]*?\}/);if(!m){console.error("Could not read config. Paste it manually into public/firebase-config.js");process.exit(1)}
const c=Function("return "+m[0])();require("fs").writeFileSync("public/firebase-config.js","export const firebaseConfig = "+JSON.stringify(c)+";\nexport const features = { functions:false, push:false, vapidKey:\"\" };\n");console.log("Config written.")'
echo "== 4/6 Firestore database (Mumbai region) =="; $FB firestore:databases:create "(default)" --location=asia-south1 --project "$PID" || echo "If this failed, create it in the console: Build > Firestore Database > Create (production mode)."
echo
echo "== MANUAL STEP: enable Email/Password sign-in =="
echo "Open https://console.firebase.google.com/project/$PID/authentication/providers"
echo "Click 'Get started' > Email/Password > Enable > Save."; read -rp "Press Enter when done... "
echo "== 5/6 Deploying security rules and indexes =="; $FB deploy --only firestore --project "$PID"
echo "== 6/6 First Super Admin =="
echo "Download a service-account key: https://console.firebase.google.com/project/$PID/settings/serviceaccounts/adminsdk  (Generate new private key)."
echo "Save it OUTSIDE this folder (never commit it)."
read -rp "Full path to the key file: " KEY
(cd scripts && npm i --no-audit --no-fund firebase-admin >/dev/null 2>&1) || npm i --no-audit --no-fund firebase-admin
GOOGLE_APPLICATION_CREDENTIALS="$KEY" node scripts/create-admin.js
echo; echo "Done. Next: push to GitHub and import into Vercel (Output Directory = public). See docs/SETUP_GUIDE.md."
echo "Optional (Blaze plan): Storage, Functions, push. See docs/SETUP_GUIDE.md section 6."
