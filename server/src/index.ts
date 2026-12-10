import { createApp } from './app.js';
import { env } from './config/env.js';
import { initializeFirebaseAdmin } from './config/firebase.js';

const firebaseStatus = initializeFirebaseAdmin();
if (!firebaseStatus.ready) {
  console.warn(`[FINDIT AI] Firebase Admin not ready: ${firebaseStatus.error}`);
} else {
  console.log('[FINDIT AI] Firebase Admin initialized.');
}

const app = createApp();
const port = Number(process.env.PORT ?? env.port ?? 8080);

app.listen(port, '0.0.0.0', () => {
  console.log(`[FINDIT AI] Server listening on http://0.0.0.0:${port} (${env.nodeEnv})`);
});
