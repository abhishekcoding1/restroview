// Generates a VAPID key pair for Web Push (phone alerts while RestroView is closed).
//   npm run push:keys
// Put the public key in wrangler.jsonc ("vars": { "VAPID_PUBLIC_KEY": ... }) and store the
// private key as a secret: npx wrangler secret put VAPID_PRIVATE_KEY
// For local development, put both in .dev.vars (never commit the private key).
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const raw = new Uint8Array(await crypto.subtle.exportKey("raw", publicKey));
const b64url = (b) => Buffer.from(b).toString("base64url");
const { d } = await crypto.subtle.exportKey("jwk", privateKey);
console.log(`VAPID_PUBLIC_KEY=${b64url(raw)}`);
console.log(`VAPID_PRIVATE_KEY=${d}`);
