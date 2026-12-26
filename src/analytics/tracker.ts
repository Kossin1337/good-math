import type { UpdateData } from "firebase/firestore";
import { SECTIONS, classifyDevice, classifySource, isBot, type Section, type SiteEvent } from "./classify";

/**
 * Anonymous visit counter. One Firestore document per page load in `visits`.
 *
 * Nothing is stored on the visitor's device (no cookies, no localStorage) and no personal
 * data is sent: no IP, no user agent, no full referrer. The price is that we count visits,
 * not unique people. Visitors with Do Not Track / Global Privacy Control are skipped.
 */

export const OWNER_DEVICE_KEY = "goodmath-owner-device";

/** Active seconds at which time-on-page is saved; keeps writes per visit low. */
const CHECKPOINTS = [15, 60, 180, 600];
const SECTION_DWELL_MS = 1000;
const FLUSH_DELAY_MS = 1500;

const sections = new Set<Section>(["home"]);
const events = new Set<SiteEvent>();
let started = false;
let save: ((data: UpdateData<object>) => Promise<void>) | null = null; // set once the visit is created
let seconds = 0;
let dirty = false;
let flushTimer: number | undefined;

function shouldTrack(): boolean {
  const env = import.meta.env;
  if (!env.VITE_FIREBASE_API_KEY) return false;
  if (env.DEV && env.VITE_TRACK_IN_DEV !== "true") return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (nav.globalPrivacyControl || nav.doNotTrack === "1") return false;
  if (isBot(nav.userAgent)) return false;
  try {
    // set by the owner panel on sign-in, so Wojtek's own visits don't skew the numbers
    if (localStorage.getItem(OWNER_DEVICE_KEY)) return false;
  } catch {
    /* storage blocked: carry on */
  }
  return true;
}

function flush() {
  window.clearTimeout(flushTimer);
  flushTimer = undefined;
  if (!save || !dirty) return;
  dirty = false;
  save({ sections: [...sections], events: [...events], seconds }).catch(() => {
    /* statistics must never disturb the visitor */
  });
}

function markDirty() {
  dirty = true;
  flushTimer ??= window.setTimeout(flush, FLUSH_DELAY_MS);
}

/** Record something the visitor did. Safe to call when tracking is off. */
export function track(event: SiteEvent) {
  if (!started || events.has(event)) return;
  events.add(event);
  markDirty();
}

function observeSections() {
  const timers = new Map<Element, number>();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          timers.set(
            e.target,
            window.setTimeout(() => {
              sections.add(e.target.id as Section);
              observer.unobserve(e.target);
              markDirty();
            }, SECTION_DWELL_MS)
          );
        } else {
          window.clearTimeout(timers.get(e.target));
        }
      }
    },
    // a section counts once it has held the middle of the screen, however tall it is
    { rootMargin: "-50% 0px -50% 0px" }
  );
  for (const id of SECTIONS) {
    const el = document.getElementById(id);
    if (el && id !== "home") observer.observe(el);
  }
}

async function createVisit() {
  try {
    const [{ collection, doc, serverTimestamp, setDoc, updateDoc }, { db }] = await Promise.all([
      import("firebase/firestore"),
      import("../utils/firebase"),
    ]);
    const ref = doc(collection(db, "visits"));
    await setDoc(ref, {
      startedAt: serverTimestamp(),
      device: classifyDevice(window.innerWidth, window.matchMedia("(pointer: coarse)").matches),
      source: classifySource(window.location.search, document.referrer, window.location.hostname),
      sections: ["home"],
      events: [],
      seconds: 0,
    });
    save = (data) => updateDoc(ref, data);
    flush(); // whatever happened while Firebase was loading
  } catch {
    /* blocked, offline, or rules not deployed: the site works without statistics */
  }
}

export function startTracking() {
  if (started || !shouldTrack()) return;
  started = true;

  // Firebase is large, so it waits until the page itself has loaded
  if (document.readyState === "complete") void createVisit();
  else window.addEventListener("load", () => void createVisit(), { once: true });

  observeSections();
  window.setInterval(() => {
    if (document.visibilityState !== "visible") return;
    seconds += 1;
    if (CHECKPOINTS.includes(seconds)) markDirty();
  }, 1000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      dirty = true;
      flush();
    }
  });
}
