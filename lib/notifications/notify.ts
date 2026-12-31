/**
 * Phone alerts for guests and staff: a system notification (through the service worker, which
 * Android needs), a short chime and a vibration. Browser-only; every call is safe on the server.
 */

const supported = () => typeof window !== "undefined" && "Notification" in window;

let registration: Promise<ServiceWorkerRegistration | undefined> | undefined;
function worker() {
  if (!registration) {
    registration = typeof navigator !== "undefined" && "serviceWorker" in navigator
      ? navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready).catch(() => undefined)
      : Promise.resolve(undefined);
  }
  return registration;
}

let audio: AudioContext | undefined;
/** Sound can only start after a tap, so call this from a click before relying on the chime. */
export function unlockSound() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audio ??= new Ctx();
    if (audio.state === "suspended") void audio.resume();
  } catch { /* no audio on this device */ }
}

function chime() {
  if (!audio || audio.state !== "running") return;
  const t = audio.currentTime;
  [880, 1320].forEach((freq, i) => {
    const osc = audio!.createOscillator(), gain = audio!.createGain(), at = t + i * 0.18;
    osc.type = "sine";
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.3, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.4);
    osc.connect(gain).connect(audio!.destination);
    osc.start(at);
    osc.stop(at + 0.45);
  });
}

export type AlertState = "on" | "off" | "blocked" | "unsupported";
export function alertState(): AlertState {
  if (!supported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return Notification.permission === "granted" ? "on" : "off";
}

/** Asks for notification permission. Must run from a tap. Returns the resulting state. */
export async function enableAlerts(): Promise<AlertState> {
  unlockSound();
  if (!supported()) return "unsupported";
  void worker();
  if (Notification.permission === "default") {
    try { await Notification.requestPermission(); } catch { /* old Safari */ }
  }
  return alertState();
}

/** Registers the service worker early if alerts were already allowed, so the first alert is instant. */
export function prepareAlerts() {
  if (alertState() === "on") void worker();
}

/* ---------- Web Push: alerts while the page is closed or the phone is locked ---------- */

let pushOn = false;
let pushKey: Promise<string> | undefined;
const keyBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));

/**
 * Subscribes this device to push alerts and tells the server who it belongs to: the signed-in
 * team member, or, with a table token and visit session, a guest. Safe to call on every load.
 * Returns true when push alerts are on.
 */
export async function syncPush(guest?: { token: string; session: string }) {
  if (alertState() !== "on" || !("PushManager" in window)) return (pushOn = false);
  try {
    pushKey ??= fetch("/api/push").then((r) => r.json() as Promise<{ key?: string }>).then((d) => d.key || "").catch(() => "");
    const key = await pushKey;
    const reg = await worker();
    if (!key || !reg) return (pushOn = false);
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
    const res = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "subscribe", subscription: sub.toJSON(), ...guest }) });
    pushOn = res.ok;
  } catch {
    pushOn = false;
  }
  return pushOn;
}

/** Stops push alerts on this device. */
export async function stopPush() {
  pushOn = false;
  try {
    const sub = await (await worker())?.pushManager.getSubscription();
    if (!sub) return;
    await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "unsubscribe", endpoint: sub.endpoint }) });
    await sub.unsubscribe();
  } catch { /* nothing to stop */ }
}

/** Chimes and vibrates, and shows a phone notification when the page is not in front of the user. */
export async function alertUser(title: string, body: string, tag: string, url?: string) {
  chime();
  try { navigator.vibrate?.([220, 120, 220]); } catch { /* not allowed */ }
  if (alertState() !== "on") return;
  // In the background the push message already shows this alert (same tag); don't show it twice.
  if (pushOn && document.visibilityState === "hidden") return;
  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body, tag, renotify: true, icon: "/brand/logo-icon.png", badge: "/icons/favicon-64.png", vibrate: [220, 120, 220],
    data: { url: url ?? window.location.pathname + window.location.search },
  };
  const reg = await worker();
  try {
    if (reg) await reg.showNotification(title, options);
    else new Notification(title, options);
  } catch { /* the in-page alert still shows */ }
}
