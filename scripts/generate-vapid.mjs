// Prints a fresh VAPID key pair as .env lines. Usage: npm run vapid
import { generateVAPIDKeys } from 'web-push';

const { publicKey, privateKey } = generateVAPIDKeys();
console.log('# Paste these into .env (keep VAPID_PRIVATE_KEY secret, never commit it)');
console.log(`VAPID_PUBLIC_KEY=${publicKey}`);
console.log(`VAPID_PRIVATE_KEY=${privateKey}`);
console.log('# Contact for push services: mailto:you@example.com or an https URL. Change this to your own address.');
console.log('VAPID_SUBJECT=mailto:you@example.com');
