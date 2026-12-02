importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js","https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
firebase.initializeApp(JSON.parse(decodeURIComponent(new URL(self.location).searchParams.get("c")||"{}")));
firebase.messaging();
self.addEventListener("notificationclick",e=>{e.notification.close();const l=(e.notification.data&&e.notification.data.FCM_MSG&&e.notification.data.FCM_MSG.data&&e.notification.data.FCM_MSG.data.link)||"";e.waitUntil(clients.openWindow("/"+l))});
