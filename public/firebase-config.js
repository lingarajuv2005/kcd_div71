// setup.sh fills this in. Web config is not secret; Security Rules protect the data.
export const firebaseConfig = {
  apiKey: "AIzaSyCxFQvYlfXX8dk0TlVD4byZwxz5kP70yBw",
  authDomain: "kcd-div-71.firebaseapp.com",
  projectId: "kcd-div-71",
  storageBucket: "kcd-div-71.firebasestorage.app",
  messagingSenderId: "657982185466",
  appId: "1:657982185466:web:b42209a3412fd62e0a8e43"
};

// Turn these on ONLY after deploying Cloud Functions (functions) / adding a Web Push key (push). Both need the Blaze plan.
export const features = { functions:false, push:false, vapidKey:"" };
