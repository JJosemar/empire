import { empireFetch } from "./transport.server";
import { createClient } from "@supabase/supabase-js";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version"
};
const VAPID_PUBLIC_KEY = "BNuxOyGaZytgesQELSiNciFSeM79YO8d-EGwZP0S0Z2dOEnfocf-XQHKDE1FVX68kt-LSEqriYbfngi3dVMt28k";
const getVapidPrivateKey = () => process.env["VAPID_PRIVATE_KEY"] ?? "";
const VAPID_SUBJECT = "mailto:admin@empirepay.com";
function b64uToBytes(b64u) {
  const b64 = b64u.replace(/-/g, "+").replace(/_/g, "/").padEnd(b64u.length + (4 - b64u.length % 4) % 4, "=");
  const bin = atob(b64);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function bytesToB64u(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
function jsonToB64u(obj) {
  return bytesToB64u(new TextEncoder().encode(JSON.stringify(obj)));
}
async function importVapidPrivateKey() {
  const pubBytes = b64uToBytes(VAPID_PUBLIC_KEY);
  if (pubBytes.length !== 65 || pubBytes[0] !== 4) {
    throw new Error(`Invalid VAPID public key: expected 65 bytes starting with 0x04, got ${pubBytes.length} bytes`);
  }
  const x = bytesToB64u(pubBytes.slice(1, 33));
  const y = bytesToB64u(pubBytes.slice(33, 65));
  const d = getVapidPrivateKey();
  return crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x, y, d, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}
function derToJose(derSig) {
  let offset = 2;
  if (derSig[0] !== 48) {
    if (derSig.length === 64)
      return derSig;
    throw new Error(`Unexpected signature format: ${derSig.length} bytes, first byte 0x${derSig[0].toString(16)}`);
  }
  if (derSig[offset] !== 2)
    throw new Error("Expected 0x02 for r integer");
  offset++;
  const rLen = derSig[offset++];
  const rBytes = derSig.slice(offset, offset + rLen);
  offset += rLen;
  if (derSig[offset] !== 2)
    throw new Error("Expected 0x02 for s integer");
  offset++;
  const sLen = derSig[offset++];
  const sBytes = derSig.slice(offset, offset + sLen);
  const r = padOrTrim(rBytes, 32);
  const s = padOrTrim(sBytes, 32);
  const result = new Uint8Array(64);
  result.set(r, 0);
  result.set(s, 32);
  return result;
}
function padOrTrim(buf, len) {
  if (buf.length === len)
    return buf;
  if (buf.length > len) {
    return buf.slice(buf.length - len);
  }
  const padded = new Uint8Array(len);
  padded.set(buf, len - buf.length);
  return padded;
}
async function makeVapidJwt(audience) {
  const header = jsonToB64u({ typ: "JWT", alg: "ES256" });
  const payload = jsonToB64u({
    aud: audience,
    exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: VAPID_SUBJECT
  });
  const sigInput = `${header}.${payload}`;
  const key = await importVapidPrivateKey();
  const rawSig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(sigInput)));
  const joseSig = derToJose(rawSig);
  const jwt = `${sigInput}.${bytesToB64u(joseSig)}`;
  return jwt;
}
async function encryptPayload(p256dhB64u, authB64u, plaintext) {
  const authSecret = b64uToBytes(authB64u);
  const clientPublicKeyBytes = b64uToBytes(p256dhB64u);
  const clientPublicKey = await crypto.subtle.importKey("raw", clientPublicKeyBytes, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const serverKeyPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const serverPublicKeyBytes = new Uint8Array(await crypto.subtle.exportKey("raw", serverKeyPair.publicKey));
  const sharedSecret = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: clientPublicKey }, serverKeyPair.privateKey, 256));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const authInfo = new TextEncoder().encode("WebPush: info\x00");
  const authInfoFull = new Uint8Array([...authInfo, ...clientPublicKeyBytes, ...serverPublicKeyBytes]);
  const prkKey = await crypto.subtle.importKey("raw", authSecret, "HKDF", false, ["deriveKey", "deriveBits"]);
  const prk = new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: sharedSecret, info: authInfoFull }, prkKey, 256));
  const prkImported = await crypto.subtle.importKey("raw", prk, "HKDF", false, ["deriveBits"]);
  const cekInfo = new TextEncoder().encode("Content-Encoding: aes128gcm\x00");
  const cek = new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info: cekInfo }, prkImported, 128));
  const nonceInfo = new TextEncoder().encode("Content-Encoding: nonce\x00");
  const nonce = new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info: nonceInfo }, prkImported, 96));
  const cekKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const plaintextBytes = new TextEncoder().encode(plaintext);
  const paddedPlaintext = new Uint8Array([...plaintextBytes, 2]);
  const encryptedContent = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, cekKey, paddedPlaintext));
  const rs = 4096;
  const header = new Uint8Array(16 + 4 + 1 + 65);
  header.set(salt, 0);
  header[16] = rs >> 24 & 255;
  header[17] = rs >> 16 & 255;
  header[18] = rs >> 8 & 255;
  header[19] = rs & 255;
  header[20] = 65;
  header.set(serverPublicKeyBytes, 21);
  const ciphertext = new Uint8Array([...header, ...encryptedContent]);
  return { ciphertext, salt, serverPublicKey: serverPublicKeyBytes };
}
async function sendPush(endpoint, p256dh, auth, payload) {
  try {
    const url = new URL(endpoint);
    const audience = `${url.protocol}//${url.host}`;
    const [jwt, { ciphertext }] = await Promise.all([
      makeVapidJwt(audience),
      encryptPayload(p256dh, auth, payload)
    ]);
    const response = await empireFetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `vapid t=${jwt},k=${VAPID_PUBLIC_KEY}`,
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        TTL: "86400"
      },
      body: ciphertext
    });
    const statusCode = response.status;
    if (statusCode === 410 || statusCode === 404) {
      return { success: false, shouldDelete: true, status: statusCode, error: "endpoint_gone" };
    }
    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      console.error(`Push failed ${statusCode}: ${errBody}`);
      return { success: false, status: statusCode, error: errBody || `HTTP ${statusCode}` };
    }
    return { success: true, status: statusCode };
  } catch (err) {
    console.error("Push send error:", err?.message || err);
    return { success: false, error: err?.message || "unknown_error" };
  }
}
export const handler = async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  try {
    const supabaseClient = createClient(process.env["SUPABASE_URL"] ?? "", process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "");
    const { userId, title, body, url } = await req.json();
    if (!userId || !title) {
      return new Response(JSON.stringify({ error: "userId and title are required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const { data: subscriptions, error: subError } = await supabaseClient.from("push_subscriptions").select("*").eq("user_id", userId);
    if (subError)
      throw subError;
    if (!subscriptions || subscriptions.length === 0) {
      return new Response(JSON.stringify({ success: true, message: "No push subscriptions found", sent: 0, total: 0 }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    const payload = JSON.stringify({
      title,
      body: body || "",
      url: url || "/dashboard",
      tag: "empire-sale"
    });
    const results = [];
    const toDelete = [];
    for (const sub of subscriptions) {
      const result = await sendPush(sub.endpoint, sub.p256dh, sub.auth, payload);
      results.push({ endpoint: sub.endpoint.substring(0, 50) + "...", ...result });
      if (result.shouldDelete)
        toDelete.push(sub.id);
    }
    if (toDelete.length > 0) {
      await supabaseClient.from("push_subscriptions").delete().in("id", toDelete);
    }
    const successCount = results.filter((r) => r.success).length;
    return new Response(JSON.stringify({ success: true, sent: successCount, total: subscriptions.length, results }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Error in send-push-notification:", error);
    return new Response(JSON.stringify({ success: false, error: error.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
};
