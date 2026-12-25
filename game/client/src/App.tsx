import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { OneScreen } from "@hatch/space-sdk/client";
import { api } from "./api";
import friendRunnerUrl from "./assets/friend-runner.png";
import appIconUrl from "./assets/app-icon.png";
import vadaUrl from "./assets/vada.png";
import boss1Url from "./assets/boss-1.jpg";
import finalBossUrl from "./assets/boss-2.jpg";
import boss3Url from "./assets/boss-3.jpg";
import boss4Url from "./assets/boss-4.jpg";
import boss5Url from "./assets/boss-5.jpg";
import boss6Url from "./assets/boss-6.jpg";
import boss7Url from "./assets/boss-7.jpg";
// Clear pre-recorded Tamil voice lines (recorded at build time, so every
// device hears the same clear voice — no robotic device speech).
import voiceStart from "./assets/voice/start.mp3";
import voiceBossWarn from "./assets/voice/boss-warn.mp3";
import voiceTaunt1 from "./assets/voice/taunt-1.mp3";
import voiceTaunt2 from "./assets/voice/taunt-2.mp3";
import voiceTaunt3 from "./assets/voice/taunt-3.mp3";
import voiceTaunt4 from "./assets/voice/taunt-4.mp3";
import voiceTaunt5 from "./assets/voice/taunt-5.mp3";
import voiceTaunt6 from "./assets/voice/taunt-6.mp3";
import voiceBossCrossed from "./assets/voice/boss-crossed.mp3";
import voiceFinalWarn from "./assets/voice/final-warn.mp3";
import voiceFinalTaunt from "./assets/voice/final-taunt.mp3";
import voiceFinalCrossed from "./assets/voice/final-crossed.mp3";
import voiceGameOver from "./assets/voice/game-over.mp3";
import voiceGameOverBoss from "./assets/voice/game-over-boss.mp3";
import voiceShield from "./assets/voice/shield.mp3";
import voiceShieldSave from "./assets/voice/shield-save.mp3";
import voiceSpeed from "./assets/voice/speed.mp3";
import voiceEscape from "./assets/voice/escape.mp3";
import voiceVadaSapdu from "./assets/voice/vada-sapdu.mp3";
import voiceArrear from "./assets/voice/arrear.mp3";

// Firebase account backend (project runner-63155, Firestore asia-south1).
// Google sign-in + cloud save of wallet/unlocks/leaderboard. Web API key
// supplied by Mahant; checked live that it belongs to project
// 1051872638952 / runner-63155 and Firestore denies unauthenticated
// reads. A real Google sign-in + save/reload still needs the serving
// domain authorized in Firebase Console and Firestore rules published
// (firestore.rules) — the account panel surfaces those errors clearly.
// Login is MANDATORY: the game cannot be entered until Google sign-in
// succeeds (engine splash -> loading -> LOGIN -> tutorial -> gameplay).
//
// AUTH ROUTES (the "The requested action is invalid" fix): Firebase's
// popup/redirect handler (runner-63155.firebaseapp.com/__/auth/handler)
// only accepts origins listed in Firebase Console -> Authentication ->
// Settings -> Authorized domains (verified live: localhost,
// runner-63155.firebaseapp.com, runner-63155.web.app). The APK loads the
// game from file:///android_asset/ inside a WebView, so launching the
// handler from there dead-ended on that white error page. Sign-in now
// picks the route that can actually complete in each environment:
//   1. APK WebView with the native bridge -> native Google Sign-In in
//      MainActivity returns a Google ID token, exchanged here with
//      signInWithCredential. No handler page, no authorized-domain
//      check, works from file://. Bridge contract for the APK:
//        window.AndroidAuth.signInWithGoogle()   (JS -> native)
//        window.__404AuthToken(idToken)          (native -> JS)
//        window.__404AuthError(message)          (native -> JS)
//      (also accepted: window.__404NativeAuth.signInWithGoogle,
//       webkit.messageHandlers.googleSignIn, a "404-auth-token"
//       CustomEvent, or returning with #idToken=... in the URL hash;
//       native must request the ID token for the Firebase WEB client ID
//       as serverClientId so Firebase accepts its audience.)
//   2. Web on an authorized domain -> signInWithPopup, opened
//      synchronously inside the tap (provider pre-created at preload),
//      redirect as fallback. Both stay on authorized origins only.
//   3. Anywhere else (unauthorized web host, plain WebView/file://
//      without the bridge) -> the handler is NEVER launched; the gate
//      explains exactly what to fix instead of stranding the player
//      on Firebase's error page.
const FIREBASE_CONFIG = {
  apiKey: "AIzaSyBtZEWl2pnka6TEQY5cLufrI5Ry8k56NkU",
  authDomain: "runner-63155.firebaseapp.com",
  projectId: "runner-63155",
  storageBucket: "runner-63155.firebasestorage.app",
  messagingSenderId: "1051872638952",
  appId: "1:1051872638952:web:5d06554b997da1c459165d",
};
// Origins Firebase's auth handler accepts (keep in sync with Firebase
// Console -> Authentication -> Settings -> Authorized domains).
const FIREBASE_AUTHORIZED_HOSTS = [
  "localhost",
  "runner-63155.firebaseapp.com",
  "runner-63155.web.app",
];
interface NativeAuthBridge {
  signInWithGoogle?: () => void;
}
function nativeAuthBridge(): (() => void) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AndroidAuth?: NativeAuthBridge;
    __404NativeAuth?: NativeAuthBridge;
    webkit?: { messageHandlers?: { googleSignIn?: { postMessage: (m: unknown) => void } } };
  };
  if (typeof w.AndroidAuth?.signInWithGoogle === "function") {
    return () => w.AndroidAuth?.signInWithGoogle?.();
  }
  if (typeof w.__404NativeAuth?.signInWithGoogle === "function") {
    return () => w.__404NativeAuth?.signInWithGoogle?.();
  }
  const ios = w.webkit?.messageHandlers?.googleSignIn;
  if (ios && typeof ios.postMessage === "function") {
    return () => ios.postMessage({ action: "signInWithGoogle" });
  }
  return null;
}
function authEnvironment(): {
  host: string;
  protocol: string;
  authorizedHost: boolean;
  embeddedWebView: boolean;
  hasNativeBridge: boolean;
} {
  const host = typeof window !== "undefined" ? window.location.hostname : "";
  const protocol = typeof window !== "undefined" ? window.location.protocol : "";
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  return {
    host,
    protocol,
    authorizedHost: FIREBASE_AUTHORIZED_HOSTS.includes(host),
    // Android WebView UAs carry "; wv)"; Google also blocks OAuth in
    // embedded webviews, so the handler route is web-browser only.
    embeddedWebView: /; wv\)/.test(ua) || protocol === "file:",
    hasNativeBridge: nativeAuthBridge() !== null,
  };
}
interface AccountUser {
  uid: string;
  name: string;
  email: string;
  photo: string;
}

// --- Fair play / anti-cheat: identical limits for EVERY player ----------
// No partiality, no VIP bypass: the same caps run on this device, in the
// server action, and in the Firestore rules (firestore.rules). A run is
// only genuine if score = distPx/22 + bits*25 + bossBonus (max 4500),
// distance <= 2000m and vada density stays under the spawn ceiling.
const MAX_WALLET = 100_000;
const KNOWN_OWNED_IDS = [
  "starter", "kutta", "sotta", "vada-cannon",
  "classic", "golden", "neon", "fire", "royal",
  "magnet", "shield-start", "boots",
];
function plausibleRun(score: number, bits: number, distance: number): boolean {
  return (
    Number.isInteger(score) && Number.isInteger(bits) && Number.isInteger(distance) &&
    score >= 0 && bits >= 0 && distance >= 0 && distance <= 2000 &&
    bits <= 2 * distance + 100 &&
    score >= 25 * bits &&
    score <= 3 * distance + 25 * bits + 4500
  );
}
function clampWallet(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v)
    ? Math.min(MAX_WALLET, Math.max(0, Math.floor(v)))
    : 0;
}
function cleanOwned(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === "string" && KNOWN_OWNED_IDS.includes(x)))];
}
function cleanUnlockedBosses(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((n): n is number => Number.isInteger(n) && n >= 1 && n <= 7))].sort((a, b) => a - b);
}
// Tamper-evident local saves: every progress value is stamped with a
// checksum; hand-editing localStorage breaks the stamp and that value
// resets instead of granting free wallet/unlocks. (The hard boundary is
// still server + Firestore validation — this stops casual save editing.)
function saveChecksum(key: string, raw: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const s = `404-runner-fairplay::${key}::${raw}`;
  for (let i = 0; i < s.length; i++) {
    h1 = Math.imul(h1 ^ s.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + s.charCodeAt(i) * (i + 7), 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(36)}.${h2.toString(36)}`;
}
function saveIntact(key: string, raw: string): boolean {
  try {
    const sig = localStorage.getItem(`${key}::sig`);
    return sig === null || sig === saveChecksum(key, raw); // pre-stamp saves migrate
  } catch {
    return true;
  }
}

// Friend photos the user supplied: one boss every 200m. Six regular bosses
// lead to the secret FINAL BOSS (boss-2 photo) at 1400m. Defeating him
// completes the game — the lineup never loops back to another boss.
const BOSS_URLS = [boss1Url, boss3Url, boss4Url, boss5Url, boss6Url, boss7Url];
const BOSS_EVERY_M = 200;
const BOSS_BONUS = 500;
const FINAL_BOSS_LEVEL = 7;
const FINAL_BONUS = 1500;
const BOSS_WALLET_BONUS = 15; // vada paid per boss defeated
const COMPLETION_VADA_BONUS = 75; // extra wallet reward for clearing the game

interface VoiceLine {
  text: string; // Tanglish shown on screen
  voice: string; // recorded Tamil audio
}
const BOSS_TAUNTS: VoiceLine[] = [
  { text: "Enna da, oduriya?", voice: voiceTaunt1 },
  { text: "Nillu da!", voice: voiceTaunt2 },
  { text: "Vada enakku dhaan!", voice: voiceTaunt3 },
  { text: "Cross panna mudiyuma?", voice: voiceTaunt4 },
  { text: "Vaada vaa!", voice: voiceTaunt5 },
  { text: "Bayandhutiya?", voice: voiceTaunt6 },
];
const FINAL_TAUNT: VoiceLine = {
  text: "Enna cross panna mudiyaadhu da!",
  voice: voiceFinalTaunt,
};

// ---------------------------------------------------------------------------
// Marketplace catalogue — earn vada in runs, spend it here. Guns change how
// you shoot, skins change how you look, powers are permanent upgrades.
// ---------------------------------------------------------------------------
interface GunDef {
  id: string;
  name: string;
  price: number;
  icon: string;
  tag: string;
  desc: string;
  rate: number; // seconds between shots
  dmg: number;
  crit: number;
  spread: number; // vertical bullet spread
  pellets: number;
  color: string;
}
// Balance: the free starter is deliberately the weakest gun (~8 DPS with
// crits) so a round cannot be cleared easily on it alone — LV1 boss takes
// ~4s of landed shots, the final boss ~19s. Every Market gun is a real
// upgrade (Kutta ~24 DPS, Sotta ~30, Vada Cannon ~33 if all pellets land).
const GUNS: GunDef[] = [
  {
    id: "starter", name: "PSG Blaster", price: 0, icon: "🔫", tag: "STARTER",
    desc: "Basic college blaster. Low damage — bosses take real work. Upgrade in the Market.",
    rate: 0.15, dmg: 1, crit: 0.1, spread: 30, pellets: 1, color: "#00e5ff",
  },
  {
    id: "kutta", name: "Kutta Gun", price: 180, icon: "🐾", tag: "RAPID FIRE",
    desc: "Small gun, non-stop barking. Bullet rain that shreds boss HP.",
    rate: 0.055, dmg: 1, crit: 0.15, spread: 42, pellets: 1, color: "#39ff88",
  },
  {
    id: "sotta", name: "Sotta Gun", price: 320, icon: "👨‍🦲", tag: "HEAVY HIT",
    desc: "Slow, shiny and brutal. Six-damage shots with huge crits.",
    rate: 0.32, dmg: 6, crit: 0.3, spread: 12, pellets: 1, color: "#ffc400",
  },
  {
    id: "vada-cannon", name: "Vada Cannon", price: 520, icon: "🍩", tag: "TRIPLE SHOT",
    desc: "Three high-power suda suda vada pellets at once. Final-boss melter.",
    rate: 0.25, dmg: 2, crit: 0.18, spread: 78, pellets: 3, color: "#ff9ec4",
  },
];
interface SkinDef {
  id: string;
  name: string;
  price: number;
  icon: string;
  tag: string;
  desc: string;
  scarf: string;
  aura: string | null;
  accessory: "none" | "glasses" | "cap" | "flame" | "crown";
}
const SKINS: SkinDef[] = [
  {
    id: "classic", name: "Classic Runner", price: 0, icon: "🏃", tag: "STARTER",
    desc: "The original PSG sprinter look.",
    scarf: "#ff2e88", aura: null, accessory: "none",
  },
  {
    id: "golden", name: "Golden Anna", price: 150, icon: "🕶️", tag: "SWAG",
    desc: "Gold scarf, gold aura, full mass entry.",
    scarf: "#ffc400", aura: "#ffc400", accessory: "glasses",
  },
  {
    id: "neon", name: "Neon Cyber", price: 220, icon: "🧢", tag: "CYBER",
    desc: "Cyan glow trail straight out of a glitch world.",
    scarf: "#00e5ff", aura: "#00e5ff", accessory: "cap",
  },
  {
    id: "fire", name: "Fire Runner", price: 320, icon: "🔥", tag: "HOT",
    desc: "Flame crown and ember aura. Fireballs fear you now.",
    scarf: "#ff7a3c", aura: "#ff5c2e", accessory: "flame",
  },
  {
    id: "royal", name: "Royal King", price: 450, icon: "👑", tag: "LEGENDARY",
    desc: "Crown on head, purple royal scarf. Final boss energy.",
    scarf: "#b26bff", aura: "#ffc400", accessory: "crown",
  },
];
interface PowerDef {
  id: string;
  name: string;
  price: number;
  icon: string;
  tag: string;
  desc: string;
}
const POWERS: PowerDef[] = [
  {
    id: "magnet", name: "Vada Magnet", price: 180, icon: "🧲", tag: "PERMANENT",
    desc: "Nearby vada flies straight to you. Never miss a snack.",
  },
  {
    id: "shield-start", name: "Guardian Shield", price: 240, icon: "🛡️", tag: "PERMANENT",
    desc: "Start every run with a shield that absorbs one hit.",
  },
  {
    id: "boots", name: "Turbo Boots", price: 260, icon: "👟", tag: "PERMANENT",
    desc: "Higher jumps and double jumps. Fly over anything.",
  },
];

// ---------------------------------------------------------------------------
// Store artwork — hand-drawn SVG illustrations (no emoji placeholders).
// Every gun / skin / power gets a production-style product render: layered
// metal gradients, accent glow, floor shadow and variant details, matching
// the colours the item uses in-game.
// ---------------------------------------------------------------------------
function VadaIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <img
      src={vadaUrl}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${className} shrink-0 rounded-full object-cover drop-shadow-[0_2px_5px_rgba(0,0,0,0.6)]`}
    />
  );
}

function GunArt({ gun, className = "" }: { gun: GunDef; className?: string }) {
  const c = gun.color;
  const gid = `gun-${gun.id}`;
  return (
    <svg viewBox="0 0 220 120" className={className} role="img" aria-label={gun.name}>
      <defs>
        <linearGradient id={`${gid}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#565e6e" />
          <stop offset="45%" stopColor="#2b303c" />
          <stop offset="100%" stopColor="#14171e" />
        </linearGradient>
        <linearGradient id={`${gid}-accent`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={c} stopOpacity="0.25" />
          <stop offset="55%" stopColor={c} />
          <stop offset="100%" stopColor="#ffffff" />
        </linearGradient>
        <radialGradient id={`${gid}-glow`} cx="50%" cy="52%" r="55%">
          <stop offset="0%" stopColor={c} stopOpacity="0.16" />
          <stop offset="70%" stopColor={c} stopOpacity="0.08" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width="220" height="120" fill={`url(#${gid}-glow)`} />
      {/* studio floor shadow */}
      <ellipse cx="112" cy="106" rx="86" ry="7" fill="#000000" opacity="0.45" />
      {/* tail / stock */}
      <path d="M30 52 L52 46 L54 66 L34 72 Q26 62 30 52Z" fill={`url(#${gid}-body)`} stroke="#5b6b9e" strokeWidth="1.4" />
      {/* main receiver */}
      <rect x="48" y="42" width="96" height="30" rx="8" fill={`url(#${gid}-body)`} stroke="#6d7fb5" strokeWidth="1.6" />
      <rect x="48" y="42" width="96" height="9" rx="4.5" fill="#ffffff" opacity="0.14" />
      {/* accent energy stripe + cell */}
      <rect x="56" y="58" width="76" height="5" rx="2.5" fill={`url(#${gid}-accent)`} />
      <rect x="60" y="47" width="26" height="7" rx="3.5" fill={c} opacity="0.9" />
      <circle cx="128" cy="50" r="3.4" fill={c} />
      <circle cx="128" cy="50" r="6.5" fill="none" stroke={c} strokeWidth="1.2" opacity="0.55" />
      {/* top rail + sight */}
      <rect x="66" y="36" width="58" height="6" rx="3" fill="#121830" stroke="#4a5a8f" strokeWidth="1.2" />
      {gun.id === "starter" && (
        <g>
          <rect x="84" y="24" width="34" height="13" rx="6.5" fill="#0d1430" stroke={c} strokeWidth="1.8" />
          <circle cx="112" cy="30.5" r="4.6" fill={c} />
          <circle cx="112" cy="30.5" r="2" fill="#ffffff" />
          <rect x="78" y="28" width="8" height="5" rx="2" fill="#2a3560" />
        </g>
      )}
      {gun.id === "kutta" && (
        <g fill="#141c3c" stroke={c} strokeWidth="1.8">
          <path d="M74 38 Q68 16 84 12 Q92 24 88 38Z" />
          <path d="M104 38 Q102 15 118 13 Q124 26 118 38Z" />
          <path d="M77 33 Q74 22 83 19 Q87 27 85 34Z" fill={c} stroke="none" opacity="0.75" />
          <path d="M107 33 Q106 21 115 19 Q118 27 115 34Z" fill={c} stroke="none" opacity="0.75" />
        </g>
      )}
      {gun.id === "sotta" && (
        <g>
          <path d="M76 38 a24 20 0 0 1 48 0Z" fill="#f4c98a" stroke="#b97f3c" strokeWidth="1.8" />
          <ellipse cx="92" cy="25" rx="12" ry="5" fill="#ffffff" opacity="0.75" transform="rotate(-14 92 25)" />
          <path d="M126 12l2.2 5.4L134 19l-5.8 1.6L126 26l-2.2-5.4L118 19l5.8-1.6Z" fill="#fff3c4" />
          <rect x="72" y="36" width="56" height="5" rx="2.5" fill={c} />
        </g>
      )}
      {gun.id === "vada-cannon" && (
        <g>
          <circle cx="88" cy="27" r="11" fill="#c47a2e" stroke="#8a4f14" strokeWidth="2" />
          <circle cx="88" cy="27" r="4.6" fill="#241106" />
          <circle cx="84" cy="22" r="2" fill="#f7c873" /><circle cx="93" cy="31" r="1.7" fill="#f7c873" />
          <path d="M104 18q6-7 13-4-3 7-11 8Z" fill="#39ff88" />
        </g>
      )}
      {/* barrel(s) */}
      {gun.id === "vada-cannon" ? (
        <g>
          {[40, 55, 70].map((y) => (
            <g key={y}>
              <rect x="140" y={y - 5} width="46" height="10" rx="5" fill="#232d52" stroke="#6d7fb5" strokeWidth="1.4" />
              <circle cx="192" cy={y} r="9.5" fill="#c47a2e" stroke="#8a4f14" strokeWidth="2" />
              <circle cx="192" cy={y} r="3.8" fill="#241106" />
              <circle cx="188.5" cy={y - 3.5} r="1.6" fill="#f7c873" />
            </g>
          ))}
          <rect x="136" y="34" width="14" height="44" rx="6" fill={`url(#${gid}-body)`} stroke={c} strokeWidth="1.8" />
        </g>
      ) : gun.id === "sotta" ? (
        <g>
          <path d="M142 44 h44 l10 6 v14 l-10 6 h-44Z" fill="#2a2f45" stroke={c} strokeWidth="2" />
          <rect x="186" y="47" width="14" height="20" rx="3" fill="#141824" stroke="#8a93b8" strokeWidth="1.6" />
          <rect x="190" y="51" width="4" height="12" fill={c} />
          <rect x="150" y="52" width="30" height="5" rx="2.5" fill={c} opacity="0.9" />
        </g>
      ) : (
        <g>
          <rect x="142" y="49" width="44" height="13" rx="4" fill="#232d52" stroke="#6d7fb5" strokeWidth="1.5" />
          <rect x="180" y="46" width="18" height="19" rx="3.5" fill="#11162c" stroke={c} strokeWidth="1.8" />
          <rect x="185" y="50" width="3.6" height="11" fill={c} />
          <rect x="191" y="50" width="3.6" height="11" fill={c} opacity="0.65" />
          <rect x="150" y="53.5" width="26" height="4" rx="2" fill={c} />
        </g>
      )}
      {/* grip + trigger */}
      <path d="M62 70 l12 2 -4 26 q-1 6-8 5 l-6-1 q-5-1-4-7Z" fill="#141b36" stroke="#4a5a8f" strokeWidth="1.5" />
      <path d="M84 72 q10 8 2 15" fill="none" stroke="#8a93b8" strokeWidth="2.4" strokeLinecap="round" />
      {/* magazine */}
      {gun.id === "vada-cannon" ? (
        <g>
          <circle cx="112" cy="84" r="17" fill="#1a2247" stroke={c} strokeWidth="2" />
          <circle cx="112" cy="84" r="10" fill="none" stroke="#c47a2e" strokeWidth="4" strokeDasharray="5 4" />
          <circle cx="112" cy="84" r="3.4" fill={c} />
        </g>
      ) : (
        <path d="M102 70 h20 l-5 30 q-1 6-8 5 h-4 q-6-1-5-7Z" fill="#1a2247" stroke={c} strokeWidth="1.7" />
      )}
      {gun.id === "kutta" && (
        <g fill={c} opacity="0.95">
          <ellipse cx="96" cy="56" rx="5" ry="6.4" />
          <circle cx="87" cy="48" r="3" /><circle cx="93" cy="44.5" r="3.2" />
          <circle cx="100" cy="44.5" r="3.2" /><circle cx="106" cy="48" r="3" />
        </g>
      )}
      {/* machined receiver detail: pins + panel seam */}
      <circle cx="58" cy="66" r="2.2" fill="#0c0e13" stroke="#7a828f" strokeWidth="0.8" />
      <circle cx="136" cy="66" r="2.2" fill="#0c0e13" stroke="#7a828f" strokeWidth="0.8" />
      <path d="M52 52h88" stroke="#000000" strokeWidth="1" opacity="0.35" />
    </svg>
  );
}

function SkinArt({ skin, className = "" }: { skin: SkinDef; className?: string }) {
  const gid = `skin-${skin.id}`;
  return (
    <svg viewBox="0 0 220 120" className={className} role="img" aria-label={skin.name}>
      <defs>
        <linearGradient id={`${gid}-suit`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#2b3a6e" />
          <stop offset="100%" stopColor="#101736" />
        </linearGradient>
        <radialGradient id={`${gid}-glow`} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor={skin.scarf} stopOpacity="0.36" />
          <stop offset="100%" stopColor={skin.scarf} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="220" height="120" fill={`url(#${gid}-glow)`} />
      {skin.aura && (
        <g className="spin-slow" opacity="0.8">
          <circle cx="112" cy="60" r="46" fill="none" stroke={skin.aura} strokeWidth="2.4" strokeDasharray="10 8" />
          <circle cx="112" cy="60" r="52" fill="none" stroke={skin.aura} strokeWidth="1.2" strokeDasharray="3 9" opacity="0.6" />
        </g>
      )}
      {/* speed lines */}
      <g stroke={skin.scarf} strokeWidth="2.6" strokeLinecap="round" opacity="0.45">
        <path d="M14 46h30" /><path d="M8 64h24" /><path d="M18 82h28" />
      </g>
      {/* flowing scarf */}
      <path d="M104 40 Q74 30 48 44 Q70 48 76 54 Q58 56 44 66 Q78 66 104 54Z" fill={skin.scarf} />
      <path d="M104 44 Q80 38 60 47" fill="none" stroke="#ffffff" strokeWidth="2" opacity="0.35" strokeLinecap="round" />
      {/* legs — mid sprint */}
      <path d="M108 74 L88 92 L70 90" fill="none" stroke="#16264a" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M112 74 L132 88 L150 84" fill="none" stroke="#1d3163" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="56" y="85" width="19" height="9" rx="4.5" fill={skin.scarf} transform="rotate(-6 65 89)" />
      <rect x="146" y="78" width="19" height="9" rx="4.5" fill={skin.scarf} transform="rotate(-10 155 82)" />
      {/* torso jacket */}
      <path d="M96 42 q16-7 26 3 l4 30 q-16 7-30 0Z" fill={`url(#${gid}-suit)`} stroke="#6d7fb5" strokeWidth="1.6" />
      <path d="M110 40 l3 36" stroke={skin.scarf} strokeWidth="3.4" strokeLinecap="round" />
      <circle cx="112" cy="58" r="4.4" fill="#ffc400" />
      <circle cx="112" cy="58" r="7.6" fill="none" stroke="#ffc400" strokeWidth="1.2" opacity="0.55" />
      {/* arms */}
      <path d="M118 50 L140 62 L152 54" fill="none" stroke="#1d3163" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M100 52 L82 64 L70 58" fill="none" stroke="#16264a" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="154" cy="53" r="5" fill="#e8b08a" />
      <circle cx="68" cy="57" r="5" fill="#e8b08a" />
      {/* head */}
      <circle cx="112" cy="30" r="15" fill="#e8b08a" />
      <path d="M97 28 a15 15 0 0 1 30 0 l0-4 a15 12 0 0 0-30 0Z" fill="#1a1428" />
      <circle cx="119" cy="31" r="2.1" fill="#14101f" />
      <path d="M118 38 q4 3 8 0" fill="none" stroke="#8a5636" strokeWidth="1.8" strokeLinecap="round" />
      {/* accessory */}
      {skin.accessory === "crown" && (
        <g>
          <path d="M96 16 L96 2 L106 10 L112-2 L119 10 L128 2 L128 16Z" fill="#ffc400" stroke="#9a6a00" strokeWidth="1.6" transform="translate(0 4)" />
          <circle cx="112" cy="13" r="3" fill="#ff3b3b" />
          <circle cx="101" cy="14" r="2" fill="#00e5ff" /><circle cx="123" cy="14" r="2" fill="#ff2e88" />
        </g>
      )}
      {skin.accessory === "glasses" && (
        <g>
          <rect x="104" y="26" width="13" height="9" rx="3" fill="#0a0a12" stroke="#ffc400" strokeWidth="1.8" />
          <rect x="119" y="26" width="13" height="9" rx="3" fill="#0a0a12" stroke="#ffc400" strokeWidth="1.8" />
          <path d="M107 28.5h7M122 28.5h7" stroke="#ffffff" strokeWidth="1.8" opacity="0.8" strokeLinecap="round" />
        </g>
      )}
      {skin.accessory === "cap" && (
        <g>
          <path d="M96 24 a16 13 0 0 1 32 0Z" fill="#0d2b3d" stroke="#00e5ff" strokeWidth="1.8" />
          <rect x="122" y="21" width="20" height="5.5" rx="2.75" fill="#00e5ff" />
          <circle cx="112" cy="12" r="3" fill="#00e5ff" />
        </g>
      )}
      {skin.accessory === "flame" && (
        <g>
          <path d="M100 18 Q94 2 104-4 Q106 6 110 10 Q112-6 122-8 Q124 4 120 12 Q130 2 132 14 Q126 22 114 21 Q104 22 100 18Z" fill="#ff5c2e" transform="translate(-4 8)" />
          <path d="M106 18 Q104 8 112 4 Q114 12 118 14 Q124 8 124 16 Q118 21 112 20Z" fill="#ffb74d" transform="translate(-4 8)" />
        </g>
      )}
      {skin.accessory === "none" && (
        <path d="M98 20 q14-10 28-1" fill="none" stroke={skin.scarf} strokeWidth="4" strokeLinecap="round" />
      )}
    </svg>
  );
}

function PowerArt({ power, className = "" }: { power: PowerDef; className?: string }) {
  const gid = `power-${power.id}`;
  return (
    <svg viewBox="0 0 220 120" className={className} role="img" aria-label={power.name}>
      <defs>
        <radialGradient id={`${gid}-glow`} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#39ff88" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#39ff88" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${gid}-metal`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7ef2ff" />
          <stop offset="55%" stopColor="#0e7ea8" />
          <stop offset="100%" stopColor="#083a5c" />
        </linearGradient>
      </defs>
      <rect width="220" height="120" fill={`url(#${gid}-glow)`} />
      {power.id === "magnet" && (
        <g>
          <path d="M78 22 v34 a32 32 0 0 0 64 0 V22" fill="none" stroke="#d92b3a" strokeWidth="24" />
          <path d="M78 22 v34 a32 32 0 0 0 64 0 V22" fill="none" stroke="#ff6b7a" strokeWidth="7" opacity="0.65" />
          <rect x="64" y="8" width="28" height="24" rx="4" fill="#e8eefc" stroke="#8a93b8" strokeWidth="1.6" />
          <rect x="128" y="8" width="28" height="24" rx="4" fill="#e8eefc" stroke="#8a93b8" strokeWidth="1.6" />
          <path d="M52 44 q-14 16 0 34M168 44 q14 16 0 34" fill="none" stroke="#39ff88" strokeWidth="2.6" strokeDasharray="5 6" strokeLinecap="round" />
          {[[34, 30], [186, 28], [40, 92], [182, 94]].map(([x = 0, y = 0]) => (
            <g key={`${x}-${y}`}>
              <circle cx={x} cy={y} r="11" fill="#c47a2e" stroke="#8a4f14" strokeWidth="2" />
              <circle cx={x} cy={y} r="4.4" fill="#241106" />
              <circle cx={x - 3.5} cy={y - 3.5} r="1.8" fill="#f7c873" />
            </g>
          ))}
          <path d="M110 62l2.4 6 6 2.4-6 2.4-2.4 6-2.4-6-6-2.4 6-2.4Z" fill="#ffffff" />
        </g>
      )}
      {power.id === "shield-start" && (
        <g>
          <path d="M62 44 Q30 30 18 44 Q38 50 44 62 Q30 62 24 72 Q48 74 64 62Z" fill="#2a3560" stroke="#00e5ff" strokeWidth="1.6" />
          <path d="M158 44 Q190 30 202 44 Q182 50 176 62 Q190 62 196 72 Q172 74 156 62Z" fill="#2a3560" stroke="#00e5ff" strokeWidth="1.6" />
          <path d="M110 8 L148 22 V56 Q148 92 110 110 Q72 92 72 56 V22Z" fill={`url(#${gid}-metal)`} stroke="#aef6ff" strokeWidth="2.4" />
          <path d="M110 18 L138 28 V55 Q138 84 110 99 Q82 84 82 55 V28Z" fill="none" stroke="#ffffff" strokeWidth="1.6" opacity="0.5" />
          <path d="M92 58 l13 13 24-28" fill="none" stroke="#ffffff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="94" cy="34" rx="14" ry="6" fill="#ffffff" opacity="0.35" transform="rotate(-18 94 34)" />
        </g>
      )}
      {power.id === "boots" && (
        <g>
          <g stroke="#ffc400" strokeWidth="3" strokeLinecap="round" opacity="0.55">
            <path d="M8 40h34M2 60h28M12 80h32" />
          </g>
          <path d="M64 26 h30 v34 l34 12 q10 4 8 14 l-2 8 H62 q-8 0-8-8 V36 q0-10 10-10Z" fill="#123a6e" stroke="#00e5ff" strokeWidth="2.2" />
          <path d="M52 94 h86 v8 q0 6-8 6 H58 q-6 0-6-6Z" fill="#ffc400" />
          <path d="M64 40 h30M64 52 h30" stroke="#00e5ff" strokeWidth="3.4" strokeLinecap="round" />
          <path d="M104 58 l-12 20 h10 l-6 16 20-24 h-11 l8-12Z" fill="#ffc400" stroke="#9a6a00" strokeWidth="1.4" />
          <path d="M128 14 h26 v28 l28 10 q9 3 7 12 l-1 6 h-62 q-7 0-7-7 V23 q0-9 9-9Z" fill="#1d3163" stroke="#ff2e88" strokeWidth="2" opacity="0.96" />
          <path d="M118 70 h72 v7 q0 5-7 5 h-58 q-7 0-7-5Z" fill="#ff2e88" />
          <path d="M128 26 h26M128 37 h26" stroke="#ff9ec4" strokeWidth="3" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

function StatBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-9 shrink-0 text-[8.5px] font-extrabold tracking-[0.14em] text-[#8b93b8]">{label}</span>
      <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full"
          style={{ width: `${Math.round(Math.max(0.06, Math.min(1, value)) * 100)}%`, background: `linear-gradient(90deg, ${color}88, ${color})` }}
        />
      </div>
    </div>
  );
}

// Daily challenge: one deterministic target per calendar day.
type DailyKind = "vada" | "distance" | "bosses" | "score";
interface DailyDef {
  kind: DailyKind;
  target: number;
  reward: number;
  label: string;
  unit: string;
}
function dailyFor(dateStr: string): DailyDef {
  let h = 0;
  for (let i = 0; i < dateStr.length; i++) h = (h * 31 + dateStr.charCodeAt(i)) >>> 0;
  const kinds: DailyKind[] = ["vada", "distance", "bosses", "score"];
  const kind = kinds[h % kinds.length] ?? "vada";
  const tier = Math.floor(h / 7) % 3; // 0 easy, 1 medium, 2 hard
  if (kind === "vada") {
    const target = [70, 110, 160][tier] ?? 70;
    return { kind, target, reward: 70 + tier * 25, label: `Collect ${target} vada`, unit: "vada" };
  }
  if (kind === "distance") {
    const target = [1200, 2000, 3000][tier] ?? 1200;
    return { kind, target, reward: 70 + tier * 25, label: `Run ${target}m total`, unit: "m" };
  }
  if (kind === "bosses") {
    const target = [2, 3, 5][tier] ?? 2;
    return { kind, target, reward: 80 + tier * 30, label: `Kill ${target} bosses`, unit: "bosses" };
  }
  const target = [5000, 9000, 14000][tier] ?? 5000;
  return { kind, target, reward: 70 + tier * 25, label: `Score ${target.toLocaleString()} total`, unit: "pts" };
}
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

// ---------------------------------------------------------------------------
// 404 Runner — a finite boss-rush runner across four separate terrain modes.
// The whole simulation lives in refs and draws to one canvas; React owns the
// HUD, overlays and the persisted leaderboard.
// ---------------------------------------------------------------------------

type Phase = "ready" | "running" | "paused" | "over" | "won";
// Four SEPARATE terrain modes (Bike Race style): a run stays in the terrain
// you picked from start to final boss — terrains never merge mid-run.
// NORMAL is open first; RAIN, AUTUMN and SNOW stay locked until the terrain
// before them is completed (secret final boss beaten in that terrain).
type TerrainId = "normal" | "rain" | "autumn" | "snow";
interface TerrainPalette {
  skyTint: string;
  campusTint: string;
  dirtTint: string;
  hillFar: string;
  hillNear: string;
  hillDot: string;
  cloudDark: string;
  cloudLight: string;
  cap: string;
  capHi: string;
  detail: string;
  dust: string;
}
interface TerrainDef {
  id: TerrainId;
  level: number;
  label: string;
  icon: string;
  difficulty: string;
  tag: string; // short HUD tag, e.g. SLIPPERY
  goal: string;
  desc: string;
  unlockText: string;
  color: string;
  speedMul: number; // rain is deliberately slower, autumn faster
  accelMul: number;
  jumpMul: number;
  fastFallMul: number;
  slip: number; // 0 = full grip, higher = longer slide
  slideSpring: number;
  slideDamping: number;
  spawnMul: number; // obstacle spacing multiplier
  bossHpMul: number;
  bossThrowMul: number; // <1 = bosses throw faster
  palette: TerrainPalette;
}
const TERRAIN_ORDER: TerrainId[] = ["normal", "rain", "autumn", "snow"];
const TERRAINS: Record<TerrainId, TerrainDef> = {
  normal: {
    id: "normal", level: 1, label: "NORMAL", icon: "🌤️", difficulty: "EASY",
    tag: "FULL GRIP", goal: "1400m · 7 BOSSES",
    desc: "Sunny PSG campus · full grip · learn the game",
    unlockText: "Open from the start",
    color: "#39ff88",
    speedMul: 1, accelMul: 1, jumpMul: 1, fastFallMul: 3.1,
    slip: 0, slideSpring: 16, slideDamping: 8, spawnMul: 1,
    bossHpMul: 1, bossThrowMul: 1,
    palette: {
      skyTint: "rgba(70,170,255,0.05)", campusTint: "rgba(255,255,255,0)",
      dirtTint: "rgba(46,110,40,0.10)", hillFar: "#6fc45e", hillNear: "#3d9b4a",
      hillDot: "rgba(255,255,255,0.4)", cloudDark: "rgba(190,225,250,0.9)",
      cloudLight: "rgba(255,255,255,0.97)", cap: "#37b24d",
      capHi: "rgba(215,255,195,0.85)", detail: "#1e7a34", dust: "#cbb98f",
    },
  },
  rain: {
    id: "rain", level: 2, label: "RAIN", icon: "🌧️", difficulty: "MEDIUM",
    tag: "SLIPPERY", goal: "1400m · 7 BOSSES",
    desc: "Slow run · slippery landing + duck slide · lightning storms",
    unlockText: "Complete NORMAL to unlock",
    color: "#57c8ff",
    speedMul: 0.86, accelMul: 0.52, jumpMul: 0.96, fastFallMul: 2.35,
    slip: 0.78, slideSpring: 3.4, slideDamping: 1.75, spawnMul: 1.04,
    bossHpMul: 1.15, bossThrowMul: 0.94,
    palette: {
      skyTint: "rgba(24,42,72,0.46)", campusTint: "rgba(18,34,58,0.34)",
      dirtTint: "rgba(16,38,62,0.42)", hillFar: "#31556b", hillNear: "#234657",
      hillDot: "rgba(140,205,240,0.35)", cloudDark: "rgba(52,72,96,0.92)",
      cloudLight: "rgba(92,116,142,0.96)", cap: "#24506b",
      capHi: "rgba(160,225,255,0.65)", detail: "#7fd4ff", dust: "#57c8ff",
    },
  },
  autumn: {
    id: "autumn", level: 3, label: "AUTUMN", icon: "🍂", difficulty: "HARD",
    tag: "FAST + DENSE", goal: "1400m · 7 BOSSES",
    desc: "Fast run · leaf-litter skid · denser obstacles",
    unlockText: "Complete RAIN to unlock",
    color: "#ff9f2e",
    speedMul: 1.08, accelMul: 1.15, jumpMul: 1.02, fastFallMul: 3.3,
    slip: 0.14, slideSpring: 7, slideDamping: 3.2, spawnMul: 0.92,
    bossHpMul: 1.3, bossThrowMul: 0.88,
    palette: {
      skyTint: "rgba(255,122,26,0.16)", campusTint: "rgba(255,112,20,0.10)",
      dirtTint: "rgba(150,62,8,0.16)", hillFar: "#d98a3d", hillNear: "#b85c1e",
      hillDot: "rgba(255,205,130,0.5)", cloudDark: "rgba(255,190,140,0.8)",
      cloudLight: "rgba(255,244,224,0.96)", cap: "#c96a1e",
      capHi: "rgba(255,205,120,0.65)", detail: "#7a3410", dust: "#c96f2e",
    },
  },
  snow: {
    id: "snow", level: 4, label: "SNOW", icon: "❄️", difficulty: "EXTREME",
    tag: "ICE SLIDE", goal: "1400m · 7 BOSSES",
    desc: "Icy slide · weakest grip · toughest bosses",
    unlockText: "Complete AUTUMN to unlock",
    color: "#dff6ff",
    speedMul: 0.94, accelMul: 0.38, jumpMul: 0.93, fastFallMul: 2.05,
    slip: 1.18, slideSpring: 2.1, slideDamping: 1.05, spawnMul: 0.9,
    bossHpMul: 1.45, bossThrowMul: 0.82,
    palette: {
      skyTint: "rgba(210,235,255,0.34)", campusTint: "rgba(225,244,255,0.28)",
      dirtTint: "rgba(235,248,255,0.52)", hillFar: "#cfe9f7", hillNear: "#a9cfe6",
      hillDot: "rgba(255,255,255,0.75)", cloudDark: "rgba(190,220,240,0.85)",
      cloudLight: "rgba(248,253,255,0.96)", cap: "#f4fbff",
      capHi: "rgba(255,255,255,0.95)", detail: "#b9dcf2", dust: "#ffffff",
    },
  },
};
function nextTerrain(id: TerrainId): TerrainId | null {
  const i = TERRAIN_ORDER.indexOf(id);
  return i >= 0 && i < TERRAIN_ORDER.length - 1
    ? (TERRAIN_ORDER[i + 1] as TerrainId)
    : null;
}
function prevTerrain(id: TerrainId): TerrainId | null {
  const i = TERRAIN_ORDER.indexOf(id);
  return i > 0 ? (TERRAIN_ORDER[i - 1] as TerrainId) : null;
}
type ObstacleKind = "block" | "spike" | "drone" | "rack" | "book" | "paper";

// Jumping-book subjects + cover colours, picked by the obstacle seed.
const BOOK_SUBJECTS = [
  { name: "MATHS", cover: "#d92b3a", dark: "#8f1622" },
  { name: "PHYSICS", cover: "#2563eb", dark: "#173f8f" },
  { name: "CODING", cover: "#159947", dark: "#0d5c2b" },
  { name: "ENGLISH", cover: "#8b3dff", dark: "#57229e" },
] as const;
function bookSubject(seed: number) {
  return BOOK_SUBJECTS[Math.floor(seed * BOOK_SUBJECTS.length) % BOOK_SUBJECTS.length] ??
    BOOK_SUBJECTS[0];
}

interface Obstacle {
  x: number;
  w: number;
  h: number;
  kind: ObstacleKind;
  seed: number;
  passed: boolean;
  hp: number; // gunfire can blast blocks / drones / racks apart
  maxHp: number;
  hitT: number; // white hit-flash timer
}
interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  power: number; // damage (doubled while sky-beam charged)
  color: string;
  crit: number; // crit chance 0..1 from the equipped gun
}
interface Fireball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  spin: number;
}
interface Pickup {
  x: number;
  prevX?: number; // last-step x, for swept (tunneling-proof) collection
  y: number; // centre, in view units
  kind: "vada" | "shield";
  taken: boolean;
  phase: number;
}
interface Boss {
  x: number;
  w: number;
  h: number;
  level: number; // 1–6 regular bosses, then level 7 is the one final boss
  final: boolean;
  taunt: string;
  defeated: boolean;
  defeatT: number;
  hp: number;
  maxHp: number;
  ghostHp: number; // delayed white "damage ghost" on the HP bar
  entered: boolean; // reached the arena anchor and started fighting
  throwT: number; // seconds until the next fireball throw
  hitT: number; // hit-flash timer
  recoil: number; // knockback wobble from bullet hits
  enraged: boolean;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  shape: "rect" | "circle" | "star";
}
interface Ring {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  maxR: number;
  color: string;
  flat: boolean;
}
interface TrailDot {
  x: number;
  y: number;
  life: number;
}
interface FloatText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
  big: boolean;
  w?: number; // cached measureText width
}

const VIEW_H = 420;
const GROUND_Y = 336;
const GRAVITY = 2600;
const JUMP_V = 1020;
const DOUBLE_JUMP_V = 900;
const START_SPEED = 350;
const MAX_SPEED = 820;

const CYAN = "#00e5ff";
const MAGENTA = "#ff2e88";
const RED = "#ff3b3b";
const AMBER = "#ffc400";

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}
function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ---------------------------------------------------------------------------
// PSG College background, pre-rendered once into offscreen canvases.
// Each frame is then just two image blits (sky + campus tile) plus the road,
// which keeps the game at a smooth 60fps even on modest phones.
// ---------------------------------------------------------------------------
let skyCanvas: HTMLCanvasElement | null = null;
let psgCanvas: HTMLCanvasElement | null = null;
let dirtCanvas: HTMLCanvasElement | null = null;
const DIRT_TILE_W = 116;
const DIRT_TILE_H = 92;
function makeDirtCanvas(): HTMLCanvasElement {
  if (dirtCanvas) return dirtCanvas;
  const c = document.createElement("canvas");
  c.width = DIRT_TILE_W;
  c.height = DIRT_TILE_H;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const grad = ctx.createLinearGradient(0, 0, 0, DIRT_TILE_H);
  grad.addColorStop(0, "#c96f2e");
  grad.addColorStop(0.5, "#a8541c");
  grad.addColorStop(1, "#7d3c10");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, DIRT_TILE_W, DIRT_TILE_H);
  const rowH = 23;
  const brickW = 58;
  ctx.strokeStyle = "rgba(70,32,8,0.55)";
  ctx.lineWidth = 2.4;
  for (let row = 0; row * rowH < DIRT_TILE_H + rowH; row++) {
    const y = row * rowH;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(DIRT_TILE_W, y);
    ctx.stroke();
    const off = -((row % 2) * (brickW / 2));
    ctx.beginPath();
    for (let x = off; x < DIRT_TILE_W + brickW; x += brickW) {
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + rowH);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(255,205,140,0.20)";
    for (let x = off; x < DIRT_TILE_W + brickW; x += brickW) {
      ctx.fillRect(x + 3, y + 2.5, brickW - 6, 3.5);
    }
  }
  dirtCanvas = c;
  return c;
}
const PSG_TILE_W = 1180;
const PSG_TILE_H = 372;

function makeSkyCanvas(): HTMLCanvasElement {
  if (skyCanvas) return skyCanvas;
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 384;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.scale(0.75, 0.75); // drawn in 1024x512 space, stored smaller
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#1d9bf0");
  grad.addColorStop(0.45, "#4fc3ff");
  grad.addColorStop(0.78, "#a5e6ff");
  grad.addColorStop(1, "#e8fbff");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);
  // Rainbow arc, top-left — modern platformer cheer
  const rainbow = ["#ff5c5c", "#ff9f2e", "#ffd23c", "#5cd65c", "#3ca9ff", "#9b6bff"];
  ctx.lineWidth = 13;
  rainbow.forEach((col, i) => {
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.34;
    ctx.beginPath();
    ctx.arc(120, 330, 300 - i * 14, Math.PI * 1.02, Math.PI * 1.62);
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
  // Glossy sun with rays, top-right
  const glow = ctx.createRadialGradient(884, 104, 10, 884, 104, 210);
  glow.addColorStop(0, "rgba(255,236,160,0.95)");
  glow.addColorStop(0.3, "rgba(255,214,90,0.45)");
  glow.addColorStop(1, "rgba(255,200,60,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(640, 0, 384, 340);
  ctx.strokeStyle = "rgba(255,214,90,0.75)";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(884 + Math.cos(a) * 58, 104 + Math.sin(a) * 58);
    ctx.lineTo(884 + Math.cos(a) * 76, 104 + Math.sin(a) * 76);
    ctx.stroke();
  }
  const sunGrad = ctx.createRadialGradient(866, 86, 6, 884, 104, 52);
  sunGrad.addColorStop(0, "#fffbe0");
  sunGrad.addColorStop(0.7, "#ffd23c");
  sunGrad.addColorStop(1, "#ffb52e");
  ctx.fillStyle = sunGrad;
  ctx.beginPath();
  ctx.arc(884, 104, 50, 0, Math.PI * 2);
  ctx.fill();
  // Puffy rounded clouds with soft shade + highlight
  const clouds: Array<[number, number, number]> = [
    [170, 92, 1], [430, 64, 0.72], [640, 128, 1.15], [330, 168, 0.6], [770, 210, 0.8], [90, 220, 0.66],
  ];
  for (const [cx, cy, sc] of clouds) {
    ctx.fillStyle = "rgba(150,205,245,0.85)";
    ctx.beginPath();
    ctx.ellipse(cx, cy + 10 * sc, 62 * sc, 20 * sc, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    for (const [dx, dy, r] of [[-42, 4, 26], [-14, -10, 34], [20, -6, 30], [46, 6, 22]] as Array<[number, number, number]>) {
      ctx.beginPath();
      ctx.arc(cx + dx * sc, cy + dy * sc, r * sc, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(cx - 62 * sc, cy, 124 * sc, 14 * sc);
  }
  // Distant birds
  ctx.strokeStyle = "rgba(20,60,110,0.65)";
  ctx.lineWidth = 2.4;
  for (const [bx, by] of [[250, 150], [292, 134], [560, 92], [602, 108]] as Array<[number, number]>) {
    ctx.beginPath();
    ctx.moveTo(bx - 9, by);
    ctx.quadraticCurveTo(bx - 2, by - 6, bx, by);
    ctx.quadraticCurveTo(bx + 2, by - 6, bx + 9, by);
    ctx.stroke();
  }
  skyCanvas = c;
  return c;
}

function archWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lit: boolean,
) {
  ctx.fillStyle = "#e9e2d2";
  ctx.beginPath();
  ctx.moveTo(x - 2, y + h);
  ctx.lineTo(x - 2, y + w / 2);
  ctx.arc(x + w / 2, y + w / 2, w / 2 + 2, Math.PI, 0);
  ctx.lineTo(x + w + 2, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = lit ? "#ffd23c" : "#1d6fb8";
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + w / 2);
  ctx.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
  // Diamond lattice hint
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 2);
  ctx.lineTo(x + w / 2, y + h);
  ctx.moveTo(x, y + h * 0.55);
  ctx.lineTo(x + w, y + h * 0.55);
  ctx.stroke();
}

function campusTree(ctx: CanvasRenderingContext2D, x: number, baseY: number, s: number) {
  ctx.fillStyle = "#4a3520";
  ctx.fillRect(x - 4 * s, baseY - 52 * s, 8 * s, 52 * s);
  const blobs: Array<[number, number, number, string]> = [
    [0, -86, 44, "#2f9e44"], [-34, -66, 32, "#37b24d"], [34, -66, 32, "#27873a"],
    [-16, -104, 30, "#40c057"], [18, -102, 28, "#2f9e44"], [0, -64, 34, "#37b24d"],
  ];
  for (const [dx, dy, r, col] of blobs) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x + dx * s, baseY + dy * s, r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,190,0.38)";
  ctx.beginPath();
  ctx.arc(x + 16 * s, baseY - 96 * s, 26 * s, 0, Math.PI * 2);
  ctx.fill();
}

function makePsgCanvas(): HTMLCanvasElement {
  if (psgCanvas) return psgCanvas;
  const c = document.createElement("canvas");
  c.width = Math.round(PSG_TILE_W * 0.8);
  c.height = Math.round(PSG_TILE_H * 0.8);
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  ctx.scale(0.8, 0.8); // drawn in tile space, stored smaller for low-end GPUs
  const base = 332; // building base line inside the tile
  const white = "#f6f1e4";
  const whiteShade = "#e3dac6";
  const trim = "#c94f26";

  // Distant tree line behind the campus
  for (let i = 0; i < 16; i++) {
    const tx = i * 78 + hash(i * 3.3) * 30;
    const tr = 34 + hash(i * 7.1) * 26;
    ctx.fillStyle = i % 2 ? "#2b8a3e" : "#37b24d";
    ctx.beginPath();
    ctx.arc(tx, base - 26 - hash(i * 5.7) * 22, tr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#2b8a3e";
  ctx.fillRect(0, base - 34, PSG_TILE_W, 34);

  // Side wings (lower white blocks with arched windows)
  for (const wingX of [196, 788]) {
    ctx.fillStyle = white;
    ctx.fillRect(wingX, base - 168, 196, 168);
    ctx.fillStyle = whiteShade;
    ctx.fillRect(wingX, base - 168, 196, 10);
    ctx.fillStyle = trim;
    ctx.fillRect(wingX - 4, base - 176, 204, 9);
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 2; row++) {
        archWindow(
          ctx,
          wingX + 18 + col * 46,
          base - 146 + row * 72,
          24,
          48,
          hash(wingX + col * 9 + row * 31) > 0.72,
        );
      }
    }
    // Ground-floor arches
    for (let col = 0; col < 4; col++) {
      archWindow(ctx, wingX + 18 + col * 46, base - 44, 24, 44, false);
    }
  }

  // Central block
  ctx.fillStyle = white;
  ctx.fillRect(430, base - 208, 320, 208);
  ctx.fillStyle = trim;
  ctx.fillRect(424, base - 216, 332, 9);
  for (const wx of [452, 700]) {
    archWindow(ctx, wx, base - 196, 28, 62, hash(wx) > 0.5);
    archWindow(ctx, wx, base - 112, 28, 56, false);
  }

  // Twin domed towers — the PSG landmark silhouette
  for (const towerX of [356, 728]) {
    const tw = 96;
    ctx.fillStyle = white;
    ctx.fillRect(towerX, base - 252, tw, 252);
    ctx.fillStyle = whiteShade;
    ctx.fillRect(towerX + tw - 16, base - 252, 16, 252);
    // Cornice bands
    ctx.fillStyle = trim;
    ctx.fillRect(towerX - 5, base - 258, tw + 10, 8);
    ctx.fillRect(towerX - 3, base - 196, tw + 6, 5);
    ctx.fillRect(towerX - 3, base - 104, tw + 6, 5);
    // Tall arched windows up the tower
    archWindow(ctx, towerX + 33, base - 244, 30, 44, true);
    archWindow(ctx, towerX + 33, base - 182, 30, 66, false);
    archWindow(ctx, towerX + 33, base - 90, 30, 66, hash(towerX) > 0.4);
    // Dome + finial
    ctx.fillStyle = "#efe7d4";
    ctx.beginPath();
    ctx.arc(towerX + tw / 2, base - 258, 44, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(towerX + tw / 2, base - 258, 44, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = trim;
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      ctx.beginPath();
      ctx.arc(towerX + tw / 2 + Math.cos(a) * 40, base - 258 + Math.sin(a) * 40, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(towerX + tw / 2 - 2, base - 258 - 62, 4, 20);
    ctx.beginPath();
    ctx.arc(towerX + tw / 2, base - 258 - 66, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sign board over the central arch
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(478, base - 252, 224, 52);
  ctx.fillStyle = "#e03131";
  ctx.fillRect(478, base - 252, 224, 8);
  ctx.strokeStyle = "#1d4e89";
  ctx.lineWidth = 3;
  ctx.strokeRect(478, base - 252, 224, 52);
  ctx.fillStyle = "#14406e";
  ctx.textAlign = "center";
  ctx.font = '800 27px "JetBrains Mono", monospace';
  ctx.fillText("PSG COLLEGE", 590, base - 222);
  ctx.font = '700 9px "JetBrains Mono", monospace';
  ctx.fillText("P.S.G. & SONS' CHARITY INSTITUTE", 590, base - 206);
  ctx.textAlign = "left";

  // Grand central arch entrance
  ctx.fillStyle = "#241d18";
  ctx.beginPath();
  ctx.moveTo(528, base);
  ctx.lineTo(528, base - 118);
  ctx.arc(590, base - 118, 62, Math.PI, 0);
  ctx.lineTo(652, base);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#b99b6b";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(528, base);
  ctx.lineTo(528, base - 118);
  ctx.arc(590, base - 118, 62, Math.PI, 0);
  ctx.lineTo(652, base);
  ctx.stroke();
  // Warm light inside the arch + pillars
  ctx.fillStyle = "rgba(255,186,92,0.5)";
  ctx.beginPath();
  ctx.arc(590, base - 92, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#d9cdb2";
  ctx.fillRect(540, base - 96, 12, 96);
  ctx.fillRect(628, base - 96, 12, 96);

  // Lawn, hedge and campus fence in front
  ctx.fillStyle = "#51cf66";
  ctx.fillRect(0, base, PSG_TILE_W, PSG_TILE_H - base);
  ctx.fillStyle = "#69db7c";
  ctx.fillRect(0, base, PSG_TILE_W, 8);
  ctx.fillStyle = "#2f9e44";
  for (let x = 6; x < PSG_TILE_W; x += 34) {
    ctx.beginPath();
    ctx.arc(x, base + 16, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  // Flower beds along the hedge
  for (let x = 14; x < PSG_TILE_W; x += 30) {
    ctx.fillStyle = ["#ff5c8a", "#ffd23c", "#ffffff", "#ff8a3c"][Math.floor(hash(x * 1.7) * 4)] ?? "#fff";
    ctx.beginPath();
    ctx.arc(x, base + 12 + hash(x * 2.3) * 8, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Fence rails + pillars
  ctx.fillStyle = "#20263a";
  ctx.fillRect(0, base + 24, PSG_TILE_W, 4);
  ctx.fillRect(0, base + 36, PSG_TILE_W, 4);
  for (let x = 10; x < PSG_TILE_W; x += 26) ctx.fillRect(x, base + 20, 3, 22);
  for (let x = 0; x <= PSG_TILE_W; x += 196) {
    ctx.fillStyle = white;
    ctx.fillRect(x - 7, base + 10, 14, 34);
    ctx.fillStyle = trim;
    ctx.fillRect(x - 9, base + 6, 18, 6);
  }
  // Trees framing the building + at the tile edges
  campusTree(ctx, 96, base + 18, 1.15);
  campusTree(ctx, 1086, base + 18, 1.15);
  campusTree(ctx, 238, base + 22, 0.8);
  campusTree(ctx, 946, base + 22, 0.8);
  // Lamp posts with warm dawn glow
  for (const lx of [330, 852]) {
    ctx.fillStyle = "#20263a";
    ctx.fillRect(lx - 2, base - 34, 4, 62);
    const lamp = ctx.createRadialGradient(lx, base - 40, 2, lx, base - 40, 30);
    lamp.addColorStop(0, "rgba(255,255,255,0.5)");
    lamp.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.arc(lx, base - 40, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe9bb";
    ctx.beginPath();
    ctx.arc(lx, base - 40, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  psgCanvas = c;
  return c;
}

// Yellow sky-beam sprite, pre-rendered once: a soft golden column with a
// white-hot core. Each frame is one additive blit — high-graphic look,
// near-zero cost, so it stays smooth on low-end devices.
let beamCanvas: HTMLCanvasElement | null = null;
function makeBeamCanvas(): HTMLCanvasElement {
  if (beamCanvas) return beamCanvas;
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const grad = ctx.createLinearGradient(0, 0, 160, 0);
  grad.addColorStop(0, "rgba(255,180,0,0)");
  grad.addColorStop(0.28, "rgba(255,196,0,0.28)");
  grad.addColorStop(0.44, "rgba(255,214,64,0.75)");
  grad.addColorStop(0.5, "rgba(255,255,240,0.98)");
  grad.addColorStop(0.56, "rgba(255,214,64,0.75)");
  grad.addColorStop(0.72, "rgba(255,196,0,0.28)");
  grad.addColorStop(1, "rgba(255,180,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 160, 64);
  beamCanvas = c;
  return c;
}

// Fireball sprite, pre-rendered once: white-hot core fading through yellow
// and orange to a transparent red halo. One additive blit per fireball keeps
// the boss fight smooth on low-end devices (no per-frame gradients).
let fireballCanvas: HTMLCanvasElement | null = null;
function makeFireballCanvas(): HTMLCanvasElement {
  if (fireballCanvas) return fireballCanvas;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, "rgba(255,255,246,1)");
  grad.addColorStop(0.22, "rgba(255,226,120,0.98)");
  grad.addColorStop(0.45, "rgba(255,150,30,0.92)");
  grad.addColorStop(0.72, "rgba(240,60,10,0.55)");
  grad.addColorStop(1, "rgba(200,20,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  fireballCanvas = c;
  return c;
}

interface GameState {
  t: number;
  speed: number;
  dist: number; // px travelled
  bits: number; // vada collected (persisted under the original column name)
  bonus: number; // boss-crossing bonus points
  boss: Boss | null;
  nextBossAt: number; // metres
  bossWarned: boolean;
  bossesCrossed: number;
  terrain: TerrainId;
  slideX: number; // slippery-terrain horizontal offset from the runner lane
  slideV: number;
  slipMsgT: number;
  completed: boolean; // final boss defeated; victory sequence is running
  victoryT: number;
  runSettled: boolean; // payout + leaderboard submission happen exactly once
  crossCount: number;
  playerY: number; // height above ground
  vy: number;
  jumps: number;
  ducking: boolean;
  coyote: number;
  jumpBuffer: number;
  obstacles: Obstacle[];
  pickups: Pickup[];
  bullets: Bullet[];
  fireballs: Fireball[];
  lives: number; // 3 hearts — obstacle / fireball / boss hits cost one
  fireHeld: boolean;
  fireCd: number;
  muzzleT: number; // muzzle-flash timer
  recoilT: number; // gun recoil timer
  gunAim: number; // smoothed aim angle (spring-lagged gun hold)
  gunKick: number; // recoil displacement, spring simulated
  gunKickV: number; // recoil spring velocity
  lightningT: number; // rain-storm lightning flash time remaining
  lightningIn: number; // seconds until the next lightning strike (rain)
  lightningSeed: number; // bolt shape seed for the current strike
  damageFlash: number; // red hurt vignette, decays
  hitStop: number; // brief slow-mo on a boss kill
  particles: Particle[];
  texts: FloatText[];
  spawnIn: number;
  shield: boolean;
  invuln: number;
  shake: number;
  glitch: number;
  glitchTimer: number;
  milestone: number;
  nextChargeAt: number; // metres — sky beam charges the runner every 100m
  beamT: number; // sky-beam animation time remaining
  chargeT: number; // charged state (golden aura + vada magnet) remaining
  combo: number; // consecutive vada combo
  prevPcx: number; // last-step player centre, swept pickup tests
  prevPcy: number;
  comboT: number;
  rings: Ring[];
  trail: TrailDot[];
  trailT: number;
  landT: number; // landing squash timer
  spinT: number; // double-jump flip timer
  deadAt: number;
  runPhase: number; // leg swing phase
  hudTimer: number; // throttles React HUD updates for smoothness
}

function freshGame(terrain: TerrainId = "normal"): GameState {
  return {
    t: 0,
    speed: START_SPEED,
    dist: 0,
    bits: 0,
    bonus: 0,
    boss: null,
    nextBossAt: BOSS_EVERY_M,
    bossWarned: false,
    bossesCrossed: 0,
    terrain,
    slideX: 0,
    slideV: 0,
    slipMsgT: 0,
    completed: false,
    victoryT: 0,
    runSettled: false,
    crossCount: 0,
    playerY: 0,
    vy: 0,
    jumps: 0,
    ducking: false,
    coyote: 0,
    jumpBuffer: 0,
    obstacles: [],
    pickups: [],
    bullets: [],
    fireballs: [],
    lives: 3,
    fireHeld: false,
    fireCd: 0,
    muzzleT: 0,
    recoilT: 0,
    gunAim: 0,
    gunKick: 0,
    gunKickV: 0,
    lightningT: 0,
    lightningIn: rand(2.5, 6),
    lightningSeed: 0,
    damageFlash: 0,
    hitStop: 0,
    particles: [],
    texts: [],
    spawnIn: 760,
    shield: false,
    invuln: 0,
    shake: 0,
    glitch: 0,
    glitchTimer: rand(1.5, 4),
    milestone: 0,
    nextChargeAt: 100,
    beamT: 0,
    chargeT: 0,
    combo: 0,
    prevPcx: 0,
    prevPcy: 0,
    comboT: 0,
    rings: [],
    trail: [],
    trailT: 0,
    landT: 0,
    spinT: 0,
    deadAt: 0,
    runPhase: 0,
    hudTimer: 0,
  };
}

interface Hud {
  score: number;
  bits: number;
  distance: number;
  speedLvl: number;
  shield: boolean;
  bossIn: number; // metres until the next boss (0 while fighting)
  bosses: number;
  terrain: TerrainId;
  charge: boolean;
  combo: number;
  lives: number;
}
interface FinalStats {
  score: number;
  bits: number;
  distance: number;
  bosses: number;
  earned: number; // vada paid into the marketplace wallet
  completed: boolean;
  terrain: TerrainId;
  unlockedNext: TerrainId | null; // terrain this completion just unlocked
  completionBonus: number;
  isBest: boolean;
  rank: number | null;
  saveError: boolean;
}

export function App() {
  const queryClient = useQueryClient();
  const scores = useQuery({ queryKey: ["scores"], queryFn: () => api.getScores({}) });
  const submit = useMutation({
    mutationFn: (args: { score: number; bits: number; distance: number; name: string; token: string }) =>
      api.submitScore(args),
    onSuccess: (res) => {
      setFinal((f) => (f ? { ...f, isBest: res.isBest, rank: res.rank } : f));
      queryClient.invalidateQueries({ queryKey: ["scores"] });
    },
    onError: () => setFinal((f) => (f ? { ...f, saveError: true } : f)),
  });

  const [phase, setPhaseState] = useState<Phase>("ready");
  const [hud, setHud] = useState<Hud>({
    score: 0,
    bits: 0,
    distance: 0,
    speedLvl: 1,
    shield: false,
    bossIn: BOSS_EVERY_M,
    bosses: 0,
    terrain: "normal",
    charge: false,
    combo: 0,
    lives: 3,
  });
  const [final, setFinal] = useState<FinalStats | null>(null);
  const [muted, setMuted] = useState(false);
  const [showScores, setShowScores] = useState(false);
  // Portrait phones get a rotate gate, but never a dead end: if rotation or
  // fullscreen misbehaves in an in-app webview, the player can dismiss the
  // gate and play in portrait instead of staring at a stuck screen.
  const [gateDismissed, setGateDismissed] = useState(false);
  // Horizontal mode is done IN-PAGE: the whole stage rotates 90° with CSS
  // and the player turns the phone sideways. Fullscreen + orientation.lock
  // inside the Muse app's webview black-screened the game (portrait was
  // fine, clicking horizontal broke it), so those APIs are never called.
  const [horizontal, setHorizontal] = useState(false);
  // ARREAR stamp popup on every heart-losing hit, with the voice line.
  const [arrear, setArrear] = useState<{ id: number; source: string; livesLeft: number } | null>(null);
  const arrearTimerRef = useRef(0);
  // Runner character: the uploaded friend photo (default) or the stickman.
  const [character, setCharacter] = useState<"friend" | "stick">(() => {
    try {
      return localStorage.getItem("404-runner-character") === "stick" ? "stick" : "friend";
    } catch {
      return "friend";
    }
  });

  // Boss lock system: no boss face is visible at the start. Each small boss
  // unlocks (face revealed on the start screen) once crossed, and the FINAL
  // BOSS stays locked until all six small bosses have been crossed.
  const [unlocked, setUnlocked] = useState<number[]>(() => {
    try {
      const raw = localStorage.getItem("404-runner-unlocked-bosses") ?? "[]";
      if (!saveIntact("404-runner-unlocked-bosses", raw)) return []; // tampered
      return cleanUnlockedBosses(JSON.parse(raw) as unknown);
    } catch {
      return [];
    }
  });
  const unlockedRef = useRef<number[]>(unlocked);
  const finalUnlocked = [1, 2, 3, 4, 5, 6].every((l) => unlocked.includes(l));
  function unlockBoss(slot: number) {
    if (unlockedRef.current.includes(slot)) return;
    const next = [...unlockedRef.current, slot];
    unlockedRef.current = next;
    setUnlocked(next);
    try {
      const raw = JSON.stringify(next);
      localStorage.setItem("404-runner-unlocked-bosses", raw);
      localStorage.setItem(
        "404-runner-unlocked-bosses::sig",
        saveChecksum("404-runner-unlocked-bosses", raw),
      );
    } catch {
      // Storage unavailable; unlocks just won't persist.
    }
  }
  // Slot 1-6 = the small bosses, slot 7 = the final boss.
  function bossSlot(level: number, final: boolean) {
    return final ? FINAL_BOSS_LEVEL : clamp(level, 1, BOSS_URLS.length);
  }

  // --- marketplace wallet, inventory, player name, daily challenge --------
  // All per-device (localStorage): each friend keeps their own vada wallet,
  // guns and skins, while the leaderboard itself is shared on the server.
  function loadJson<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      if (!saveIntact(key, raw)) return fallback; // tampered save resets
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }
  function saveJson(key: string, value: unknown) {
    try {
      const raw = JSON.stringify(value);
      localStorage.setItem(key, raw);
      localStorage.setItem(`${key}::sig`, saveChecksum(key, raw));
    } catch {
      // Storage unavailable; progress just won't persist.
    }
  }
  // --- terrain progression: NORMAL open, the rest locked Bike-Race style --
  // Completing a terrain (beating its secret final boss) unlocks the next.
  // Players who already beat the old merged campaign keep NORMAL completed.
  const [completedTerrains, setCompletedTerrainsState] = useState<TerrainId[]>(() => {
    const saved = loadJson<string[]>("404-runner-completed-terrains", []);
    // Terrains complete strictly in order — a later terrain without the
    // earlier ones is impossible and trimmed (same rule for everyone).
    const valid: TerrainId[] = [];
    for (const id of TERRAIN_ORDER) {
      if (!saved.includes(id)) break;
      valid.push(id);
    }
    if (valid.length === 0 && unlocked.includes(FINAL_BOSS_LEVEL)) return ["normal"];
    return valid;
  });
  const completedTerrainsRef = useRef<TerrainId[]>(completedTerrains);
  function setCompletedTerrains(v: TerrainId[]) {
    completedTerrainsRef.current = v;
    setCompletedTerrainsState(v);
    saveJson("404-runner-completed-terrains", v);
  }
  function terrainUnlocked(id: TerrainId, completed = completedTerrainsRef.current) {
    const prev = prevTerrain(id);
    return prev === null || completed.includes(prev);
  }
  const [selectedTerrain, setSelectedTerrainState] = useState<TerrainId>(() => {
    const saved = loadJson<string>("404-runner-terrain", "normal");
    const id = (TERRAIN_ORDER as string[]).includes(saved)
      ? (saved as TerrainId)
      : "normal";
    const prev = prevTerrain(id);
    return prev === null || completedTerrains.includes(prev) ? id : "normal";
  });
  const selectedTerrainRef = useRef<TerrainId>(selectedTerrain);
  const [lockMsg, setLockMsg] = useState("");
  function selectTerrain(id: TerrainId) {
    if (!terrainUnlocked(id)) {
      const def = TERRAINS[id];
      setLockMsg(`🔒 ${def.label} LOCKED — ${def.unlockText.toUpperCase()}`);
      sfx.locked();
      return;
    }
    setLockMsg("");
    selectedTerrainRef.current = id;
    setSelectedTerrainState(id);
    saveJson("404-runner-terrain", id);
    // Live preview: the menu background becomes the picked terrain.
    if (phaseRef.current === "ready") {
      gameRef.current.terrain = id;
      gameRef.current.lightningT = 0;
      const nextHud = { ...hudRef.current, terrain: id };
      hudRef.current = nextHud;
      setHud(nextHud);
    }
    sfx.select();
  }

  const [wallet, setWalletState] = useState<number>(() =>
    clampWallet(loadJson<number>("404-runner-wallet", 50)), // 50 vada welcome bonus
  );
  const walletRef = useRef(wallet);
  function setWallet(v: number) {
    const clean = clampWallet(v);
    walletRef.current = clean;
    setWalletState(clean);
    saveJson("404-runner-wallet", clean);
  }
  const [owned, setOwnedState] = useState<string[]>(() => {
    const saved = loadJson<string[]>("404-runner-owned", []);
    return [...new Set(["starter", "classic", ...cleanOwned(saved)])];
  });
  const ownedRef = useRef<string[]>(owned);
  function setOwned(v: string[]) {
    ownedRef.current = v;
    setOwnedState(v);
    saveJson("404-runner-owned", v);
  }
  const [equippedGun, setEquippedGunState] = useState<string>(() =>
    loadJson<string>("404-runner-gun", "starter"),
  );
  const [equippedSkin, setEquippedSkinState] = useState<string>(() =>
    loadJson<string>("404-runner-skin", "classic"),
  );
  function equipGun(id: string) {
    setEquippedGunState(id);
    saveJson("404-runner-gun", id);
  }
  function equipSkin(id: string) {
    setEquippedSkinState(id);
    saveJson("404-runner-skin", id);
  }
  const gunDef = GUNS.find((g) => g.id === equippedGun) ?? (GUNS[0] as GunDef);
  const skinDef = SKINS.find((sk) => sk.id === equippedSkin) ?? (SKINS[0] as SkinDef);
  const overlayOpenRef = useRef(false);
  const gunRef = useRef<GunDef>(gunDef);
  gunRef.current = gunDef;
  const skinRef = useRef<SkinDef>(skinDef);
  skinRef.current = skinDef;

  const [playerName, setPlayerNameState] = useState<string>(() =>
    loadJson<string>("404-runner-name", ""),
  );
  const playerNameRef = useRef(playerName);
  function setPlayerName(v: string) {
    const clean = v.slice(0, 16);
    playerNameRef.current = clean;
    setPlayerNameState(clean);
    saveJson("404-runner-name", clean);
  }

  const [tutorialDone, setTutorialDoneState] = useState<boolean>(() =>
    loadJson<boolean>("404-runner-tutorial-done", false),
  );
  const tutorialDoneRef = useRef(tutorialDone);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [tutorialStartsRun, setTutorialStartsRun] = useState(true);
  const [tutorialPractice, setTutorialPractice] = useState({
    jump: false,
    duck: false,
    fire: false,
  });

  // ---- Exact app opening flow, every launch ------------------------------
  // 1) "MADE WITH MAHANT GAME ENGINE" splash (Unity-style; the inline
  //    splash in index.html is the same screen, so first paint is already
  //    the engine splash while the bundle loads)
  // 2) App-style loading screen with a real progress bar (asset preload)
  // 3) Tutorial (SKIP or finish goes straight in; MAIN MENU escapes)
  // 4) Gameplay
  const [openingStage, setOpeningStage] = useState<"engine" | "loading" | "done">("engine");
  const openingRef = useRef(openingStage);
  openingRef.current = openingStage;
  const [loadPct, setLoadPct] = useState(0);
  const loadIntervalRef = useRef(0);
  const loadFinishTimerRef = useRef(0);

  function finishOpening() {
    if (openingRef.current === "done") return;
    window.clearInterval(loadIntervalRef.current);
    window.clearTimeout(loadFinishTimerRef.current);
    openingRef.current = "done";
    setOpeningStage("done");
    // Mandatory login gate sits between loading and the tutorial: signed-in
    // players go straight to the tutorial, everyone else must sign in first
    // (applyAuthUser opens the tutorial once login succeeds).
    if (accountUserRef.current) openTutorial(true);
    else pendingTutorialRef.current = true;
  }

  function startLoading() {
    if (openingRef.current !== "engine") return;
    openingRef.current = "loading";
    setOpeningStage("loading");
    const urls = [
      appIconUrl, friendRunnerUrl, vadaUrl,
      boss1Url, boss3Url, boss4Url, boss5Url, boss6Url, boss7Url,
    ];
    let loaded = 0;
    urls.forEach((u) => {
      const img = new Image();
      img.onload = () => { loaded += 1; };
      img.onerror = () => { loaded += 1; };
      img.src = u;
    });
    const started = performance.now();
    loadIntervalRef.current = window.setInterval(() => {
      const elapsed = performance.now() - started;
      const assetPct = (loaded / urls.length) * 100;
      // Bar moves with real asset progress, paced so it reads as loading;
      // it only completes when assets are in (or a hard cap passes).
      const pct = Math.min(99, Math.min(elapsed / 17, 18 + assetPct * 0.82));
      if (elapsed > 1750 && (loaded >= urls.length || elapsed > 4500)) {
        window.clearInterval(loadIntervalRef.current);
        setLoadPct(100);
        loadFinishTimerRef.current = window.setTimeout(finishOpening, 320);
      } else {
        setLoadPct(Math.floor(pct));
      }
    }, 50);
  }

  function skipOpening() {
    if (openingRef.current === "engine") startLoading();
    else if (openingRef.current === "loading") {
      setLoadPct(100);
      finishOpening();
    }
  }

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = window.setTimeout(startLoading, reduced ? 400 : 1550);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(
    () => () => {
      window.clearInterval(loadIntervalRef.current);
      window.clearTimeout(loadFinishTimerRef.current);
    },
    [],
  );
  const [marketOpen, setMarketOpen] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  overlayOpenRef.current =
    marketOpen || showScores || tutorialOpen || creditsOpen || openingStage !== "done";
  const [marketTab, setMarketTab] = useState<"guns" | "skins" | "power">("guns");
  const [cardMsg, setCardMsg] = useState("");

  interface DailyState { date: string; progress: number; claimed: boolean }
  const [daily, setDailyState] = useState<DailyState>(() => {
    const saved = loadJson<DailyState>("404-runner-daily", {
      date: todayStr(), progress: 0, claimed: false,
    });
    return saved.date === todayStr()
      ? saved
      : { date: todayStr(), progress: 0, claimed: false };
  });
  const dailyRef = useRef<DailyState>(daily);
  function setDaily(v: DailyState) {
    dailyRef.current = v;
    setDailyState(v);
    saveJson("404-runner-daily", v);
  }
  const dailyDef = dailyFor(todayStr());
  const dailyDone = daily.progress >= dailyDef.target;

  function buyOrEquip(kind: "gun" | "skin" | "power", id: string, price: number) {
    if (ownedRef.current.includes(id)) {
      if (kind === "gun") equipGun(id);
      if (kind === "skin") equipSkin(id);
      return;
    }
    if (walletRef.current < price) return;
    setWallet(walletRef.current - price);
    setOwned([...ownedRef.current, id]);
    if (kind === "gun") equipGun(id);
    if (kind === "skin") equipSkin(id);
    sfx.bossCrossed();
  }
  function claimDaily() {
    if (!dailyDone || dailyRef.current.claimed) return;
    setDaily({ ...dailyRef.current, claimed: true });
    setWallet(walletRef.current + dailyDef.reward);
    sfx.bossCrossed();
  }

  // --- account (Firebase Google sign-in + Firestore cloud save) ----------
  const [accountOpen, setAccountOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<"permissions" | "privacy" | "terms">("permissions");
  const [accountUser, setAccountUser] = useState<AccountUser | null>(null);
  const accountUserRef = useRef<AccountUser | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState("");
  // Mandatory-login gate state: checking a saved session on launch, and
  // whether the tutorial still has to open once login succeeds.
  const [authChecking, setAuthChecking] = useState(true);
  const [authInitFailed, setAuthInitFailed] = useState(false);
  const [showRedirectSignIn, setShowRedirectSignIn] = useState(false);
  const pendingTutorialRef = useRef(false);
  const authListenerRef = useRef(false);
  const [cloudTop, setCloudTop] = useState<Array<{ name: string; score: number; terrain: string }>>([]);
  const firebaseRef = useRef<{
    auth: unknown;
    db: unknown;
    provider: unknown;
    mods: Record<string, Record<string, (...args: never[]) => unknown> | undefined>;
  } | null>(null);
  const nativeAuthTimeoutRef = useRef(0);
  const firebaseReady = FIREBASE_CONFIG.apiKey.length > 10;
  overlayOpenRef.current =
    marketOpen || showScores || tutorialOpen || creditsOpen || accountOpen || legalOpen ||
    openingStage !== "done" || !accountUser;

  async function loadFirebase() {
    if (firebaseRef.current) return firebaseRef.current;
    if (!firebaseReady) {
      throw new Error(
        "Firebase Web API key missing — add it in FIREBASE_CONFIG to enable Google sign-in.",
      );
    }
    // Lazy-load the Firebase SDK only when the player uses the account, so
    // the game bundle and loading screen stay light.
    const dynImport = (u: string) =>
      import(u) as Promise<Record<string, (...args: never[]) => unknown>>;
    const base = "https://www.gstatic.com/firebasejs/10.14.1";
    const [appMod, authMod, fsMod] = await Promise.all([
      dynImport(`${base}/firebase-app.js`),
      dynImport(`${base}/firebase-auth.js`),
      dynImport(`${base}/firebase-firestore.js`),
    ]);
    const app = (appMod.initializeApp as (c: unknown) => unknown)(FIREBASE_CONFIG);
    // Session persistence chain: IndexedDB first (survives in the APK
    // WebView, where localStorage can be opaque under file://), then
    // localStorage, so returning players pass the mandatory login gate
    // automatically on web and in the APK.
    let auth: unknown;
    try {
      auth = (authMod.initializeAuth as (...a: unknown[]) => unknown)(app, {
        persistence: [authMod.indexedDBPersistence, authMod.browserLocalPersistence],
      });
    } catch {
      auth = (authMod.getAuth as (a: unknown) => unknown)(app);
      try {
        await (authMod.setPersistence as (...a: unknown[]) => Promise<unknown>)(
          auth,
          authMod.browserLocalPersistence,
        );
      } catch {
        // Persistence is best-effort; sign-in still works this session.
      }
    }
    const db = (fsMod.getFirestore as (a: unknown) => unknown)(app);
    // Provider pre-created during preload so the sign-in tap can call
    // signInWithPopup synchronously, inside the user gesture.
    const provider = new (authMod.GoogleAuthProvider as unknown as new () => {
      setCustomParameters: (p: Record<string, string>) => void;
    })();
    provider.setCustomParameters({ prompt: "select_account" });
    firebaseRef.current = {
      auth,
      db,
      provider,
      mods: { auth: authMod, fs: fsMod },
    };
    return firebaseRef.current;
  }

  function cloudSaveData() {
    // Only validated, in-cap values ever leave the device.
    return {
      name: playerNameRef.current.slice(0, 16),
      wallet: clampWallet(walletRef.current),
      owned: cleanOwned(ownedRef.current),
      equippedGun: gunRef.current.id,
      equippedSkin: skinRef.current.id,
      unlockedBosses: cleanUnlockedBosses(unlockedRef.current),
      completedTerrains: completedTerrainsRef.current,
      selectedTerrain: selectedTerrainRef.current,
      updatedAt: Date.now(),
    };
  }
  function firebaseErrorText(e: unknown): string {
    const code =
      e && typeof e === "object" && "code" in e ? String((e as { code: unknown }).code) : "";
    const host = typeof window !== "undefined" ? window.location.hostname : "";
    switch (code) {
      case "auth/unauthorized-domain":
        return `Google sign-in is ready, but this domain (${host || "current host"}) is not authorized yet. Add it in Firebase Console → Authentication → Settings → Authorized domains, then reopen the game and sign in.`;
      case "auth/popup-blocked":
      case "auth/operation-not-supported-in-this-environment":
        return "The Google sign-in popup was blocked by this browser/app. Tap the redirect sign-in button below instead.";
      case "auth/popup-closed-by-user":
      case "auth/cancelled-popup-request":
        return "Sign-in window closed before finishing. Tap Sign in with Google to try again.";
      case "auth/operation-not-allowed":
        return "Google sign-in is not enabled yet. Enable it in Firebase Console → Authentication → Sign-in method → Google.";
      case "auth/invalid-credential":
      case "auth/invalid-idp-response":
        return "Google sign-in token was rejected. In the APK this means the native sign-in must request the ID token for the Firebase web client ID (serverClientId). Tap Sign in with Google to try again.";
      case "auth/account-exists-with-different-credential":
        return "This email already has an account with a different sign-in method. Use that method, or sign in with a different Google account.";
      case "auth/network-request-failed":
        return "Network problem during sign-in. Check your connection and try again.";
      case "permission-denied":
        return "Signed in, but Firestore rules denied the cloud save. Allow signed-in players in Firestore Rules (users/{uid} + leaderboard/{uid}), then tap SYNC NOW. Local progress is safe.";
      case "unavailable":
        return "Cloud is unreachable right now (offline?). Local progress is safe — tap SYNC NOW when back online.";
      default: {
        const msg = e instanceof Error ? e.message : "";
        if (/failed to fetch|dynamically imported|network|load failed/i.test(msg)) {
          return "Could not reach the login service. Check your internet connection, then tap Sign in with Google again.";
        }
        return msg || "Something went wrong with sign-in. Tap Sign in with Google to try again.";
      }
    }
  }
  async function saveToCloud(): Promise<boolean> {
    const user = accountUserRef.current;
    if (!user || !firebaseRef.current) return false;
    try {
      const { db, mods } = firebaseRef.current;
      const fs = mods.fs as Record<string, ((...args: unknown[]) => unknown) | undefined>;
      const ref = (fs.doc as (...a: unknown[]) => unknown)(db, "users", user.uid);
      await (fs.setDoc as (...a: unknown[]) => Promise<unknown>)(ref, cloudSaveData(), { merge: true });
      return true;
    } catch {
      // Offline or rules issue: local save still holds everything.
      return false;
    }
  }
  // Manual save + reload round-trip so the player can verify cloud sync.
  async function syncNow() {
    const user = accountUserRef.current;
    if (!user) return;
    setAuthBusy(true);
    setAuthMsg("Syncing with Firestore…");
    try {
      await loadFirebase();
      const saved = await saveToCloud();
      if (!saved) {
        setAuthMsg(
          "Cloud save failed — check connection / Firestore rules, then tap SYNC NOW again. Local progress is safe.",
        );
        return;
      }
      await loadFromCloud(user);
    } catch (e) {
      setAuthMsg(firebaseErrorText(e));
    } finally {
      setAuthBusy(false);
    }
  }
  async function loadFromCloud(user: AccountUser) {
    if (!firebaseRef.current) return;
    try {
      const { db, mods } = firebaseRef.current;
      const fs = mods.fs as Record<string, ((...args: unknown[]) => unknown) | undefined>;
      let snap = (await (fs.getDoc as (...a: unknown[]) => Promise<unknown>)(
        (fs.doc as unknown as (...a: unknown[]) => unknown)(db, "users", user.uid),
      )) as { exists: () => boolean; data: () => Record<string, unknown> };
      if (!snap.exists()) {
        // Legacy migration: saves written before the path alignment live
        // at players/{uid}; load one if present (the save-back below
        // then writes it to users/{uid}, completing the migration).
        try {
          const legacy = (await (fs.getDoc as (...a: unknown[]) => Promise<unknown>)(
            (fs.doc as unknown as (...a: unknown[]) => unknown)(db, "players", user.uid),
          )) as { exists: () => boolean; data: () => Record<string, unknown> };
          if (legacy.exists()) snap = legacy;
        } catch {
          // Published rules deny players/ — no legacy save to migrate.
        }
      }
      if (snap.exists()) {
        const d = snap.data();
        // Merge, never lose progress — but cloud data is validated with
        // the same equal-for-all caps, so a hacked cloud doc grants
        // nothing beyond what honest play could earn.
        if (typeof d.wallet === "number") {
          setWallet(Math.max(walletRef.current, clampWallet(d.wallet)));
        }
        if (Array.isArray(d.owned)) {
          setOwned([...new Set([...ownedRef.current, ...cleanOwned(d.owned)])]);
        }
        if (Array.isArray(d.unlockedBosses)) {
          const merged = cleanUnlockedBosses([
            ...unlockedRef.current,
            ...cleanUnlockedBosses(d.unlockedBosses),
          ]);
          unlockedRef.current = merged;
          setUnlocked(merged);
          saveJson("404-runner-unlocked-bosses", merged);
        }
        if (Array.isArray(d.completedTerrains)) {
          const claimed = new Set<string>([
            ...completedTerrainsRef.current,
            ...(d.completedTerrains as string[]),
          ]);
          const merged: TerrainId[] = [];
          for (const id of TERRAIN_ORDER) {
            if (!claimed.has(id)) break; // strict order, no skipping
            merged.push(id);
          }
          setCompletedTerrains(merged);
        }
        if (typeof d.equippedGun === "string" && ownedRef.current.includes(d.equippedGun)) {
          equipGun(d.equippedGun);
        }
        if (typeof d.equippedSkin === "string" && ownedRef.current.includes(d.equippedSkin)) {
          equipSkin(d.equippedSkin);
        }
        if (typeof d.name === "string" && d.name && !playerNameRef.current) {
          setPlayerName(d.name);
        }
      }
      const saved = await saveToCloud();
      setAuthMsg(
        saved
          ? "Cloud save synced ✓ Wallet, unlocks and terrains restored."
          : "Cloud save loaded, but saving back failed — check Firestore rules, then tap SYNC NOW. Local progress is safe.",
      );
      void loadCloudTop();
    } catch (e) {
      setAuthMsg(firebaseErrorText(e));
    }
  }
  async function loadCloudTop() {
    if (!firebaseRef.current) return;
    try {
      const { db, mods } = firebaseRef.current;
      const fs = mods.fs as Record<string, ((...args: unknown[]) => unknown) | undefined>;
      const q = (fs.query as (...a: unknown[]) => unknown)(
        (fs.collection as (...a: unknown[]) => unknown)(db, "leaderboard"),
        (fs.orderBy as (...a: unknown[]) => unknown)("score", "desc"),
        (fs.limit as (...a: unknown[]) => unknown)(5),
      );
      const snap = (await (fs.getDocs as (...a: unknown[]) => Promise<unknown>)(q)) as {
        docs: Array<{ data: () => Record<string, unknown> }>;
      };
      setCloudTop(
        snap.docs.map((doc) => {
          const d = doc.data();
          return {
            name: typeof d.name === "string" ? d.name : "Runner",
            score: typeof d.score === "number" ? d.score : 0,
            terrain: typeof d.terrain === "string" ? d.terrain : "",
          };
        }),
      );
    } catch {
      // Leaderboard read is best-effort.
    }
  }
  async function submitCloudScore(score: number, bits: number, distance: number, terrain: TerrainId) {
    const user = accountUserRef.current;
    if (!user || !firebaseRef.current || score <= 0) return;
    if (!plausibleRun(score, bits, distance)) return; // impossible run, never posted
    try {
      const { db, mods } = firebaseRef.current;
      const fs = mods.fs as Record<string, ((...args: unknown[]) => unknown) | undefined>;
      // Published rules: leaderboard/{uid} is the player's own best-run
      // document (create/update own entry only) — keep the best score.
      const ref = (fs.doc as (...a: unknown[]) => unknown)(db, "leaderboard", user.uid);
      const existing = (await (fs.getDoc as (...a: unknown[]) => Promise<unknown>)(ref)) as {
        exists: () => boolean;
        data: () => Record<string, unknown>;
      };
      const prevBest =
        existing.exists() && typeof existing.data().score === "number"
          ? (existing.data().score as number)
          : 0;
      if (score <= prevBest) return;
      await (fs.setDoc as (...a: unknown[]) => Promise<unknown>)(ref, {
        uid: user.uid,
        name: (playerNameRef.current.trim() || user.name || "Runner").slice(0, 16),
        score,
        bits,
        distance,
        terrain,
        createdAt: Date.now(),
      });
      void loadCloudTop();
    } catch {
      // Server leaderboard already recorded the run.
    }
  }
  function applyAuthUser(u: {
    uid: string;
    displayName?: string | null;
    email?: string | null;
    photoURL?: string | null;
  } | null) {
    if (!u) {
      accountUserRef.current = null;
      setAccountUser(null);
      saveJson("404-runner-signed-in", false);
      return;
    }
    const user: AccountUser = {
      uid: u.uid,
      name: u.displayName ?? "",
      email: u.email ?? "",
      photo: u.photoURL ?? "",
    };
    accountUserRef.current = user;
    setAccountUser(user);
    setAuthChecking(false);
    setShowRedirectSignIn(false);
    saveJson("404-runner-signed-in", true);
    if (user.name && !playerNameRef.current) setPlayerName(user.name.slice(0, 16));
    void loadFromCloud(user);
    // Login gate passed during the opening flow: continue to the tutorial.
    if (pendingTutorialRef.current && openingRef.current === "done") {
      pendingTutorialRef.current = false;
      openTutorial(true);
    }
  }
  // Exchange a Google ID token (from the APK's native sign-in bridge or
  // a #idToken= deep-link return) for a Firebase session. This never
  // touches the authDomain handler page, so it works from file:// in
  // the APK WebView and on any web origin.
  async function signInWithGoogleIdToken(idToken: string, accessToken?: string) {
    window.clearTimeout(nativeAuthTimeoutRef.current);
    if (!idToken) {
      setAuthBusy(false);
      setAuthMsg("Google sign-in returned no token. Tap Sign in with Google to try again.");
      return;
    }
    setAuthBusy(true);
    setAuthMsg("Signing in with Google…");
    try {
      const fb = await loadFirebase();
      const authMod = fb.mods.auth as Record<string, (...args: unknown[]) => unknown>;
      const credential = (
        authMod.GoogleAuthProvider as unknown as {
          credential: (id: string, access?: string) => unknown;
        }
      ).credential(idToken, accessToken);
      const result = (await (authMod.signInWithCredential as (...a: unknown[]) => Promise<unknown>)(
        fb.auth,
        credential,
      )) as { user: Parameters<typeof applyAuthUser>[0] };
      applyAuthUser(result.user);
      setAuthMsg("");
      sfx.unlock();
    } catch (e) {
      setAuthMsg(firebaseErrorText(e));
    } finally {
      setAuthBusy(false);
    }
  }
  function handleNativeAuthError(message: string) {
    window.clearTimeout(nativeAuthTimeoutRef.current);
    setAuthBusy(false);
    setAuthMsg(
      message
        ? `Google sign-in did not finish: ${message}`
        : "Google sign-in was cancelled. Tap Sign in with Google to try again.",
    );
  }
  // Route picker — see the AUTH ROUTES note at FIREBASE_CONFIG. The
  // Firebase handler page is only ever launched from an authorized web
  // origin in a real browser; everywhere else it dead-ends on
  // "The requested action is invalid", which is the bug being fixed.
  function signInGoogle() {
    const env = authEnvironment();
    const bridge = nativeAuthBridge();
    if (bridge) {
      // APK WebView: native Google Sign-In sheet, token back via
      // window.__404AuthToken (registered in initAuth).
      setAuthBusy(true);
      setAuthMsg("Opening Google sign-in…");
      window.clearTimeout(nativeAuthTimeoutRef.current);
      nativeAuthTimeoutRef.current = window.setTimeout(() => {
        setAuthBusy(false);
        setAuthMsg("Google sign-in did not return. Check your connection and tap Sign in with Google again.");
      }, 120_000);
      try {
        bridge();
      } catch {
        handleNativeAuthError("the app could not open Google sign-in. Update the app and try again.");
      }
      return;
    }
    if (env.authorizedHost && !env.embeddedWebView) {
      void signInGooglePopup();
      return;
    }
    if (env.authorizedHost && env.embeddedWebView) {
      // Authorized origin inside a WebView (e.g. https://localhost):
      // popups have no window to open in, redirect stays in-page.
      void signInGoogleRedirect();
      return;
    }
    // Unauthorized origin / plain WebView without the native bridge:
    // launching Firebase's handler here is exactly what produced the
    // white "The requested action is invalid" page. Say what fixes it.
    setAuthBusy(false);
    setShowRedirectSignIn(false);
    setAuthMsg(
      env.protocol === "file:" || env.embeddedWebView
        ? "Google sign-in inside this app needs the updated APK with native Google sign-in — the web sign-in page cannot run inside the app WebView. Install the latest 404 Runner APK, then sign in. Your local progress is safe."
        : `Google sign-in cannot run on this domain (${env.host || "current host"}) yet. Add it in Firebase Console → Authentication → Settings → Authorized domains, or open the game on runner-63155.web.app, then sign in.`,
    );
  }
  async function signInGooglePopup() {
    setAuthBusy(true);
    setAuthMsg("");
    try {
      // SDK + provider are preloaded during the opening screens, so on
      // the normal path this call happens synchronously in the tap and
      // the popup is not blocked. Only a cold SDK load awaits first.
      const fb = firebaseRef.current ?? (await loadFirebase());
      const authMod = fb.mods.auth as Record<string, (...args: unknown[]) => unknown>;
      const result = (await (authMod.signInWithPopup as (...a: unknown[]) => Promise<unknown>)(
        fb.auth,
        fb.provider,
      )) as { user: Parameters<typeof applyAuthUser>[0] };
      applyAuthUser(result.user);
      setAuthMsg("");
      sfx.unlock();
    } catch (e) {
      const code =
        e && typeof e === "object" && "code" in e ? String((e as { code: unknown }).code) : "";
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        setShowRedirectSignIn(true);
      }
      setAuthMsg(firebaseErrorText(e));
    } finally {
      setAuthBusy(false);
    }
  }
  // Full-page redirect to Google and back — authorized web origins
  // only. getRedirectResult in initAuth picks the session up on return.
  async function signInGoogleRedirect() {
    const env = authEnvironment();
    if (!env.authorizedHost) {
      signInGoogle(); // explains instead of dead-ending on the handler
      return;
    }
    setAuthBusy(true);
    setAuthMsg("Redirecting to Google sign-in...");
    try {
      const fb = await loadFirebase();
      const authMod = fb.mods.auth as Record<string, (...args: unknown[]) => unknown>;
      await (authMod.signInWithRedirect as (...a: unknown[]) => Promise<unknown>)(
        fb.auth,
        fb.provider,
      );
    } catch (e) {
      setAuthMsg(firebaseErrorText(e));
      setAuthBusy(false);
    }
  }
  async function signOutAccount() {
    try {
      if (firebaseRef.current) {
        const authMod = firebaseRef.current.mods.auth as Record<
          string,
          (...args: unknown[]) => Promise<unknown>
        >;
        await (authMod.signOut as (...a: unknown[]) => Promise<unknown>)(firebaseRef.current.auth);
      }
    } catch {
      // Local sign-out below still applies.
    }
    applyAuthUser(null);
    setAccountOpen(false);
    setMarketOpen(false);
    setShowScores(false);
    setTutorialOpen(false);
    pendingTutorialRef.current = false;
    setPhase("ready");
    setAuthMsg("Signed out. Sign in again to enter the game.");
  }
  // Mandatory login: preload the Firebase SDK during the opening screens
  // (so the Google popup opens inside the tap gesture instead of being
  // blocked after a lazy-load delay), restore any saved session, and pick
  // up a redirect sign-in result. Runs for every player, every launch.
  async function initAuth() {
    setAuthChecking(true);
    setAuthInitFailed(false);
    // Native bridge callbacks (APK) + deep-link token return. Registered
    // before anything can tap sign-in, and kept for the app's lifetime.
    const w = window as unknown as {
      __404AuthToken?: (idToken: string, accessToken?: string) => void;
      __404AuthError?: (message: string) => void;
    };
    w.__404AuthToken = (idToken, accessToken) => {
      void signInWithGoogleIdToken(String(idToken ?? ""), accessToken);
    };
    w.__404AuthError = (message) => handleNativeAuthError(String(message ?? ""));
    if (!authListenerRef.current) {
      window.addEventListener("404-auth-token", (ev) => {
        const detail = (ev as CustomEvent<{ idToken?: string; accessToken?: string }>).detail;
        if (detail?.idToken) void signInWithGoogleIdToken(detail.idToken, detail.accessToken);
      });
    }
    // Deep-link / hosted-page return: #idToken=... (consumed + stripped
    // so the token never lingers in the URL or history).
    try {
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const hashToken = hash.get("idToken");
      if (hashToken) {
        try {
          window.history.replaceState(null, "", window.location.pathname + window.location.search);
        } catch {
          window.location.hash = "";
        }
        void signInWithGoogleIdToken(hashToken, hash.get("accessToken") ?? undefined);
      }
    } catch {
      // No token in the URL — normal launch.
    }
    const timeout = window.setTimeout(() => {
      if (!accountUserRef.current) {
        setAuthChecking(false);
        setAuthInitFailed(true);
        setAuthMsg(
          "Could not reach the login service. Check your internet connection, then tap RETRY CONNECTION.",
        );
      }
    }, 15000);
    try {
      const fb = await loadFirebase();
      const authMod = fb.mods.auth as Record<string, (...args: unknown[]) => unknown>;
      if (!authListenerRef.current) {
        authListenerRef.current = true;
        (authMod.onAuthStateChanged as (...a: unknown[]) => () => void)(
          fb.auth,
          (u: Parameters<typeof applyAuthUser>[0]) => {
            window.clearTimeout(timeout);
            setAuthChecking(false);
            setAuthInitFailed(false);
            applyAuthUser(u);
          },
        );
      }
      const redirectResult = (await (
        authMod.getRedirectResult as (...a: unknown[]) => Promise<unknown>
      )(fb.auth)) as { user: Parameters<typeof applyAuthUser>[0] } | null;
      if (redirectResult?.user) applyAuthUser(redirectResult.user);
    } catch (e) {
      window.clearTimeout(timeout);
      setAuthChecking(false);
      setAuthInitFailed(true);
      setAuthMsg(firebaseErrorText(e));
    }
  }
  useEffect(() => {
    void initAuth();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Debounced cloud save whenever progress changes while signed in.
  useEffect(() => {
    if (!accountUser) return;
    const t = window.setTimeout(() => void saveToCloud(), 1500);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accountUser, wallet, owned, equippedGun, equippedSkin, completedTerrains, unlocked, playerName]);

  const phaseRef = useRef<Phase>("ready");
  // Server-issued single-use run token (anti-cheat session proof).
  const runTokenRef = useRef<string>("");
  const gameRef = useRef<GameState>(freshGame(selectedTerrain));
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const sizeRef = useRef({ w: 800, h: 420, dpr: 1 });
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(false);
  const bestRef = useRef(0);
  const hudRef = useRef<Hud>(hud);
  const characterRef = useRef<"friend" | "stick">(character);
  type Sprite = HTMLImageElement | HTMLCanvasElement;
  const friendImgRef = useRef<Sprite | null>(null);
  const vadaImgRef = useRef<Sprite | null>(null);
  const bossImgRefs = useRef<Sprite[]>([]);
  const finalBossImgRef = useRef<Sprite | null>(null);
  const lastVoiceRef = useRef(0);
  const voiceCacheRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  // Dynamic resolution: steps render scale down if frames run long, back up
  // when there's headroom — buttery on low-end phones and PCs alike.
  const scaleStepRef = useRef(0);
  const frameEmaRef = useRef(16);
  const frameCountRef = useRef(0);
  const applySizeRef = useRef<() => void>(() => {});
  const lastPhaseDrawnRef = useRef<Phase>("ready");
  // Set on fullscreen / orientation changes so even a settled (paused or
  // game-over) frame repaints at the new size instead of leaving the black
  // fullscreen backdrop showing through a stale canvas.
  const forceDrawRef = useRef(false);
  const voiceNowRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    characterRef.current = character;
    try {
      localStorage.setItem("404-runner-character", character);
    } catch {
      // Storage unavailable; the choice just won't persist.
    }
  }, [character]);

  useEffect(() => {
    // Pre-scale every photo sprite ONCE to ~2x its display size (boss cards
    // also get their rounded corners baked in). Per frame the GPU then
    // blits small bitmaps instead of downscaling 480px photos + clipping.
    const loadSprite = (
      url: string,
      w: number,
      h: number,
      radius: number,
      set: (sp: Sprite) => void,
    ) => {
      const img = new Image();
      img.onload = () => {
        try {
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const x = c.getContext("2d");
          if (!x) return set(img);
          x.imageSmoothingQuality = "high";
          if (radius > 0) {
            x.beginPath();
            x.roundRect(0, 0, w, h, radius);
            x.clip();
          }
          x.drawImage(img, 0, 0, w, h);
          set(c);
        } catch {
          set(img);
        }
      };
      img.onerror = () => set(img);
      img.src = url;
      set(img);
    };
    loadSprite(friendRunnerUrl, 202, 210, 0, (sp) => (friendImgRef.current = sp));
    loadSprite(vadaUrl, 96, 96, 0, (sp) => (vadaImgRef.current = sp));
    BOSS_URLS.forEach((url, i) =>
      loadSprite(url, 290, 400, 34, (sp) => (bossImgRefs.current[i] = sp)),
    );
    loadSprite(finalBossUrl, 290, 400, 34, (sp) => (finalBossImgRef.current = sp));
  }, []);

  const best = scores.data?.best ?? 0;
  bestRef.current = best;

  function setPhase(p: Phase) {
    phaseRef.current = p;
    setPhaseState(p);
  }

  // --- sound ---------------------------------------------------------------
  // Professional procedural audio: one master chain (gain -> compressor ->
  // destination) so layered effects never clip, a shared noise buffer for
  // gunshots/thunder/ambience, and per-gun layered shots (crack + body +
  // mechanical action + tail). No audio assets, near-zero CPU between shots.
  const audioNodesRef = useRef<{
    master: GainNode;
    noise: AudioBuffer;
    ambience: { stop: () => void } | null;
    ambienceTerrain: TerrainId | null;
  } | null>(null);
  function audioCtx(): { ctx: AudioContext; master: GainNode; noise: AudioBuffer } | null {
    if (mutedRef.current) return null;
    try {
      if (!audioRef.current) {
        const AC =
          window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AC) return null;
        audioRef.current = new AC();
      }
      const ctx = audioRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      if (!audioNodesRef.current) {
        const master = ctx.createGain();
        master.gain.value = 0.9;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 8;
        comp.attack.value = 0.002;
        comp.release.value = 0.16;
        master.connect(comp).connect(ctx.destination);
        const len = ctx.sampleRate * 2;
        const noise = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noise.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.03 * white) / 1.03; // brown-ish tail baked in
          data[i] = white * 0.72 + last * 2.4;
        }
        audioNodesRef.current = { master, noise, ambience: null, ambienceTerrain: null };
      }
      return { ctx, master: audioNodesRef.current.master, noise: audioNodesRef.current.noise };
    } catch {
      return null;
    }
  }
  // One enveloped oscillator voice into the master chain.
  function tone(
    freq: number, dur: number, type: OscillatorType, vol: number,
    slideTo?: number, delay = 0,
  ) {
    const a = audioCtx();
    if (!a) return;
    const t0 = a.ctx.currentTime + delay;
    const osc = a.ctx.createOscillator();
    const gain = a.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(a.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }
  // One filtered noise burst (gun crack, thunder, splash, whoosh...).
  function noiseHit(opts: {
    dur: number; vol: number; type: BiquadFilterType;
    freq: number; freqEnd?: number; q?: number; delay?: number; rate?: number;
  }) {
    const a = audioCtx();
    if (!a) return;
    const t0 = a.ctx.currentTime + (opts.delay ?? 0);
    const src = a.ctx.createBufferSource();
    src.buffer = a.noise;
    src.loop = true;
    src.playbackRate.value = opts.rate ?? 1;
    const filter = a.ctx.createBiquadFilter();
    filter.type = opts.type;
    filter.frequency.setValueAtTime(opts.freq, t0);
    if (opts.freqEnd) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, opts.freqEnd), t0 + opts.dur);
    }
    filter.Q.value = opts.q ?? 0.8;
    const gain = a.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(opts.vol, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    src.connect(filter).connect(gain).connect(a.master);
    src.start(t0, Math.random() * 1.4);
    src.stop(t0 + opts.dur + 0.02);
  }
  // Clear recorded Tamil voice lines. One line at a time; casual lines are
  // throttled so they never talk over each other or turn cringe.
  function speak(voiceUrl: string, priority = false) {
    if (mutedRef.current) return;
    const now = performance.now();
    const current = voiceNowRef.current;
    const busy = !!current && !current.paused && !current.ended;
    if (!priority && (busy || now - lastVoiceRef.current < 1850)) return;
    try {
      let audio = voiceCacheRef.current.get(voiceUrl);
      if (!audio) {
        audio = new Audio(voiceUrl);
        audio.preload = "auto";
        voiceCacheRef.current.set(voiceUrl, audio);
      }
      if (busy && current && current !== audio) current.pause();
      audio.currentTime = 0;
      audio.volume = 1;
      voiceNowRef.current = audio;
      lastVoiceRef.current = now;
      void audio.play().catch(() => {
        // Autoplay blocked until a tap; the next line will play.
      });
    } catch {
      // No audio available; the game plays fine silent.
    }
  }
  function stopVoice() {
    try {
      voiceNowRef.current?.pause();
    } catch {
      // Nothing playing.
    }
  }
  // Terrain ambience bed: rain patter, snow wind, autumn breeze, normal
  // campus air. One looping filtered-noise voice, crossfaded per terrain.
  function startAmbience(terrain: TerrainId) {
    const a = audioCtx();
    if (!a || !audioNodesRef.current) return;
    if (audioNodesRef.current.ambienceTerrain === terrain && audioNodesRef.current.ambience) return;
    stopAmbience();
    const { ctx, master, noise } = a;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    if (terrain === "rain") {
      filter.type = "bandpass"; filter.frequency.value = 2400; filter.Q.value = 0.35;
      gain.gain.exponentialRampToValueAtTime(0.055, ctx.currentTime + 1.2);
      src.playbackRate.value = 1.15;
    } else if (terrain === "snow") {
      filter.type = "lowpass"; filter.frequency.value = 520; filter.Q.value = 0.6;
      gain.gain.exponentialRampToValueAtTime(0.075, ctx.currentTime + 1.4);
      src.playbackRate.value = 0.55;
    } else if (terrain === "autumn") {
      filter.type = "bandpass"; filter.frequency.value = 900; filter.Q.value = 0.5;
      gain.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 1.2);
      src.playbackRate.value = 0.8;
    } else {
      filter.type = "lowpass"; filter.frequency.value = 700; filter.Q.value = 0.4;
      gain.gain.exponentialRampToValueAtTime(0.022, ctx.currentTime + 1.2);
      src.playbackRate.value = 0.7;
    }
    // Slow LFO swell so the bed breathes like real weather.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = terrain === "rain" ? 0.23 : 0.11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = filter.frequency.value * 0.35;
    lfo.connect(lfoGain).connect(filter.frequency);
    src.connect(filter).connect(gain).connect(master);
    src.start();
    lfo.start();
    audioNodesRef.current.ambience = {
      stop: () => {
        try {
          gain.gain.cancelScheduledValues(ctx.currentTime);
          gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
          window.setTimeout(() => { try { src.stop(); lfo.stop(); } catch { /* done */ } }, 560);
        } catch { /* already stopped */ }
      },
    };
    audioNodesRef.current.ambienceTerrain = terrain;
  }
  function stopAmbience() {
    if (!audioNodesRef.current) return;
    audioNodesRef.current.ambience?.stop();
    audioNodesRef.current.ambience = null;
    audioNodesRef.current.ambienceTerrain = null;
  }
  function bossDrum(final = false) {
    const hits = final ? 4 : 3;
    for (let i = 0; i < hits; i++) {
      tone(88, 0.3, "sine", 0.22, 44, i * 0.2);
      noiseHit({ dur: 0.16, vol: 0.05, type: "lowpass", freq: 420, freqEnd: 120, delay: i * 0.2 });
    }
    if (final) noiseHit({ dur: 1.4, vol: 0.1, type: "lowpass", freq: 300, freqEnd: 55, delay: 0.1, rate: 0.5 });
  }
  // Layered gunshot: supersonic crack + muzzle body + action click + tail.
  // Every gun has its own voice; slight random detune stops machine-gun
  // fire from sounding like a looped sample.
  function gunshot(gunId: string) {
    const detune = 0.94 + Math.random() * 0.12;
    if (gunId === "kutta") {
      noiseHit({ dur: 0.09, vol: 0.16, type: "highpass", freq: 1500 * detune, freqEnd: 700 });
      noiseHit({ dur: 0.12, vol: 0.13, type: "bandpass", freq: 1900 * detune, freqEnd: 500, q: 0.7 });
      tone(330 * detune, 0.07, "triangle", 0.09, 120);
      noiseHit({ dur: 0.03, vol: 0.05, type: "highpass", freq: 4200, delay: 0.035 });
    } else if (gunId === "sotta") {
      noiseHit({ dur: 0.22, vol: 0.3, type: "lowpass", freq: 2600 * detune, freqEnd: 240 });
      noiseHit({ dur: 0.34, vol: 0.2, type: "lowpass", freq: 700, freqEnd: 90, rate: 0.7 });
      tone(120 * detune, 0.24, "sine", 0.26, 42);
      noiseHit({ dur: 0.05, vol: 0.07, type: "bandpass", freq: 900, q: 2.2, delay: 0.14 }); // pump rack
      noiseHit({ dur: 0.04, vol: 0.06, type: "bandpass", freq: 1300, q: 2.2, delay: 0.21 });
    } else if (gunId === "vada-cannon") {
      noiseHit({ dur: 0.18, vol: 0.26, type: "bandpass", freq: 1100 * detune, freqEnd: 220, q: 0.6 });
      tone(520 * detune, 0.2, "sawtooth", 0.05, 90);
      tone(150 * detune, 0.22, "sine", 0.22, 48);
      noiseHit({ dur: 0.3, vol: 0.1, type: "lowpass", freq: 500, freqEnd: 80, delay: 0.03, rate: 0.6 });
    } else {
      noiseHit({ dur: 0.13, vol: 0.22, type: "bandpass", freq: 2300 * detune, freqEnd: 420, q: 0.65 });
      noiseHit({ dur: 0.16, vol: 0.15, type: "lowpass", freq: 900, freqEnd: 140, rate: 0.85 });
      tone(210 * detune, 0.1, "triangle", 0.14, 70);
      noiseHit({ dur: 0.028, vol: 0.045, type: "highpass", freq: 5000, delay: 0.045 });
    }
  }
  const sfx = {
    jump: () => {
      noiseHit({ dur: 0.16, vol: 0.05, type: "bandpass", freq: 500, freqEnd: 1600, q: 1.4 });
      tone(420, 0.14, "sine", 0.045, 720);
    },
    doubleJump: () => {
      noiseHit({ dur: 0.18, vol: 0.055, type: "bandpass", freq: 700, freqEnd: 2200, q: 1.4 });
      tone(560, 0.16, "sine", 0.045, 990);
    },
    land: () => noiseHit({ dur: 0.09, vol: 0.07, type: "lowpass", freq: 520, freqEnd: 140 }),
    splash: (terrain: TerrainId) => {
      if (terrain === "snow") {
        noiseHit({ dur: 0.22, vol: 0.09, type: "bandpass", freq: 1800, freqEnd: 500, q: 0.8, rate: 0.8 });
      } else {
        noiseHit({ dur: 0.2, vol: 0.1, type: "bandpass", freq: 2600, freqEnd: 800, q: 0.7, rate: 1.2 });
        noiseHit({ dur: 0.12, vol: 0.05, type: "highpass", freq: 3800, delay: 0.04 });
      }
    },
    thunder: (distance01: number) => {
      // Crack first, rolling rumble after — delay/depth by storm distance.
      const delay = distance01 * 0.9;
      noiseHit({ dur: 0.28, vol: 0.24 - distance01 * 0.1, type: "highpass", freq: 900, freqEnd: 300, delay });
      noiseHit({ dur: 2.4, vol: 0.26 - distance01 * 0.08, type: "lowpass", freq: 420, freqEnd: 48, delay: delay + 0.05, rate: 0.42 });
      noiseHit({ dur: 1.6, vol: 0.12, type: "lowpass", freq: 180, freqEnd: 40, delay: delay + 0.35, rate: 0.35 });
      tone(52, 1.8, "sine", 0.12, 34, delay + 0.08);
    },
    select: () => {
      tone(660, 0.07, "triangle", 0.05);
      tone(990, 0.09, "triangle", 0.05, undefined, 0.055);
    },
    locked: () => {
      tone(196, 0.14, "square", 0.035, 147);
      noiseHit({ dur: 0.06, vol: 0.06, type: "bandpass", freq: 700, q: 3, delay: 0.02 });
      noiseHit({ dur: 0.06, vol: 0.05, type: "bandpass", freq: 520, q: 3, delay: 0.13 });
    },
    unlock: () => {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, "triangle", 0.08, undefined, i * 0.09));
      noiseHit({ dur: 0.5, vol: 0.05, type: "highpass", freq: 3000, freqEnd: 6000, delay: 0.05 });
    },
    vada: (combo = 1) => {
      const lift = Math.min(combo - 1, 8) * 70;
      tone(920 + lift, 0.09, "sine", 0.06, 1280 + lift);
      tone(1420 + lift, 0.1, "sine", 0.045, undefined, 0.055);
      if (combo >= 3) tone(1760 + lift, 0.12, "triangle", 0.05, undefined, 0.11);
    },
    cross: () => tone(700, 0.08, "triangle", 0.03, 940),
    shield: () => {
      tone(523, 0.12, "triangle", 0.065);
      tone(784, 0.16, "triangle", 0.065, undefined, 0.07);
      speak(voiceShield);
    },
    crash: () => {
      noiseHit({ dur: 0.4, vol: 0.2, type: "lowpass", freq: 1400, freqEnd: 120 });
      tone(160, 0.4, "triangle", 0.12, 52);
    },
    milestone: () => tone(784, 0.14, "triangle", 0.055, 1100),
    start: () => {
      tone(440, 0.12, "triangle", 0.055, 700);
      noiseHit({ dur: 0.25, vol: 0.04, type: "bandpass", freq: 600, freqEnd: 1800, q: 1.2 });
    },
    bossWarn: () => bossDrum(false),
    finalWarn: () => bossDrum(true),
    charge: () => {
      tone(320, 0.5, "sine", 0.085, 1560);
      tone(1046, 0.22, "triangle", 0.075, 1568, 0.16);
      tone(2093, 0.3, "sine", 0.05, undefined, 0.33);
      noiseHit({ dur: 0.5, vol: 0.045, type: "highpass", freq: 2400, freqEnd: 5200 });
    },
    bossCrossed: () => {
      tone(659, 0.14, "triangle", 0.075);
      tone(880, 0.16, "triangle", 0.075, undefined, 0.11);
      tone(1174, 0.22, "triangle", 0.08, undefined, 0.23);
    },
    shoot: (gunId = "starter") => gunshot(gunId),
    bossHit: () => {
      noiseHit({ dur: 0.07, vol: 0.1, type: "bandpass", freq: 1100, freqEnd: 350, q: 1 });
      tone(190, 0.06, "triangle", 0.05, 110);
    },
    crit: () => {
      tone(1240, 0.1, "triangle", 0.065, 1860);
      noiseHit({ dur: 0.12, vol: 0.12, type: "highpass", freq: 2600, freqEnd: 900 });
      tone(240, 0.09, "sine", 0.055, 120);
    },
    fireball: () => {
      noiseHit({ dur: 0.38, vol: 0.09, type: "bandpass", freq: 420, freqEnd: 1500, q: 1.1, rate: 0.8 });
      tone(280, 0.34, "sine", 0.05, 980);
    },
    hurt: () => {
      noiseHit({ dur: 0.18, vol: 0.14, type: "lowpass", freq: 1100, freqEnd: 200 });
      tone(330, 0.22, "triangle", 0.1, 110);
      tone(220, 0.26, "triangle", 0.09, 82, 0.09);
    },
    explode: () => {
      noiseHit({ dur: 0.7, vol: 0.3, type: "lowpass", freq: 2400, freqEnd: 70, rate: 0.65 });
      noiseHit({ dur: 1.1, vol: 0.18, type: "lowpass", freq: 500, freqEnd: 45, delay: 0.04, rate: 0.45 });
      tone(120, 0.55, "sine", 0.2, 38);
      tone(70, 0.5, "triangle", 0.14, 34, 0.06);
    },
  };

  // --- game flow -------------------------------------------------------------
  function scoreOf(g: GameState) {
    return Math.floor(g.dist / 22) + g.bits * 25 + g.bonus;
  }

  const ALL_VOICES = [
    voiceStart, voiceEscape, voiceVadaSapdu, voiceBossWarn, voiceTaunt1,
    voiceTaunt2, voiceTaunt3, voiceTaunt4, voiceTaunt5, voiceTaunt6,
    voiceBossCrossed, voiceFinalWarn, voiceFinalTaunt, voiceFinalCrossed,
    voiceGameOver, voiceGameOverBoss, voiceShield, voiceShieldSave, voiceSpeed, voiceArrear,
  ];
  function preloadVoices() {
    ALL_VOICES.forEach((url, i) => {
      if (voiceCacheRef.current.has(url)) return;
      setTimeout(() => {
        if (voiceCacheRef.current.has(url)) return;
        const audio = new Audio(url);
        audio.preload = "auto";
        voiceCacheRef.current.set(url, audio);
      }, i * 60);
    });
  }

  function beginRun(terrain: TerrainId = selectedTerrainRef.current) {
    preloadVoices();
    runTokenRef.current = "";
    void api
      .startRunSession({})
      .then((r) => {
        runTokenRef.current = r.token;
      })
      .catch(() => {
        // Offline: run still plays; score submit will report save error.
      });
    setTutorialOpen(false);
    setLockMsg("");
    selectedTerrainRef.current = terrain;
    setSelectedTerrainState(terrain);
    saveJson("404-runner-terrain", terrain);
    gameRef.current = freshGame(terrain);
    if (ownedRef.current.includes("shield-start")) gameRef.current.shield = true;
    setMarketOpen(false);
    setCardMsg("");
    const reset: Hud = {
      score: 0, bits: 0, distance: 0, speedLvl: 1,
      shield: ownedRef.current.includes("shield-start"),
      bossIn: BOSS_EVERY_M, bosses: 0, terrain,
      charge: false, combo: 0, lives: 3,
    };
    hudRef.current = reset;
    setHud(reset);
    setFinal(null);
    setArrear(null);
    setShowScores(false);
    setPhase("running");
    const def = TERRAINS[terrain];
    gameRef.current.texts.push({
      x: viewW() / 2, y: 112,
      text: `${def.icon} LEVEL ${def.level} · ${def.label} · ${def.difficulty}`,
      life: 0, color: def.color, big: true,
    });
    gameRef.current.texts.push({
      x: viewW() / 2, y: 146,
      text: def.desc.toUpperCase(),
      life: 0, color: "#ffffff", big: false,
    });
    sfx.start();
    startAmbience(terrain);
    speak(voiceStart, true);
  }

  function openTutorial(startAfter: boolean) {
    setTutorialStep(0);
    setTutorialPractice({ jump: false, duck: false, fire: false });
    setTutorialStartsRun(startAfter);
    setMarketOpen(false);
    setShowScores(false);
    setTutorialOpen(true);
  }

  function markTutorialDone() {
    tutorialDoneRef.current = true;
    setTutorialDoneState(true);
    saveJson("404-runner-tutorial-done", true);
  }

  function finishTutorial() {
    markTutorialDone();
    setTutorialOpen(false);
    if (tutorialStartsRun) beginRun();
  }

  function tutorialToMenu() {
    markTutorialDone();
    setTutorialOpen(false);
  }

  function skipTutorial() {
    markTutorialDone();
    setTutorialOpen(false);
    if (tutorialStartsRun) beginRun();
  }

  function nextTutorial() {
    if (tutorialStep < 4) setTutorialStep(tutorialStep + 1);
    else finishTutorial();
  }

  function backTutorial() {
    setTutorialStep(Math.max(0, tutorialStep - 1));
  }

  function startRun() {
    if (!accountUserRef.current) return; // mandatory login gate
    if (!tutorialDoneRef.current) {
      openTutorial(true);
      return;
    }
    beginRun();
  }

  function goToMenu() {
    stopAmbience();
    gameRef.current = freshGame(selectedTerrainRef.current);
    if (ownedRef.current.includes("shield-start")) gameRef.current.shield = true;
    const reset: Hud = {
      score: 0, bits: 0, distance: 0, speedLvl: 1,
      shield: ownedRef.current.includes("shield-start"),
      bossIn: BOSS_EVERY_M, bosses: 0, terrain: selectedTerrainRef.current,
      charge: false, combo: 0, lives: 3,
    };
    hudRef.current = reset;
    setHud(reset);
    setFinal(null);
    setArrear(null);
    setShowScores(false);
    setMarketOpen(false);
    setCardMsg("");
    setPhase("ready");
  }

  function pauseToggle() {
    if (phaseRef.current === "running") {
      gameRef.current.fireHeld = false;
      gameRef.current.ducking = false;
      setPhase("paused");
    } else if (phaseRef.current === "paused") setPhase("running");
  }

  function doJump() {
    const g = gameRef.current;
    if (phaseRef.current === "ready") return startRun();
    if (phaseRef.current === "over" || phaseRef.current === "won") {
      if (performance.now() - g.deadAt > 700) startRun();
      return;
    }
    if (phaseRef.current !== "running") return;
    g.jumpBuffer = 0.12;
  }

  function setDuck(down: boolean) {
    gameRef.current.ducking = down;
  }

  function setFire(down: boolean) {
    const g = gameRef.current;
    g.fireHeld = down && phaseRef.current === "running";
    if (g.fireHeld) g.fireCd = Math.min(g.fireCd, 0.001); // first shot is instant
  }

  // Push the current game numbers into React (throttled in update(), forced
  // on damage / heal so the hearts react the instant something happens).
  function syncHud() {
    const g = gameRef.current;
    const next: Hud = {
      score: scoreOf(g),
      bits: g.bits,
      distance: Math.floor(g.dist / 50),
      speedLvl: 1 + Math.floor((g.speed - START_SPEED) / 78),
      shield: g.shield,
      bossIn: g.completed
        ? 0
        : g.boss && !g.boss.defeated
          ? 0
          : Math.max(0, g.nextBossAt - Math.floor(g.dist / 50)),
      bosses: g.bossesCrossed,
      terrain: g.terrain,
      charge: g.chargeT > 0,
      combo: g.combo,
      lives: g.lives,
    };
    const prev = hudRef.current;
    if (
      next.score !== prev.score || next.bits !== prev.bits ||
      next.distance !== prev.distance || next.speedLvl !== prev.speedLvl ||
      next.shield !== prev.shield || next.bossIn !== prev.bossIn ||
      next.bosses !== prev.bosses || next.terrain !== prev.terrain ||
      next.charge !== prev.charge ||
      next.combo !== prev.combo || next.lives !== prev.lives
    ) {
      hudRef.current = next;
      setHud(next);
    }
  }

  // One hit = one heart (shield absorbs it instead). Three hearts total;
  // the run only ends when the last heart is gone.
  function damagePlayer(source: string) {
    const g = gameRef.current;
    if (phaseRef.current !== "running" || g.completed || g.invuln > 0) return;
    if (g.shield) {
      g.shield = false;
      g.invuln = 1.3;
      g.shake = Math.max(g.shake, 8);
      g.glitch = Math.max(g.glitch, 0.25);
      g.texts.push({
        x: playerX() + 26, y: GROUND_Y - g.playerY - 96,
        text: "SHIELD DOWN", life: 0, color: CYAN, big: false,
      });
      burst(playerX(), GROUND_Y - g.playerY - 52, 24, [CYAN, "#ffffff"], 340, "star");
      ring(playerX(), GROUND_Y - g.playerY - 52, 72, CYAN, false, 0.5);
      sfx.crash();
      speak(voiceShieldSave, true);
      syncHud();
      return;
    }
    g.lives -= 1;
    // ARREAR DA DEII — stamp screen + voice on every heart-losing hit,
    // with a brief slow-mo so the popup lands like a result announcement.
    g.hitStop = Math.max(g.hitStop, 0.45);
    window.clearTimeout(arrearTimerRef.current);
    setArrear({ id: performance.now(), source, livesLeft: Math.max(0, g.lives) });
    arrearTimerRef.current = window.setTimeout(() => setArrear(null), 1550);
    speak(voiceArrear, true);
    g.combo = 0;
    g.comboT = 0;
    g.damageFlash = 1;
    g.shake = Math.max(g.shake, 11);
    g.glitch = Math.max(g.glitch, 0.3);
    burst(playerX(), GROUND_Y - g.playerY - 52, 28, [RED, "#ff7a3c", "#ffffff"], 380, "star");
    if (g.lives <= 0) {
      syncHud();
      gameOver();
      return;
    }
    g.invuln = 1.6;
    g.texts.push({
      x: playerX() + 30, y: GROUND_Y - g.playerY - 104,
      text: `${source}  -1 ♥`, life: 0, color: "#ff5c5c", big: true,
    });
    sfx.hurt();
    syncHud();
  }

  // Gunfire finished the boss: explosion, slow-mo, bonus, unlock, +1 heart.
  function defeatBoss(boss: Boss) {
    const g = gameRef.current;
    if (boss.defeated) return;
    boss.defeated = true;
    boss.defeatT = 0;
    boss.hp = 0;
    g.bossesCrossed += 1;
    g.hitStop = 0.38;
    const wasFinalLocked = ![1, 2, 3, 4, 5, 6].every((l) =>
      unlockedRef.current.includes(l),
    );
    unlockBoss(bossSlot(boss.level, boss.final));
    const justUnlockedFinal =
      wasFinalLocked &&
      [1, 2, 3, 4, 5, 6].every((l) => unlockedRef.current.includes(l));
    const bonus = boss.final ? FINAL_BONUS : BOSS_BONUS;
    g.bonus += bonus;
    if (boss.final) {
      // The campaign ends here: clear every remaining hazard, stop firing,
      // and let the victory sequence run. No next boss is ever scheduled.
      g.completed = true;
      g.victoryT = 0;
      g.fireHeld = false;
      g.ducking = false;
      g.invuln = Math.max(g.invuln, 3);
      g.obstacles = [];
      g.bullets = [];
      g.spawnIn = Number.POSITIVE_INFINITY;
    }
    const healed = g.lives < 3;
    if (healed) g.lives += 1;
    g.texts.push({
      x: viewW() / 2,
      y: 96,
      text: boss.final
        ? `🏆 GAME COMPLETE  +${bonus}`
        : justUnlockedFinal
          ? `🔓 FINAL BOSS UNLOCKED  +${bonus}`
          : `💥 BOSS DOWN  +${bonus}`,
      life: 0,
      color: AMBER,
      big: true,
    });
    if (healed) {
      g.texts.push({
        x: playerX() + 34, y: GROUND_Y - g.playerY - 108,
        text: "+1 ♥ LIFE", life: 0, color: "#ff7ab0", big: false,
      });
    }
    // Every fireball still in the air pops with him.
    for (const fb of g.fireballs) {
      burst(fb.x, fb.y, 14, ["#ff7a3c", AMBER, "#ffffff"], 300, "star");
    }
    g.fireballs = [];
    const cx = boss.x + boss.w / 2;
    const cy = GROUND_Y - boss.h / 2;
    burst(cx, cy, boss.final ? 90 : 60, ["#ff7a3c", AMBER, MAGENTA, CYAN, "#ffffff"], 520, "star");
    burst(cx, cy - 40, 34, [RED, "#ffd54d", "#ffffff"], 380);
    ring(cx, cy, boss.final ? 230 : 175, AMBER, false, 0.75);
    ring(cx, cy, boss.final ? 150 : 110, "#ff7a3c", false, 0.55);
    burst(viewW() * 0.3, 90, 26, [AMBER, "#ffffff", MAGENTA], 380, "star");
    burst(viewW() * 0.72, 70, 26, [CYAN, "#ffffff", AMBER], 380, "star");
    g.shake = Math.max(g.shake, boss.final ? 13 : 9);
    sfx.explode();
    sfx.bossCrossed();
    speak(boss.final ? voiceFinalCrossed : voiceBossCrossed, true);
    syncHud();
  }

  function finishRun(completed: boolean) {
    const g = gameRef.current;
    if (g.runSettled) return;
    g.runSettled = true;
    const score = scoreOf(g);
    const distance = Math.floor(g.dist / 50);
    g.deadAt = performance.now();
    g.fireHeld = false;
    g.ducking = false;
    setPhase(completed ? "won" : "over");
    if (completed) {
      g.shake = Math.max(g.shake, 6);
      g.glitch = Math.max(g.glitch, 0.16);
      burst(viewW() * 0.28, 110, 42, [AMBER, MAGENTA, CYAN, "#ffffff"], 460, "star");
      burst(viewW() * 0.72, 90, 42, [AMBER, "#39ff88", CYAN, "#ffffff"], 460, "star");
      ring(viewW() / 2, GROUND_Y + 4, 190, AMBER, true, 0.8);
      sfx.bossCrossed();
    } else {
      g.shake = 14;
      g.glitch = 0.45;
      sfx.crash();
      // No game-over voice here: the final hit already shouted ARREAR DA DEII.
      burst(playerX() + g.slideX, GROUND_Y - g.playerY - 22, 34, [RED, MAGENTA, CYAN, "#ffffff"]);
    }
    // Marketplace pay-out: high vada collection rate, +15 per boss, and a
    // real completion bonus. Prices are tuned to this earning rate.
    const completionBonus = completed ? COMPLETION_VADA_BONUS : 0;
    const earned = g.bits + g.bossesCrossed * BOSS_WALLET_BONUS + completionBonus;
    if (earned > 0) setWallet(walletRef.current + earned);
    // Daily challenge progress from this run
    const today = todayStr();
    const cur = dailyRef.current.date === today
      ? dailyRef.current
      : { date: today, progress: 0, claimed: false };
    const def = dailyFor(today);
    const gain =
      def.kind === "vada" ? g.bits :
      def.kind === "distance" ? distance :
      def.kind === "bosses" ? g.bossesCrossed : score;
    setDaily({ ...cur, progress: cur.progress + gain });
    let unlockedNext: TerrainId | null = null;
    if (completed) {
      const next = nextTerrain(g.terrain);
      if (next && !terrainUnlocked(next)) unlockedNext = next;
      if (!completedTerrainsRef.current.includes(g.terrain)) {
        setCompletedTerrains([...completedTerrainsRef.current, g.terrain]);
      }
      if (unlockedNext) {
        selectedTerrainRef.current = unlockedNext;
        setSelectedTerrainState(unlockedNext);
        saveJson("404-runner-terrain", unlockedNext);
      }
    }
    stopAmbience();
    if (unlockedNext) window.setTimeout(() => sfx.unlock(), 650);
    setFinal({
      score,
      bits: g.bits,
      distance,
      bosses: g.bossesCrossed,
      earned,
      completed,
      terrain: g.terrain,
      unlockedNext,
      completionBonus,
      isBest: score > bestRef.current && score > 0,
      rank: null,
      saveError: false,
    });
    if (score > 0) {
      void submitCloudScore(score, g.bits, distance, g.terrain);
      submit.mutate({
        score, bits: g.bits, distance,
        name: playerNameRef.current.trim() || "Runner",
        token: runTokenRef.current,
      });
    }
  }

  function gameOver() {
    finishRun(false);
  }

  function completeGame() {
    finishRun(true);
  }

  // Shareable score card: a polished PNG of the run (score, stats, gun,
  // skin, watermark) saved to the device, ready to post anywhere.
  function downloadScoreCard() {
    if (!final) return;
    try {
      const c = document.createElement("canvas");
      c.width = 1080;
      c.height = 1350;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const bg = ctx.createLinearGradient(0, 0, 0, 1350);
      bg.addColorStop(0, "#0a1030");
      bg.addColorStop(0.55, "#141a3d");
      bg.addColorStop(1, "#2a0f2e");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, 1080, 1350);
      // Neon frame + glow dots
      ctx.strokeStyle = "#00e5ff";
      ctx.lineWidth = 6;
      ctx.strokeRect(36, 36, 1008, 1278);
      ctx.strokeStyle = "rgba(255,46,136,0.8)";
      ctx.lineWidth = 2;
      ctx.strokeRect(54, 54, 972, 1242);
      for (let i = 0; i < 70; i++) {
        ctx.globalAlpha = 0.25 + hash(i * 3.7) * 0.6;
        ctx.fillStyle = ["#00e5ff", "#ff2e88", "#ffc400", "#ffffff"][i % 4] ?? "#fff";
        ctx.beginPath();
        ctx.arc(hash(i * 7.1) * 1080, hash(i * 9.3) * 1350, 2 + hash(i * 5.9) * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = "center";
      ctx.fillStyle = final.completed ? "#ffc400" : "#ff2e88";
      ctx.font = '800 34px "JetBrains Mono", monospace';
      ctx.fillText(
        final.completed ? `🏆 ${TERRAINS[final.terrain].label} COMPLETE // FINAL BOSS DOWN` : "ERROR 404 // PSG COLLEGE RUN",
        540,
        150,
      );
      ctx.fillStyle = "#ffffff";
      ctx.font = '800 118px "JetBrains Mono", monospace';
      ctx.fillText("404 RUNNER", 540, 272);
      ctx.fillStyle = "#8df3ff";
      ctx.font = '800 44px "JetBrains Mono", monospace';
      ctx.fillText((playerNameRef.current.trim() || "RUNNER").toUpperCase(), 540, 356);
      ctx.fillStyle = "#8b93b8";
      ctx.font = '700 30px "JetBrains Mono", monospace';
      ctx.fillText("SCORE", 540, 472);
      ctx.fillStyle = "#00e5ff";
      ctx.font = '800 168px "JetBrains Mono", monospace';
      ctx.fillText(final.score.toLocaleString(), 540, 622);
      if (final.isBest) {
        ctx.fillStyle = "#ffc400";
        ctx.font = '800 40px "JetBrains Mono", monospace';
        ctx.fillText("★ NEW BEST ★", 540, 696);
      }
      // Stats grid
      const stats: Array<[string, string, string]> = [
        ["VADA", `×${final.bits}`, "#ffc400"],
        ["DISTANCE", `${final.distance}m`, "#ffffff"],
        ["BOSSES DOWN", `${final.bosses}`, "#ff7ab0"],
      ];
      stats.forEach(([label, value, color], i) => {
        const x = 220 + i * 320;
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.beginPath();
        // roundRect is missing on older webviews; plain rect keeps the
        // score card (and the frame loop) alive there.
        if (typeof ctx.roundRect === "function") ctx.roundRect(x - 140, 756, 280, 176, 24);
        else ctx.rect(x - 140, 756, 280, 176);
        ctx.fill();
        ctx.fillStyle = "#8b93b8";
        ctx.font = '700 27px "JetBrains Mono", monospace';
        ctx.fillText(label, x, 818);
        ctx.fillStyle = color;
        ctx.font = '800 64px "JetBrains Mono", monospace';
        ctx.fillText(value, x, 892);
      });
      ctx.fillStyle = "#c7d2f5";
      ctx.font = '700 36px "JetBrains Mono", monospace';
      ctx.fillText(`${gunRef.current.icon} ${gunRef.current.name}  ·  ${skinRef.current.icon} ${skinRef.current.name}`, 540, 1036);
      ctx.fillStyle = "#ff9eb0";
      ctx.font = '800 38px "JetBrains Mono", monospace';
      ctx.fillText(
        final.completed
          ? `${TERRAINS[final.terrain].icon} ${TERRAINS[final.terrain].label} CLEARED · 7/7 BOSSES`
          : `${TERRAINS[final.terrain].icon} ${TERRAINS[final.terrain].label} · FINAL BOSS AT 1400m`,
        540,
        1108,
      );
      ctx.fillStyle = "rgba(255,255,255,0.75)";
      ctx.font = '800 32px "JetBrains Mono", monospace';
      ctx.fillText("MADE BY MAHANT · 404 LAB TECH", 540, 1236);
      c.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "404-runner-score-card.png";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        setCardMsg("Score card saved — post it anywhere! 🎴");
      }, "image/png");
    } catch {
      setCardMsg("Score card failed on this device.");
    }
  }

  function burst(
    x: number,
    y: number,
    n: number,
    colors: string[],
    spread = 320,
    shape: Particle["shape"] = "rect",
  ) {
    const g = gameRef.current;
    if (g.particles.length > 100) g.particles.splice(0, g.particles.length - 100);
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const v = rand(spread * 0.25, spread);
      g.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 120,
        life: 0,
        maxLife: rand(0.35, 0.95),
        color: colors[Math.floor(Math.random() * colors.length)] ?? CYAN,
        size: shape === "star" ? rand(4, 8) : rand(2, 5.5),
        shape,
      });
    }
  }
  function ring(x: number, y: number, maxR: number, color: string, flat = false, dur = 0.45) {
    const g = gameRef.current;
    if (g.rings.length > 14) g.rings.shift();
    g.rings.push({ x, y, life: 0, maxLife: dur, maxR, color, flat });
  }

  // Scale so the track is always at least 580 units wide — a wide,
  // landscape-style field of view even in portrait, so obstacles and bosses
  // are seen early and the game plays easy and smooth.
  function viewScale() {
    const { w, h } = sizeRef.current;
    return Math.min(h / VIEW_H, w / 580);
  }
  function viewW() {
    return sizeRef.current.w / Math.max(viewScale(), 0.01);
  }
  function playerX() {
    return clamp(viewW() * 0.16, 64, 180);
  }

  // --- simulation ------------------------------------------------------------
  function spawnObstacle(g: GameState) {
    const metres = g.dist / 50;
    const kinds: ObstacleKind[] = ["book", "book", "block", "spike"];
    if (metres > 60) kinds.push("paper", "paper", "book");
    if (metres > 120) kinds.push("drone", "drone");
    if (metres > 260) kinds.push("rack", "paper");
    if (metres > 500) kinds.push("drone", "rack", "book");
    const kind = kinds[Math.floor(Math.random() * kinds.length)] ?? "block";
    const x = viewW() + 80;
    let ob: Obstacle;
    if (kind === "block") ob = { x, w: rand(38, 56), h: rand(42, 68), kind, seed: Math.random(), passed: false, hp: 3, maxHp: 3, hitT: 0 };
    else if (kind === "spike") ob = { x, w: rand(48, 78), h: 30, kind, seed: Math.random(), passed: false, hp: 999, maxHp: 999, hitT: 0 };
    else if (kind === "drone") ob = { x, w: 60, h: 32, kind, seed: Math.random(), passed: false, hp: 2, maxHp: 2, hitT: 0 };
    else if (kind === "book") ob = { x, w: rand(46, 56), h: rand(52, 62), kind, seed: Math.random(), passed: false, hp: 2, maxHp: 2, hitT: 0 };
    else if (kind === "paper") ob = { x, w: 54, h: 44, kind, seed: Math.random(), passed: false, hp: 1, maxHp: 1, hitT: 0 };
    else ob = { x, w: 42, h: 96, kind, seed: Math.random(), passed: false, hp: 4, maxHp: 4, hitT: 0 };
    g.obstacles.push(ob);

    // High vada rate: almost every obstacle carries a long 8-vada reward
    // line (arcing over ground obstacles, low under drones/papers), plus the
    // occasional shield. Market prices are tuned to this generous rate.
    const roll = Math.random();
    if (!g.shield && metres > 180 && roll < 0.07) {
      g.pickups.push({ x: x + ob.w / 2, y: GROUND_Y - 120, kind: "shield", taken: false, phase: rand(0, 6) });
    } else if (roll < 0.94) {
      const n = 8;
      for (let i = 0; i < n; i++) {
        const fx = x - 86 + i * ((ob.w + 172) / (n - 1));
        const arc = Math.sin((i / (n - 1)) * Math.PI);
        const y =
          kind === "drone" || kind === "paper"
            ? GROUND_Y - 20
            : GROUND_Y - ob.h - 30 - arc * 38;
        g.pickups.push({ x: fx, y, kind: "vada", taken: false, phase: rand(0, 6) });
      }
    }
    g.spawnIn =
      (clamp(g.speed * rand(0.98, 1.5), 380, 1180) + ob.w) *
      TERRAINS[g.terrain].spawnMul;
  }

  function playerRect(g: GameState) {
    const ducking = g.ducking && g.playerY <= 0;
    const w = ducking ? 48 : 34;
    const h = ducking ? 26 : 46;
    return { x: playerX() + g.slideX - w / 2, y: GROUND_Y - g.playerY - h, w, h, ducking };
  }

  function obstacleRect(ob: Obstacle, t: number) {
    if (ob.kind === "drone") {
      const bob = Math.sin(t * 5 + ob.seed * 9) * 4;
      return { x: ob.x, y: GROUND_Y - 86 + bob, w: ob.w, h: ob.h };
    }
    if (ob.kind === "book") {
      // The book literally jumps at you — time your jump or shoot it mid-hop.
      const hop = Math.max(0, Math.sin(t * 3.4 + ob.seed * 10));
      const lift = Math.pow(hop, 1.6) * 38;
      return { x: ob.x, y: GROUND_Y - ob.h - lift, w: ob.w, h: ob.h };
    }
    if (ob.kind === "paper") {
      // Semester exam paper fluttering at head height — duck or tear it.
      const sway = Math.sin(t * 2.6 + ob.seed * 8) * 9;
      return { x: ob.x, y: GROUND_Y - 94 + sway, w: ob.w, h: ob.h };
    }
    return { x: ob.x, y: GROUND_Y - ob.h, w: ob.w, h: ob.h };
  }

  // Where the gun barrel ends, in view units — bullets and the muzzle
  // flash both start exactly here, whatever character / pose is showing.
  function gunTip(g: GameState) {
    const ducking = g.ducking && g.playerY <= 0;
    const friend = characterRef.current === "friend";
    const baseY = GROUND_Y - g.playerY;
    const id = gunRef.current.id;
    const extra = id === "sotta" ? 7 : id === "vada-cannon" ? 5 : id === "kutta" ? 3 : 0;
    if (ducking)
      return { x: playerX() + g.slideX + (friend ? 50 : 48) + extra, y: baseY - (friend ? 29 : 20) };
    return { x: playerX() + g.slideX + (friend ? 56 : 46) + extra, y: baseY - (friend ? 66 : 35) };
  }

  // The boss lobs a fireball on a readable arc at where the runner is right
  // now — jump or duck after the throw and it sails past. The final boss
  // throws a triple spread. You can also shoot fireballs out of the air.
  function throwFireballs(boss: Boss) {
    const g = gameRef.current;
    const ox = boss.x + 6;
    const oy = GROUND_Y - boss.h + 60;
    const pr = playerRect(g);
    const tx = pr.x + pr.w / 2;
    const ty = pr.y + pr.h / 2;
    // Difficulty climbs every boss: fireballs fly faster and bigger, LV4+
    // throws doubles, and the one final boss throws a triple spread.
    const flight =
      (boss.final ? 0.8 : Math.max(0.76, 1.04 - boss.level * 0.04)) *
      (boss.enraged ? 0.88 : 1);
    const vx = (tx - ox) / flight;
    const vy = (ty - oy) / flight - 0.5 * 560 * flight;
    const shots = boss.final ? [-130, 0, 130] : boss.level >= 4 ? [-78, 78] : [0];
    for (const spread of shots) {
      if (g.fireballs.length >= 7) break;
      g.fireballs.push({
        x: ox, y: oy, vx, vy: vy + spread,
        r: boss.final ? 18 : 14.5 + boss.level * 0.8, life: 0, spin: rand(0, 6),
      });
    }
    boss.recoil = Math.max(boss.recoil, 9);
    burst(ox, oy, 12, ["#ff7a3c", AMBER, "#ffffff"], 220, "star");
    sfx.fireball();
  }

  function update(dt: number) {
    const g = gameRef.current;
    const phase = phaseRef.current;
    // Boss-kill slow-mo: the whole world eases for a heartbeat.
    if (g.hitStop > 0) {
      g.hitStop -= dt;
      dt *= 0.22;
    }
    g.damageFlash = Math.max(0, g.damageFlash - dt * 1.7);
    g.muzzleT = Math.max(0, g.muzzleT - dt);
    g.recoilT = Math.max(0, g.recoilT - dt);
    // Gun-hold spring: recoil is simulated, not keyframed — each shot kicks
    // the spring and it settles with a natural overshoot. Aim lags the body
    // the same way, so the hold breathes instead of snapping.
    {
      const stiff = 210;
      const damp = 17;
      g.gunKickV += (-g.gunKick * stiff - g.gunKickV * damp) * dt;
      g.gunKick = clamp(g.gunKick + g.gunKickV * dt, -0.4, 1.6);
      const aimTarget =
        (g.ducking && g.playerY <= 0 ? 0.03 : -0.02) +
        (g.playerY <= 0 && !g.ducking ? Math.sin(g.runPhase) * 0.028 : 0) +
        (g.playerY > 0 ? clamp(g.vy / 9000, -0.14, 0.12) : 0) +
        Math.sin(g.t * 1.7) * 0.006; // breathing sway
      g.gunAim += (aimTarget - g.gunAim) * Math.min(1, dt * 14);
    }
    // Rain lightning: random strikes flash the sky and crack thunder a
    // beat later (distance delay), like a real storm over the campus.
    if (g.terrain === "rain" && phase === "running") {
      g.lightningT = Math.max(0, g.lightningT - dt);
      g.lightningIn -= dt;
      if (g.lightningIn <= 0) {
        g.lightningIn = rand(3.5, 9);
        g.lightningT = 0.32;
        g.lightningSeed = Math.random() * 1000;
        sfx.thunder(rand(0.15, 0.85));
      }
    } else {
      g.lightningT = Math.max(0, g.lightningT - dt);
    }
    g.t += dt;
    g.shake = Math.max(0, g.shake - dt * 34);
    g.glitch = Math.max(0, g.glitch - dt);
    g.glitchTimer -= dt;
    if (g.glitchTimer <= 0) {
      g.glitch = Math.max(g.glitch, 0.12);
      g.glitchTimer = rand(2.8, 6);
    }

    // Particles and floating text always animate, even on overlays.
    for (const p of g.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 900 * dt;
    }
    for (let i = g.particles.length - 1; i >= 0; i--) {
      const pt = g.particles[i];
      if (pt && pt.life >= pt.maxLife) g.particles.splice(i, 1);
    }
    for (const tx of g.texts) {
      tx.life += dt;
      tx.y -= (tx.big ? 26 : 52) * dt;
    }
    for (const r of g.rings) r.life += dt;
    for (let i = g.rings.length - 1; i >= 0; i--) {
      const r = g.rings[i];
      if (r && r.life >= r.maxLife) g.rings.splice(i, 1);
    }
    for (const d of g.trail) {
      d.life += dt;
      d.x -= (phase === "running" ? g.speed * 0.55 : 60) * dt;
    }
    for (let i = g.trail.length - 1; i >= 0; i--) {
      const d = g.trail[i];
      if (d && d.life >= 0.32) g.trail.splice(i, 1);
    }
    g.landT = Math.max(0, g.landT - dt);
    g.spinT = Math.max(0, g.spinT - dt);
    for (let i = g.texts.length - 1; i >= 0; i--) {
      const tx = g.texts[i];
      if (tx && tx.life >= (tx.big ? 1.4 : 0.8)) g.texts.splice(i, 1);
    }

    if (phase === "ready") {
      g.dist += 130 * dt; // idle scroll behind the title
      g.runPhase += dt * 11;
      return;
    }
    if (phase !== "running") return;

    // Separate terrain mode: the terrain picked in the menu is the whole
    // run, start to final boss. It never switches by distance.
    const terrain = TERRAINS[g.terrain];

    // During a boss fight the world slows to an arena jog: the boss holds
    // the right side throwing fireballs while you shoot him down. Outside
    // fights, terrain controls the real scroll speed (rain = slow).
    const fighting = !!g.boss && !g.boss.defeated;
    const scrollSpeed = fighting
      ? g.boss?.entered
        ? 85
        : 190
      : g.speed * terrain.speedMul;
    if (!fighting && !g.completed) {
      g.speed = Math.min(MAX_SPEED, g.speed + 7.5 * terrain.accelMul * dt);
    }
    g.dist += scrollSpeed * dt;
    g.runPhase += dt * (10 + scrollSpeed / 46);
    g.slipMsgT = Math.max(0, g.slipMsgT - dt);
    g.invuln = Math.max(0, g.invuln - dt);
    g.beamT = Math.max(0, g.beamT - dt);
    g.chargeT = Math.max(0, g.chargeT - dt);
    g.comboT = Math.max(0, g.comboT - dt);
    if (g.comboT <= 0) g.combo = 0;
    // Afterimage trail while airborne, charged or at high speed.
    g.trailT -= dt;
    if (g.trailT <= 0 && (g.playerY > 6 || g.chargeT > 0 || g.speed > 600)) {
      g.trailT = 0.028;
      if (g.trail.length > 16) g.trail.shift();
      g.trail.push({ x: playerX() + g.slideX, y: GROUND_Y - g.playerY, life: 0 });
    }

    // Milestones
    const score = scoreOf(g);
    const milestone = Math.floor(score / 500);
    if (milestone > g.milestone) {
      g.milestone = milestone;
      g.texts.push({
        x: viewW() / 2,
        y: 110,
        text: "SPEED UP",
        life: 0,
        color: MAGENTA,
        big: true,
      });
      g.glitch = Math.max(g.glitch, 0.18);
      burst(viewW() / 2, 70, 30, [MAGENTA, CYAN, AMBER, "#ffffff"], 420, "star");
      ring(viewW() / 2, 96, 130, MAGENTA, false, 0.6);
      sfx.milestone();
      if (milestone % 2 === 0) speak(voiceSpeed);
    }

    // Boss every 200m: warn 30m early, then the friend-photo boss stomps in.
    // LV1–LV6 lead to the one FINAL BOSS at 1400m; after him the game ends.
    const metres = g.dist / 50;
    // Every 100m a yellow beam falls from the sky and charges the runner:
    // +50 points, a golden aura, and vada magnet for a couple of seconds.
    if (metres >= g.nextChargeAt) {
      g.nextChargeAt += 100;
      g.beamT = 1.15;
      g.chargeT = 2.2;
      g.bonus += 50;
      g.texts.push({
        x: playerX() + 30,
        y: 138,
        text: "⚡ CHARGED  +50",
        life: 0,
        color: AMBER,
        big: true,
      });
      burst(playerX(), GROUND_Y - g.playerY - 60, 26, [AMBER, "#ffe27a", "#ffffff"], 300, "star");
      ring(playerX(), GROUND_Y + 6, 120, AMBER, true, 0.65);
      sfx.charge();
    }
    const nextLevel = Math.round(g.nextBossAt / BOSS_EVERY_M);
    const nextIsFinal = nextLevel === FINAL_BOSS_LEVEL;
    const bossScheduleActive = !g.completed && nextLevel <= FINAL_BOSS_LEVEL;
    if (bossScheduleActive && !g.boss && !g.bossWarned && metres >= g.nextBossAt - 30) {
      g.bossWarned = true;
      g.texts.push({
        x: viewW() / 2,
        y: 84,
        text: nextIsFinal
          ? `👑 FINAL BOSS · ${g.nextBossAt}m`
          : `★ BOSS LV${nextLevel} INCOMING · ${g.nextBossAt}m`,
        life: 0,
        color: nextIsFinal ? AMBER : RED,
        big: true,
      });
      g.glitch = Math.max(g.glitch, 0.3);
      if (nextIsFinal) {
        sfx.finalWarn();
        speak(voiceFinalWarn, true);
      } else {
        sfx.bossWarn();
        speak(voiceBossWarn, true);
      }
    }
    if (bossScheduleActive && !g.boss && metres >= g.nextBossAt) {
      const level = nextLevel;
      const final = nextIsFinal;
      // Six regular friends in order; the final boss is his own photo.
      const regularIdx = clamp(level - 1, 0, BOSS_URLS.length - 1);
      const tauntLine = final
        ? FINAL_TAUNT
        : (BOSS_TAUNTS[regularIdx % BOSS_TAUNTS.length] ?? FINAL_TAUNT);
      // Every boss is a real step up, and each terrain toughens them again:
      // NORMAL final 150 → SNOW final ~218 HP for the high-power guns.
      const maxHp = Math.round(
        (final ? 150 : 20 + level * 14) * TERRAINS[g.terrain].bossHpMul,
      );
      g.boss = {
        x: viewW() + 150,
        w: final ? 142 : 104 + level * 3,
        h: final ? 196 : 142 + level * 4,
        level,
        final,
        taunt: tauntLine.text,
        defeated: false,
        defeatT: 0,
        hp: maxHp,
        maxHp,
        ghostHp: maxHp,
        entered: false,
        throwT: 1.15,
        hitT: 0,
        recoil: 0,
        enraged: false,
      };
      // Clear the arena ahead so the boss fight is fair.
      g.obstacles = g.obstacles.filter((ob) => ob.x < playerX() + 240);
      g.pickups = g.pickups.filter((pk) => pk.x < playerX() + 240);
      g.spawnIn = Math.max(g.spawnIn, 1500);
      speak(tauntLine.voice, true);
    }
    if (g.boss) {
      const boss = g.boss;
      boss.hitT = Math.max(0, boss.hitT - dt);
      boss.recoil = Math.max(0, boss.recoil - dt * 46);
      // HP-bar ghost eases down behind the real bar after each hit.
      if (boss.ghostHp > boss.hp) {
        boss.ghostHp = Math.max(boss.hp, boss.ghostHp - dt * boss.maxHp * 0.55);
      }
      if (boss.defeated) {
        boss.defeatT += dt;
        boss.x -= (scrollSpeed + 170) * dt; // topples away behind you
        if (boss.final) {
          g.victoryT += dt;
          if (g.victoryT >= 1.25) {
            g.boss = null;
            completeGame();
            return;
          }
        } else if (boss.x + boss.w < -180) {
          g.boss = null;
          g.nextBossAt += BOSS_EVERY_M;
          g.bossWarned = false;
          g.spawnIn = Math.max(g.spawnIn, 620);
        }
      } else {
        // Arena anchor on the right side of the screen.
        const anchor = clamp(
          viewW() - boss.w - 34,
          playerX() + 290,
          Math.max(playerX() + 290, viewW() - boss.w - 16),
        );
        if (!boss.entered) {
          boss.x -= (560 + boss.level * 28) * dt; // stomps in faster each level
          if (boss.x <= anchor) {
            boss.x = anchor;
            boss.entered = true;
            boss.throwT = Math.min(boss.throwT, 0.95);
            g.shake = Math.max(g.shake, boss.final ? 8 : 5);
            ring(boss.x + boss.w / 2, GROUND_Y + 6, 110, boss.final ? AMBER : MAGENTA, true, 0.55);
            burst(boss.x + boss.w / 2, GROUND_Y - 4, 18, ["#8a7a5c", "#5b6b9e", "#ffffff"], 260, "circle");
          }
        } else {
          // Holds the arena, swaying and recoiling from bullet hits,
          // throwing fireballs on a timer (faster when enraged).
          boss.x = anchor + Math.sin(g.t * (1.5 + boss.level * 0.14)) * (8 + boss.level) + boss.recoil;
          boss.throwT -= dt;
          if (boss.throwT <= 0) {
            throwFireballs(boss);
            const baseThrow =
              (boss.final
                ? 1.24
                : Math.max(1.12, 2.38 - boss.level * 0.17)) *
              TERRAINS[g.terrain].bossThrowMul;
            boss.throwT =
              baseThrow * (boss.enraged ? 0.72 : 1) + rand(0, 0.24);
          }
        }
      }
    }

    // Player physics. Rain/snow use a spring-damper slide: landing and
    // ducking push the runner forward, and weak grip makes recovery slow.
    const grounded = g.playerY <= 0;
    const slideTarget =
      grounded && g.ducking && terrain.slip > 0 ? terrain.slip * 44 : 0;
    const slideSpring = terrain.slideSpring;
    const slideDamping = terrain.slideDamping;
    g.slideV += ((slideTarget - g.slideX) * slideSpring - g.slideV * slideDamping) * dt;
    g.slideX = clamp(g.slideX + g.slideV * dt, -18, 72);
    if (g.slideX >= 72 && g.slideV > 0) g.slideV = 0;
    g.coyote = grounded ? 0.09 : Math.max(0, g.coyote - dt);
    g.jumpBuffer = Math.max(0, g.jumpBuffer - dt);
    if (g.jumpBuffer > 0) {
      if (grounded || g.coyote > 0) {
        g.vy =
          JUMP_V * terrain.jumpMul * (ownedRef.current.includes("boots") ? 1.09 : 1);
        if (terrain.slip > 0) g.slideV += terrain.slip * 58; // skids on take-off
        g.jumps = 1;
        g.jumpBuffer = 0;
        g.coyote = 0;
        sfx.jump();
        burst(playerX(), GROUND_Y - 2, 9, [CYAN, "#5b6b9e", "#ffffff"], 170, "circle");
        ring(playerX(), GROUND_Y + 4, 52, CYAN, true, 0.38);
      } else if (g.jumps < 2) {
        g.vy =
          DOUBLE_JUMP_V *
          terrain.jumpMul *
          (ownedRef.current.includes("boots") ? 1.09 : 1);
        g.jumps = 2;
        g.jumpBuffer = 0;
        sfx.doubleJump();
        g.spinT = 0.45; // full flip!
        burst(playerX(), GROUND_Y - g.playerY, 16, [MAGENTA, CYAN, "#ffffff"], 230, "star");
        ring(playerX(), GROUND_Y - g.playerY - 30, 62, MAGENTA, false, 0.45);
      }
    }
    const gravity = g.ducking && !grounded ? GRAVITY * terrain.fastFallMul : GRAVITY;
    g.vy -= gravity * dt;
    g.vy = Math.max(g.vy, -1700);
    g.playerY += g.vy * dt;
    if (g.playerY <= 0) {
      if (!grounded && g.vy < -420) {
        g.landT = 0.18; // squash on landing
        const landX = playerX() + g.slideX;
        if (terrain.slip > 0.3) {
          g.slideV += terrain.slip * clamp(Math.abs(g.vy) / 6.2, 95, 185);
          burst(
            landX,
            GROUND_Y - 3,
            18,
            terrain.id === "rain" ? ["#57c8ff", "#dff6ff", "#ffffff"] : ["#ffffff", "#dff6ff", CYAN],
            260,
            "circle",
          );
          if (g.slipMsgT <= 0) {
            g.slipMsgT = 2.4;
            g.texts.push({
              x: landX + 34,
              y: GROUND_Y - 104,
              text: terrain.id === "rain" ? "🌧️ SLIPPERY!" : "❄️ ICE SLIDE!",
              life: 0,
              color: terrain.color,
              big: false,
            });
          }
          sfx.splash(terrain.id);
        } else {
          burst(
            landX, GROUND_Y - 2, 12,
            terrain.id === "autumn"
              ? ["#ff9f2e", "#c96f2e", "#ffffff"]
              : ["#8fe388", "#cbb98f", "#ffffff"],
            210, "circle",
          );
          sfx.land();
        }
        ring(landX, GROUND_Y + 5, 64, terrain.color, true, 0.4);
      }
      g.playerY = 0;
      g.vy = 0;
      g.jumps = 0;
    }
    // Running dust
    if (g.playerY <= 0 && Math.random() < dt * 14) {
      g.particles.push({
        x: playerX() + g.slideX - 14,
        y: GROUND_Y - 3,
        vx: -scrollSpeed * 0.35,
        vy: rand(-46, -8),
        life: 0,
        maxLife: rand(0.25, 0.5),
        color: terrain.palette.dust,
        size: rand(2, 4),
        shape: "circle",
      });
    }

    // Spawning and movement (no fresh obstacles while a boss is on stage)
    g.spawnIn -= scrollSpeed * dt;
    if (g.spawnIn <= 0) {
      if (g.completed) g.spawnIn = Number.POSITIVE_INFINITY;
      else if (g.boss && !g.boss.defeated) g.spawnIn = 300;
      else spawnObstacle(g);
    }
    for (const ob of g.obstacles) {
      ob.x -= scrollSpeed * dt;
      ob.hitT = Math.max(0, ob.hitT - dt);
      // Crossing an obstacle: Tamil funny sound + floating line.
      if (!ob.passed && ob.x + ob.w < playerX() - 16) {
        ob.passed = true;
        g.crossCount += 1;
        sfx.cross();
        burst(playerX() + 20, GROUND_Y - g.playerY - 60, 10, [AMBER, CYAN, "#ffffff"], 240, "star");
        g.texts.push({
          x: playerX() + 44,
          y: GROUND_Y - g.playerY - 96,
          text: "Thappuchitan da kuttaiyan!",
          life: 0,
          color: g.crossCount % 2 === 0 ? "#ffffff" : "#ffd54d",
          big: false,
        });
        // The escape dialogue, voice-throttled so it never overlaps itself.
        speak(voiceEscape);
      }
    }
    for (let i = g.obstacles.length - 1; i >= 0; i--) {
      const ob = g.obstacles[i];
      if (ob && ob.x + ob.w <= -90) g.obstacles.splice(i, 1);
    }
    for (let i = g.pickups.length - 1; i >= 0; i--) {
      const pk = g.pickups[i];
      if (!pk) continue;
      pk.prevX = pk.x;
      pk.x -= scrollSpeed * dt;
      if (pk.taken || pk.x <= -60) g.pickups.splice(i, 1);
    }

    // Pickups — accurate + efficient: magnet state hoisted out of the
    // loop, far pickups skipped in O(1), and collection uses a SWEPT
    // segment test (pickup motion relative to player motion) against the
    // vada's visible bobbing position, so a fast line at low fps can
    // never tunnel past the runner uncollected.
    const pr = playerRect(g);
    const pcx = pr.x + pr.w / 2;
    const pcy = pr.y + pr.h / 2;
    const prevPcx = g.prevPcx || pcx;
    const prevPcy = g.prevPcy || pcy;
    g.prevPcx = pcx;
    g.prevPcy = pcy;
    const magnetR = g.chargeT > 0 ? 250 : ownedRef.current.includes("magnet") ? 212 : 0;
    const magnetR2 = magnetR * magnetR;
    for (const pk of g.pickups) {
      if (pk.taken) continue;
      const pkY = pk.y + Math.sin(g.t * 4 + pk.phase) * 3.5; // visible bob
      let dx = pcx - pk.x;
      if (dx > magnetR + 70 || dx < -(magnetR + 70)) continue; // far: skip
      let dy = pcy - pkY;
      // Vada Magnet / sky-beam charge: strong homing with a minimum pull
      // speed so vada always reaches you before scrolling past.
      if (magnetR > 0 && pk.kind === "vada" && dx * dx + dy * dy < magnetR2) {
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const step = Math.max(dist * Math.min(1, dt * (g.chargeT > 0 ? 10 : 7.5)), 560 * dt);
        const move = Math.min(dist, step);
        pk.x += (dx / dist) * move;
        pk.y += (dy / dist) * move;
        dx = pcx - pk.x;
        dy = pcy - (pk.y + Math.sin(g.t * 4 + pk.phase) * 3.5);
      }
      const collectR = pk.kind === "vada" ? 48 : 46;
      // Swept test: distance from player centre to the pickup's relative
      // path this step (prev -> now), plus an expanded body-box test.
      const rx0 = (pk.prevX ?? pk.x) - prevPcx;
      const ry0 = pkY - prevPcy;
      const rx1 = -dx;
      const ry1 = -dy;
      const segX = rx1 - rx0;
      const segY = ry1 - ry0;
      const segLen2 = segX * segX + segY * segY;
      const tt = segLen2 > 0 ? Math.max(0, Math.min(1, -(rx0 * segX + ry0 * segY) / segLen2)) : 0;
      const nearX = rx0 + segX * tt;
      const nearY = ry0 + segY * tt;
      const sweptHit = nearX * nearX + nearY * nearY < collectR * collectR;
      const bodyHit =
        Math.abs(dx) < pr.w / 2 + 20 && pkY > pr.y - 18 && pkY < pr.y + pr.h + 14;
      if (sweptHit || bodyHit) {
        pk.taken = true;
        if (pk.kind === "vada") {
          g.bits += 1;
          g.combo += 1;
          g.comboT = 2.6;
          const extra = Math.min(g.combo - 1, 10) * 5;
          g.bonus += extra;
          // Fewer, clearer popups during a long line (less clutter, less
          // per-frame text/particle cost); score is always credited.
          if (g.combo <= 2 || g.combo % 3 === 0) {
            g.texts.push({
              x: pk.x,
              y: pkY - 22,
              text:
                g.combo >= 3
                  ? `COMBO ×${g.combo}  +${25 + extra}`
                  : "+25",
              life: 0,
              color: g.combo >= 3 ? "#ff9ec4" : AMBER,
              big: g.combo >= 5,
            });
          }
          burst(pk.x, pkY, 9, [AMBER, "#e8a33d", "#fff3c4", "#ffffff"], 260, "star");
          ring(pk.x, pkY, 50, AMBER, false, 0.4);
          sfx.vada(g.combo);
          // "Sooda vada sapduu!" — throttled inside speak() during vada lines.
          speak(voiceVadaSapdu);
        } else {
          g.shield = true;
          g.texts.push({ x: pk.x, y: pkY - 20, text: "SHIELD ON", life: 0, color: CYAN, big: false });
          burst(pk.x, pkY, 16, [CYAN, "#ffffff"], 300, "star");
          ring(pk.x, pkY, 66, CYAN, false, 0.5);
          sfx.shield();
        }
      }
    }

    // --- gunfire ---------------------------------------------------------
    g.fireCd -= dt;
    if (g.fireHeld && g.fireCd <= 0) {
      const gun = gunRef.current;
      g.fireCd = gun.rate * (g.chargeT > 0 ? 0.65 : 1);
      const tip = gunTip(g);
      for (let pellet = 0; pellet < gun.pellets; pellet++) {
        const spreadVy =
          gun.pellets > 1
            ? (pellet - (gun.pellets - 1) / 2) * (gun.spread / Math.max(1, gun.pellets - 1)) * 2
            : rand(-gun.spread / 2, gun.spread / 2);
        g.bullets.push({
          x: tip.x, y: tip.y,
          vx: 1180, vy: spreadVy,
          life: 0,
          power: gun.dmg * (g.chargeT > 0 ? 2 : 1),
          color: gun.color,
          crit: gun.crit,
        });
      }
      g.muzzleT = 0.055;
      g.recoilT = 0.12;
      if (g.particles.length < 100) {
        g.particles.push({
          x: tip.x + 8, y: tip.y - 3,
          vx: rand(40, 90), vy: rand(-46, -18),
          life: 0, maxLife: rand(0.3, 0.5),
          color: "rgba(220,228,240,0.55)", size: rand(5, 8), shape: "circle",
        });
      }
      // Kick the hold spring by gun weight (sotta thumps, kutta buzzes).
      g.gunKickV +=
        gun.id === "sotta" ? 9.5 : gun.id === "vada-cannon" ? 7.5 : gun.id === "kutta" ? 3.2 : 3.6;
      // Spent shell casing flicks out and falls.
      if (g.particles.length < 105) {
        g.particles.push({
          x: tip.x - 16, y: tip.y - 4,
          vx: rand(-70, -30), vy: rand(-190, -130),
          life: 0, maxLife: 0.55, color: AMBER, size: 3, shape: "rect",
        });
      }
      sfx.shoot(gun.id);
    }

    // Collisions (forgiving hitboxes)
    const hit = { x: pr.x + 7, y: pr.y + 5, w: pr.w - 14, h: pr.h - 7 };

    // Bullets: shoot fireballs down, blast obstacles, and chew the boss HP.
    for (let i = g.bullets.length - 1; i >= 0; i--) {
      const b = g.bullets[i];
      if (!b) continue;
      b.life += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let spent = b.life > 1.25 || b.x > viewW() + 60;
      // Tracer sparkle trail
      if (!spent && g.particles.length < 105 && Math.random() < 0.55) {
        g.particles.push({
          x: b.x - 12, y: b.y + rand(-2, 2),
          vx: -140, vy: rand(-24, 24),
          life: 0, maxLife: 0.22,
          color: b.color, size: 2.4, shape: "circle",
        });
      }
      if (!spent) {
        // Intercept a fireball mid-air
        for (let j = g.fireballs.length - 1; j >= 0; j--) {
          const fb = g.fireballs[j];
          if (!fb) continue;
          const dx = b.x - fb.x;
          const dy = b.y - fb.y;
          if (dx * dx + dy * dy < (fb.r + 10) * (fb.r + 10)) {
            g.fireballs.splice(j, 1);
            g.bonus += 10;
            burst(fb.x, fb.y, 22, ["#ff7a3c", AMBER, "#ffffff"], 340, "star");
            ring(fb.x, fb.y, 58, "#ff7a3c", false, 0.42);
            g.texts.push({
              x: fb.x, y: fb.y - 26, text: "FIREBALL DOWN +10",
              life: 0, color: "#ffb74d", big: false,
            });
            sfx.bossHit();
            spent = true;
            break;
          }
        }
      }
      if (!spent && g.boss && !g.boss.defeated) {
        const boss = g.boss;
        const br = { x: boss.x + 6, y: GROUND_Y - boss.h + 6, w: boss.w - 12, h: boss.h - 12 };
        if (b.x > br.x && b.x < br.x + br.w && b.y > br.y && b.y < br.y + br.h) {
          const crit = Math.random() < b.crit;
          const dmg = b.power * (crit ? 3 : 1);
          boss.hp -= dmg;
          boss.hitT = 0.14;
          boss.recoil = Math.min(15, boss.recoil + (crit ? 9 : 4.5));
          burst(b.x, b.y, crit ? 20 : 11, ["#ffd54d", "#ff7a3c", "#ffffff"], crit ? 380 : 280, "star");
          g.texts.push({
            x: b.x - 8, y: b.y - 20,
            text: crit ? `CRIT -${dmg}` : `-${dmg}`,
            life: 0, color: crit ? "#ffd54d" : "#ffffff", big: crit,
          });
          if (crit) sfx.crit();
          else sfx.bossHit();
          if (!boss.enraged && boss.hp > 0 && boss.hp <= boss.maxHp * (0.3 + Math.min(boss.level, 7) * 0.02)) {
            boss.enraged = true;
            boss.throwT = Math.min(boss.throwT, 0.55);
            g.texts.push({
              x: boss.x + boss.w / 2, y: GROUND_Y - boss.h - 34,
              text: "😡 ENRAGED!", life: 0, color: RED, big: true,
            });
            g.shake = Math.max(g.shake, 7);
            bossDrum(boss.final);
          }
          if (boss.hp <= 0) defeatBoss(boss);
          spent = true;
        }
      }
      if (!spent) {
        for (const ob of g.obstacles) {
          const r = obstacleRect(ob, g.t);
          if (b.x > r.x && b.x < r.x + r.w && b.y > r.y && b.y < r.y + r.h) {
            if (ob.kind === "spike") {
              burst(b.x, b.y, 7, ["#ffffff", MAGENTA], 220, "star");
              sfx.bossHit();
            } else {
              ob.hp -= b.power;
              ob.hitT = 0.13;
              burst(b.x, b.y, 12, [CYAN, "#ffd54d", "#ffffff"], 300, "star");
              if (ob.hp <= 0) {
                g.obstacles.splice(g.obstacles.indexOf(ob), 1);
                g.bonus += 25;
                burst(r.x + r.w / 2, r.y + r.h / 2, 30, [MAGENTA, CYAN, AMBER, "#ffffff"], 420, "star");
                ring(r.x + r.w / 2, r.y + r.h / 2, 76, MAGENTA, false, 0.45);
                g.texts.push({
                  x: r.x + r.w / 2, y: r.y - 18,
                  text:
                    ob.kind === "book"
                      ? "📚 PAGES FLY +25"
                      : ob.kind === "paper"
                        ? "📝 PAPER TORN +25"
                        : "BLAST +25",
                  life: 0, color: "#ff9ec4", big: false,
                });
                g.shake = Math.max(g.shake, 4);
                sfx.explode();
              } else {
                sfx.bossHit();
              }
            }
            spent = true;
            break;
          }
        }
      }
      if (spent) g.bullets.splice(i, 1);
    }

    // Fireballs arc in with a flame trail — jump / duck to dodge, or the
    // hit costs a heart (shield absorbs it).
    for (let i = g.fireballs.length - 1; i >= 0; i--) {
      const fb = g.fireballs[i];
      if (!fb) continue;
      fb.life += dt;
      fb.vy += 560 * dt;
      fb.x += fb.vx * dt;
      fb.y += fb.vy * dt;
      fb.spin += dt * 10;
      if (g.particles.length < 105) {
        g.particles.push({
          x: fb.x + rand(-5, 5), y: fb.y + rand(-5, 5),
          vx: -fb.vx * 0.12 + rand(-24, 24), vy: rand(-46, -6),
          life: 0, maxLife: rand(0.22, 0.42),
          color: Math.random() < 0.5 ? "#ff7a3c" : AMBER,
          size: rand(3, 6), shape: "circle",
        });
      }
      const nearX = clamp(fb.x, hit.x, hit.x + hit.w);
      const nearY = clamp(fb.y, hit.y, hit.y + hit.h);
      const dx = fb.x - nearX;
      const dy = fb.y - nearY;
      if (dx * dx + dy * dy < (fb.r - 3) * (fb.r - 3)) {
        burst(fb.x, fb.y, 30, [RED, "#ff7a3c", AMBER, "#ffffff"], 430, "star");
        ring(fb.x, fb.y, 82, "#ff7a3c", false, 0.5);
        g.fireballs.splice(i, 1);
        damagePlayer("🔥 FIREBALL");
        if (phaseRef.current !== "running") return;
        continue;
      }
      if (fb.y >= GROUND_Y - 2) {
        burst(fb.x, GROUND_Y - 4, 20, ["#ff7a3c", AMBER, "#8a7a5c"], 330, "star");
        ring(fb.x, GROUND_Y + 5, 66, "#ff7a3c", true, 0.45);
        g.shake = Math.max(g.shake, 3.5);
        sfx.bossHit();
        g.fireballs.splice(i, 1);
        continue;
      }
      if (fb.x < -70 || fb.life > 3.2) g.fireballs.splice(i, 1);
    }
    for (const ob of [...g.obstacles]) {
      const r = obstacleRect(ob, g.t);
      const shrink = ob.kind === "spike" ? 10 : 6;
      const or = { x: r.x + shrink, y: r.y + shrink, w: r.w - shrink * 2, h: r.h - shrink };
      if (hit.x < or.x + or.w && hit.x + hit.w > or.x && hit.y < or.y + or.h && hit.y + hit.h > or.y) {
        if (g.invuln > 0) continue;
        g.obstacles.splice(g.obstacles.indexOf(ob), 1);
        burst(r.x + r.w / 2, r.y + r.h / 2, 26, [RED, MAGENTA, CYAN], 380);
        damagePlayer(
          ob.kind === "book"
            ? `📚 ${bookSubject(ob.seed).name} BOOK`
            : ob.kind === "paper"
              ? "📝 SEM EXAM PAPER"
              : ob.kind === "drone"
                ? "🐝 GLITCH BEE"
                : ob.kind === "spike"
                  ? "🌵 THORNS"
                  : "💥 CRASH",
        );
        if (phaseRef.current !== "running") return;
      }
    }

    // Boss body collision (rare now that he holds the arena): one heart.
    if (g.boss && !g.boss.defeated && g.invuln <= 0) {
      const boss = g.boss;
      const br = { x: boss.x + 16, y: GROUND_Y - boss.h + 14, w: boss.w - 32, h: boss.h - 14 };
      if (hit.x < br.x + br.w && hit.x + hit.w > br.x && hit.y < br.y + br.h && hit.y + hit.h > br.y) {
        boss.recoil = 16;
        damagePlayer(boss.final ? "👑 FINAL BOSS" : "★ BOSS");
        if (phaseRef.current !== "running") return;
      }
    }

    // HUD sync, throttled to ~10fps so React re-renders never jank the game.
    g.hudTimer -= dt;
    if (g.hudTimer > 0) return;
    g.hudTimer = 0.16;
    syncHud();
  }

  // --- drawing -----------------------------------------------------------------
  function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBackground(
    ctx: CanvasRenderingContext2D,
    g: GameState,
    vw: number,
    vh: number,
    yOff: number,
  ) {
    const top = -yOff;
    const bottom = vh - yOff;
    const terrain = TERRAINS[g.terrain];
    const pal = terrain.palette;
    // Bright platformer sky (pre-rendered, one cover-fit blit), then the
    // terrain colour grade: sunny normal, storm rain, warm autumn, pale snow.
    const sky = makeSkyCanvas();
    const skyScale = Math.max(vw / sky.width, vh / sky.height);
    const skyW = sky.width * skyScale;
    const skyH = sky.height * skyScale;
    ctx.drawImage(sky, vw - skyW, top + vh - skyH, skyW, skyH);
    ctx.fillStyle = pal.skyTint;
    ctx.fillRect(0, top, vw, GROUND_Y - top + 4);
    // Distant mountain ridge (slowest parallax) for real depth.
    {
      const period = 520;
      const off = -((g.dist * 0.05) % period);
      ctx.fillStyle =
        terrain.id === "rain" ? "rgba(38,62,92,0.55)"
        : terrain.id === "snow" ? "rgba(170,205,235,0.6)"
        : terrain.id === "autumn" ? "rgba(190,105,55,0.45)"
        : "rgba(90,160,190,0.4)";
      ctx.beginPath();
      ctx.moveTo(off - period, GROUND_Y + 2);
      for (let x = off - period; x < vw + period; x += period) {
        ctx.lineTo(x + period * 0.28, GROUND_Y - 128);
        ctx.lineTo(x + period * 0.44, GROUND_Y - 82);
        ctx.lineTo(x + period * 0.68, GROUND_Y - 152);
        ctx.lineTo(x + period, GROUND_Y + 2);
      }
      ctx.closePath();
      ctx.fill();
      if (terrain.id === "snow") {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        for (let x = off - period; x < vw + period; x += period) {
          ctx.beginPath();
          ctx.moveTo(x + period * 0.68 - 17, GROUND_Y - 128);
          ctx.lineTo(x + period * 0.68, GROUND_Y - 152);
          ctx.lineTo(x + period * 0.68 + 17, GROUND_Y - 128);
          ctx.lineTo(x + period * 0.68 + 6, GROUND_Y - 134);
          ctx.lineTo(x + period * 0.68, GROUND_Y - 127);
          ctx.lineTo(x + period * 0.68 - 7, GROUND_Y - 135);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    // Sun glow + rotating god-rays on clear terrains (pre-rendered sprite
    // would rotate-blur; two cheap translucent wedges read the same).
    if (terrain.id === "normal" || terrain.id === "autumn") {
      const sunX = vw - 92;
      const sunY = top + 74;
      ctx.save();
      ctx.globalAlpha = terrain.id === "normal" ? 0.16 : 0.2;
      ctx.fillStyle = terrain.id === "normal" ? "#fff3b0" : "#ffb52e";
      for (let i = 0; i < 6; i++) {
        const a = g.t * 0.05 + (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(sunX, sunY);
        ctx.arc(sunX, sunY, 210, a, a + 0.16);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = terrain.id === "normal" ? "rgba(255,244,180,0.95)" : "rgba(255,190,90,0.95)";
      ctx.beginPath();
      ctx.arc(sunX, sunY, 27, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.arc(sunX, sunY, 19, 0, Math.PI * 2);
      ctx.fill();
    }
    // Aurora ribbons over the snow terrain (two sine bands, batched).
    if (terrain.id === "snow") {
      for (let band = 0; band < 2; band++) {
        ctx.fillStyle = band === 0 ? "rgba(80,255,190,0.13)" : "rgba(120,160,255,0.11)";
        ctx.beginPath();
        const baseY = top + 52 + band * 30;
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= vw; x += 36) {
          ctx.lineTo(x, baseY + Math.sin(x * 0.012 + g.t * (0.5 + band * 0.23) + band * 2) * 13);
        }
        for (let x = vw; x >= 0; x -= 36) {
          ctx.lineTo(x, baseY + 26 + Math.sin(x * 0.012 + g.t * (0.5 + band * 0.23) + band * 2) * 13);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    // Birds gliding on clear days (tiny two-arc silhouettes, deterministic).
    if (terrain.id === "normal" || terrain.id === "autumn") {
      ctx.strokeStyle = "rgba(30,45,70,0.65)";
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const span = vw + 220;
        const bx = (((hash(i * 8.3) * span - g.t * (26 + i * 5) - g.dist * 0.04) % span) + span) % span - 110;
        const by = top + 58 + hash(i * 4.9) * 86 + Math.sin(g.t * 1.6 + i * 2.2) * 5;
        const flap = Math.sin(g.t * 7 + i * 1.9) * 3.4;
        ctx.moveTo(bx - 8, by + flap);
        ctx.quadraticCurveTo(bx - 3, by - 3.4, bx, by);
        ctx.quadraticCurveTo(bx + 3, by - 3.4, bx + 8, by + flap);
      }
      ctx.stroke();
    }

    // Rolling green hills, two parallax layers behind the campus
    const hillLayer = (factor: number, baseY: number, amp: number, col: string, dot: string) => {
      const period = 340;
      const off = -((g.dist * factor) % period);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(off - period, baseY);
      for (let x = off - period; x < vw + period; x += period) {
        ctx.quadraticCurveTo(x + period / 2, baseY - amp * 2, x + period, baseY);
      }
      ctx.lineTo(vw + period, baseY + 4);
      ctx.lineTo(off - period, baseY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = dot;
      for (let x = off - period; x < vw + period; x += period) {
        ctx.beginPath();
        ctx.arc(x + period * 0.32, baseY - amp * 0.92, 5, 0, Math.PI * 2);
        ctx.arc(x + period * 0.62, baseY - amp * 0.72, 4, 0, Math.PI * 2);
        ctx.arc(x + period * 0.5, baseY - amp * 0.45, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    hillLayer(0.12, GROUND_Y + 2, 74, pal.hillFar, pal.hillDot);
    hillLayer(0.2, GROUND_Y + 2, 46, pal.hillNear, pal.hillDot);

    // PSG College campus tile, slow parallax (pre-rendered, 2-3 blits).
    // Offset so the PSG sign board is in frame when the run starts.
    const tile = makePsgCanvas();
    const scroll = g.dist * 0.32 + 330;
    let tx = -(scroll % PSG_TILE_W);
    const tileY = GROUND_Y + 4 - PSG_TILE_H;
    for (; tx < vw; tx += PSG_TILE_W) {
      ctx.drawImage(tile, tx, tileY, PSG_TILE_W, PSG_TILE_H);
    }
    ctx.fillStyle = pal.campusTint;
    ctx.fillRect(0, top, vw, GROUND_Y - top + 4);

    // Drifting puffy clouds (rounded clusters, slow parallax)
    for (let i = 0; i < 4; i++) {
      const cw = 90 + hash(i * 7.7) * 70;
      const cx = ((hash(i * 3.1) * (vw + 400) - g.dist * 0.05 - g.t * 7) % (vw + 400) + vw + 400) % (vw + 400) - 200;
      const cy = 40 + i * 34 + Math.sin(g.t * 0.4 + i * 2) * 4;
      ctx.fillStyle = pal.cloudDark;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 8, cw / 2, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.cloudLight;
      ctx.beginPath();
      ctx.arc(cx - cw * 0.28, cy + 2, cw * 0.2, 0, Math.PI * 2);
      ctx.arc(cx - cw * 0.05, cy - 8, cw * 0.26, 0, Math.PI * 2);
      ctx.arc(cx + cw * 0.22, cy, cw * 0.21, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - cw / 2, cy, cw, 10);
    }

    // ---- Mario-style ground: glossy grass over brick dirt ----
    // Dirt/bricks are a pre-rendered tile: a few blits instead of ~60
    // stroke/fill ops every frame.
    const dirtTop = GROUND_Y + 15;
    const dirt = makeDirtCanvas();
    const dirtOff = -(g.dist % DIRT_TILE_W);
    for (let x = dirtOff - DIRT_TILE_W; x < vw; x += DIRT_TILE_W) {
      ctx.drawImage(dirt, x, dirtTop, DIRT_TILE_W, Math.max(DIRT_TILE_H, bottom - dirtTop));
    }
    ctx.fillStyle = pal.dirtTint;
    ctx.fillRect(0, dirtTop, vw, Math.max(0, bottom - dirtTop));
    // Terrain cap with scalloped edge: grass / wet ground / leaves / snow.
    ctx.fillStyle = pal.cap;
    ctx.fillRect(0, GROUND_Y, vw, 15);
    const scallop = 30;
    const scOff = -(g.dist % scallop);
    ctx.beginPath();
    for (let x = scOff - scallop; x < vw + scallop; x += scallop) {
      ctx.arc(x + scallop / 2, GROUND_Y + 14, scallop / 2, 0, Math.PI);
    }
    ctx.fill();
    ctx.fillStyle = pal.capHi;
    ctx.fillRect(0, GROUND_Y, vw, 3.5);
    // Fast ground detail: autumn leaves, rain puddles, or snow drifts.
    const seg = 44;
    const startSeg = Math.floor(g.dist / seg);
    ctx.strokeStyle = pal.detail;
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    const flowerAt: Array<[number, number, string]> = [];
    for (let i = -1; i < vw / seg + 2; i++) {
      const idx = startSeg + i;
      const fx = idx * seg - g.dist + hash(idx * 1.37) * 26;
      const fy = GROUND_Y + 3;
      ctx.moveTo(fx, fy + 4);
      ctx.lineTo(fx - 3.5, fy - 7);
      ctx.moveTo(fx + 4, fy + 4);
      ctx.lineTo(fx + 5, fy - 9);
      ctx.moveTo(fx + 8, fy + 4);
      ctx.lineTo(fx + 12, fy - 5);
      if (hash(idx * 5.3) > 0.42) {
        const petal =
          terrain.id === "rain"
            ? "#8fdcff"
            : terrain.id === "snow"
              ? "#ffffff"
              : terrain.id === "normal"
                ? (["#ff6b9d", "#ffd93c", "#ffffff", "#b388ff"][Math.floor(hash(idx * 9.1) * 4)] ?? "#ffd93c")
                : (["#ff5c2e", "#ffb52e", "#d92b3a", "#ff8a3c"][Math.floor(hash(idx * 9.1) * 4)] ?? "#ff8a3c");
        flowerAt.push([fx + 5, fy - 3, petal]);
      }
    }
    ctx.stroke();
    for (const [cx2, cy2, petal] of flowerAt) {
      if (terrain.id === "rain") {
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = "#3d9bdc";
        ctx.beginPath();
        ctx.ellipse(cx2, GROUND_Y + 8, 19, 4.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = petal;
        ctx.beginPath();
        ctx.ellipse(cx2 - 5, GROUND_Y + 6.5, 8, 1.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (terrain.id === "snow") {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.ellipse(cx2, GROUND_Y + 7, 20, 6.5, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = "rgba(145,205,245,0.75)";
        ctx.beginPath();
        ctx.ellipse(cx2 + 3, GROUND_Y + 9, 13, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (terrain.id === "normal") {
        // Campus flowers: five petals around a golden centre.
        ctx.fillStyle = petal;
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2;
          ctx.beginPath();
          ctx.ellipse(cx2 + Math.cos(a) * 3.6, cy2 - 2 + Math.sin(a) * 3.6, 3.4, 2.6, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "#ffb52e";
        ctx.beginPath();
        ctx.arc(cx2, cy2 - 2, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = petal;
        ctx.beginPath();
        ctx.ellipse(cx2, cy2 + 5, 13, 4.8, -0.12, 0, Math.PI * 2);
        ctx.ellipse(cx2 + 8, cy2 + 6, 9, 3.8, 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#7a3410";
        ctx.beginPath();
        ctx.ellipse(cx2 - 4, cy2 + 4, 5, 2.2, -0.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Deterministic weather foreground: falling leaves, rain streaks and
  // splashes, or snowfall with light fog. No per-frame allocations.
  function drawTerrainWeather(
    ctx: CanvasRenderingContext2D,
    g: GameState,
    vw: number,
    vh: number,
    yOff: number,
  ) {
    const top = -yOff;
    if (g.terrain === "normal") {
      // Drifting pollen / campus sparkles in the sunlight (batched dots).
      ctx.fillStyle = "rgba(255,240,170,0.8)";
      for (let i = 0; i < 22; i++) {
        const spanX = vw + 120;
        const x =
          (((hash(i * 6.1) * spanX - g.t * (14 + hash(i * 3.3) * 22) - g.dist * 0.06) % spanX) +
            spanX) %
            spanX -
          60;
        const y = top + ((hash(i * 9.7) * vh + g.t * (8 + hash(i * 5.1) * 14)) % vh);
        ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(g.t * 2 + i * 1.7));
        ctx.beginPath();
        ctx.arc(x + Math.sin(g.t * 1.4 + i) * 8, y, 1.8 + hash(i * 7.9) * 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }
    if (g.terrain === "autumn") {
      const colors = ["#ff8a3c", "#ffb52e", "#d92b3a", "#c96a1e"];
      for (let i = 0; i < 26; i++) {
        const speed = 26 + hash(i * 3.7) * 34;
        const x =
          (((hash(i * 7.1) * (vw + 180) - g.t * speed - g.dist * 0.1) % (vw + 180)) +
            vw + 180) %
            (vw + 180) -
          90;
        const y = top + ((hash(i * 11.3) * vh + g.t * (24 + hash(i * 5.9) * 30)) % vh);
        ctx.save();
        ctx.translate(x + Math.sin(g.t * 2.2 + i) * 12, y);
        ctx.rotate(Math.sin(g.t * 3 + i * 1.7) * 0.9);
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = colors[i % colors.length] ?? "#ff8a3c";
        ctx.beginPath();
        ctx.ellipse(0, 0, 7, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(90,38,8,0.75)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-6, 0);
        ctx.lineTo(8, 0);
        ctx.stroke();
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      return;
    }
    if (g.terrain === "rain") {
      // Lightning: sky flash + jagged bolt, double-strike flicker.
      if (g.lightningT > 0) {
        const flicker =
          g.lightningT > 0.24 ? 1 : g.lightningT > 0.16 ? 0.25 : g.lightningT > 0.08 ? 0.85 : 0.3;
        ctx.fillStyle = `rgba(210,230,255,${0.34 * flicker})`;
        ctx.fillRect(0, top, vw, vh);
        const seed = g.lightningSeed;
        const boltX = vw * (0.18 + hash(seed) * 0.64);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.strokeStyle = `rgba(190,220,255,${0.55 * flicker})`;
        ctx.lineWidth = 7;
        ctx.lineJoin = "round";
        ctx.beginPath();
        let bx = boltX;
        let by = top + 6;
        ctx.moveTo(bx, by);
        for (let i = 1; i <= 7; i++) {
          bx += (hash(seed + i * 3.7) - 0.5) * 74;
          by += (GROUND_Y - top - 30) / 7;
          ctx.lineTo(bx, by);
        }
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${0.95 * flicker})`;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        // One forked branch
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const forkY = top + (GROUND_Y - top) * 0.42;
        ctx.moveTo(boltX + (hash(seed + 11) - 0.5) * 40, forkY);
        ctx.lineTo(boltX + (hash(seed + 13) - 0.2) * 110, forkY + 62);
        ctx.lineTo(boltX + (hash(seed + 17) - 0.2) * 140, forkY + 118);
        ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = "rgba(190,235,255,0.62)";
      ctx.lineWidth = 1.7;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < 76; i++) {
        const spanX = vw + 160;
        const x =
          (((hash(i * 6.7) * spanX - g.t * 190 - g.dist * 0.22) % spanX) + spanX) % spanX - 80;
        const y = top + ((hash(i * 9.4) * (vh + 80) + g.t * 620) % (vh + 80)) - 40;
        const len = 17 + hash(i * 4.1) * 15;
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.34, y + len);
      }
      ctx.stroke();
      ctx.strokeStyle = "rgba(180,235,255,0.72)";
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 20; i++) {
        const x = ((hash(i * 13.7) * vw - g.dist * 0.85) % vw + vw) % vw;
        const phase = (g.t * 2.6 + hash(i * 3.3)) % 1;
        ctx.globalAlpha = 1 - phase;
        ctx.beginPath();
        ctx.ellipse(x, GROUND_Y + 7, 3 + phase * 11, 1 + phase * 2.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return;
    }
    ctx.fillStyle = "rgba(235,248,255,0.13)";
    ctx.fillRect(0, top + vh * 0.28, vw, 54);
    ctx.fillRect(0, top + vh * 0.58, vw, 42);
    for (let i = 0; i < 60; i++) {
      const spanX = vw + 140;
      const x =
        (((hash(i * 5.3) * spanX - g.t * (24 + hash(i * 2.9) * 34) - g.dist * 0.08) % spanX) +
          spanX) %
          spanX -
        70;
      const y = top + ((hash(i * 10.7) * vh + g.t * (34 + hash(i * 7.7) * 42)) % vh);
      ctx.globalAlpha = 0.45 + hash(i * 4.7) * 0.5;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x + Math.sin(g.t * 1.8 + i) * 9, y, 1.6 + hash(i * 8.1) * 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Fast foreground layer: blurred-feel silhouettes sweeping past the
  // bottom edge (grass tufts / fence posts / snow mounds by terrain).
  // One batched path, deterministic spacing — depth for near-zero cost.
  function drawForeground(
    ctx: CanvasRenderingContext2D,
    g: GameState,
    vw: number,
    vh: number,
    yOff: number,
  ) {
    const bottom = vh - yOff;
    const seg = 150;
    const startSeg = Math.floor((g.dist * 1.55) / seg);
    ctx.fillStyle =
      g.terrain === "rain" ? "rgba(10,26,42,0.5)"
      : g.terrain === "snow" ? "rgba(240,250,255,0.55)"
      : g.terrain === "autumn" ? "rgba(94,44,10,0.42)"
      : "rgba(18,74,34,0.4)";
    ctx.beginPath();
    for (let i = -1; i < vw / seg + 2; i++) {
      const idx = startSeg + i;
      if (hash(idx * 2.9) < 0.34) continue;
      const fx = idx * seg - g.dist * 1.55 + hash(idx * 1.3) * 60;
      const hgt = 22 + hash(idx * 4.7) * 30;
      if (g.terrain === "snow" || g.terrain === "rain") {
        ctx.ellipse(fx, bottom + 6, 52, hgt * 0.62, 0, Math.PI, 0);
      } else {
        // Grass / leaf tuft blades
        for (let b = -2; b <= 2; b++) {
          ctx.moveTo(fx + b * 7 - 4, bottom + 4);
          ctx.quadraticCurveTo(
            fx + b * 10, bottom - hgt * 0.7,
            fx + b * 13 + Math.sin(g.t * 2.4 + idx + b) * 3, bottom - hgt,
          );
          ctx.quadraticCurveTo(fx + b * 10 + 5, bottom - hgt * 0.6, fx + b * 7 + 4, bottom + 4);
        }
      }
    }
    ctx.fill();
    // Soft vignette for a graded, cinematic frame (flat bands, no gradient).
    ctx.fillStyle = "rgba(4,6,18,0.13)";
    ctx.fillRect(0, -yOff, vw, 14);
    ctx.fillRect(0, bottom - 16, vw, 16);
    ctx.fillStyle = "rgba(4,6,18,0.08)";
    ctx.fillRect(0, -yOff, 16, vh);
    ctx.fillRect(vw - 16, -yOff, 16, vh);
  }

  // Realistic obstacles, pre-rendered to sprite canvases ONCE per
  // kind/size/terrain/variant and blitted every frame — concrete barrier,
  // steel spike strip, quadcopter drone, library rack, textbook and exam
  // paper with material shading, then terrain dressing (wet sheen, snow
  // cap, leaf litter) baked in. Only tiny animated overlays (drone rotors,
  // book feet/wings, LED blink) draw per frame, so detail goes UP while
  // per-frame path/text work goes DOWN.
  const obstacleSpritesRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  function obstacleSprite(ob: Obstacle, terrain: TerrainId): HTMLCanvasElement | null {
    const variant =
      ob.kind === "book" ? bookSubject(ob.seed).name : ob.seed > 0.45 ? "a" : "b";
    const key = `${ob.kind}|${terrain}|${Math.round(ob.w)}x${Math.round(ob.h)}|${variant}`;
    const cache = obstacleSpritesRef.current;
    const hit = cache.get(key);
    if (hit) return hit;
    if (cache.size > 56) cache.clear();
    const PAD = 18;
    const SS = 2; // supersample for crisp edges
    const c = document.createElement("canvas");
    c.width = Math.ceil((ob.w + PAD * 2) * SS);
    c.height = Math.ceil((ob.h + PAD * 2) * SS);
    const x2 = c.getContext("2d");
    if (!x2) return null;
    x2.scale(SS, SS);
    x2.translate(PAD, PAD);
    const w = ob.w;
    const h = ob.h;
    const dressTop = (topY: number, topW: number, x0 = 0) => {
      if (terrain === "snow") {
        x2.fillStyle = "#ffffff";
        x2.beginPath();
        x2.ellipse(x0 + topW / 2, topY + 1, topW / 2, 6, 0, Math.PI, 0);
        x2.fill();
        x2.fillStyle = "rgba(170,215,245,0.8)";
        x2.beginPath();
        x2.ellipse(x0 + topW / 2 + 4, topY + 3, topW / 3, 3, 0, 0, Math.PI * 2);
        x2.fill();
      } else if (terrain === "autumn") {
        const cols = ["#ff8a3c", "#ffb52e", "#d92b3a"];
        for (let i = 0; i < 6; i++) {
          x2.fillStyle = cols[i % 3] as string;
          x2.beginPath();
          x2.ellipse(x0 + 5 + hash(i * 3.1 + w) * (topW - 10), topY + hash(i * 7.3) * 4, 5, 2.6, hash(i) * 1.4, 0, Math.PI * 2);
          x2.fill();
        }
      } else if (terrain === "rain") {
        x2.fillStyle = "rgba(190,230,255,0.4)";
        x2.fillRect(x0 + 2, topY, topW - 4, 3);
      }
    };
    const wetSheen = () => {
      if (terrain !== "rain") return;
      x2.fillStyle = "rgba(170,220,255,0.16)";
      x2.beginPath();
      x2.moveTo(4, h);
      x2.lineTo(w * 0.42, 0);
      x2.lineTo(w * 0.66, 0);
      x2.lineTo(w * 0.3, h);
      x2.closePath();
      x2.fill();
    };

    if (ob.kind === "block") {
      // Concrete campus barrier with depth, hazard band and stencil.
      x2.fillStyle = "#7d8494"; // side face
      x2.beginPath();
      x2.moveTo(w, 8); x2.lineTo(w + 8, 0); x2.lineTo(w + 8, h - 8); x2.lineTo(w, h);
      x2.closePath(); x2.fill();
      x2.fillStyle = "#d5d9e2"; // top face
      x2.beginPath();
      x2.moveTo(0, 8); x2.lineTo(8, 0); x2.lineTo(w + 8, 0); x2.lineTo(w, 8);
      x2.closePath(); x2.fill();
      x2.fillStyle = terrain === "rain" ? "#9aa2b2" : "#bcc2cf"; // front
      x2.fillRect(0, 8, w, h - 8);
      x2.fillStyle = "rgba(255,255,255,0.5)";
      x2.fillRect(0, 8, w, 4);
      x2.fillStyle = "rgba(30,36,52,0.28)";
      x2.fillRect(0, h - 7, w, 7);
      // Concrete speckle + cracks
      x2.fillStyle = "rgba(90,98,116,0.5)";
      for (let i = 0; i < 22; i++) {
        x2.fillRect(hash(i * 3.7 + w) * (w - 3), 11 + hash(i * 9.1) * (h - 16), 2, 2);
      }
      x2.strokeStyle = "rgba(70,78,96,0.65)";
      x2.lineWidth = 1.1;
      x2.beginPath();
      x2.moveTo(w * 0.24, 10);
      x2.lineTo(w * 0.3, h * 0.42);
      x2.lineTo(w * 0.22, h * 0.66);
      x2.moveTo(w * 0.78, 12);
      x2.lineTo(w * 0.72, h * 0.4);
      x2.stroke();
      // Hazard stripe band
      x2.save();
      x2.beginPath();
      x2.rect(0, h - 20, w, 13);
      x2.clip();
      x2.fillStyle = "#f5b301";
      x2.fillRect(0, h - 20, w, 13);
      x2.fillStyle = "#1c1f28";
      for (let sx = -14; sx < w + 14; sx += 18) {
        x2.beginPath();
        x2.moveTo(sx, h - 7);
        x2.lineTo(sx + 8, h - 20);
        x2.lineTo(sx + 16, h - 20);
        x2.lineTo(sx + 8, h - 7);
        x2.closePath();
        x2.fill();
      }
      x2.restore();
      x2.strokeStyle = "#596174";
      x2.lineWidth = 1.6;
      x2.strokeRect(0.8, 8.8, w - 1.6, h - 9.6);
      // Reflector bolts + stencil
      for (const bx of [7, w - 7]) {
        x2.fillStyle = "#e83e3e";
        x2.beginPath(); x2.arc(bx, 17, 3.2, 0, Math.PI * 2); x2.fill();
        x2.fillStyle = "rgba(255,255,255,0.85)";
        x2.beginPath(); x2.arc(bx - 1, 16, 1.2, 0, Math.PI * 2); x2.fill();
      }
      x2.fillStyle = "rgba(38,44,60,0.78)";
      x2.font = '800 12px "Chakra Petch", sans-serif';
      x2.textAlign = "center";
      x2.fillText("404", w / 2, 26);
      wetSheen();
      dressTop(0, w + 8);
    } else if (ob.kind === "spike") {
      // Steel spike strip bolted to an asphalt plate.
      x2.fillStyle = "#3a3f4a";
      rr(x2, -3, h - 9, w + 6, 10, 3);
      x2.fill();
      x2.fillStyle = "#565e6e";
      x2.fillRect(-3, h - 9, w + 6, 3);
      x2.fillStyle = "#f5b301";
      for (let sx = 2; sx < w; sx += 14) x2.fillRect(sx, h - 4.5, 7, 2.4);
      const n = Math.max(4, Math.round(w / 13));
      const sw = w / n;
      for (let i = 0; i < n; i++) {
        const sx = i * sw;
        const tipY = (i % 2) * 4;
        x2.fillStyle = "#c7cedb"; // lit facet
        x2.beginPath();
        x2.moveTo(sx + 1, h - 7);
        x2.lineTo(sx + sw / 2, tipY);
        x2.lineTo(sx + sw / 2, h - 7);
        x2.closePath(); x2.fill();
        x2.fillStyle = "#79839a"; // shaded facet
        x2.beginPath();
        x2.moveTo(sx + sw / 2, tipY);
        x2.lineTo(sx + sw - 1, h - 7);
        x2.lineTo(sx + sw / 2, h - 7);
        x2.closePath(); x2.fill();
        x2.strokeStyle = "rgba(240,248,255,0.9)";
        x2.lineWidth = 1.2;
        x2.beginPath();
        x2.moveTo(sx + sw * 0.36, h - 10);
        x2.lineTo(sx + sw / 2, tipY + 3);
        x2.stroke();
      }
      for (const bx of [4, w - 4]) {
        x2.fillStyle = "#aeb7c8";
        x2.beginPath(); x2.arc(bx, h - 5, 2.2, 0, Math.PI * 2); x2.fill();
      }
      dressTop(h - 12, w);
    } else if (ob.kind === "drone") {
      // Quadcopter: arms, motor pods, shell, camera gimbal.
      const cx = w / 2;
      const cy = h / 2 + 2;
      x2.strokeStyle = "#2b3140";
      x2.lineWidth = 5;
      x2.lineCap = "round";
      x2.beginPath();
      x2.moveTo(cx - 20, cy - 8); x2.lineTo(cx + 20, cy + 6);
      x2.moveTo(cx + 20, cy - 8); x2.lineTo(cx - 20, cy + 6);
      x2.stroke();
      for (const [px, py] of [[cx - 22, cy - 9], [cx + 22, cy - 9], [cx - 22, cy + 7], [cx + 22, cy + 7]] as Array<[number, number]>) {
        x2.fillStyle = "#171c28";
        x2.beginPath(); x2.ellipse(px, py, 6.5, 4.6, 0, 0, Math.PI * 2); x2.fill();
        x2.fillStyle = "#39435a";
        x2.beginPath(); x2.ellipse(px, py - 1.6, 4.6, 2.6, 0, 0, Math.PI * 2); x2.fill();
      }
      x2.fillStyle = "#232a3a";
      rr(x2, cx - 17, cy - 11, 34, 20, 8);
      x2.fill();
      x2.fillStyle = "#39435a";
      rr(x2, cx - 15, cy - 11, 30, 8, 6);
      x2.fill();
      x2.fillStyle = "rgba(255,255,255,0.55)";
      rr(x2, cx - 12, cy - 9.5, 16, 3.4, 1.7);
      x2.fill();
      x2.fillStyle = "#ff2e88";
      x2.fillRect(cx - 15, cy + 1, 30, 3);
      // Camera gimbal + lens watching the runner
      x2.fillStyle = "#11151f";
      x2.beginPath(); x2.arc(cx - 9, cy + 11, 6.4, 0, Math.PI * 2); x2.fill();
      x2.fillStyle = "#274b73";
      x2.beginPath(); x2.arc(cx - 10.5, cy + 10, 3.4, 0, Math.PI * 2); x2.fill();
      x2.fillStyle = "#bfe6ff";
      x2.beginPath(); x2.arc(cx - 11.8, cy + 8.8, 1.3, 0, Math.PI * 2); x2.fill();
      // Landing legs + antenna
      x2.strokeStyle = "#2b3140";
      x2.lineWidth = 3;
      x2.beginPath();
      x2.moveTo(cx - 10, cy + 8); x2.lineTo(cx - 13, cy + 15);
      x2.moveTo(cx + 11, cy + 8); x2.lineTo(cx + 14, cy + 15);
      x2.moveTo(cx + 12, cy - 10); x2.lineTo(cx + 17, cy - 19);
      x2.stroke();
      dressTop(cy - 13, 26, cx - 13);
    } else if (ob.kind === "rack") {
      // Library rack: steel frame, shelves of real book spines.
      x2.fillStyle = "#4a4238"; // side depth
      x2.beginPath();
      x2.moveTo(w, 6); x2.lineTo(w + 7, 0); x2.lineTo(w + 7, h - 6); x2.lineTo(w, h);
      x2.closePath(); x2.fill();
      x2.fillStyle = "#6e6252";
      rr(x2, 0, 0, w, h, 4);
      x2.fill();
      x2.fillStyle = "#2e2a24";
      x2.fillRect(4, 6, w - 8, h - 12);
      const spineCols = ["#d92b3a", "#2563eb", "#159947", "#f5b301", "#8b3dff", "#e86a17", "#0e9594", "#c2185b"];
      const rows = 3;
      const rowH = (h - 16) / rows;
      for (let r2 = 0; r2 < rows; r2++) {
        const shelfY = 8 + r2 * rowH;
        let bx = 6;
        let bi = 0;
        while (bx < w - 10) {
          const bw = 4.5 + hash(r2 * 17 + bi * 3.3 + w) * 4;
          const bh = rowH - 7 - hash(bi * 7.7 + r2) * 5;
          x2.fillStyle = spineCols[Math.floor(hash(bi * 5.1 + r2 * 3) * spineCols.length)] as string;
          x2.fillRect(bx, shelfY + rowH - 6 - bh, bw, bh);
          x2.fillStyle = "rgba(255,255,255,0.5)";
          x2.fillRect(bx + 1, shelfY + rowH - 4 - bh, bw - 2, 1.6);
          x2.fillStyle = "rgba(0,0,0,0.25)";
          x2.fillRect(bx + bw - 1.4, shelfY + rowH - 6 - bh, 1.4, bh);
          bx += bw + 1.1;
          bi++;
        }
        x2.fillStyle = "#8a7c66";
        x2.fillRect(4, shelfY + rowH - 6, w - 8, 3.6);
        x2.fillStyle = "rgba(255,255,255,0.35)";
        x2.fillRect(4, shelfY + rowH - 6, w - 8, 1.2);
      }
      x2.fillStyle = "#f2e8d5";
      rr(x2, w / 2 - 15, 1.5, 30, 9, 2);
      x2.fill();
      x2.fillStyle = "#4a4238";
      x2.font = '800 6.5px "JetBrains Mono", monospace';
      x2.textAlign = "center";
      x2.fillText("LIBRARY", w / 2, 8.5);
      wetSheen();
      dressTop(-2, w + 7);
    } else if (ob.kind === "book") {
      // Textbook with foil title, page block and angry face.
      const subj = bookSubject(ob.seed);
      x2.fillStyle = "#fff6e0";
      rr(x2, 5, 4, w - 4, h - 6, 4);
      x2.fill();
      x2.strokeStyle = "#c9b48a";
      x2.lineWidth = 1.6;
      x2.stroke();
      x2.strokeStyle = "rgba(160,130,80,0.65)";
      x2.lineWidth = 1.1;
      for (let i = 1; i < 6; i++) {
        const ly = 4 + i * ((h - 10) / 6);
        x2.beginPath();
        x2.moveTo(w - 3, ly);
        x2.lineTo(w - 11, ly);
        x2.stroke();
      }
      x2.fillStyle = subj.cover;
      rr(x2, 0, 0, w - 7, h, 5);
      x2.fill();
      x2.strokeStyle = subj.dark;
      x2.lineWidth = 2.4;
      x2.stroke();
      x2.fillStyle = "rgba(0,0,0,0.3)";
      x2.fillRect(5, 2, 4.5, h - 4);
      x2.fillStyle = "rgba(255,255,255,0.28)";
      x2.beginPath();
      x2.moveTo(13, 2); x2.lineTo(24, 2); x2.lineTo(15, h - 2); x2.lineTo(8, h - 2);
      x2.closePath(); x2.fill();
      x2.strokeStyle = "rgba(255,215,120,0.9)";
      x2.lineWidth = 1.4;
      rr(x2, 12, 5, w - 24, 17, 3);
      x2.stroke();
      x2.fillStyle = "#ffffff";
      x2.font = '800 10px "Chakra Petch", sans-serif';
      x2.textAlign = "center";
      x2.fillText(subj.name, w / 2 - 3, 15.5);
      x2.font = '700 6.5px "JetBrains Mono", monospace';
      x2.fillStyle = "rgba(255,255,255,0.8)";
      x2.fillText("SEMESTER", w / 2 - 3, 21.5);
      for (const side of [-1, 1]) {
        x2.fillStyle = "#ffffff";
        x2.beginPath(); x2.arc(w / 2 - 3 + side * 9, h - 22, 6, 0, Math.PI * 2); x2.fill();
        x2.fillStyle = "#1a1428";
        x2.beginPath(); x2.arc(w / 2 - 5 + side * 9, h - 21.5, 2.9, 0, Math.PI * 2); x2.fill();
        x2.strokeStyle = "#1a1428";
        x2.lineWidth = 2.6;
        x2.lineCap = "round";
        x2.beginPath();
        x2.moveTo(w / 2 - 3 + side * 15, h - 30);
        x2.lineTo(w / 2 - 3 + side * 3, h - 25.5);
        x2.stroke();
      }
      x2.strokeStyle = "#ffffff";
      x2.lineWidth = 2.2;
      x2.beginPath();
      for (let i = 0; i <= 4; i++) {
        const mx = w / 2 - 12 + i * 4.5;
        const my = h - 9 + (i % 2 ? -2.6 : 0);
        if (i === 0) x2.moveTo(mx, my);
        else x2.lineTo(mx, my);
      }
      x2.stroke();
      x2.fillStyle = AMBER;
      x2.beginPath();
      x2.moveTo(w - 19, 2); x2.lineTo(w - 13, 2); x2.lineTo(w - 13, 17);
      x2.lineTo(w - 16, 13); x2.lineTo(w - 19, 17);
      x2.closePath(); x2.fill();
      dressTop(-2, w - 6);
    } else {
      // Semester exam paper: printed header, ruled answers, red marking.
      x2.fillStyle = "rgba(40,34,20,0.35)";
      rr(x2, 2.5, 3.5, w, h, 3);
      x2.fill();
      x2.fillStyle = terrain === "rain" ? "#eef2f4" : "#fffdf4";
      rr(x2, 0, 0, w, h, 3);
      x2.fill();
      x2.strokeStyle = "#b8ab8c";
      x2.lineWidth = 1.8;
      x2.stroke();
      x2.fillStyle = "#e8dfc8";
      x2.beginPath();
      x2.moveTo(w - 11, 0); x2.lineTo(w, 11); x2.lineTo(w - 11, 11);
      x2.closePath(); x2.fill();
      x2.fillStyle = "#d92b3a";
      rr(x2, 2.5, 2.5, w - 16, 11, 2.5);
      x2.fill();
      x2.fillStyle = "#ffffff";
      x2.font = '800 8.5px "Chakra Petch", sans-serif';
      x2.textAlign = "center";
      x2.fillText("SEM EXAM", w / 2 - 7, 10.5);
      x2.strokeStyle = "rgba(90,100,140,0.55)";
      x2.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        const ly = 20 + i * 6.5;
        x2.beginPath();
        x2.moveTo(12, ly);
        x2.lineTo(w - 8 - (i % 2) * 9, ly);
        x2.stroke();
      }
      x2.strokeStyle = "rgba(217,43,58,0.65)";
      x2.beginPath();
      x2.moveTo(8.5, 15); x2.lineTo(8.5, h - 3);
      x2.stroke();
      // Red pen crosses in the margin
      x2.strokeStyle = "#d92b3a";
      x2.lineWidth = 1.7;
      for (let i = 0; i < 3; i++) {
        const cy2 = 19 + i * 6.5;
        x2.beginPath();
        x2.moveTo(2.5, cy2 - 2.4); x2.lineTo(6.5, cy2 + 1.6);
        x2.moveTo(6.5, cy2 - 2.4); x2.lineTo(2.5, cy2 + 1.6);
        x2.stroke();
      }
      for (const side of [-1, 1]) {
        x2.fillStyle = "#1a1428";
        x2.beginPath(); x2.arc(w / 2 - 7 + side * 8, h - 15, 2.4, 0, Math.PI * 2); x2.fill();
        x2.strokeStyle = "#1a1428";
        x2.lineWidth = 2.2;
        x2.lineCap = "round";
        x2.beginPath();
        x2.moveTo(w / 2 - 7 + side * 13, h - 20);
        x2.lineTo(w / 2 - 7 + side * 3, h - 17.4);
        x2.stroke();
      }
      x2.save();
      x2.translate(w - 14, h - 11);
      x2.rotate(-0.24);
      x2.strokeStyle = "#d92b3a";
      x2.lineWidth = 2.2;
      rr(x2, -13, -9, 26, 18, 3);
      x2.stroke();
      x2.fillStyle = "#d92b3a";
      x2.font = '800 12px "Chakra Petch", sans-serif';
      x2.fillText("F", 0, 1.5);
      x2.font = '800 5.5px "JetBrains Mono", monospace';
      x2.fillText("ARREAR", 0, 7.5);
      x2.restore();
      if (terrain === "rain") {
        x2.fillStyle = "rgba(120,180,230,0.35)";
        x2.beginPath(); x2.ellipse(13, h - 7, 8, 4, 0.4, 0, Math.PI * 2); x2.fill();
      }
    }
    cache.set(key, c);
    return c;
  }

  function drawObstacle(ctx: CanvasRenderingContext2D, g: GameState, ob: Obstacle) {
    const r = obstacleRect(ob, g.t);
    const PAD = 18;
    ctx.save();
    if (ob.kind !== "drone") {
      const lift = Math.max(0, GROUND_Y - (r.y + r.h));
      const shrink = clamp(1 - lift / 130, 0.35, 1);
      ctx.fillStyle = `rgba(20,24,40,${0.32 * shrink})`;
      ctx.beginPath();
      ctx.ellipse(r.x + r.w / 2, GROUND_Y + 7, r.w * 0.58 * shrink, 5.5 * shrink, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(20,24,40,0.22)";
      ctx.beginPath();
      ctx.ellipse(r.x + r.w / 2, GROUND_Y + 7, r.w * 0.5, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const sprite = obstacleSprite(ob, g.terrain);
    if (ob.kind === "book") {
      const cx = r.x + r.w / 2;
      const bottom = r.y + r.h;
      const lift = GROUND_Y - bottom;
      const airborne = lift > 4;
      const tilt = Math.sin(g.t * 3.4 + ob.seed * 10) * 0.09;
      const squash = airborne ? 1.04 : 0.9 + Math.sin(g.t * 6.8 + ob.seed * 10) * 0.04;
      ctx.save();
      ctx.translate(cx, bottom);
      ctx.rotate(tilt);
      ctx.scale(clamp(2 - squash, 0.9, 1.1), squash);
      const subj = bookSubject(ob.seed);
      ctx.strokeStyle = subj.dark;
      ctx.lineWidth = 4.5;
      ctx.lineCap = "round";
      const kick = Math.sin(g.t * 13 + ob.seed * 10) * (airborne ? 6 : 2);
      ctx.beginPath();
      ctx.moveTo(-11, -2); ctx.lineTo(-13 - kick, 5);
      ctx.moveTo(11, -2); ctx.lineTo(13 + kick, 5);
      ctx.stroke();
      if (airborne) {
        const flap = Math.sin(g.t * 20 + ob.seed * 10) * 0.55;
        ctx.fillStyle = "#fff6e0";
        ctx.strokeStyle = "#c9b48a";
        ctx.lineWidth = 1.6;
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.translate(side * (r.w / 2 - 3), -r.h + 14);
          ctx.rotate(side * (0.5 + flap));
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(side * 24, -7);
          ctx.lineTo(side * 20, 6);
          ctx.lineTo(0, 9);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      if (sprite) ctx.drawImage(sprite, -r.w / 2 - PAD, -r.h - PAD, r.w + PAD * 2, r.h + PAD * 2);
      ctx.restore();
    } else if (ob.kind === "paper") {
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(g.t * 2.6 + ob.seed * 8) * 0.2);
      ctx.scale(1 + Math.sin(g.t * 9 + ob.seed * 8) * 0.045, 1);
      if (sprite) ctx.drawImage(sprite, -r.w / 2 - PAD, -r.h / 2 - PAD, r.w + PAD * 2, r.h + PAD * 2);
      ctx.restore();
    } else if (ob.kind === "drone") {
      if (sprite) ctx.drawImage(sprite, r.x - PAD, r.y - PAD, r.w + PAD * 2, r.h + PAD * 2);
      // Spinning rotors: blurred disc + rotating blades, LED blink.
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2 + 2;
      for (const [px, py] of [[cx - 22, cy - 11], [cx + 22, cy - 11], [cx - 22, cy + 5], [cx + 22, cy + 5]] as Array<[number, number]>) {
        ctx.fillStyle = "rgba(220,240,255,0.28)";
        ctx.beginPath();
        ctx.ellipse(px, py, 15, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        const a = g.t * 55 + px;
        ctx.strokeStyle = "rgba(240,250,255,0.75)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px - Math.cos(a) * 14, py - Math.sin(a) * 3.2);
        ctx.lineTo(px + Math.cos(a) * 14, py + Math.sin(a) * 3.2);
        ctx.stroke();
      }
      if (Math.sin(g.t * 6 + ob.seed * 9) > 0.2) {
        ctx.fillStyle = "#ff3b3b";
        ctx.beginPath(); ctx.arc(cx + 14, cy + 5, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#39ff88";
        ctx.beginPath(); ctx.arc(cx - 14, cy + 5, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      const bounce = ob.kind === "block" ? Math.sin(g.t * 3 + ob.seed * 9) * 0.8 : 0;
      if (sprite) ctx.drawImage(sprite, r.x - PAD, r.y + bounce - PAD, r.w + PAD * 2, r.h + PAD * 2);
    }
    if (ob.hitT > 0) {
      ctx.globalAlpha = Math.min(0.6, ob.hitT * 4.5);
      ctx.fillStyle = "#ffffff";
      rr(ctx, r.x, r.y, r.w, r.h, 7);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (ob.kind !== "spike" && ob.hp < ob.maxHp && ob.hp > 0) {
      const frac = ob.hp / ob.maxHp;
      ctx.fillStyle = "rgba(5,6,15,0.75)";
      rr(ctx, r.x, r.y - 11, r.w, 6, 3);
      ctx.fill();
      ctx.fillStyle = frac > 0.5 ? "#39ff88" : frac > 0.25 ? AMBER : RED;
      rr(ctx, r.x + 1, r.y - 10, Math.max(3, (r.w - 2) * frac), 4, 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPickup(ctx: CanvasRenderingContext2D, g: GameState, pk: Pickup) {
    const bobY = pk.y + Math.sin(g.t * 4 + pk.phase) * 3.5;
    ctx.save();
    if (pk.kind === "vada") {
      // Real medu vada photo (cut out), gently rocking as it floats.
      ctx.translate(pk.x, bobY);
      ctx.rotate(Math.sin(g.t * 3 + pk.phase) * 0.16);
      // Soft warm glow + drop shadow (cheap ellipses, no shadowBlur)
      ctx.fillStyle = "rgba(255,190,40,0.30)";
      ctx.beginPath();
      ctx.arc(0, 0, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,210,60,0.9)";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -g.t * 30;
      ctx.beginPath();
      ctx.arc(0, 0, 23.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(2, 15, 15, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const img = vadaImgRef.current;
      if (img && img.width > 0 && (img instanceof HTMLCanvasElement || img.complete)) {
        ctx.drawImage(img, -19, -19, 38, 38);
      } else {
        ctx.fillStyle = "#e08a2e";
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.arc(0, 0, 5.5, 0, Math.PI * 2, true);
        ctx.fill("evenodd");
      }
      // Rotating sparkle stars around the vada — collect me!
      ctx.fillStyle = "#ffe27a";
      for (let i = 0; i < 3; i++) {
        const a = g.t * 3.4 + pk.phase + (i * Math.PI * 2) / 3;
        const sx = Math.cos(a) * 25;
        const sy = Math.sin(a) * 20;
        const r = 3.4 + Math.sin(g.t * 6 + i * 2) * 1.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - r);
        ctx.lineTo(sx + r * 0.35, sy - r * 0.35);
        ctx.lineTo(sx + r, sy);
        ctx.lineTo(sx + r * 0.35, sy + r * 0.35);
        ctx.lineTo(sx, sy + r);
        ctx.lineTo(sx - r * 0.35, sy + r * 0.35);
        ctx.lineTo(sx - r, sy);
        ctx.lineTo(sx - r * 0.35, sy - r * 0.35);
        ctx.closePath();
        ctx.fill();
      }
      // Steam wisps — suda suda vada!
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 1.6;
      for (let i = -1; i <= 1; i += 2) {
        const sway = Math.sin(g.t * 4 + pk.phase + i * 2) * 2;
        ctx.beginPath();
        ctx.moveTo(i * 6, -20);
        ctx.quadraticCurveTo(i * 6 + sway, -25, i * 6 - sway, -30);
        ctx.stroke();
      }
    } else {
      ctx.translate(pk.x, bobY);
      ctx.fillStyle = "rgba(0,229,255,0.16)";
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 14 + Math.sin(g.t * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.9)";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -g.t * 26;
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#fff";
      ctx.font = '800 13px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText("+", 0, 4.5);
      ctx.textAlign = "left";
    }
    ctx.restore();
  }

  function drawBoss(ctx: CanvasRenderingContext2D, g: GameState) {
    const boss = g.boss;
    if (!boss) return;
    const regularIdx = clamp(boss.level - 1, 0, BOSS_URLS.length - 1);
    const img = boss.final ? finalBossImgRef.current : bossImgRefs.current[regularIdx];
    const stomp = boss.defeated ? 0 : -Math.abs(Math.sin(g.t * 6.5)) * (boss.final ? 7 : 5);
    const x = boss.x + (boss.enraged && !boss.defeated ? Math.sin(g.t * 42) * 1.6 : 0);
    const y = GROUND_Y - boss.h + stomp;
    // Fireball wind-up: 0 → 1 over the last 0.45s before a throw, so the
    // player can read the attack and time the dodge.
    const windup =
      !boss.defeated && boss.entered && boss.throwT < 0.45
        ? 1 - boss.throwT / 0.45
        : 0;

    // Ground shadow + stomp dust ring
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.beginPath();
    ctx.ellipse(x + boss.w / 2, GROUND_Y + 8, boss.w * 0.52, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (boss.defeated) {
      // Topple backwards with a little bounce.
      const fall = Math.min(1, boss.defeatT * 2.6);
      ctx.translate(x + boss.w / 2, GROUND_Y);
      ctx.rotate(-0.62 * fall * fall);
      ctx.translate(-(x + boss.w / 2), -GROUND_Y);
      ctx.globalAlpha = 0.82;
    } else if (windup > 0) {
      // Leans back as the fireball charges in his hand.
      ctx.translate(x + boss.w / 2, GROUND_Y);
      ctx.rotate(windup * 0.055);
      ctx.translate(-(x + boss.w / 2), -GROUND_Y);
    }
    // Aura behind the card (cheap layered strokes, no shadowBlur)
    if (!boss.defeated) {
      ctx.strokeStyle = boss.enraged
        ? `rgba(255,59,59,${0.55 + Math.sin(g.t * 11) * 0.25})`
        : boss.final
          ? "rgba(255,170,0,0.5)"
          : "rgba(255,46,136,0.4)";
      ctx.lineWidth = (boss.final ? 10 : 7) + (boss.enraged ? Math.sin(g.t * 11) * 2.5 : 0);
      rr(ctx, x - 4, y - 4, boss.w + 8, boss.h + 8, 17);
      ctx.stroke();
    }
    // Photo card
    rr(ctx, x, y, boss.w, boss.h, 14);
    ctx.fillStyle = "#1a0b16";
    ctx.fill();
    ctx.save();
    if (img && img.width > 0 && (img instanceof HTMLCanvasElement || img.complete)) {
      // Rounded corners are baked into the pre-scaled card — no per-frame clip.
      ctx.drawImage(img, x, y, boss.w, boss.h);
    } else {
      ctx.fillStyle = "#2a1030";
      ctx.fillRect(x, y, boss.w, boss.h);
      ctx.fillStyle = "#fff";
      ctx.font = '800 30px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText("?", x + boss.w / 2, y + boss.h / 2);
      ctx.textAlign = "left";
    }
    // Name plate
    ctx.fillStyle = boss.final ? "rgba(60,32,0,0.92)" : "rgba(5,6,15,0.88)";
    ctx.fillRect(x, y + boss.h - 28, boss.w, 28);
    ctx.fillStyle = AMBER;
    ctx.font = boss.final
      ? '800 15px "JetBrains Mono", monospace'
      : '800 13px "JetBrains Mono", monospace';
    ctx.textAlign = "center";
    ctx.fillText(
      boss.final ? "👑 FINAL BOSS 👑" : `★ BOSS LVL ${boss.level} ★`,
      x + boss.w / 2,
      y + boss.h - 9,
    );
    ctx.textAlign = "left";
    if (boss.hitT > 0) {
      ctx.globalAlpha = Math.min(0.6, boss.hitT * 4.2);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(x, y, boss.w, boss.h);
      ctx.globalAlpha = 1;
    }
    if (boss.enraged && !boss.defeated) {
      ctx.globalAlpha = 0.13 + Math.sin(g.t * 9) * 0.06;
      ctx.fillStyle = RED;
      ctx.fillRect(x, y, boss.w, boss.h);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.strokeStyle = boss.defeated ? "#5b6b9e" : boss.final ? AMBER : MAGENTA;
    ctx.lineWidth = boss.final ? 5 : 3.5;
    rr(ctx, x, y, boss.w, boss.h, 14);
    ctx.stroke();

    // Gold crown
    if (!boss.defeated) {
      const cx = x + boss.w / 2;
      const cy = y - 4 + Math.sin(g.t * 6.5) * 2;
      const cs = boss.final ? 1.45 : 1;
      ctx.fillStyle = AMBER;
      ctx.strokeStyle = "#9a6a00";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 24 * cs, cy);
      ctx.lineTo(cx - 24 * cs, cy - 16 * cs);
      ctx.lineTo(cx - 12 * cs, cy - 6 * cs);
      ctx.lineTo(cx, cy - 22 * cs);
      ctx.lineTo(cx + 12 * cs, cy - 6 * cs);
      ctx.lineTo(cx + 24 * cs, cy - 16 * cs);
      ctx.lineTo(cx + 24 * cs, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = RED;
      ctx.beginPath();
      ctx.arc(cx, cy - 7, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (windup > 0) {
      // The fireball charging in his throwing hand — dodge cue!
      const ox = x - 2;
      const oy = y + 60;
      const orad = 7 + windup * 19 + Math.sin(g.t * 30) * 2;
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.35 + windup * 0.65;
      ctx.drawImage(makeFireballCanvas(), ox - orad * 1.7, oy - orad * 1.7, orad * 3.4, orad * 3.4);
      ctx.restore();
      ctx.strokeStyle = `rgba(255,150,50,${0.4 + windup * 0.6})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ox, oy, orad + 5 + Math.sin(g.t * 16) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (!boss.defeated) {
      // Tamil taunt speech bubble
      ctx.font = '800 13px "JetBrains Mono", monospace';
      const tw = boss.taunt.length * 7.9;
      const bw = tw + 22;
      const bx = clamp(x + boss.w / 2 - bw / 2, 6, Math.max(6, viewW() - bw - 6));
      const by = y - 62 + Math.sin(g.t * 3) * 2.5;
      ctx.fillStyle = "#ffffff";
      rr(ctx, bx, by, bw, 30, 9);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + boss.w / 2 - 7, by + 29);
      ctx.lineTo(x + boss.w / 2 + 7, by + 29);
      ctx.lineTo(x + boss.w / 2, by + 41);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#160a1e";
      ctx.textAlign = "center";
      ctx.fillText(boss.taunt, bx + bw / 2, by + 20);
      ctx.textAlign = "left";
    } else {
      // Circling stars + DEFEATED stamp
      for (let i = 0; i < 3; i++) {
        const a = g.t * 4.5 + (i * Math.PI * 2) / 3;
        const sx = x + boss.w / 2 + Math.cos(a) * 30;
        const sy = y - 16 + Math.sin(a) * 8;
        ctx.fillStyle = AMBER;
        ctx.font = '800 16px "JetBrains Mono", monospace';
        ctx.textAlign = "center";
        ctx.fillText("★", sx, sy);
        ctx.textAlign = "left";
      }
      ctx.save();
      ctx.translate(x + boss.w / 2, y + boss.h / 2);
      ctx.rotate(-0.32);
      ctx.strokeStyle = RED;
      ctx.lineWidth = 3;
      ctx.strokeRect(-52, -15, 104, 30);
      ctx.fillStyle = RED;
      ctx.font = '800 16px "JetBrains Mono", monospace';
      ctx.textAlign = "center";
      ctx.fillText("DEFEATED", 0, 6);
      ctx.textAlign = "left";
      ctx.restore();
    }
  }

  // Fireballs: one additive sprite blit each, stretched along their flight
  // direction with a flickering white-hot core.
  function drawFireballs(ctx: CanvasRenderingContext2D, g: GameState) {
    if (g.fireballs.length === 0) return;
    const sprite = makeFireballCanvas();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const fb of g.fireballs) {
      const flicker = 1 + Math.sin(g.t * 34 + fb.spin * 7) * 0.13;
      const size = fb.r * 3.9 * flicker;
      ctx.save();
      ctx.translate(fb.x, fb.y);
      ctx.rotate(Math.atan2(fb.vy, fb.vx));
      ctx.scale(1.38, 1);
      ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
      ctx.restore();
      ctx.fillStyle = "rgba(255,252,230,0.95)";
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, fb.r * 0.4 * flicker, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,196,64,0.85)";
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, fb.r * 0.62 * flicker, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Bullets as glowing tracers: wide soft halo, bright core, hot head.
  function drawBullets(ctx: CanvasRenderingContext2D, g: GameState) {
    if (g.bullets.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (const b of g.bullets) {
      const tail = b.power > 1 ? 40 : 30;
      ctx.globalAlpha = 0.38;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.power > 1 ? 8 : 6;
      ctx.beginPath();
      ctx.moveTo(b.x - tail, b.y - (b.vy / b.vx) * tail);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(255,255,255,0.95)";
      ctx.lineWidth = b.power > 1 ? 3.4 : 2.6;
      ctx.beginPath();
      ctx.moveTo(b.x - tail * 0.72, b.y - (b.vy / b.vx) * tail * 0.72);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.power > 1 ? 4 : 3.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Boss health indicator: name + segmented HP bar with a white damage
  // ghost that drains behind every hit. Green → amber → red as he weakens.
  function drawBossHp(ctx: CanvasRenderingContext2D, g: GameState, vw: number) {
    const boss = g.boss;
    if (!boss || boss.defeated || phaseRef.current !== "running") return;
    const bw = Math.min(460, vw * 0.62);
    const bx = vw / 2 - bw / 2;
    const by = 44;
    const frac = clamp(boss.hp / boss.maxHp, 0, 1);
    const ghostFrac = clamp(boss.ghostHp / boss.maxHp, 0, 1);
    ctx.save();
    ctx.fillStyle = "rgba(5,6,15,0.82)";
    rr(ctx, bx - 10, by - 6, bw + 20, 42, 12);
    ctx.fill();
    ctx.strokeStyle = boss.enraged ? RED : boss.final ? AMBER : MAGENTA;
    ctx.lineWidth = 1.8;
    rr(ctx, bx - 10, by - 6, bw + 20, 42, 12);
    ctx.stroke();
    ctx.font = '800 11px "JetBrains Mono", monospace';
    ctx.fillStyle = boss.final ? AMBER : "#ff9ec4";
    ctx.textAlign = "left";
    ctx.fillText(
      boss.final ? "👑 FINAL BOSS HP" : `★ BOSS LVL ${boss.level} HP`,
      bx,
      by + 7,
    );
    ctx.textAlign = "right";
    ctx.fillStyle = "#ffffff";
    ctx.fillText(`${Math.max(0, boss.hp)} / ${boss.maxHp}`, bx + bw, by + 7);
    ctx.textAlign = "left";
    // Track, ghost, then the real bar
    ctx.fillStyle = "#1a2033";
    rr(ctx, bx, by + 13, bw, 13, 6.5);
    ctx.fill();
    if (ghostFrac > frac) {
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      rr(ctx, bx + 1.5, by + 14.5, Math.max(0, (bw - 3) * ghostFrac), 10, 5);
      ctx.fill();
    }
    ctx.fillStyle = frac > 0.5 ? "#39ff88" : frac > 0.25 ? AMBER : RED;
    if (frac > 0) {
      rr(ctx, bx + 1.5, by + 14.5, Math.max(6, (bw - 3) * frac), 10, 5);
      ctx.fill();
      // Gloss line
      ctx.globalAlpha = 0.45;
      ctx.fillStyle = "#ffffff";
      rr(ctx, bx + 3, by + 15.5, Math.max(4, (bw - 6) * frac), 3.5, 1.75);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // Segment ticks
    ctx.fillStyle = "rgba(5,6,15,0.55)";
    for (let i = 1; i < 10; i++) {
      ctx.fillRect(bx + (bw / 10) * i - 1, by + 13, 2, 13);
    }
    ctx.restore();
  }

  function drawPlayer(ctx: CanvasRenderingContext2D, g: GameState) {
    // On the menu the runner poses in the open centre gap (face visible);
    // in gameplay he returns to the left lane.
    const px = phaseRef.current === "ready" ? viewW() * 0.472 : playerX() + g.slideX;
    const pr = playerRect(g);
    const grounded = g.playerY <= 0;
    const dead = phaseRef.current === "over";

    // Ground shadow
    const shadowScale = clamp(1 - g.playerY / 340, 0.3, 1);
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.beginPath();
    ctx.ellipse(px, GROUND_Y + 7, 24 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (g.invuln > 0 && Math.sin(g.t * 34) > 0) ctx.globalAlpha = 0.35;
    ctx.translate(px, GROUND_Y - g.playerY);
    if (!grounded && !dead) ctx.rotate(clamp(-g.vy / 5200, -0.16, 0.22));
    if (g.spinT > 0 && !dead) ctx.rotate(-(1 - g.spinT / 0.45) * Math.PI * 2);
    if (dead) ctx.rotate(-0.5);
    // Squash on landing, stretch while rising — cartoon juice.
    const squash =
      g.landT > 0
        ? 0.8 + (1 - g.landT / 0.18) * 0.2
        : grounded
          ? 1
          : 1 + clamp(g.vy / 6500, -0.07, 0.13);
    ctx.scale(2 - squash > 1.18 ? 1.18 : 2 - squash, squash);

    const swing = Math.sin(g.runPhase);
    const ducking = pr.ducking;
    const friendImg = friendImgRef.current;
    const useFriend =
      characterRef.current === "friend" &&
      !!friendImg &&
      friendImg.width > 0 &&
      (friendImg instanceof HTMLCanvasElement || friendImg.complete);

    // Scarf trail (colour from the equipped skin)
    ctx.fillStyle = skinRef.current.scarf;
    for (let i = 0; i < 3; i++) {
      const wave = Math.sin(g.t * 13 - i * 1.4) * (3 + i * 2.4);
      const sx = (useFriend ? -32 : -12) - i * 13;
      const sy = (ducking ? -20 : useFriend ? -98 : -36) + wave + i * 2.5;
      ctx.beginPath();
      ctx.moveTo(sx + 13, sy - 4.5);
      ctx.lineTo(sx, sy + 1.5);
      ctx.lineTo(sx + 13, sy + 6);
      ctx.closePath();
      ctx.globalAlpha *= 1 - i * 0.22;
      ctx.fill();
    }
    ctx.globalAlpha = g.invuln > 0 && Math.sin(g.t * 34) > 0 ? 0.35 : 1;

    if (useFriend && friendImg) {
      // The uploaded friend photo as the runner: animated legs under the
      // photo torso, run bob and lean, squash-slide when ducking.
      ctx.strokeStyle = "#5c1030";
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      const hipY = -18;
      let footA: [number, number];
      let footB: [number, number];
      if (ducking) {
        footA = [18, -2];
        footB = [-15, -2];
      } else if (grounded && !dead) {
        footA = [swing * 16, -Math.max(0, Math.cos(g.runPhase)) * 10];
        footB = [-swing * 16, -Math.max(0, -Math.cos(g.runPhase)) * 10];
      } else if (dead) {
        footA = [11, -3];
        footB = [-10, -8];
      } else {
        footA = [12, -10];
        footB = [-12, -15];
      }
      ctx.beginPath();
      ctx.moveTo(0, hipY);
      ctx.lineTo(footA[0] * 0.55, hipY / 2 - 2);
      ctx.lineTo(footA[0], footA[1] - 3);
      ctx.moveTo(0, hipY);
      ctx.lineTo(footB[0] * 0.55, hipY / 2 - 2);
      ctx.lineTo(footB[0], footB[1] - 3);
      ctx.stroke();
      // Gold shoes to match the jewellery
      ctx.fillStyle = AMBER;
      rr(ctx, footA[0] - 4, footA[1] - 6, 16, 7, 3);
      ctx.fill();
      rr(ctx, footB[0] - 4, footB[1] - 6, 16, 7, 3);
      ctx.fill();
      // Photo sprite
      const bob = grounded && !dead && !ducking ? -Math.abs(Math.cos(g.runPhase)) * 3.5 : 0;
      ctx.save();
      ctx.translate(0, bob);
      if (ducking) {
        ctx.translate(8, 0);
        ctx.scale(1.25, 0.4);
      } else {
        ctx.rotate(0.05 + swing * 0.025);
      }
      if (dead) ctx.globalAlpha *= 0.8;
      const spriteH = 110;
      const spriteW = spriteH * (friendImg.width / friendImg.height);
      ctx.drawImage(friendImg, -spriteW / 2 + 2, -16 - spriteH, spriteW, spriteH);
      ctx.restore();
    } else if (ducking) {
      // Low slide pose
      ctx.fillStyle = "#0d1830";
      rr(ctx, -24, -25, 46, 21, 10);
      ctx.fill();
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Head
      ctx.fillStyle = "#0d1830";
      ctx.beginPath();
      ctx.arc(19, -19, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Visor
      ctx.fillStyle = CYAN;
      rr(ctx, 19, -23, 11, 6, 3);
      ctx.fill();
      // Sliding feet + sparks handled by dust
      ctx.fillStyle = MAGENTA;
      rr(ctx, 12, -6, 15, 6, 3);
      ctx.fill();
      rr(ctx, -22, -6, 13, 6, 3);
      ctx.fill();
    } else {
      // Legs
      ctx.strokeStyle = "#16264a";
      ctx.lineWidth = 7;
      ctx.lineCap = "round";
      const hipY = -20;
      let footA: [number, number];
      let footB: [number, number];
      if (grounded && phaseRef.current !== "over") {
        footA = [swing * 15, -Math.max(0, Math.cos(g.runPhase)) * 9];
        footB = [-swing * 15, -Math.max(0, -Math.cos(g.runPhase)) * 9];
      } else if (dead) {
        footA = [10, -3];
        footB = [-9, -8];
      } else {
        footA = [11, -9]; // tucked front
        footB = [-11, -14]; // trailing
      }
      ctx.beginPath();
      ctx.moveTo(0, hipY);
      ctx.lineTo(footA[0] * 0.55, hipY / 2 - 2);
      ctx.lineTo(footA[0], footA[1] - 3);
      ctx.moveTo(0, hipY);
      ctx.lineTo(footB[0] * 0.55, hipY / 2 - 2);
      ctx.lineTo(footB[0], footB[1] - 3);
      ctx.stroke();
      // Shoes
      ctx.fillStyle = MAGENTA;
      rr(ctx, footA[0] - 4, footA[1] - 6, 15, 6.5, 3);
      ctx.fill();
      rr(ctx, footB[0] - 4, footB[1] - 6, 15, 6.5, 3);
      ctx.fill();
      // Torso / hoodie
      ctx.fillStyle = "#0d1830";
      rr(ctx, -13, -44, 27, 27, 8);
      ctx.fill();
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Chest core
      ctx.fillStyle = AMBER;
      ctx.beginPath();
      ctx.arc(2, -31, 3.6, 0, Math.PI * 2);
      ctx.fill();
      // Arms are drawn with the gun below (two-handed hold).
      // Head with hood
      ctx.fillStyle = "#0d1830";
      ctx.beginPath();
      ctx.arc(3, -52, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      // Hood point
      ctx.fillStyle = MAGENTA;
      ctx.beginPath();
      ctx.moveTo(-6, -62);
      ctx.lineTo(-17, -55);
      ctx.lineTo(-5, -50);
      ctx.closePath();
      ctx.fill();
      // Visor eye
      ctx.fillStyle = "#03131c";
      rr(ctx, 2, -58, 14, 10, 5);
      ctx.fill();
      ctx.fillStyle = dead ? RED : CYAN;
      if (dead) {
        ctx.font = '800 10px "JetBrains Mono", monospace';
        ctx.fillText("×", 6, -49.5);
      } else {
        rr(ctx, 9, -55.5, 6, 4.5, 2);
        ctx.fill();
      }
    }

    // The gun — a real two-handed hold, not a floating prop. Both arms are
    // IK-posed to the grip and foregrip every frame, so the elbows bend,
    // the shoulders brace and the whole hold compresses under recoil,
    // bobs with the run cycle and tilts with jump / fall / duck.
    if (!dead) {
      const gun = gunRef.current;
      const heavy =
        gun.id === "sotta" ? 1 : gun.id === "vada-cannon" ? 0.85 : gun.id === "kutta" ? 0.45 : 0.65;
      const extraLen =
        gun.id === "sotta" ? 7 : gun.id === "vada-cannon" ? 5 : gun.id === "kutta" ? 3 : 0;
      // Spring-simulated recoil (updated in update()): the gun kicks back,
      // muzzle rises, then settles with a small overshoot — and the arms
      // absorb it through the IK below. Aim is spring-lagged + breathing.
      const kick = clamp(g.gunKick, -0.25, 1.35);
      const bobY =
        grounded && !ducking ? -Math.abs(Math.cos(g.runPhase)) * 3.5 : 0;
      const brace = g.fireHeld ? 2.5 : 0; // pulled into the shoulder while firing
      const gripX = ducking ? 16 - brace : (useFriend ? 18 : 10) - brace;
      const gripY = (ducking ? (useFriend ? -27 : -18) : useFriend ? -64 : -33) + bobY;
      const grip: [number, number] = [gripX, gripY];
      const len = (ducking ? (useFriend ? 32 : 30) : useFriend ? 36 : 34) + extraLen;
      const aim = g.gunAim - kick * 0.13 * heavy;
      const kickX = -kick * 7.5 * heavy;
      const kickY = kick * 2.2 * heavy;
      // Local gun point -> player space, scalar math (no per-frame closures
      // or tuple allocations in the hot draw path).
      const ca = Math.cos(aim);
      const sa = Math.sin(aim);
      const originX = gripX + kickX;
      const originY = gripY + kickY;
      const triggerHand: [number, number] = [
        originX + 6 * ca - 8 * sa,
        originY + 6 * sa + 8 * ca,
      ];
      const supportHand: [number, number] = [
        originX + (len - 15) * ca - 7.5 * sa,
        originY + (len - 15) * sa + 7.5 * ca,
      ];
      // Shoulder anchors (near = trigger side, far = support side)
      const nearShoulder: [number, number] = ducking
        ? [useFriend ? 18 : 8, (useFriend ? -31 : -20) + bobY]
        : [useFriend ? 24 : 4, (useFriend ? -76 : -39) + bobY];
      const farShoulder: [number, number] = ducking
        ? [useFriend ? -16 : 3, (useFriend ? -30 : -19) + bobY]
        : [useFriend ? -24 : 1, (useFriend ? -74 : -38) + bobY];
      // Two-bone IK: elbow drops back-and-down, and bends deeper as recoil
      // pushes the hands toward the shoulders.
      const elbowFor = (
        s: [number, number],
        h: [number, number],
        upper: number,
        fore: number,
      ): [number, number] => {
        const dx = h[0] - s[0];
        const dy = h[1] - s[1];
        const d = clamp(Math.hypot(dx, dy), 4, upper + fore - 0.5);
        const a = (upper * upper - fore * fore + d * d) / (2 * d);
        const hgt = Math.sqrt(Math.max(0, upper * upper - a * a));
        const ux = dx / Math.hypot(dx, dy);
        const uy = dy / Math.hypot(dx, dy);
        return [s[0] + ux * a - uy * hgt * 0.92, s[1] + uy * a + ux * hgt * 0.92];
      };
      const armScale = useFriend ? 1.55 : 1;
      const drawArm = (
        s: [number, number],
        h: [number, number],
        far: boolean,
      ) => {
        const e = elbowFor(s, h, 17 * armScale, 17 * armScale);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        // Upper arm (sleeve / bare arm), then forearm to the hand
        ctx.strokeStyle = useFriend
          ? far
            ? "#9c6238"
            : "#b97a4e"
          : far
            ? "#101d38"
            : "#16264a";
        ctx.lineWidth = (useFriend ? 10.5 : 7) * (far ? 0.88 : 1);
        ctx.beginPath();
        ctx.moveTo(s[0], s[1]);
        ctx.lineTo(e[0], e[1]);
        ctx.stroke();
        ctx.strokeStyle = useFriend
          ? far
            ? "#a96c40"
            : "#c98a5a"
          : far
            ? "#132242"
            : "#1b2c55";
        ctx.lineWidth = (useFriend ? 8.5 : 6) * (far ? 0.88 : 1);
        ctx.beginPath();
        ctx.moveTo(e[0], e[1]);
        ctx.lineTo(h[0], h[1]);
        ctx.stroke();
        // Gold armlet on the friend's support arm, matching the photo
        if (useFriend && far) {
          const mx = s[0] + (e[0] - s[0]) * 0.42;
          const my = s[1] + (e[1] - s[1]) * 0.42;
          ctx.strokeStyle = AMBER;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(mx - 2, my - 4.5);
          ctx.lineTo(mx + 3, my + 4.5);
          ctx.stroke();
        }
        // Shoulder cap so the arm grows out of the torso, not beside it
        ctx.fillStyle = useFriend ? (far ? "#9c6238" : "#5c1030") : "#0d1830";
        ctx.beginPath();
        ctx.arc(s[0], s[1], useFriend ? 7.5 : 5.5, 0, Math.PI * 2);
        ctx.fill();
      };
      // Far (support) arm behind the gun, near (trigger) arm over the torso
      drawArm(farShoulder, supportHand, true);
      drawArm(nearShoulder, triggerHand, false);

      ctx.save();
      ctx.translate(grip[0] + kickX, grip[1] + kickY);
      ctx.rotate(aim);
      const thick = gun.id === "vada-cannon" ? 1.5 : gun.id === "sotta" ? 1.3 : gun.id === "kutta" ? 0.85 : 1;
      // Stock tucked back toward the shoulder
      ctx.fillStyle = "#1c2233";
      rr(ctx, -13, -3.5, 11, 9.5 * thick, 3);
      ctx.fill();
      // Pistol grip + trigger guard
      ctx.save();
      ctx.translate(4, 4);
      ctx.rotate(0.32);
      rr(ctx, -3.5, 0, 7.5, 13, 3);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = "#3d4a78";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(12.5, 5.5, 4.2, 0.15 * Math.PI, 0.95 * Math.PI);
      ctx.stroke();
      // Receiver + barrel
      ctx.fillStyle = "#141824";
      rr(ctx, -5, -6.5 * thick, len - 4, 12 * thick, 3.5);
      ctx.fill();
      ctx.strokeStyle = g.chargeT > 0 ? AMBER : gun.color;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = "#2a3042";
      ctx.fillRect(len - 14, -3.6 * thick, 14, 5.6 * thick);
      // Muzzle brake
      ctx.fillStyle = AMBER;
      ctx.fillRect(len - 2, -4.6 * thick, 3.5, 7.6 * thick);
      ctx.fillStyle = "#141824";
      ctx.fillRect(len - 1.2, -3 * thick, 1.4, 4.4 * thick);
      // Handguard the support hand wraps
      ctx.fillStyle = "#232a3f";
      rr(ctx, len - 22, 1.5, 15, 6.5 * thick, 3);
      ctx.fill();
      ctx.strokeStyle = gun.color;
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(len - 19 + i * 4.5, 3);
        ctx.lineTo(len - 19 + i * 4.5, 3 + 4.5 * thick);
        ctx.stroke();
      }
      // Magazine / pump / drum / vada chamber, per gun
      if (gun.id === "kutta") {
        ctx.fillStyle = "#1c2233";
        ctx.beginPath();
        ctx.arc(13, 11, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = gun.color;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = gun.color;
        ctx.beginPath();
        ctx.arc(13, 11, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (gun.id === "sotta") {
        ctx.fillStyle = "#8a5a20";
        rr(ctx, len - 24, 2.5, 16, 6, 3);
        ctx.fill();
        ctx.strokeStyle = "#5f3c12";
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(len - 21 + i * 4, 3.5);
          ctx.lineTo(len - 21 + i * 4, 7.5);
          ctx.stroke();
        }
      } else if (gun.id === "vada-cannon") {
        ctx.fillStyle = "#3a2430";
        ctx.beginPath();
        ctx.arc(14, 2, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#e8a34c";
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        ctx.arc(14, 2, 5.2, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.translate(14, 5);
        ctx.rotate(0.22);
        ctx.fillStyle = "#1c2233";
        rr(ctx, -3.5, 0, 7, 12, 2.5);
        ctx.fill();
        ctx.fillStyle = gun.color;
        ctx.fillRect(-3.5, 9.5, 7, 2.4);
        ctx.restore();
      }
      // Gun stripe + sight + charging handle
      ctx.fillStyle = gun.color;
      ctx.fillRect(-2, -1.6, len - 18, 2.6);
      ctx.fillRect(len - 11, -10.5 * thick, 3, 4.5);
      ctx.fillRect(2, -9.5 * thick, 7, 3);
      // Muzzle flash star, scaled by gun weight
      if (g.muzzleT > 0) {
        const fr = (13 + heavy * 7) * (0.9 + Math.sin(g.t * 95) * 0.18);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.translate(len + 3, -1);
        ctx.fillStyle = "rgba(255,170,0,0.85)";
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4 + 0.2;
          const rad = k % 2 === 0 ? fr : fr * 0.36;
          const vx2 = Math.cos(a) * rad * (k === 0 ? 1.6 : 1);
          const vy2 = Math.sin(a) * rad;
          if (k === 0) ctx.moveTo(vx2, vy2);
          else ctx.lineTo(vx2, vy2);
        }
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#fffbe8";
        ctx.beginPath();
        ctx.arc(2, 0, 4.5 + heavy * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Hands wrapped on grip + foregrip, fingers curled over the top
      const drawHand = (h: [number, number], far: boolean) => {
        ctx.save();
        ctx.translate(h[0], h[1]);
        ctx.rotate(aim + 0.25);
        ctx.fillStyle = useFriend ? (far ? "#a96c40" : "#c98a5a") : CYAN;
        ctx.beginPath();
        ctx.ellipse(0, 0, useFriend ? 6 : 4.6, useFriend ? 5 : 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = useFriend ? "rgba(90,50,20,0.55)" : "rgba(3,40,52,0.6)";
        ctx.lineWidth = 1.3;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(-3 + i * 3, -3.5);
          ctx.lineTo(-2.4 + i * 3, 2.5);
          ctx.stroke();
        }
        ctx.restore();
      };
      drawHand(supportHand, true);
      drawHand(triggerHand, false);
    }

    // Equipped skin: pulsing aura + head accessory
    const skin = skinRef.current;
    if (skin.aura && !dead) {
      ctx.save();
      ctx.globalAlpha = 0.4 + Math.sin(g.t * 6) * 0.14;
      ctx.strokeStyle = skin.aura;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, ducking ? -14 : useFriend ? -62 : -32,
        (ducking ? 44 : useFriend ? 80 : 44) + Math.sin(g.t * 6) * 3,
        0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (skin.accessory !== "none" && !dead && !ducking) {
      const headY = useFriend ? -118 : -60;
      ctx.save();
      ctx.translate(useFriend ? 4 : 3, headY);
      if (skin.accessory === "crown") {
        ctx.fillStyle = AMBER;
        ctx.strokeStyle = "#9a6a00";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-17, 2); ctx.lineTo(-17, -11); ctx.lineTo(-8, -3);
        ctx.lineTo(0, -16); ctx.lineTo(8, -3); ctx.lineTo(17, -11); ctx.lineTo(17, 2);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = RED;
        ctx.beginPath(); ctx.arc(0, -4, 2.8, 0, Math.PI * 2); ctx.fill();
      } else if (skin.accessory === "glasses") {
        ctx.fillStyle = "#0a0a12";
        rr(ctx, -15, 8, 13, 8, 3); ctx.fill();
        rr(ctx, 3, 8, 13, 8, 3); ctx.fill();
        ctx.strokeStyle = AMBER;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-2, 11); ctx.lineTo(3, 11); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.fillRect(-12, 10, 5, 2);
        ctx.fillRect(6, 10, 5, 2);
      } else if (skin.accessory === "cap") {
        ctx.fillStyle = "#0d2b3d";
        ctx.beginPath();
        ctx.arc(0, 4, 15, Math.PI, 0);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = CYAN;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = CYAN;
        rr(ctx, 8, 1, 17, 5, 2.5); ctx.fill();
      } else if (skin.accessory === "flame") {
        for (let i = -1; i <= 1; i++) {
          const fh = 17 + Math.sin(g.t * 13 + i * 2.1) * 5 - Math.abs(i) * 4;
          ctx.fillStyle = i === 0 ? "#ffb74d" : "#ff5c2e";
          ctx.beginPath();
          ctx.moveTo(i * 9 - 6, 3);
          ctx.quadraticCurveTo(i * 9 - 4, -fh * 0.55, i * 9 + Math.sin(g.t * 11 + i) * 3, -fh);
          ctx.quadraticCurveTo(i * 9 + 5, -fh * 0.5, i * 9 + 6, 3);
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
    }

    // Shield ring
    if (g.shield) {
      ctx.strokeStyle = "rgba(0,229,255,0.9)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([9, 7]);
      ctx.lineDashOffset = -g.t * 44;
      ctx.beginPath();
      ctx.arc(
        0,
        ducking ? -14 : useFriend ? -62 : -32,
        ducking ? 40 : useFriend ? 76 : 40,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Golden charge aura while the sky-beam charge lasts: pulsing ring +
    // sparks spiralling up around the runner (deterministic, no allocs).
    if (g.chargeT > 0 && !dead) {
      const fade = Math.min(1, g.chargeT / 0.5);
      const cy = ducking ? -14 : useFriend ? -62 : -32;
      const cr = (ducking ? 44 : useFriend ? 80 : 44) + Math.sin(g.t * 9) * 4;
      ctx.globalAlpha = 0.75 * fade;
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, cy, cr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = fade;
      ctx.fillStyle = "#ffe27a";
      for (let i = 0; i < 7; i++) {
        const a = g.t * 5.2 + (i * Math.PI * 2) / 7;
        const sx = Math.cos(a) * cr;
        const sy = cy + Math.sin(a) * cr * 0.92 - ((g.t * 60 + i * 23) % 26);
        ctx.beginPath();
        ctx.arc(sx, sy, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // The yellow sky beam: one pre-rendered additive blit with a smooth
  // ease-in/out envelope, flickering side streaks and an expanding ground
  // ring. Deterministic (no per-frame allocations) for a buttery 60fps.
  function drawSkyBeam(ctx: CanvasRenderingContext2D, g: GameState, vh: number, yOff: number) {
    if (g.beamT <= 0) return;
    const progress = 1 - g.beamT / 1.15;
    const envelope = Math.sin(Math.min(1, progress * 1.12) * Math.PI);
    const px = playerX() + g.slideX;
    const top = -yOff - 10;
    const bottom = GROUND_Y - g.playerY + 6;
    const flicker = 0.86 + Math.sin(g.t * 46) * 0.14;
    const beamW = (118 + Math.sin(g.t * 30) * 14) * (0.55 + envelope * 0.45);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = envelope * flicker;
    ctx.drawImage(makeBeamCanvas(), px - beamW / 2, top, beamW, bottom - top);
    // Bright core line
    ctx.globalAlpha = envelope * 0.9;
    ctx.fillStyle = "#fffbe8";
    ctx.fillRect(px - 2.5, top, 5, bottom - top);
    // Energy streaks racing down the beam
    ctx.strokeStyle = "rgba(255,220,90,0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const sx = px + Math.sin(i * 2.4 + g.t * 3) * beamW * 0.26;
      const sy = top + ((g.t * 900 + i * 173) % Math.max(60, bottom - top));
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy + 34);
    }
    ctx.stroke();
    // Impact glow + expanding rings on the ground
    const glow = ctx.createRadialGradient(px, bottom, 2, px, bottom, 74);
    glow.addColorStop(0, "rgba(255,236,160,0.95)");
    glow.addColorStop(0.4, "rgba(255,196,0,0.45)");
    glow.addColorStop(1, "rgba(255,180,0,0)");
    ctx.globalAlpha = envelope;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(px, bottom, 74, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,214,64,0.9)";
    for (let i = 0; i < 2; i++) {
      const ringP = (progress * 1.6 + i * 0.5) % 1;
      ctx.globalAlpha = envelope * (1 - ringP) * 0.85;
      ctx.lineWidth = 3 - ringP * 1.6;
      ctx.beginPath();
      ctx.ellipse(px, GROUND_Y + 6, 26 + ringP * 96, 7 + ringP * 22, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    void vh;
  }

  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  function draw() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!ctxRef.current) {
      ctxRef.current = canvas.getContext("2d", {
        alpha: false,
        desynchronized: true,
      } as CanvasRenderingContext2DSettings);
    }
    const ctx = ctxRef.current;
    if (!ctx) return;
    const g = gameRef.current;
    const { w, h, dpr } = sizeRef.current;
    const scale = viewScale();
    const vw = w / scale;
    const vh = h / scale;
    const yOff = Math.max(0, (vh - VIEW_H) * 0.72);

    ctx.imageSmoothingQuality = scaleStepRef.current === 0 ? "medium" : "low";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#4fc3ff";
    ctx.fillRect(0, 0, w, h);
    ctx.scale(scale, scale);
    ctx.translate(0, yOff);
    if (g.shake > 0) ctx.translate(rand(-g.shake, g.shake) * 0.5, rand(-g.shake, g.shake) * 0.35);
    if (g.glitch > 0) ctx.translate(rand(-4, 4), 0);

    drawBackground(ctx, g, vw, vh, yOff);
    for (const pk of g.pickups) drawPickup(ctx, g, pk);
    for (const ob of g.obstacles) drawObstacle(ctx, g, ob);
    drawBoss(ctx, g);
    drawFireballs(ctx, g);
    drawSkyBeam(ctx, g, vh, yOff);
    // Afterimage trail
    for (const d of g.trail) {
      const a = (1 - d.life / 0.32) * 0.18;
      ctx.globalAlpha = a;
      ctx.fillStyle = g.chargeT > 0 ? AMBER : (skinRef.current.aura ?? CYAN);
      ctx.beginPath();
      ctx.ellipse(d.x, d.y - 52, 14, 38, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawPlayer(ctx, g);
    drawBullets(ctx, g);
    drawTerrainWeather(ctx, g, vw, vh, yOff);
    drawForeground(ctx, g, vw, vh, yOff);
    // Shockwave rings
    for (const r of g.rings) {
      const pr2 = r.life / r.maxLife;
      const ease = 1 - (1 - pr2) * (1 - pr2);
      ctx.globalAlpha = (1 - pr2) * 0.9;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 4 - pr2 * 2.6;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, 8 + ease * r.maxR, (8 + ease * r.maxR) * (r.flat ? 0.24 : 0.82), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Speed lines at high speed / while charged
    if (phaseRef.current === "running" && (g.speed > 580 || g.chargeT > 0)) {
      ctx.strokeStyle = g.chargeT > 0 ? "rgba(255,214,64,0.5)" : "rgba(255,255,255,0.34)";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const ly = 40 + hash(i * 13.7) * (GROUND_Y - 60);
        const lx = vw - ((g.dist * 2.2 + i * 211) % (vw + 240)) + 120;
        const len = 44 + hash(i * 4.3) * 70;
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + len, ly);
      }
      ctx.stroke();
    }

    // Boss fight banner on a dark pill so it reads over the bright campus
    if (g.boss && !g.boss.defeated && phaseRef.current === "running") {
      const label = g.boss.final
        ? "👑 FINAL BOSS — HOLD FIRE! DODGE 🔥"
        : "★ BOSS — HOLD FIRE! DODGE 🔥";
      ctx.font = '800 15px "JetBrains Mono", monospace';
      const bw = (g.boss.final ? 372 : 318);
      ctx.globalAlpha = 0.82 + Math.sin(g.t * 7) * 0.18;
      ctx.fillStyle = g.boss.final ? "rgba(60,32,0,0.88)" : "rgba(40,4,16,0.85)";
      rr(ctx, vw / 2 - bw / 2, 8, bw, 30, 15);
      ctx.fill();
      ctx.fillStyle = g.boss.final ? AMBER : "#ff5c5c";
      ctx.textAlign = "center";
      ctx.fillText(label, vw / 2, 29);
      ctx.textAlign = "left";
      ctx.globalAlpha = 1;
    }
    drawBossHp(ctx, g, vw);

    // Particles (rects, circles and spinning stars)
    for (const p of g.particles) {
      ctx.globalAlpha = 1 - p.life / p.maxLife;
      ctx.fillStyle = p.color;
      if (p.shape === "circle") {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size / 1.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === "star") {
        const r = p.size;
        const rot = p.life * 7 + p.x * 0.01;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = rot + (k * Math.PI) / 4;
          const rad = k % 2 === 0 ? r : r * 0.38;
          const vx2 = p.x + Math.cos(a) * rad;
          const vy2 = p.y + Math.sin(a) * rad;
          if (k === 0) ctx.moveTo(vx2, vy2);
          else ctx.lineTo(vx2, vy2);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;

    // Floating score text: one clean dark pill per message, so it stays
    // readable over the bright campus without a heavy outline.
    for (const tx of g.texts) {
      const max = tx.big ? 1.4 : 0.8;
      const alpha = clamp(1 - tx.life / max, 0, 1);
      ctx.font = tx.big
        ? '800 19px "JetBrains Mono", monospace'
        : '700 13px "JetBrains Mono", monospace';
      if (tx.w === undefined) tx.w = ctx.measureText(tx.text).width;
      const tw = tx.w;
      const ph = tx.big ? 32 : 24;
      const px = clamp(tx.x, tw / 2 + 14, Math.max(tw / 2 + 14, vw - tw / 2 - 14));
      ctx.globalAlpha = alpha * 0.78;
      ctx.fillStyle = "#070a16";
      rr(ctx, px - tw / 2 - 11, tx.y - ph / 2 - 6, tw + 22, ph, ph / 2);
      ctx.fill();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = tx.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tx.text, px, tx.y - 5);
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
    }
    ctx.globalAlpha = 1;

    // Hurt vignette — red flash when a heart is lost
    if (g.damageFlash > 0) {
      ctx.globalAlpha = g.damageFlash * 0.2;
      ctx.fillStyle = RED;
      ctx.fillRect(0, -yOff, vw, vh);
      ctx.globalAlpha = g.damageFlash * 0.5;
      ctx.strokeStyle = RED;
      ctx.lineWidth = 26;
      ctx.strokeRect(0, -yOff, vw, vh);
      ctx.globalAlpha = 1;
    }

    // Glitch slice bars
    if (g.glitch > 0) {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle =
          i % 2 === 0 ? "rgba(255,46,136,0.16)" : "rgba(0,229,255,0.16)";
        ctx.fillRect(rand(-20, 20), rand(-yOff, vh - yOff), vw, rand(2, 9));
      }
    }
  }

  // --- effects -------------------------------------------------------------------
  const tickRef = useRef<(dt: number) => void>(() => {});
  tickRef.current = (dt: number) => {
    // Substep the simulation on long frames so a dropped frame never turns
    // into slow-motion; draw exactly once per display frame.
    if (dt > 1 / 45) {
      update(dt / 2);
      update(dt / 2);
    } else {
      update(dt);
    }
    draw();
  };

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const SCALE_STEPS = [1, 0.82, 0.66, 0.5];
    let cpuEma = 6;
    let cooldown = 0;
    const loop = (now: number) => {
      const rawMs = now - last;
      last = now;
      const phase = phaseRef.current;
      // Paused / settled game-over screens are static: draw once, then idle
      // the GPU completely instead of repainting 60x a second.
      const g = gameRef.current;
      const settled =
        phase === "paused" ||
        overlayOpenRef.current || // market / scores cover the canvas fully
        ((phase === "over" || phase === "won") &&
          g.particles.length === 0 &&
          g.texts.length === 0 &&
          g.shake <= 0);
      const cpuStart = performance.now();
      if (!settled || lastPhaseDrawnRef.current !== phase || forceDrawRef.current) {
        forceDrawRef.current = false;
        try {
          tickRef.current(clamp(rawMs / 1000, 0, 1 / 20));
        } catch {
          // One bad frame (missing canvas API on an old webview) must not
          // kill the loop and freeze the game on a black canvas.
        }
        lastPhaseDrawnRef.current = phase;
      }
      // Dynamic resolution: react within ~half a second using the real
      // CPU cost of update+draw (vsync hides GPU cost in raw frame time,
      // so both signals are used). Steps back up only with clear headroom.
      if (phase === "running" && rawMs > 0 && rawMs < 100) {
        cpuEma = cpuEma * 0.9 + (performance.now() - cpuStart) * 0.1;
        frameEmaRef.current = frameEmaRef.current * 0.92 + rawMs * 0.08;
        frameCountRef.current += 1;
        cooldown = Math.max(0, cooldown - 1);
        if (frameCountRef.current >= 36 && cooldown === 0) {
          frameCountRef.current = 0;
          const struggling = cpuEma > 10.5 || frameEmaRef.current > 18.6;
          const headroom = cpuEma < 5.5 && frameEmaRef.current < 17.4;
          if (struggling && scaleStepRef.current < SCALE_STEPS.length - 1) {
            scaleStepRef.current += 1;
            cooldown = 50;
            applySizeRef.current();
          } else if (headroom && scaleStepRef.current > 0) {
            scaleStepRef.current -= 1;
            cooldown = 160;
            applySizeRef.current();
          }
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    // Low-end phones/PCs start at a lighter render scale; dynamic resolution
    // above adjusts from there based on real frame times.
    const nav = navigator as Navigator & { deviceMemory?: number };
    const lowEnd =
      (navigator.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
    const maxDpr = lowEnd ? 1.15 : 1.5;
    const SCALE_STEPS = [1, 0.82, 0.66, 0.5];
    let retry = 0;
    const apply = () => {
      // clientWidth/Height are LAYOUT size, unaffected by the CSS rotation
      // used for horizontal mode. getBoundingClientRect() would report the
      // rotated (swapped) box and stretch the canvas into a black mess.
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (w < 2 || h < 2) {
        // Mid-rotation the box can report 0 for a frame. Retry shortly
        // instead of keeping a stale (black) canvas size.
        if (retry < 12) {
          retry += 1;
          window.setTimeout(apply, 90);
        }
        return;
      }
      retry = 0;
      const factor = SCALE_STEPS[scaleStepRef.current] ?? 1;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr) * factor;
      const cw = Math.round(w * dpr);
      const ch = Math.round(h * dpr);
      sizeRef.current = { w, h, dpr };
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }
      forceDrawRef.current = true; // repaint once at the new size
    };
    applySizeRef.current = apply;
    apply();
    // Older in-app webviews may lack ResizeObserver; the viewport-signal
    // listeners below cover sizing there instead of crashing the mount.
    const ro =
      typeof ResizeObserver === "function" ? new ResizeObserver(apply) : null;
    ro?.observe(wrap);
    // Some in-app webviews don't fire ResizeObserver across a fullscreen or
    // orientation change, which left a black screen in landscape mode.
    // Re-measure on every viewport signal, a few times as it settles.
    const kick = () => {
      apply();
      requestAnimationFrame(apply);
      window.setTimeout(apply, 120);
      window.setTimeout(apply, 350);
      window.setTimeout(apply, 700);
    };
    window.addEventListener("resize", kick);
    window.addEventListener("orientationchange", kick);
    document.addEventListener("fullscreenchange", kick);
    window.visualViewport?.addEventListener("resize", kick);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", kick);
      window.removeEventListener("orientationchange", kick);
      document.removeEventListener("fullscreenchange", kick);
      window.visualViewport?.removeEventListener("resize", kick);
    };
  }, []);

  const keyRef = useRef<(e: KeyboardEvent, down: boolean) => void>(() => {});
  keyRef.current = (e, down) => {
    const code = e.code;
    if (openingRef.current !== "done") {
      if (["Space", "Enter"].includes(code)) e.preventDefault();
      if (down && !e.repeat && (code === "Space" || code === "Enter")) skipOpening();
      return;
    }
    if (tutorialOpen) {
      if (["Space", "ArrowRight", "ArrowLeft"].includes(code)) e.preventDefault();
      if (!down || e.repeat) return;
      if (code === "Space" || code === "Enter" || code === "ArrowRight") nextTutorial();
      else if (code === "ArrowLeft") backTutorial();
      else if (code === "Escape") skipTutorial();
      return;
    }
    if (["Space", "ArrowUp", "ArrowDown"].includes(code)) e.preventDefault();
    if (code === "KeyF" || code === "KeyX" || code === "KeyJ") {
      setFire(down);
      return;
    }
    if (down && e.repeat) return;
    if (code === "Space" || code === "ArrowUp" || code === "KeyW") {
      if (down) doJump();
    } else if (code === "ArrowDown" || code === "KeyS") {
      setDuck(down);
    } else if (down && (code === "KeyP" || code === "Escape")) {
      pauseToggle();
    } else if (down && code === "KeyM") {
      toggleMute();
    } else if (down && code === "Enter" && phaseRef.current !== "running") {
      doJump();
    }
  };

  useEffect(() => {
    const down = (e: KeyboardEvent) => keyRef.current(e, true);
    const up = (e: KeyboardEvent) => keyRef.current(e, false);
    const vis = () => {
      if (document.hidden && phaseRef.current === "running") pauseToggle();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      document.removeEventListener("visibilitychange", vis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleMute() {
    mutedRef.current = !mutedRef.current;
    setMuted(mutedRef.current);
    if (mutedRef.current) {
      stopVoice();
      stopAmbience();
    } else if (phaseRef.current === "running") {
      startAmbience(gameRef.current.terrain);
    }
  }

  // Horizontal mode WITHOUT fullscreen / orientation.lock: those APIs
  // black-screened the game inside the Muse app's portrait webview the
  // moment horizontal was clicked, while portrait played fine. Instead the
  // stage itself rotates 90° in-page (see .horizontal-stage in theme.css)
  // and the player turns the phone sideways — same horizontal battlefield,
  // nothing for the host webview to fight, no black screen.
  function tryLandscape() {
    setGateDismissed(true);
    setHorizontal(true);
  }
  function exitHorizontal() {
    setHorizontal(false);
  }
  // Re-measure the canvas as the stage rotates in/out, and repaint.
  useEffect(() => {
    const raf = requestAnimationFrame(() => applySizeRef.current());
    const t = window.setTimeout(() => applySizeRef.current(), 140);
    forceDrawRef.current = true;
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
    };
  }, [horizontal]);
  // If the host DOES rotate the viewport to real landscape (browser tab,
  // split-screen), drop the in-page rotation so it never double-rotates.
  useEffect(() => {
    if (!horizontal) return;
    const mq = window.matchMedia("(orientation: landscape)");
    const onChange = () => {
      if (mq.matches) setHorizontal(false);
    };
    onChange();
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, [horizontal]);

  function openScores() {
    if (phaseRef.current === "running") setPhase("paused");
    setShowScores(true);
  }

  // --- UI ----------------------------------------------------------------------
  const hi = Math.max(best, hud.score);
  const topRuns = scores.data?.topRuns ?? [];

  function topRunsList(limit: number) {
    if (scores.isPending)
      return <p className="py-3 text-sm text-[var(--dim)]">Loading runs…</p>;
    if (topRuns.length === 0)
      return (
        <p className="py-3 text-sm text-[var(--dim)]">
          No runs yet. Set the first record.
        </p>
      );
    const medal = ["#ffc400", "#d7e3ff", "#ff9a5c"];
    return (
      <ol className="w-full space-y-1.5">
        {topRuns.slice(0, limit).map((r, i) => (
          <li
            key={r.id}
            className={`grid grid-cols-[2rem_1fr_auto] items-center gap-3 rounded-xl px-3 py-2 text-left ${
              i === 0
                ? "border border-[rgba(255,196,0,0.45)] bg-[rgba(255,196,0,0.13)]"
                : "border border-white/[0.06] bg-white/[0.045]"
            }`}
          >
            <span
              className="font-display text-base font-bold tabular-nums"
              style={{ color: medal[i] ?? "#8b93b8" }}
            >
              {i === 0 ? "♛" : i + 1}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold text-white">
                {r.name || "Runner"}
              </span>
              <span className="block text-[10px] font-bold tracking-wider text-[var(--dim)]">
                {r.distance}m · {r.bits} VADA
              </span>
            </span>
            <span className="font-display text-lg font-bold tabular-nums text-[var(--accent)]">
              {r.score.toLocaleString()}
            </span>
          </li>
        ))}
      </ol>
    );
  }

  const bossPct =
    phase === "ready"
      ? 0
      : hud.bosses >= FINAL_BOSS_LEVEL
        ? 100
        : Math.min(100, ((BOSS_EVERY_M - hud.bossIn) / BOSS_EVERY_M) * 100);
  const terrainDef = TERRAINS[hud.terrain];
  const loadStatus =
    loadPct >= 100
      ? "READY!"
      : loadPct < 30
        ? "Loading PSG campus…"
        : loadPct < 55
          ? "Waking the bosses…"
          : loadPct < 80
            ? "Frying fresh vada…"
            : "Charging guns…";
  const loadTips = [
    "Jump the books, duck the sem exam paper, shoot the bosses.",
    "NORMAL terrain is open first — beat its secret final boss to unlock RAIN.",
    "Hold FIRE to melt boss HP. You can shoot fireballs out of the air.",
    "Collect vada lines and spend them in the Market on high-power guns.",
  ];
  const loadTip = loadTips[Math.min(3, Math.floor(loadPct / 26))] ?? loadTips[0] ?? "";
  const dailyPct = Math.min(100, (daily.progress / dailyDef.target) * 100);

  // Shared price / equip button for every store card.
  function priceButton(opts: {
    label: string;
    aria: string;
    state: "equipped" | "owned" | "buy" | "locked";
    price: number;
    onClick: () => void;
  }) {
    const styles = {
      equipped: "bg-[linear-gradient(180deg,#d8ab4a,#a87c24)] text-[#1a1206] shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_6px_16px_rgba(0,0,0,0.45)]",
      owned:
        "border border-[var(--accent)] bg-[rgba(0,229,255,0.12)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]",
      buy: "bg-[linear-gradient(180deg,#e0aa3e,#b07f1e)] text-[#1a1206] shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_6px_16px_rgba(0,0,0,0.45)]",
      locked: "bg-white/[0.06] text-[#7c87ad]",
    } as const;
    return (
      <button
        type="button"
        aria-label={opts.aria}
        onClick={opts.onClick}
        disabled={opts.state === "equipped" || opts.state === "locked"}
        className={`btn-push mt-auto flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-[12px] font-extrabold tracking-[0.14em] disabled:cursor-default ${styles[opts.state]}`}
      >
        {(opts.state === "buy" || opts.state === "locked") && (
          <VadaIcon className="h-4.5 w-4.5" />
        )}
        {opts.label}
      </button>
    );
  }

  return (
    <OneScreen maxWidth="100%" className="bg-[var(--bg)] text-[var(--text)]">
      {/* Shooting games are horizontal: portrait phones get a rotate gate,
          landscape gets the full game. Desktop windows are unaffected. */}
      <div className={`fixed inset-0 z-50 hidden flex-col items-center justify-center gap-4 bg-[radial-gradient(120%_90%_at_50%_0%,#1b2560_0%,#0a1030_45%,#240b2e_100%)] px-6 text-center ${gateDismissed || horizontal || openingStage !== "done" || !accountUser ? "" : "portrait:max-[820px]:flex"}`}>
        <div className="rotate-phone flex h-24 w-14 items-center justify-center rounded-[14px] border-[3px] border-[var(--accent)] bg-[rgba(4,40,52,0.85)] shadow-[0_0_28px_rgba(0,229,255,0.45)]" aria-hidden="true">
          <span className="text-3xl">🔫</span>
        </div>
        <h2 className="glitch-text font-display text-4xl font-bold tracking-tight whitespace-nowrap text-white">
          404 RUNNER
        </h2>
        <p className="text-sm font-extrabold tracking-[0.28em] text-[var(--amber)]">
          ↻ HORIZONTAL MODE
        </p>
        <p className="max-w-xs text-sm leading-relaxed text-[#c7d2f5]">
          Shooting-game style — tap horizontal, then turn your phone
          sideways for the full battlefield, guns, bosses and fireballs.
        </p>
        <button
          type="button"
          onClick={tryLandscape}
          className="btn-push rounded-2xl border border-[var(--accent)] bg-[var(--accent)] px-7 py-3.5 text-base font-extrabold tracking-widest text-[var(--on-accent)] shadow-[0_10px_28px_rgba(0,229,255,0.4)]"
        >
          ↻ HORIZONTAL MODE
        </button>
        <button
          type="button"
          onClick={() => setGateDismissed(true)}
          className="btn-push rounded-2xl border border-white/25 bg-white/[0.06] px-6 py-3 text-sm font-extrabold tracking-widest text-[#c7d2f5]"
        >
          ▶ PLAY IN PORTRAIT
        </button>
        <p className="text-[9px] font-bold tracking-[0.22em] text-white/45">
          MADE BY MAHANT · 404 LAB TECH
        </p>
      </div>

      {/* Full-bleed game stage — HUD floats over the game so the playfield
          gets every pixel of the screen, phone landscape included. */}
      <OneScreen.Fill className="relative overflow-hidden">
        <div
          ref={wrapRef}
          className={`game-stage touch-none overflow-hidden bg-[#4fc3ff] select-none ${
            horizontal ? "horizontal-stage" : "relative h-full w-full"
          }`}
          onPointerDown={(e) => {
            if (phase === "running") {
              e.preventDefault();
              doJump();
            }
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" aria-label="404 Runner game screen" />
          {/* Soft top shade so HUD text always reads over the bright campus */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-[4] h-24 bg-[linear-gradient(180deg,rgba(3,5,14,0.55),transparent)]" />

          {/* ---- HUD bar ---- */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[15] flex items-start gap-2 px-3 pt-3 sm:gap-3 sm:px-4">
            <div className="glass flex items-center gap-3 rounded-2xl px-3.5 py-2 sm:gap-4 sm:px-4">
              <div>
                <div className="text-[8.5px] font-extrabold tracking-[0.3em] text-[var(--dim)]">SCORE</div>
                <div className="font-display text-[24px] leading-none font-bold tabular-nums text-[var(--accent)] sm:text-[28px]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div className="h-8 w-px bg-white/12" aria-hidden="true" />
              <div className="hidden min-[480px]:block">
                <div className="text-[8.5px] font-extrabold tracking-[0.3em] text-[var(--dim)]">BEST</div>
                <div className="font-display text-[17px] leading-tight font-bold tabular-nums text-white">
                  {hi.toLocaleString()}
                </div>
              </div>
              <div className="hidden min-[640px]:block">
                <div className="text-[8.5px] font-extrabold tracking-[0.3em] text-[var(--dim)]">DIST</div>
                <div className="font-display text-[17px] leading-tight font-bold tabular-nums text-white">
                  {hud.distance}m
                </div>
              </div>
            </div>

            {/* Boss progress — centre, fills to the next 200m boss */}
            <div className="flex min-w-0 flex-1 justify-center pt-1">
              {phase !== "over" && phase !== "won" && (
                <div className="glass-soft hidden w-full max-w-[330px] items-center gap-2.5 rounded-full py-2 pr-3.5 pl-4 min-[560px]:flex" aria-hidden="true">
                  <span className="text-[8.5px] font-extrabold tracking-[0.22em] whitespace-nowrap text-[#ff9ec4]">
                    {hud.bosses >= FINAL_BOSS_LEVEL ? "GAME CLEAR" : "NEXT BOSS"}
                  </span>
                  <div className="h-[6px] min-w-0 flex-1 overflow-hidden rounded-full bg-white/12">
                    <div
                      className="h-full rounded-full bg-[linear-gradient(90deg,#ff2e88,#ff7a3c)] transition-[width] duration-200"
                      style={{ width: `${bossPct}%` }}
                    />
                  </div>
                  <span className="min-w-9 text-right text-[11px] font-extrabold tabular-nums text-[#ff9ec4]">
                    {hud.bosses >= FINAL_BOSS_LEVEL
                      ? "🏆"
                      : phase === "running" && hud.bossIn === 0
                        ? "FIGHT!"
                        : `${hud.bossIn}m`}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="glass flex items-center gap-2 rounded-2xl px-3 py-2" aria-label={phase === "running" || phase === "paused" ? `${hud.bits} vada this run` : `${wallet} vada in wallet`}>
                <VadaIcon className="h-6 w-6" />
                <div>
                  <div className="text-[8.5px] font-extrabold tracking-[0.3em] text-[var(--dim)]">VADA</div>
                  <div className="font-display text-[17px] leading-tight font-bold tabular-nums text-[var(--amber)]">
                    {phase === "running" || phase === "paused" ? hud.bits : wallet}
                  </div>
                </div>
              </div>
              <div className="pointer-events-auto flex gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  aria-label="Top runs"
                  onClick={openScores}
                  className="btn-push glass h-11 rounded-2xl px-3 text-[11px] font-extrabold tracking-[0.18em] text-[#c7d2f5] hover:text-[var(--accent)]"
                >
                  TOP
                </button>
                <button
                  type="button"
                  aria-label={muted ? "Unmute sound" : "Mute sound"}
                  onClick={toggleMute}
                  className="btn-push glass h-11 w-11 rounded-2xl text-[15px] text-[#c7d2f5] hover:text-[var(--accent)]"
                >
                  {muted ? "✕♪" : "♪"}
                </button>
                <button
                  type="button"
                  aria-label={phase === "paused" ? "Resume game" : "Pause game"}
                  onClick={pauseToggle}
                  disabled={phase !== "running" && phase !== "paused"}
                  className="btn-push glass h-11 w-11 rounded-2xl text-[13px] text-[#c7d2f5] hover:text-[var(--accent)] disabled:opacity-35"
                >
                  {phase === "paused" ? "▶" : "❚❚"}
                </button>
              </div>
            </div>
          </div>

          {/* Always-visible escape from horizontal mode */}
          {horizontal && (
            <button
              type="button"
              aria-label="Exit horizontal mode, back to portrait"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={exitHorizontal}
              className="btn-push glass absolute top-[74px] right-3 z-[16] rounded-full px-3.5 py-2 text-[10px] font-extrabold tracking-[0.18em] text-[#c7d2f5] sm:right-4"
            >
              ↩ PORTRAIT
            </button>
          )}

          {/* ARREAR stamp popup — slams in on every heart-losing hit */}
          {arrear && (
            <div
              key={arrear.id}
              role="alert"
              aria-label={`Arrear! ${arrear.source} hit you. ${arrear.livesLeft} lives left.`}
              className="arrear-pop pointer-events-none absolute inset-0 z-[25] flex items-center justify-center px-4"
            >
              <div className="arrear-stamp rounded-2xl px-7 py-4 text-center sm:px-10 sm:py-5">
                <div className="text-[10px] font-extrabold tracking-[0.42em] text-[#ffb3ba]">
                  📝 SEMESTER RESULT
                </div>
                <div className="font-display text-[54px] leading-none font-bold tracking-tight text-white drop-shadow-[0_4px_0_rgba(120,0,10,0.9)] sm:text-[76px]">
                  ARREAR!
                </div>
                <div className="mt-1 text-base font-extrabold tracking-[0.18em] text-[var(--amber)] sm:text-xl">
                  ARREAR DA DEII 😂
                </div>
                <div className="mt-2 text-[11px] font-extrabold tracking-[0.16em] text-white/90 sm:text-xs">
                  {arrear.source} HIT YOU · -1 ♥ ·{" "}
                  {arrear.livesLeft > 0
                    ? `${"♥".repeat(arrear.livesLeft)} LEFT`
                    : "FULL ARREAR · SEM REPEAT!"}
                </div>
              </div>
            </div>
          )}

          {/* Live status pills under the score */}
          <div className={`pointer-events-none absolute top-[74px] left-3 z-[15] items-center gap-1.5 sm:left-4 ${phase === "running" || phase === "paused" ? "flex" : "hidden"}`}>
            <span
              role="img"
              aria-label={`${hud.lives} of 3 lives left`}
              className={`glass-soft rounded-full px-2.5 py-1.5 text-[13px] leading-none tracking-[0.14em] ${hud.lives === 1 && phase === "running" ? "animate-pulse" : ""}`}
            >
              <span className="text-[#ff4d6d]">{"♥".repeat(Math.max(0, hud.lives))}</span>
              <span className="text-white/25">{"♥".repeat(Math.max(0, 3 - hud.lives))}</span>
            </span>
            <span
              role="img"
              aria-label={`${terrainDef.label} terrain, ${terrainDef.difficulty.toLowerCase()} difficulty. ${terrainDef.desc}`}
              className="glass-soft rounded-full px-2.5 py-1.5 text-[10px] font-extrabold tracking-widest whitespace-nowrap"
              style={{ color: terrainDef.color }}
            >
              {terrainDef.icon} {terrainDef.label} · {terrainDef.difficulty} · {terrainDef.tag}
            </span>
            {hud.combo >= 2 && phase === "running" && (
              <span className="glass-soft rounded-full px-2.5 py-1.5 text-[10px] font-extrabold tracking-widest text-[#ff9ec4]">
                COMBO ×{hud.combo}
              </span>
            )}
            {hud.charge && (
              <span className="glass-soft rounded-full px-2.5 py-1.5 text-[10px] font-extrabold tracking-widest text-[var(--amber)]">
                ⚡ CHARGED
              </span>
            )}
            {hud.shield && (
              <span className="glass-soft rounded-full px-2.5 py-1.5 text-[10px] font-extrabold tracking-widest text-[var(--accent)]">
                SHIELD
              </span>
            )}
          </div>

          {/* Beginner hint for the first stretch of every run */}
          {phase === "running" && hud.distance < 35 && (
            <div
              aria-hidden="true"
              className="glass-soft pointer-events-none absolute top-[112px] left-1/2 z-[15] -translate-x-1/2 rounded-full px-3.5 py-1.5 text-[9.5px] font-extrabold tracking-[0.14em] whitespace-nowrap text-[#bffbff] min-[560px]:top-[74px] sm:text-[11px] sm:tracking-[0.18em]"
            >
              ▲ JUMP · ▼ DUCK · ◎ HOLD FIRE
            </div>
          )}

          {/* On-screen neon controls: left thumb JUMP + DUCK together,
              right thumb FIRE alone on the right side. */}
          <button
            type="button"
            aria-label="Duck"
            className={`ctl-btn ctl-duck bottom-6 left-[120px] z-[5] sm:bottom-8 sm:left-[150px] ${phase === "running" || phase === "paused" ? "flex" : "hidden"} h-[76px] w-[76px] landscape:h-[64px] landscape:w-[64px] touch-none flex-col items-center justify-center select-none sm:h-[90px] sm:w-[90px]`}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                /* pointer already released */
              }
              setDuck(true);
            }}
            onPointerUp={() => setDuck(false)}
            onPointerCancel={() => setDuck(false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <svg className="ctl-icon ctl-icon-duck h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6l8 7 8-7" opacity="0.45" /><path d="M4 12l8 7 8-7" /></svg>
            <span className="mt-0.5 text-[10px] font-extrabold tracking-[0.22em] text-white">DUCK</span>
            <span className="text-[8px] font-bold tracking-[0.22em] opacity-75">HOLD</span>
          </button>
          <button
            type="button"
            aria-label="Fire gun — hold to shoot"
            className={`ctl-btn ctl-fire right-4 bottom-4 z-[5] sm:right-6 sm:bottom-6 ${phase === "running" || phase === "paused" ? "flex" : "hidden"} h-[104px] w-[104px] landscape:h-[88px] landscape:w-[88px] touch-none flex-col items-center justify-center select-none sm:h-[118px] sm:w-[118px]`}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                /* pointer already released */
              }
              setFire(true);
            }}
            onPointerUp={() => setFire(false)}
            onPointerCancel={() => setFire(false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <svg className="ctl-icon ctl-icon-fire h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="7" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /><circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none" /></svg>
            <span className="mt-0.5 text-[11px] font-extrabold tracking-[0.22em] text-white">FIRE</span>
            <span className="max-w-full truncate px-1.5 text-[7.5px] font-extrabold tracking-[0.14em] uppercase opacity-80">
              {gunDef.name}
            </span>
          </button>
          <button
            type="button"
            aria-label="Jump"
            className={`ctl-btn ctl-jump bottom-4 left-4 z-[5] ${phase === "running" || phase === "paused" ? "flex" : "hidden"} h-[96px] w-[96px] landscape:h-[80px] landscape:w-[80px] touch-none flex-col items-center justify-center select-none sm:bottom-6 sm:left-6 sm:h-[112px] sm:w-[112px]`}
            onPointerDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
              doJump();
            }}
            onContextMenu={(e) => e.preventDefault()}
          >
            <svg className="ctl-icon ctl-icon-jump h-9 w-9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12l8-7 8 7" /><path d="M4 18l8-7 8 7" opacity="0.45" /></svg>
            <span className="mt-0.5 text-[11px] font-extrabold tracking-[0.22em] text-white">JUMP</span>
            <span className="text-[8px] font-bold tracking-[0.2em] opacity-75">TAP ×2 DOUBLE</span>
          </button>

          {/* Credits watermark */}
          <div
            aria-hidden="true"
            className={`glass-soft pointer-events-none absolute bottom-2.5 left-1/2 z-[6] -translate-x-1/2 rounded-full px-3 py-1 text-[8px] font-bold tracking-[0.2em] whitespace-nowrap text-white/60 sm:text-[9px] ${phase === "running" || phase === "paused" ? "" : "hidden"}`}
          >
            MADE BY MAHANT · 404 LAB TECH
          </div>

          {/* ---- Main menu ---- */}
          {phase === "ready" && accountUser && (
            <div className="no-scrollbar absolute inset-0 z-10 overflow-y-auto bg-[linear-gradient(90deg,rgba(4,18,40,0.84)_0%,rgba(4,18,40,0.52)_52%,rgba(4,18,40,0.18)_100%)]">
              <div className="menu-grid mx-auto grid min-h-full w-full max-w-6xl items-center gap-5 px-4 pt-[84px] pb-6 sm:px-8 landscape:gap-6 landscape:pt-[76px] landscape:pb-4 min-[760px]:grid-cols-[1.14fr_0.86fr]">
                {/* Left: title + actions */}
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-2 rounded-full border border-[rgba(255,46,136,0.5)] bg-[rgba(52,4,28,0.65)] px-3 py-1 text-[9.5px] font-extrabold tracking-[0.3em] text-[#ff9ec4]">
                    ERROR 404 · PSG COLLEGE RUN
                  </p>
                  <h1 className="menu-title glitch-text font-display mt-2.5 text-[52px] leading-[0.95] font-bold tracking-tight whitespace-nowrap text-white sm:text-[76px] landscape:text-[58px]">
                    404 RUNNER
                  </h1>
                  <p className="menu-desc mt-2.5 max-w-md text-[13.5px] leading-relaxed text-[#c7d2f5] landscape:max-w-lg landscape:text-[13px] landscape:leading-snug">
                    Four separate terrains, Bike-Race style: NORMAL is open,
                    RAIN, AUTUMN and SNOW stay locked until you complete the
                    terrain before them. Beat 6 bosses + the secret final boss
                    at 1400m to clear a terrain. Hit anything, ARREAR DA DEII.
                  </p>
                  <div className="menu-chips mt-3.5 flex flex-wrap gap-1.5 text-[10px] font-extrabold tracking-wider">
                    <span className="glass-soft rounded-full px-3 py-1.5 text-[#8df3ff]">▲ JUMP ×2 · ▼ DUCK · ◎ HOLD FIRE</span>
                    <span className="glass-soft rounded-full px-3 py-1.5 text-[#ff9eb0]">♥♥♥ 3 LIVES</span>
                    <span className="glass-soft rounded-full px-3 py-1.5 text-[#ffcf99]">🌤️ NORMAL → 🌧️ RAIN 🔒 → 🍂 AUTUMN 🔒 → ❄️ SNOW 🔒</span>
                  </div>
                  <div className="menu-actions mt-5 flex flex-wrap items-center gap-2.5 landscape:mt-4">
                    <button
                      type="button"
                      onClick={startRun}
                      className="btn-push btn-primary font-display rounded-2xl bg-[linear-gradient(135deg,#00e5ff,#0090ff)] px-9 py-4 text-lg font-bold tracking-[0.14em] text-[#02141a] shadow-[0_14px_34px_rgba(0,229,255,0.45)] landscape:px-8 landscape:py-3.5"
                    >
                      ▶ START · {TERRAINS[selectedTerrain].label}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarketOpen(true)}
                      className="btn-push flex items-center gap-2 rounded-2xl border border-[rgba(255,196,0,0.65)] bg-[rgba(60,36,4,0.72)] px-5 py-4 text-sm font-extrabold tracking-[0.14em] text-[var(--amber)] shadow-[0_10px_26px_rgba(0,0,0,0.4)] landscape:py-3.5"
                    >
                      MARKET
                      <VadaIcon className="h-5 w-5" />
                      <span className="tabular-nums">{wallet}</span>
                    </button>
                    <button
                      type="button"
                      onClick={horizontal ? exitHorizontal : tryLandscape}
                      className="btn-push glass rounded-2xl px-4 py-4 text-[11px] font-extrabold tracking-[0.14em] text-[#c7d2f5] landscape:hidden"
                    >
                      {horizontal ? "↩ PORTRAIT" : "↻ HORIZONTAL"}
                    </button>
                  </div>
                  <div className="menu-subrow mt-3 flex flex-wrap items-center gap-2.5">
                    <label className="glass flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-[9.5px] font-extrabold tracking-[0.24em] text-[var(--dim)]">
                      NAME
                      <input
                        aria-label="Your leaderboard name"
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        placeholder="Mahant"
                        maxLength={16}
                        className="w-24 bg-transparent text-[14px] font-extrabold tracking-normal text-white outline-none placeholder:text-white/35"
                      />
                    </label>
                    <button
                      type="button"
                      aria-label={
                        character === "friend"
                          ? "Switch runner to stickman"
                          : "Switch runner to friend photo"
                      }
                      onClick={() => setCharacter(character === "friend" ? "stick" : "friend")}
                      className="btn-push glass flex items-center gap-2.5 rounded-2xl py-1.5 pr-4 pl-1.5 text-[10.5px] font-extrabold tracking-[0.16em] text-white"
                    >
                      <img
                        src={friendRunnerUrl}
                        alt=""
                        className="h-8 w-8 rounded-full border border-[var(--amber)] object-cover object-top"
                      />
                      {character === "friend" ? "RUNNER: FRIEND ★" : "RUNNER: STICKMAN"}
                    </button>
                    <button
                      type="button"
                      aria-label="Replay tutorial"
                      onClick={() => openTutorial(false)}
                      className="btn-push glass rounded-2xl px-4 py-2.5 text-[10.5px] font-extrabold tracking-[0.16em] text-[#8df3ff]"
                    >
                      🎮 TUTORIAL
                    </button>
                    <button
                      type="button"
                      aria-label="Open production credits"
                      onClick={() => setCreditsOpen(true)}
                      className="btn-push glass rounded-2xl px-4 py-2.5 text-[10.5px] font-extrabold tracking-[0.16em] text-[#ffcf99]"
                    >
                      🏆 CREDITS
                    </button>
                    <button
                      type="button"
                      aria-label={accountUser ? `Account, signed in as ${accountUser.name || accountUser.email}` : "Open account, Google sign in"}
                      onClick={() => setAccountOpen(true)}
                      className="btn-push glass flex items-center gap-2 rounded-2xl py-1.5 pr-4 pl-1.5 text-[10.5px] font-extrabold tracking-[0.16em] text-white"
                    >
                      {accountUser?.photo ? (
                        <img src={accountUser.photo} alt="" className="h-8 w-8 rounded-full border border-[#39ff88] object-cover" />
                      ) : (
                        <img src={appIconUrl} alt="" className="h-8 w-8 rounded-[9px] border border-white/30 object-cover" />
                      )}
                      {accountUser ? (accountUser.name || "ACCOUNT").toUpperCase().slice(0, 14) : "👤 ACCOUNT"}
                    </button>
                    <button
                      type="button"
                      aria-label="Open permissions, privacy policy and terms"
                      onClick={() => setLegalOpen(true)}
                      className="btn-push glass rounded-2xl px-4 py-2.5 text-[10.5px] font-extrabold tracking-[0.16em] text-[#9dffc4]"
                    >
                      🛡️ PRIVACY · TERMS
                    </button>
                  </div>
                  <p className="glass-soft mt-4 hidden w-fit rounded-full px-3 py-1.5 text-[9.5px] font-bold tracking-[0.18em] text-white/70 md:block landscape:mt-3">
                    SPACE JUMP ×2 · ↓ DUCK · F HOLD = FIRE · P PAUSE · M MUTE
                  </p>
                  <p className="mt-2 text-[9px] font-bold tracking-[0.24em] text-white/60">
                    MADE BY MAHANT · 404 LAB TECH
                  </p>
                </div>

                {/* Right: boss lineup + daily panel */}
                <div className="glass min-w-0 rounded-3xl p-4 landscape:p-3.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-display text-sm font-bold tracking-[0.24em] text-white">
                      BOSS LINEUP
                    </h2>
                    <span className={`text-[9.5px] font-extrabold tracking-[0.18em] ${finalUnlocked ? "text-[var(--amber)]" : "text-[#ff9ec4]"}`}>
                      {finalUnlocked ? "♛ FINAL BOSS UNLOCKED" : "KILL A BOSS TO UNLOCK HIM"}
                    </span>
                  </div>
                  <div className="mt-3 flex items-end justify-between gap-1.5 landscape:mt-2.5">
                    {BOSS_URLS.map((url, i) => (
                      <div key={url} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                        {unlocked.includes(i + 1) ? (
                          <img
                            src={url}
                            alt={`Boss level ${i + 1} unlocked, at ${(i + 1) * 200}m`}
                            className="h-11 w-11 rounded-full border-2 border-[var(--magenta)] object-cover shadow-[0_6px_16px_rgba(255,46,136,0.4)] sm:h-12 sm:w-12 landscape:h-10 landscape:w-10"
                          />
                        ) : (
                          <span
                            role="img"
                            aria-label={`Boss level ${i + 1} locked, at ${(i + 1) * 200}m`}
                            className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[#3d4a78] bg-[#0a0e1e] text-sm text-[#5b6b9e] sm:h-12 sm:w-12 landscape:h-10 landscape:w-10"
                          >
                            🔒
                          </span>
                        )}
                        <span className="text-[8.5px] font-extrabold tracking-wider whitespace-nowrap text-[var(--dim)]">
                          {(i + 1) * 200}m
                        </span>
                      </div>
                    ))}
                    <div className="flex shrink-0 flex-col items-center gap-1 pl-1">
                      {finalUnlocked ? (
                        <img
                          src={finalBossUrl}
                          alt="Final boss unlocked, at 1400m"
                          className="h-14 w-14 rounded-full border-[3px] border-[var(--amber)] object-cover shadow-[0_0_20px_rgba(255,196,0,0.75)] landscape:h-12 landscape:w-12"
                        />
                      ) : (
                        <span
                          role="img"
                          aria-label="Final boss locked — cross all 6 small bosses to unlock"
                          className="font-display flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-[#5c4a12] bg-[#141005] text-2xl font-bold text-[var(--amber)] shadow-[0_0_18px_rgba(255,196,0,0.35)] landscape:h-12 landscape:w-12"
                        >
                          ?
                        </span>
                      )}
                      <span className="text-[8.5px] font-extrabold tracking-wider whitespace-nowrap text-[var(--amber)]">
                        1400m ♛
                      </span>
                    </div>
                  </div>

                  <div className="mt-3.5 flex items-baseline justify-between gap-3 landscape:mt-2.5">
                    <h2 className="font-display text-sm font-bold tracking-[0.24em] text-white">
                      SELECT TERRAIN
                    </h2>
                    <span className="text-[9.5px] font-extrabold tracking-[0.18em] text-[#9dffc4]">
                      {completedTerrains.length}/4 CLEARED
                    </span>
                  </div>
                  <div
                    className="mt-2 grid grid-cols-4 gap-1.5"
                    role="group"
                    aria-label="Terrain select: Normal open, Rain Autumn and Snow locked until the previous terrain is completed"
                  >
                    {TERRAIN_ORDER.map((id) => {
                      const t = TERRAINS[id];
                      const unlockedT = terrainUnlocked(id);
                      const cleared = completedTerrains.includes(id);
                      const selected = selectedTerrain === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={selected}
                          aria-label={
                            unlockedT
                              ? `Select level ${t.level} ${t.label} terrain, ${t.difficulty.toLowerCase()}. ${t.desc}${cleared ? ". Completed" : ""}`
                              : `Level ${t.level} ${t.label} terrain locked. ${t.unlockText}`
                          }
                          onClick={() => selectTerrain(id)}
                          className={`btn-push relative rounded-2xl border px-1 py-2 text-center ${
                            selected
                              ? "shadow-[0_0_0_2px_rgba(255,255,255,0.85),0_10px_24px_rgba(0,0,0,0.45)]"
                              : ""
                          } ${unlockedT ? "" : "opacity-60 saturate-50"}`}
                          style={{
                            borderColor: selected ? t.color : `${t.color}66`,
                            background: selected ? `${t.color}30` : `${t.color}14`,
                          }}
                        >
                          <span className="block text-[17px] leading-none" aria-hidden="true">
                            {unlockedT ? t.icon : "🔒"}
                          </span>
                          <span
                            className="mt-1 block text-[8.5px] font-extrabold tracking-[0.1em]"
                            style={{ color: t.color }}
                          >
                            LV{t.level} {t.label}
                          </span>
                          <span className="block text-[7.5px] font-bold tracking-wider text-white/80">
                            {cleared ? "✓ CLEARED" : unlockedT ? t.difficulty : "LOCKED"}
                          </span>
                          {selected && (
                            <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-[9px] font-extrabold text-black" aria-hidden="true">
                              ▶
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-1.5 min-h-[15px] text-center text-[9.5px] font-extrabold tracking-[0.12em] text-[#c7d2f5]" aria-live="polite">
                    {lockMsg ||
                      `${TERRAINS[selectedTerrain].icon} ${TERRAINS[selectedTerrain].desc.toUpperCase()}`}
                  </p>

                  <div className="mt-3.5 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-3 landscape:mt-3 landscape:py-2.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-[9px] font-extrabold tracking-[0.26em] text-[#9dffc4]">
                        DAILY CHALLENGE
                      </span>
                      <span className="text-[12.5px] font-bold text-white">{dailyDef.label}</span>
                      <span className="ml-auto flex items-center gap-1.5 text-[11px] font-extrabold tabular-nums text-[#9dffc4]">
                        {Math.min(daily.progress, dailyDef.target).toLocaleString()}/{dailyDef.target.toLocaleString()}
                        {daily.claimed ? (
                          <span className="rounded-full bg-[#39ff88] px-2 py-0.5 text-[9px] tracking-widest text-black">CLAIMED ✓</span>
                        ) : dailyDone ? (
                          <button
                            type="button"
                            onClick={claimDaily}
                            className="btn-push flex items-center gap-1 rounded-full bg-[#39ff88] px-2.5 py-1 text-[9.5px] font-extrabold tracking-widest text-black"
                          >
                            CLAIM +{dailyDef.reward}
                            <VadaIcon className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="flex items-center gap-1 text-[var(--amber)]">
                            +{dailyDef.reward}
                            <VadaIcon className="h-3.5 w-3.5" />
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="mt-2 h-[6px] overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[linear-gradient(90deg,#1fd66e,#39ff88)] transition-[width] duration-300"
                        style={{ width: `${dailyPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-3 text-[10px] font-extrabold tracking-[0.18em]">
                    <span className="text-[var(--dim)]">
                      EQUIPPED · <span style={{ color: gunDef.color }}>{gunDef.name.toUpperCase()}</span>
                      {" · "}
                      <span style={{ color: skinDef.scarf }}>{skinDef.name.toUpperCase()}</span>
                    </span>
                    {best > 0 && (
                      <span className="shrink-0 text-[var(--amber)]">
                        BEST {best.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---- Pause ---- */}
          {phase === "paused" && !showScores && !marketOpen && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-[rgba(3,4,10,0.72)] px-4 pt-[70px] pb-4">
              <div className="glass w-full max-w-md rounded-3xl px-6 py-6 text-center">
                <h2 className="glitch-text font-display text-4xl font-bold tracking-[0.18em] text-white">
                  PAUSED
                </h2>
                <p className="mt-1 text-[10px] font-extrabold tracking-[0.24em]" style={{ color: terrainDef.color }}>
                  {terrainDef.icon} LV{terrainDef.level} {terrainDef.label} · {terrainDef.difficulty} · {terrainDef.tag}
                </p>
                <div className="mt-4 grid grid-cols-3 gap-2">
                  {[
                    ["SCORE", hud.score.toLocaleString(), "text-[var(--accent)]"],
                    ["DIST", `${hud.distance}m`, "text-white"],
                    ["VADA", `×${hud.bits}`, "text-[var(--amber)]"],
                  ].map(([label, value, color]) => (
                    <div key={label} className="rounded-2xl bg-white/[0.05] px-2 py-2.5">
                      <div className="text-[8.5px] font-extrabold tracking-[0.28em] text-[var(--dim)]">{label}</div>
                      <div className={`font-display text-lg font-bold tabular-nums ${color}`}>{value}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={pauseToggle}
                    className="btn-push font-display rounded-2xl bg-[linear-gradient(135deg,#00e5ff,#0090ff)] px-7 py-3.5 text-base font-bold tracking-[0.14em] text-[#02141a] shadow-[0_12px_28px_rgba(0,229,255,0.4)]"
                  >
                    ▶ RESUME
                  </button>
                  <button
                    type="button"
                    onClick={startRun}
                    className="btn-push glass rounded-2xl px-6 py-3.5 text-sm font-extrabold tracking-[0.14em] text-white"
                  >
                    ↻ RESTART
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarketOpen(true)}
                    className="btn-push flex items-center gap-2 rounded-2xl border border-[rgba(255,196,0,0.65)] bg-[rgba(60,36,4,0.72)] px-5 py-3.5 text-sm font-extrabold tracking-[0.14em] text-[var(--amber)]"
                  >
                    MARKET
                    <VadaIcon className="h-5 w-5" />
                    <span className="tabular-nums">{wallet}</span>
                  </button>
                  <button
                    type="button"
                    onClick={goToMenu}
                    className="btn-push glass rounded-2xl px-6 py-3.5 text-sm font-extrabold tracking-[0.14em] text-white"
                  >
                    MAIN MENU
                  </button>
                </div>
                <p className="mt-4 hidden text-[10px] font-bold tracking-[0.2em] text-white/40 md:block">
                  SPACE JUMP ×2 · ↓ DUCK · F HOLD = FIRE
                </p>
              </div>
            </div>
          )}

          {/* ---- Game over / game complete ---- */}
          {(phase === "over" || phase === "won") && final && !showScores && !marketOpen && (
            <div
              className={`no-scrollbar absolute inset-0 z-10 overflow-y-auto ${
                final.completed
                  ? "bg-[radial-gradient(120%_100%_at_50%_0%,rgba(92,58,4,0.9),rgba(24,10,34,0.96)_58%,rgba(5,8,20,0.97))]"
                  : "bg-[linear-gradient(180deg,rgba(16,3,12,0.92),rgba(6,3,12,0.96))]"
              }`}
            >
              <div className="over-grid mx-auto grid min-h-full w-full max-w-4xl items-center gap-5 px-4 pt-[84px] pb-6 sm:px-8 landscape:pt-[76px] landscape:pb-4 min-[760px]:grid-cols-[1.05fr_0.95fr]">
                <div className="text-center min-[760px]:text-left">
                  <h2
                    className={`over-title glitch-text font-display leading-none font-bold tracking-tight text-white ${
                      final.completed
                        ? "text-[38px] sm:text-6xl landscape:text-5xl"
                        : "text-[42px] sm:text-6xl landscape:text-5xl"
                    }`}
                  >
                    {final.completed
                      ? `🏆 ${TERRAINS[final.terrain].label} COMPLETE!`
                      : "SIGNAL LOST"}
                  </h2>
                  {final.completed && (
                    <p className="mt-2 text-[11px] font-extrabold tracking-[0.22em] text-[var(--amber)] sm:text-xs">
                      👑 FINAL BOSS DOWN · 7/7 BOSSES ·{" "}
                      {final.unlockedNext
                        ? `🔓 ${TERRAINS[final.unlockedNext].label} UNLOCKED!`
                        : final.terrain === "snow"
                          ? "ALL 4 TERRAINS CLEARED — TRUE CHAMPION!"
                          : "TERRAIN CLEARED"}
                    </p>
                  )}
                  {!final.completed && (
                    <p className="mt-2 text-[11px] font-extrabold tracking-[0.22em] text-[#ff9ec4] sm:text-xs">
                      {TERRAINS[final.terrain].icon} LV{TERRAINS[final.terrain].level}{" "}
                      {TERRAINS[final.terrain].label} · FINAL BOSS AT 1400m
                    </p>
                  )}
                  <div className="mt-3">
                    <div className="text-[9px] font-extrabold tracking-[0.34em] text-[var(--dim)]">SCORE</div>
                    <div className="over-score font-display text-6xl leading-none font-bold tabular-nums text-[var(--accent)] landscape:text-5xl">
                      {final.score.toLocaleString()}
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2 min-[760px]:justify-start">
                    {final.isBest ? (
                      <span className="rounded-full bg-[var(--amber)] px-3.5 py-1 text-[11px] font-extrabold tracking-[0.2em] text-black shadow-[0_8px_22px_rgba(255,196,0,0.45)]">
                        ★ NEW BEST ★
                      </span>
                    ) : final.rank ? (
                      <span className="glass-soft rounded-full px-3.5 py-1 text-[11px] font-extrabold tracking-[0.18em] text-[#c7d2f5]">
                        RANK #{final.rank} · BEST {Math.max(best, final.score).toLocaleString()}
                      </span>
                    ) : null}
                    <span className="flex items-center gap-1.5 rounded-full border border-[rgba(255,196,0,0.55)] bg-[rgba(60,36,4,0.8)] px-3.5 py-1 text-[11px] font-extrabold tracking-[0.14em] text-[var(--amber)]">
                      <VadaIcon className="h-4 w-4" />
                      +{final.earned} VADA → WALLET {wallet}
                    </span>
                    {final.completionBonus > 0 && (
                      <span className="rounded-full bg-[#39ff88] px-3.5 py-1 text-[11px] font-extrabold tracking-[0.14em] text-black">
                        COMPLETION BONUS +{final.completionBonus}
                      </span>
                    )}
                  </div>
                  <div className="over-stats mx-auto mt-4 grid max-w-sm grid-cols-3 gap-2 min-[760px]:mx-0">
                    {[
                      ["VADA", `×${final.bits}`, "text-[var(--amber)]"],
                      ["DISTANCE", `${final.distance}m`, "text-white"],
                      ["BOSSES", final.completed ? `${final.bosses}/7` : `${final.bosses}`, "text-[#ff9ec4]"],
                    ].map(([label, value, color]) => (
                      <div key={label} className="glass-soft rounded-2xl px-2 py-2.5 text-center">
                        <div className="text-[8.5px] font-extrabold tracking-[0.26em] text-[var(--dim)]">{label}</div>
                        <div className={`font-display text-lg font-bold tabular-nums ${color}`}>{value}</div>
                      </div>
                    ))}
                  </div>
                  {final.saveError && (
                    <p className="mt-2 text-xs font-bold text-[var(--error)]">Score couldn't save.</p>
                  )}
                  <div className="over-actions mt-5 flex flex-wrap items-center justify-center gap-2.5 min-[760px]:justify-start landscape:mt-4">
                    {final.unlockedNext ? (
                      <button
                        type="button"
                        onClick={() => beginRun(final.unlockedNext as TerrainId)}
                        className="btn-push font-display rounded-2xl bg-[linear-gradient(135deg,#39ff88,#00c853)] px-8 py-4 text-base font-bold tracking-[0.14em] text-[#02140a] shadow-[0_14px_32px_rgba(57,255,136,0.45)] landscape:py-3.5"
                      >
                        ▶ NEXT: {TERRAINS[final.unlockedNext].label} {TERRAINS[final.unlockedNext].icon}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => beginRun(final.terrain)}
                      className="btn-push font-display rounded-2xl bg-[linear-gradient(135deg,#00e5ff,#0090ff)] px-8 py-4 text-base font-bold tracking-[0.14em] text-[#02141a] shadow-[0_14px_32px_rgba(0,229,255,0.45)] landscape:py-3.5"
                    >
                      {final.completed ? "▶ PLAY AGAIN" : "↻ RUN AGAIN"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setMarketOpen(true)}
                      className="btn-push flex items-center gap-2 rounded-2xl border border-[rgba(255,196,0,0.65)] bg-[rgba(60,36,4,0.72)] px-5 py-4 text-sm font-extrabold tracking-[0.14em] text-[var(--amber)] landscape:py-3.5"
                    >
                      MARKET
                      <VadaIcon className="h-5 w-5" />
                      <span className="tabular-nums">{wallet}</span>
                    </button>
                    <button
                      type="button"
                      onClick={goToMenu}
                      className="btn-push glass rounded-2xl px-5 py-4 text-sm font-extrabold tracking-[0.14em] text-white landscape:py-3.5"
                    >
                      MAIN MENU
                    </button>
                    <button
                      type="button"
                      onClick={downloadScoreCard}
                      className="btn-push rounded-2xl border border-[rgba(255,46,136,0.6)] bg-[rgba(52,4,28,0.72)] px-5 py-4 text-sm font-extrabold tracking-[0.14em] text-[#ff9ec4] landscape:py-3.5"
                    >
                      SCORE CARD
                    </button>
                  </div>
                  {cardMsg && <p className="mt-2.5 text-xs font-bold text-[#9dffc4]">{cardMsg}</p>}
                  <p className="mt-3 hidden text-[10px] font-bold tracking-[0.22em] text-white/40 sm:block">
                    OR PRESS SPACE
                  </p>
                </div>
                <div className="glass rounded-3xl p-4 landscape:p-3.5">
                  <div className="mb-2.5 flex items-baseline justify-between">
                    <h3 className="font-display text-sm font-bold tracking-[0.24em] text-white">TOP RUNS</h3>
                    <span className="text-[9.5px] font-extrabold tracking-[0.18em] text-[var(--dim)]">
                      {scores.data ? `${scores.data.totalRuns} RUNS` : ""}
                    </span>
                  </div>
                  {topRunsList(5)}
                </div>
              </div>
            </div>
          )}

          {/* ---- First-run professional tutorial ---- */}
          {tutorialOpen && accountUser && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`404 Runner tutorial, step ${tutorialStep + 1} of 5`}
              className="no-scrollbar absolute inset-0 z-40 overflow-y-auto bg-[radial-gradient(120%_100%_at_50%_0%,rgba(35,47,110,0.94),rgba(8,10,28,0.97)_58%,rgba(24,6,34,0.98))]"
            >
              <div className="mx-auto flex min-h-full w-full max-w-3xl items-center px-3 py-3 sm:px-5">
                <div className="glass w-full rounded-[28px] p-4 sm:p-6 landscape:p-4">
                  <div className="flex items-center gap-3">
                    <span className="rounded-full bg-[var(--accent)] px-3 py-1 text-[9px] font-extrabold tracking-[0.24em] text-[var(--on-accent)]">
                      🎮 TRAINING
                    </span>
                    <span className="text-[10px] font-extrabold tracking-[0.24em] text-[#8b93b8]">
                      STEP {tutorialStep + 1} / 5
                    </span>
                    {tutorialStartsRun && (
                      <button
                        type="button"
                        aria-label="Close tutorial and go to main menu"
                        onClick={tutorialToMenu}
                        className="btn-push ml-auto rounded-full border border-white/20 bg-white/[0.06] px-3.5 py-1.5 text-[10px] font-extrabold tracking-[0.18em] text-[#c7d2f5]"
                      >
                        ☰ MENU
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Skip tutorial and start game"
                      onClick={skipTutorial}
                      className={`btn-push rounded-full border border-white/20 bg-white/[0.06] px-3.5 py-1.5 text-[10px] font-extrabold tracking-[0.18em] text-[#c7d2f5] ${tutorialStartsRun ? "" : "ml-auto"}`}
                    >
                      SKIP ▶ PLAY
                    </button>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                    <div
                      className="h-full rounded-full bg-[linear-gradient(90deg,#00e5ff,#39ff88,#ffc400)] transition-[width] duration-300"
                      style={{ width: `${((tutorialStep + 1) / 5) * 100}%` }}
                    />
                  </div>

                  <h2 className="font-display mt-4 text-[30px] leading-none font-bold tracking-tight text-white sm:text-4xl landscape:mt-3 landscape:text-[30px]">
                    {tutorialStep === 0 && "Beat 7 bosses. Finish the game."}
                    {tutorialStep === 1 && "Jump, duck, hold fire."}
                    {tutorialStep === 2 && "Four terrains. Unlock them in order."}
                    {tutorialStep === 3 && "Collect vada. Upgrade power."}
                    {tutorialStep === 4 && "Boss fight rules."}
                  </h2>
                  <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[#c7d2f5] landscape:text-[12px] landscape:leading-snug">
                    {tutorialStep === 0 &&
                      "A boss waits every 200m. Six regular bosses lead to the secret final boss at 1400m. Beat him and the game completes — it never loops."}
                    {tutorialStep === 1 &&
                      "LEFT side: Jump (tap twice = double jump) and Duck (hold to slide). RIGHT side: Fire alone — hold it to shoot. Try all three below."}
                    {tutorialStep === 2 &&
                      "Each terrain is its own full mode — they never merge in one run. NORMAL is open first. Beat its secret final boss to unlock RAIN (slow, slippery, lightning), then AUTUMN (fast, dense), then SNOW (icy, toughest bosses)."}
                    {tutorialStep === 3 &&
                      "Vada appears at a high rate. Spend it in the Market on high-power guns, skins and permanent powers. Prices are realistic — not cheap, not overpriced."}
                    {tutorialStep === 4 &&
                      "Hold Fire to drain the boss HP bar. Jump or duck after he throws fireballs — you can also shoot fireballs down. Every hit costs one heart and shouts ARREAR DA DEII."}
                  </p>

                  <div className="mt-4 flex min-h-[178px] items-center justify-center rounded-3xl border border-white/10 bg-[rgba(4,8,24,0.58)] px-3 py-4 landscape:mt-3 landscape:min-h-[138px] landscape:py-3">
                    {tutorialStep === 0 && (
                      <div className="w-full">
                        <div className="relative mx-2 h-2 rounded-full bg-white/12">
                          <div className="absolute inset-y-0 left-0 w-full rounded-full bg-[linear-gradient(90deg,#39ff88,#57c8ff,#ff9f2e,#dff6ff)]" />
                        </div>
                        <div className="mt-3 flex items-end justify-between gap-1">
                          {BOSS_URLS.map((url, i) => (
                            <div key={url} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                              <img
                                src={url}
                                alt={`Boss level ${i + 1} at ${(i + 1) * 200} metres`}
                                className="h-12 w-12 rounded-full border-2 border-[var(--magenta)] object-cover sm:h-14 sm:w-14 landscape:h-11 landscape:w-11"
                              />
                              <span className="text-[8.5px] font-extrabold tracking-wider text-[#c7d2f5]">
                                {(i + 1) * 200}m
                              </span>
                            </div>
                          ))}
                          <div className="flex shrink-0 flex-col items-center gap-1">
                            <span
                              role="img"
                              aria-label="Secret final boss at 1400 metres"
                              className="font-display flex h-16 w-16 items-center justify-center rounded-full border-[3px] border-[var(--amber)] bg-[#141005] text-3xl font-bold text-[var(--amber)] shadow-[0_0_22px_rgba(255,196,0,0.55)] landscape:h-14 landscape:w-14"
                            >
                              ?
                            </span>
                            <span className="text-[8.5px] font-extrabold tracking-wider text-[var(--amber)]">
                              1400m 🏆
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {tutorialStep === 1 && (
                      <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5">
                        {(
                          [
                            ["jump", "▲", "JUMP", "TAP ×2 DOUBLE", "#00e5ff"],
                            ["duck", "▼", "DUCK", "HOLD TO SLIDE", "#ff2e88"],
                            ["fire", "◎", "FIRE", "HOLD TO SHOOT", "#ff9f2e"],
                          ] as const
                        ).map(([key, icon, label, hint, color]) => (
                          <button
                            key={key}
                            type="button"
                            aria-label={`Practice ${label.toLowerCase()} control`}
                            aria-pressed={tutorialPractice[key]}
                            onClick={() =>
                              setTutorialPractice((prev) => ({ ...prev, [key]: true }))
                            }
                            className="btn-push flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 bg-white/[0.05] text-white landscape:h-20 landscape:w-20"
                            style={{
                              borderColor: color,
                              boxShadow: tutorialPractice[key]
                                ? `0 0 0 4px ${color}33, 0 0 24px ${color}88`
                                : undefined,
                            }}
                          >
                            <span className="text-3xl leading-none" style={{ color }} aria-hidden="true">
                              {tutorialPractice[key] ? "✓" : icon}
                            </span>
                            <span className="mt-1 text-[11px] font-extrabold tracking-[0.2em]">{label}</span>
                            <span className="text-[7.5px] font-bold tracking-[0.16em] text-white/60">{hint}</span>
                          </button>
                        ))}
                        <p className="w-full text-center text-[10px] font-bold tracking-[0.18em] text-white/55">
                          KEYBOARD · SPACE JUMP ×2 · ↓ DUCK · F HOLD FIRE
                        </p>
                      </div>
                    )}

                    {tutorialStep === 2 && (
                      <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
                        {TERRAIN_ORDER.map((id) => {
                          const t = TERRAINS[id];
                          const unlockedT = terrainUnlocked(id);
                          return (
                            <div
                              key={id}
                              className={`rounded-3xl border px-2 py-3 text-center sm:px-3 ${unlockedT ? "" : "opacity-65 saturate-50"}`}
                              style={{ borderColor: `${t.color}77`, background: `${t.color}16` }}
                            >
                              <div className="text-3xl" aria-hidden="true">{unlockedT ? t.icon : "🔒"}</div>
                              <div className="font-display mt-1 text-sm font-bold tracking-[0.14em]" style={{ color: t.color }}>
                                LV{t.level} {t.label}
                              </div>
                              <div className="text-[9px] font-extrabold tracking-wider text-white/80">
                                {unlockedT ? `${t.goal} · ${t.difficulty}` : t.unlockText.toUpperCase()}
                              </div>
                              <p className="mt-1.5 text-[10px] leading-snug text-[#c7d2f5] landscape:hidden">
                                {t.desc}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {tutorialStep === 3 && (
                      <div className="grid w-full items-center gap-3 sm:grid-cols-[0.85fr_1.15fr]">
                        <div className="flex items-center justify-center gap-3 text-center sm:flex-col sm:gap-1">
                          <VadaIcon className="h-20 w-20 landscape:h-16 landscape:w-16" />
                          <div>
                            <div className="font-display text-xl font-bold text-[var(--amber)]">HIGH VADA RATE</div>
                            <div className="text-[10px] font-extrabold tracking-[0.16em] text-white/70">
                              8-VADA LINES · +15 / BOSS
                            </div>
                          </div>
                        </div>
                        <div className="rounded-3xl border border-[rgba(255,158,196,0.4)] bg-white/[0.04] px-3 py-2">
                          <GunArt
                            gun={(GUNS.find((g) => g.id === "vada-cannon") ?? GUNS[0]) as GunDef}
                            className="mx-auto h-24 w-full max-w-[300px] landscape:h-20"
                          />
                          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 pb-1 text-[9.5px] font-extrabold tracking-wider text-[#c7d2f5]">
                            <span>KUTTA 180</span>
                            <span>SOTTA 320</span>
                            <span className="text-[#ff9ec4]">VADA CANNON 520</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {tutorialStep === 4 && (
                      <div className="flex w-full flex-wrap items-center justify-center gap-4">
                        <img
                          src={boss1Url}
                          alt="Example boss"
                          className="h-28 w-24 rounded-3xl border-2 border-[var(--magenta)] object-cover shadow-[0_12px_30px_rgba(255,46,136,0.35)] landscape:h-24 landscape:w-20"
                        />
                        <div className="min-w-[220px] flex-1">
                          <div className="flex items-center justify-between text-[10px] font-extrabold tracking-[0.2em]">
                            <span className="text-[#ff9ec4]">★ BOSS HP</span>
                            <span className="text-white">HOLD FIRE ◎</span>
                          </div>
                          <div className="mt-1.5 h-4 overflow-hidden rounded-full bg-white/12">
                            <div className="h-full w-[68%] rounded-full bg-[linear-gradient(90deg,#39ff88,#ffc400)]" />
                          </div>
                          <div className="mt-3 flex flex-wrap gap-1.5 text-[9.5px] font-extrabold tracking-wider">
                            <span className="rounded-full bg-white/[0.07] px-2.5 py-1.5 text-[#ffb3d1]">🔥 DODGE FIREBALLS</span>
                            <span className="rounded-full bg-white/[0.07] px-2.5 py-1.5 text-[#ff8fa3]">♥♥♥ 3 LIVES</span>
                            <span className="rounded-full bg-[rgba(120,6,22,0.75)] px-2.5 py-1.5 text-white">ARREAR DA DEII!</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-2.5 landscape:mt-3">
                    <button
                      type="button"
                      aria-label="Previous tutorial step"
                      onClick={backTutorial}
                      disabled={tutorialStep === 0}
                      className="btn-push glass rounded-2xl px-5 py-3.5 text-sm font-extrabold tracking-[0.14em] text-white disabled:opacity-35 landscape:py-3"
                    >
                      ← BACK
                    </button>
                    <div className="mx-auto flex gap-1.5" aria-hidden="true">
                      {[0, 1, 2, 3, 4].map((i) => (
                        <span
                          key={i}
                          className={`h-2 rounded-full transition-all ${
                            i === tutorialStep ? "w-7 bg-[var(--accent)]" : "w-2 bg-white/25"
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label={tutorialStep === 4 ? (tutorialStartsRun ? "Finish tutorial and start game" : "Finish tutorial") : "Next tutorial step"}
                      onClick={nextTutorial}
                      className="btn-push font-display rounded-2xl bg-[linear-gradient(135deg,#00e5ff,#0090ff)] px-6 py-3.5 text-sm font-bold tracking-[0.14em] text-[#02141a] shadow-[0_12px_28px_rgba(0,229,255,0.4)] landscape:py-3"
                    >
                      {tutorialStep === 4
                        ? tutorialStartsRun
                          ? "▶ START GAME"
                          : "✓ DONE"
                        : "NEXT →"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---- Leaderboard ---- */}
          {showScores && accountUser && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[rgba(3,4,10,0.88)] px-4 py-4">
              <div className="glass max-h-full w-full max-w-md overflow-y-auto rounded-3xl p-5 text-center no-scrollbar">
                <h2 className="glitch-text font-display text-3xl font-bold tracking-[0.2em] text-white">
                  TOP RUNS
                </h2>
                <p className="mt-1 text-[10px] font-extrabold tracking-[0.26em] text-[var(--dim)]">
                  {scores.data ? `${scores.data.totalRuns} RUNS · FRIENDS LEADERBOARD` : " "}
                </p>
                <div className="mt-4">{topRunsList(8)}</div>
                <button
                  type="button"
                  onClick={() => setShowScores(false)}
                  className="btn-push mt-4 rounded-2xl border border-[var(--accent)] bg-[rgba(0,229,255,0.1)] px-7 py-3 text-sm font-extrabold tracking-[0.18em] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)]"
                >
                  ✕ CLOSE
                </button>
              </div>
            </div>
          )}

          {/* ---- Account (Firebase Google sign-in + cloud save) ---- */}
          {accountOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="404 Runner account"
              className="no-scrollbar absolute inset-0 z-40 overflow-y-auto bg-[radial-gradient(120%_100%_at_50%_0%,rgba(35,47,110,0.96),rgba(8,10,28,0.98)_58%,rgba(24,6,34,0.99))]"
            >
              <div className="mx-auto flex min-h-full w-full max-w-xl items-center px-3 py-4 sm:px-5">
                <div className="glass w-full rounded-[28px] p-5 sm:p-7 landscape:p-5">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={appIconUrl}
                      alt="404 Runner app icon"
                      className="h-16 w-16 rounded-[18px] border border-white/25 object-cover shadow-[0_12px_30px_rgba(255,46,136,0.4)]"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-2xl leading-none font-bold tracking-tight text-white">
                        404 RUNNER ACCOUNT
                      </h2>
                      <p className="mt-1.5 text-[10px] font-extrabold tracking-[0.22em] text-[#9dffc4]">
                        FIREBASE · RUNNER-63155 · ASIA-SOUTH1
                      </p>
                    </div>
                  </div>

                  {accountUser ? (
                    <div className="mt-5 flex items-center gap-3 rounded-3xl border border-[rgba(57,255,136,0.4)] bg-[rgba(4,40,22,0.55)] px-4 py-3.5">
                      {accountUser.photo ? (
                        <img src={accountUser.photo} alt="" className="h-12 w-12 rounded-full border-2 border-[#39ff88] object-cover" />
                      ) : (
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#39ff88] text-xl" aria-hidden="true">👤</span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[15px] font-extrabold text-white">
                          {accountUser.name || "Runner"}
                        </div>
                        <div className="truncate text-[11px] font-bold text-[#9dffc4]">
                          {accountUser.email} · ☁️ CLOUD SAVE ON
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Sync cloud save now"
                        onClick={() => void syncNow()}
                        disabled={authBusy}
                        className="btn-push shrink-0 rounded-xl bg-[#39ff88] px-3.5 py-2 text-[10.5px] font-extrabold tracking-[0.14em] text-[#02140a] disabled:opacity-60"
                      >
                        {authBusy ? "SYNCING…" : "☁️ SYNC NOW"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void signOutAccount()}
                        className="btn-push shrink-0 rounded-xl border border-white/25 bg-white/[0.06] px-3.5 py-2 text-[10.5px] font-extrabold tracking-[0.14em] text-white"
                      >
                        SIGN OUT
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void signInGoogle()}
                      disabled={authBusy}
                      className="btn-push mt-5 flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-6 py-4 text-[15px] font-extrabold tracking-wide text-[#1f1f1f] shadow-[0_14px_34px_rgba(0,0,0,0.45)] disabled:opacity-60"
                    >
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[conic-gradient(#ea4335_0_25%,#fbbc05_0_50%,#34a853_0_75%,#4285f4_0)] text-[11px] font-extrabold text-white" aria-hidden="true">
                        G
                      </span>
                      {authBusy ? "SIGNING IN…" : "Sign in with Google"}
                    </button>
                  )}

                  {firebaseReady && !accountUser && (
                    <p className="mt-3 text-center text-[10px] font-extrabold tracking-[0.22em] text-[#9dffc4]">
                      ☁️ FIREBASE CONNECTED · GOOGLE SIGN-IN READY
                    </p>
                  )}
                  <ul className="mt-4 space-y-1.5 text-[12px] leading-relaxed text-[#c7d2f5]">
                    <li>☁️ <b className="text-white">Cloud save:</b> vada wallet, guns, skins, boss unlocks and terrain progress sync to your account.</li>
                    <li>🏆 <b className="text-white">Leaderboard:</b> finished runs post to the account leaderboard with your name.</li>
                    <li>🔐 <b className="text-white">Login required:</b> Google sign-in is mandatory to enter the game — same rule for every player.</li>
                    <li>⚖️ <b className="text-white">Equal rules:</b> same rights, same caps, same anti-cheat checks for every player — no partiality, no hack bypass. Impossible scores are rejected by the server.</li>
                  </ul>
                  {!firebaseReady && (
                    <p className="mt-3 rounded-2xl border border-[rgba(255,196,0,0.5)] bg-[rgba(60,36,4,0.65)] px-4 py-3 text-[11.5px] leading-relaxed text-[#ffcf99]">
                      ⚙️ One setup step left: the Firebase Web API key was missing from the
                      supplied config. Paste it into <b>FIREBASE_CONFIG</b> (Firebase Console →
                      Project settings → Your apps → Web) and Google sign-in goes live.
                      Login is mandatory, so sign-in must be fixed before anyone can enter the game.
                    </p>
                  )}
                  {authMsg && (
                    <p className="mt-3 text-[12px] font-bold text-[#9dffc4]" aria-live="polite">
                      {authMsg}
                    </p>
                  )}

                  {cloudTop.length > 0 && (
                    <div className="mt-4">
                      <h3 className="text-[10px] font-extrabold tracking-[0.26em] text-[#8b93b8]">
                        ☁️ CLOUD LEADERBOARD · TOP 5
                      </h3>
                      <ol className="mt-2 space-y-1.5">
                        {cloudTop.map((r, i) => (
                          <li key={`${r.name}-${r.score}-${i}`} className="flex items-center gap-3 rounded-2xl bg-white/[0.05] px-3.5 py-2">
                            <span className="font-display font-bold text-[var(--amber)]">{i + 1}</span>
                            <span className="min-w-0 flex-1 truncate text-[13px] font-bold text-white">{r.name}</span>
                            <span className="text-[10px] font-extrabold tracking-wider text-[#8b93b8]">{r.terrain.toUpperCase()}</span>
                            <span className="font-display font-bold tabular-nums text-[var(--accent)]">{r.score.toLocaleString()}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Open permissions, privacy policy and terms"
                      onClick={() => { setAccountOpen(false); setLegalOpen(true); }}
                      className="btn-push glass rounded-2xl px-5 py-3 text-[11px] font-extrabold tracking-[0.16em] text-[#9dffc4]"
                    >
                      🛡️ PERMISSIONS · PRIVACY · TERMS
                    </button>
                    <button
                      type="button"
                      aria-label="Close account"
                      onClick={() => setAccountOpen(false)}
                      className="btn-push rounded-2xl border border-[var(--accent)] bg-[rgba(0,229,255,0.1)] px-7 py-3 text-sm font-extrabold tracking-[0.18em] text-[var(--accent)]"
                    >
                      ✕ CLOSE
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---- Permissions · Privacy Policy · Terms ---- */}
          {legalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="404 Runner permissions, privacy policy and terms and conditions"
              className="no-scrollbar absolute inset-0 z-[80] overflow-y-auto bg-[radial-gradient(120%_100%_at_50%_0%,rgba(35,47,110,0.96),rgba(8,10,28,0.98)_58%,rgba(24,6,34,0.99))]"
            >
              <div className="mx-auto flex min-h-full w-full max-w-2xl items-center px-3 py-4 sm:px-5">
                <div className="glass w-full rounded-[28px] p-5 sm:p-7 landscape:p-5">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={appIconUrl}
                      alt="404 Runner app icon"
                      className="h-14 w-14 rounded-[16px] border border-white/25 object-cover shadow-[0_12px_30px_rgba(255,46,136,0.4)]"
                    />
                    <div>
                      <h2 className="font-display text-2xl leading-none font-bold tracking-tight text-white">
                        TRUST &amp; LEGAL
                      </h2>
                      <p className="mt-1.5 text-[10px] font-extrabold tracking-[0.22em] text-[#9dffc4]">
                        404 RUNNER · 404 LAB TECH · NO ADS · NO TRACKING
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 grid grid-cols-3 gap-1.5" role="tablist" aria-label="Legal sections">
                    {(
                      [
                        ["permissions", "🛡️ PERMISSIONS"],
                        ["privacy", "🔒 PRIVACY"],
                        ["terms", "📜 TERMS"],
                      ] as const
                    ).map(([tab, label]) => (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={legalTab === tab}
                        onClick={() => setLegalTab(tab)}
                        className={`btn-push rounded-xl px-2 py-2.5 text-[10.5px] font-extrabold tracking-[0.12em] ${
                          legalTab === tab
                            ? "bg-[var(--accent)] text-[var(--on-accent)]"
                            : "border border-white/20 bg-white/[0.05] text-[#c7d2f5]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="thin-scroll mt-4 max-h-[46vh] overflow-y-auto pr-1 text-[12.5px] leading-relaxed text-[#c7d2f5] landscape:max-h-[38vh]">
                    {legalTab === "permissions" && (
                      <div className="space-y-2.5">
                        <p><b className="text-white">Internet</b> — leaderboard, Google sign-in, cloud save and fonts. Login is required before entering the game, so an internet connection is needed to sign in.</p>
                        <p><b className="text-white">Audio playback</b> — game sounds and Tamil voice lines. No microphone is ever used.</p>
                        <p><b className="text-white">Local storage</b> — wallet, unlocks, terrain progress and settings save on your device.</p>
                        <p><b className="text-white">Not used, ever:</b> camera, microphone, location, contacts, files, SMS or call logs. 404 Runner asks for none of these.</p>
                        <p><b className="text-white">Google account (required to play)</b> — only your name, email and profile photo, only to sign you in and sync your save.</p>
                      </div>
                    )}
                    {legalTab === "privacy" && (
                      <div className="space-y-2.5">
                        <p><b className="text-white">Privacy Policy — 404 Runner (404 Lab Tech).</b> We collect the minimum needed to run the game.</p>
                        <p><b className="text-white">On your device:</b> vada wallet, owned/equipped guns and skins, boss and terrain unlocks, player name and settings are stored locally.</p>
                        <p><b className="text-white">Leaderboard:</b> when a run finishes, your chosen player name, score, vada count and distance are stored so friends can see top runs. Use any nickname you like.</p>
                        <p><b className="text-white">Google sign-in (required):</b> when you sign in, Firebase Authentication (project runner-63155, Firestore in asia-south1 / Mumbai) stores your account ID, name, email, profile photo and game progress for cloud save. We never see or store your Google password.</p>
                        <p><b className="text-white">No ads, no trackers, no selling data.</b> Your data is never sold or shared for advertising.</p>
                        <p><b className="text-white">Your control:</b> sign out anytime from Account; clearing app/browser storage deletes local progress. To delete cloud data, contact 404 Lab Tech and we will remove your account record.</p>
                        <p><b className="text-white">Children:</b> the game is family-friendly; account sign-in should be done with a parent/guardian's permission where required.</p>
                      </div>
                    )}
                    {legalTab === "terms" && (
                      <div className="space-y-2.5">
                        <p><b className="text-white">Terms &amp; Conditions — 404 Runner.</b> By playing, you agree to these terms.</p>
                        <p><b className="text-white">The game:</b> 404 Runner is a free entertainment game by 404 Lab Tech. Vada, guns, skins and unlocks are virtual items with no real-money value and cannot be exchanged for cash.</p>
                        <p><b className="text-white">Fair play — equal for all:</b> every player has the same rights, limits and anti-cheat validation; there is no partiality and no bypass for anyone. No cheating, save editing, exploiting bugs to inflate scores, or impersonating other players. Impossible scores are rejected automatically by server validation, and scores that break fair play may be removed.</p>
                        <p><b className="text-white">Account:</b> you are responsible for your Google account. Cloud saves are provided as-is; signing out returns you to the login screen.</p>
                        <p><b className="text-white">Content:</b> game art, sounds, voice lines and the 404 Runner name belong to 404 Lab Tech / Mahant. Boss photos are used with the friends' knowledge for fun.</p>
                        <p><b className="text-white">Availability:</b> features may change or stop during development. The game is provided "as is" without warranties; to the extent allowed by law, 404 Lab Tech is not liable for lost progress or device issues.</p>
                        <p><b className="text-white">Contact:</b> 404 Lab Tech — reach us through the 404 Lab Tech website/social pages for support, privacy or terms questions.</p>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 text-center">
                    <button
                      type="button"
                      aria-label="Close legal information"
                      onClick={() => setLegalOpen(false)}
                      className="btn-push rounded-2xl border border-[var(--accent)] bg-[rgba(0,229,255,0.1)] px-7 py-3 text-sm font-extrabold tracking-[0.18em] text-[var(--accent)]"
                    >
                      ✕ CLOSE
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---- AAA production credits ---- */}
          {creditsOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="404 Runner production credits"
              className="no-scrollbar absolute inset-0 z-40 overflow-y-auto bg-[radial-gradient(120%_100%_at_50%_0%,rgba(35,47,110,0.96),rgba(8,10,28,0.98)_58%,rgba(24,6,34,0.99))]"
            >
              <div className="mx-auto flex min-h-full w-full max-w-2xl items-center px-3 py-4 sm:px-5">
                <div className="glass w-full rounded-[28px] p-5 sm:p-7 landscape:p-5">
                  <img
                    src={appIconUrl}
                    alt="404 Runner app icon"
                    className="mx-auto h-20 w-20 rounded-[22px] border border-white/25 object-cover shadow-[0_16px_40px_rgba(255,46,136,0.45)]"
                  />
                  <p className="mt-3 text-center text-[9.5px] font-extrabold tracking-[0.42em] text-[#ffe27a]">
                    404 LAB TECH PRESENTS
                  </p>
                  <h2 className="glitch-text font-display mt-1.5 text-center text-4xl font-bold tracking-tight text-white landscape:text-3xl">
                    404 RUNNER
                  </h2>
                  <p className="mt-1 text-center text-[10px] font-extrabold tracking-[0.3em] text-[#ff9ec4]">
                    AAA PRODUCTION · PSG COLLEGE RUN
                  </p>
                  <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-3 min-[560px]:grid-cols-2 landscape:mt-4 landscape:gap-y-2">
                    {[
                      ["🎬 GAME DIRECTOR", "Mahant"],
                      ["🧭 PRODUCTION", "404 Lab Tech"],
                      ["🎮 GAME DESIGN", "Terrain modes · boss rush · economy"],
                      ["🎨 ART DIRECTION", "Campus world · realistic obstacles"],
                      ["🕺 ANIMATION", "Gun-hold IK · recoil spring · juice"],
                      ["🔊 AUDIO / SOUND DESIGN", "Layered gunshots · thunder · ambience"],
                      ["🗣️ VOICE", "Tamil voice lines · ARREAR DA DEII"],
                      ["💻 ENGINEERING", "60fps engine · dynamic resolution"],
                      ["🧪 QA / TESTING", "Device matrix · loading watchdog"],
                      ["🏆 SPECIAL THANKS", "The bosses (friends) · PSG College"],
                    ].map(([role, name]) => (
                      <div key={role} className="flex items-baseline justify-between gap-3 border-b border-white/[0.07] pb-2">
                        <dt className="text-[9.5px] font-extrabold tracking-[0.18em] text-[#8b93b8]">{role}</dt>
                        <dd className="text-right text-[12px] font-bold text-white">{name}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="mt-4 text-center text-[9px] font-bold tracking-[0.26em] text-white/55">
                    IF IT DOESN'T EXIST, WE MAKE IT · MADE BY MAHANT
                  </p>
                  <div className="mt-4 text-center">
                    <button
                      type="button"
                      aria-label="Close credits"
                      onClick={() => setCreditsOpen(false)}
                      className="btn-push rounded-2xl border border-[var(--accent)] bg-[rgba(0,229,255,0.1)] px-7 py-3 text-sm font-extrabold tracking-[0.18em] text-[var(--accent)]"
                    >
                      ✕ CLOSE
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ---- Marketplace ---- */}
          {marketOpen && accountUser && (
            <div className="absolute inset-0 z-30 flex flex-col bg-[radial-gradient(120%_90%_at_50%_0%,#22262f_0%,#12141a_52%,#0a0b0f_100%)] px-3 pt-3 pb-3 sm:px-5 sm:pt-4 landscape:pt-2.5">
              <div className="mx-auto flex w-full max-w-6xl min-h-0 flex-1 flex-col">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-[26px] leading-none font-bold tracking-[0.22em] text-[#e8e4da] sm:text-3xl landscape:text-2xl">
                      MARKET
                    </h2>
                    <p className="mt-1 hidden text-[10px] font-bold tracking-[0.2em] text-[#8b93b8] sm:block landscape:hidden">
                      SPEND VADA · UPGRADE YOUR RUN
                    </p>
                  </div>
                  <div className="glass ml-auto flex items-center gap-2 rounded-2xl px-3.5 py-2">
                    <VadaIcon className="h-7 w-7" />
                    <div>
                      <div className="text-[8px] font-extrabold tracking-[0.3em] text-[var(--dim)]">WALLET</div>
                      <div className="font-display text-lg leading-none font-bold tabular-nums text-[var(--amber)]">
                        {wallet}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Close market"
                    onClick={() => setMarketOpen(false)}
                    className="btn-push glass h-11 w-11 shrink-0 rounded-2xl text-base font-extrabold text-white hover:text-[#ff9ec4]"
                  >
                    ✕
                  </button>
                </div>

                {/* Daily challenge strip */}
                <div className="mt-3 flex items-center gap-3 rounded-2xl border border-[rgba(57,255,136,0.35)] bg-[rgba(4,40,22,0.55)] px-3.5 py-2.5 landscape:mt-2 landscape:py-2">
                  <span className="hidden text-[9px] font-extrabold tracking-[0.26em] whitespace-nowrap text-[#9dffc4] min-[560px]:block">
                    DAILY
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-white">
                    {dailyDef.label}
                  </span>
                  <div className="hidden h-[6px] w-28 overflow-hidden rounded-full bg-white/10 min-[560px]:block">
                    <div
                      className="h-full rounded-full bg-[linear-gradient(90deg,#1fd66e,#39ff88)] transition-[width] duration-300"
                      style={{ width: `${dailyPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-extrabold tabular-nums whitespace-nowrap text-[#9dffc4]">
                    {Math.min(daily.progress, dailyDef.target).toLocaleString()}/{dailyDef.target.toLocaleString()}
                  </span>
                  {daily.claimed ? (
                    <span className="rounded-full bg-[#39ff88] px-3 py-1.5 text-[10px] font-extrabold tracking-widest whitespace-nowrap text-black">
                      CLAIMED ✓
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={claimDaily}
                      disabled={!dailyDone}
                      className="btn-push flex items-center gap-1.5 rounded-full bg-[#39ff88] px-3.5 py-1.5 text-[10.5px] font-extrabold tracking-widest whitespace-nowrap text-black disabled:opacity-35"
                    >
                      CLAIM +{dailyDef.reward}
                      <VadaIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>

                {/* Category tabs */}
                <div className="glass-soft mt-3 grid grid-cols-3 gap-1 rounded-2xl p-1 landscape:mt-2" role="tablist" aria-label="Market categories">
                  {([
                    ["guns", "GUNS"],
                    ["skins", "SKINS"],
                    ["power", "POWER"],
                  ] as const).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={marketTab === tab}
                      onClick={() => setMarketTab(tab)}
                      className={`font-display rounded-xl px-3 py-2.5 text-[13px] font-bold tracking-[0.22em] transition-colors landscape:py-2 ${
                        marketTab === tab
                          ? "bg-[linear-gradient(180deg,#3a3f4a,#23262e)] text-[#f0c75e] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_6px_16px_rgba(0,0,0,0.45)]"
                          : "text-[#8b93b8] hover:text-white"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="thin-scroll mt-3 min-h-0 flex-1 overflow-y-auto pr-1 pb-1 landscape:mt-2.5">
                  <div className="market-grid grid grid-cols-2 gap-3 landscape:grid-cols-4 lg:grid-cols-4">
                    {marketTab === "guns" &&
                      GUNS.map((gun) => {
                        const isOwned = owned.includes(gun.id);
                        const isEquipped = equippedGun === gun.id;
                        const afford = wallet >= gun.price;
                        return (
                          <article key={gun.id} className={`store-card flex flex-col ${isEquipped ? "is-equipped" : ""}`}>
                            <div
                              className="art-stage h-28 shrink-0 sm:h-32 max-[900px]:landscape:h-[92px]"
                              style={{ background: `radial-gradient(90% 110% at 50% 62%, ${gun.color}1f 0%, transparent 68%)` }}
                            >
                              <GunArt gun={gun} className="relative h-full w-full p-1.5 drop-shadow-[0_16px_16px_rgba(0,0,0,0.6)]" />
                              <span className="absolute top-2.5 left-2.5 rounded-md border border-white/15 bg-black/55 px-2 py-0.5 text-[8px] font-extrabold tracking-[0.18em]" style={{ color: gun.color }}>
                                {gun.tag}
                              </span>
                              {isEquipped && (
                                <span className="absolute top-2.5 right-2.5 rounded-md bg-[#c9962e] px-2 py-0.5 text-[8px] font-extrabold tracking-[0.16em] text-[#1a1206]">
                                  EQUIPPED
                                </span>
                              )}
                            </div>
                            <div className="flex flex-1 flex-col px-3.5 pt-2.5 pb-3.5 landscape:px-3 landscape:pb-3">
                              <h3 className="font-display text-[16px] leading-tight font-bold text-white">{gun.name}</h3>
                              <p className="mt-1 line-clamp-2 min-h-[30px] text-[11px] leading-snug text-[#aab6dd] max-[900px]:landscape:hidden">
                                {gun.desc}
                              </p>
                              <div className="mt-2 space-y-1.5">
                                <StatBar label="DMG" value={(gun.dmg * gun.pellets) / 6} color={gun.color} />
                                <StatBar label="RATE" value={1 / gun.rate / 18.5} color={gun.color} />
                                <StatBar label="CRIT" value={gun.crit / 0.3} color={gun.color} />
                              </div>
                              <p className="mt-2 text-[9.5px] font-extrabold tracking-wider" style={{ color: gun.color }}>
                                DMG {gun.dmg}{gun.pellets > 1 ? `×${gun.pellets}` : ""} · {(1 / gun.rate).toFixed(1)}/s · CRIT {Math.round(gun.crit * 100)}%
                              </p>
                              <div className="pt-2.5" />
                              {priceButton({
                                label: isEquipped
                                  ? "EQUIPPED ✓"
                                  : isOwned
                                    ? "EQUIP"
                                    : afford
                                      ? `BUY · ${gun.price}`
                                      : `${gun.price} · NEED ${gun.price - wallet} MORE`,
                                aria: isEquipped
                                  ? `${gun.name} equipped`
                                  : isOwned
                                    ? `Equip ${gun.name}`
                                    : `Buy ${gun.name} for ${gun.price} vada`,
                                state: isEquipped ? "equipped" : isOwned ? "owned" : afford ? "buy" : "locked",
                                price: gun.price,
                                onClick: () => buyOrEquip("gun", gun.id, gun.price),
                              })}
                            </div>
                          </article>
                        );
                      })}
                    {marketTab === "skins" &&
                      SKINS.map((skin) => {
                        const isOwned = owned.includes(skin.id);
                        const isEquipped = equippedSkin === skin.id;
                        const afford = wallet >= skin.price;
                        return (
                          <article key={skin.id} className={`store-card flex flex-col ${isEquipped ? "is-equipped" : ""}`}>
                            <div
                              className="art-stage h-28 shrink-0 sm:h-32 max-[900px]:landscape:h-[92px]"
                              style={{ background: `radial-gradient(90% 110% at 50% 62%, ${skin.scarf}1f 0%, transparent 68%)` }}
                            >
                              <SkinArt skin={skin} className="relative h-full w-full p-1.5 drop-shadow-[0_16px_16px_rgba(0,0,0,0.6)]" />
                              <span className="absolute top-2.5 left-2.5 rounded-md border border-white/15 bg-black/55 px-2 py-0.5 text-[8px] font-extrabold tracking-[0.18em]" style={{ color: skin.scarf }}>
                                {skin.tag}
                              </span>
                              {isEquipped && (
                                <span className="absolute top-2.5 right-2.5 rounded-md bg-[#c9962e] px-2 py-0.5 text-[8px] font-extrabold tracking-[0.16em] text-[#1a1206]">
                                  EQUIPPED
                                </span>
                              )}
                            </div>
                            <div className="flex flex-1 flex-col px-3.5 pt-2.5 pb-3.5 landscape:px-3 landscape:pb-3">
                              <h3 className="font-display text-[16px] leading-tight font-bold text-white">{skin.name}</h3>
                              <p className="mt-1 line-clamp-2 min-h-[30px] text-[11px] leading-snug text-[#aab6dd] max-[900px]:landscape:hidden">
                                {skin.desc}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[9.5px] font-extrabold tracking-wider text-[#aab6dd]">
                                <span className="flex items-center gap-1.5">
                                  SCARF
                                  <span className="inline-block h-3 w-3 rounded-full border border-white/40" style={{ background: skin.scarf }} />
                                </span>
                                {skin.aura ? (
                                  <span className="flex items-center gap-1.5">
                                    AURA
                                    <span className="inline-block h-3 w-3 rounded-full border border-white/40" style={{ background: skin.aura }} />
                                  </span>
                                ) : (
                                  <span>NO AURA</span>
                                )}
                                <span className="uppercase">{skin.accessory === "none" ? "Classic look" : skin.accessory}</span>
                              </div>
                              <div className="pt-2.5" />
                              {priceButton({
                                label: isEquipped
                                  ? "EQUIPPED ✓"
                                  : isOwned
                                    ? "EQUIP"
                                    : afford
                                      ? `BUY · ${skin.price}`
                                      : `${skin.price} · NEED ${skin.price - wallet} MORE`,
                                aria: isEquipped
                                  ? `${skin.name} equipped`
                                  : isOwned
                                    ? `Equip ${skin.name}`
                                    : `Buy ${skin.name} for ${skin.price} vada`,
                                state: isEquipped ? "equipped" : isOwned ? "owned" : afford ? "buy" : "locked",
                                price: skin.price,
                                onClick: () => buyOrEquip("skin", skin.id, skin.price),
                              })}
                            </div>
                          </article>
                        );
                      })}
                    {marketTab === "power" &&
                      POWERS.map((power) => {
                        const isOwned = owned.includes(power.id);
                        const afford = wallet >= power.price;
                        return (
                          <article key={power.id} className={`store-card flex flex-col ${isOwned ? "is-equipped" : ""}`}>
                            <div
                              className="art-stage h-28 shrink-0 sm:h-32 max-[900px]:landscape:h-[92px]"
                              style={{ background: "radial-gradient(90% 110% at 50% 62%, rgba(160,175,160,0.14) 0%, transparent 68%)" }}
                            >
                              <PowerArt power={power} className="relative h-full w-full p-1.5 drop-shadow-[0_16px_16px_rgba(0,0,0,0.6)]" />
                              <span className="absolute top-2.5 left-2.5 rounded-md border border-white/15 bg-black/55 px-2 py-0.5 text-[8px] font-extrabold tracking-[0.18em] text-[#9fd8ae]">
                                {power.tag}
                              </span>
                              {isOwned && (
                                <span className="absolute top-2.5 right-2.5 rounded-md bg-[#3f7d52] px-2 py-0.5 text-[8px] font-extrabold tracking-[0.16em] text-[#eafff0]">
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            <div className="flex flex-1 flex-col px-3.5 pt-2.5 pb-3.5 landscape:px-3 landscape:pb-3">
                              <h3 className="font-display text-[16px] leading-tight font-bold text-white">{power.name}</h3>
                              <p className="mt-1 line-clamp-2 min-h-[30px] text-[11px] leading-snug text-[#aab6dd] max-[900px]:landscape:hidden">
                                {power.desc}
                              </p>
                              <p className="mt-2 text-[9.5px] font-extrabold tracking-wider text-[#9dffc4]">
                                PERMANENT · ACTIVE EVERY RUN
                              </p>
                              <div className="pt-2.5" />
                              {priceButton({
                                label: isOwned
                                  ? "OWNED ✓ ACTIVE"
                                  : afford
                                    ? `BUY · ${power.price}`
                                    : `${power.price} · NEED ${power.price - wallet} MORE`,
                                aria: isOwned
                                  ? `${power.name} owned`
                                  : `Buy ${power.name} for ${power.price} vada`,
                                state: isOwned ? "equipped" : afford ? "buy" : "locked",
                                price: power.price,
                                onClick: () => buyOrEquip("power", power.id, power.price),
                              })}
                            </div>
                          </article>
                        );
                      })}
                  </div>
                  <p className="flex items-center justify-center gap-1.5 pt-3.5 pb-1 text-center text-[10.5px] font-bold tracking-wider text-[#8b93b8]">
                    High vada rate every run · +15 per boss · +75 game-complete bonus · realistic prices
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ---- Mandatory login gate: no entry without Google sign-in ---- */}
          {openingStage === "done" && !accountUser && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Login required to play 404 Runner"
              className="no-scrollbar absolute inset-0 z-[65] overflow-y-auto bg-[linear-gradient(180deg,#12082e_0%,#2b0f4d_34%,#6d1458_62%,#c2185b_84%,#ff7a3c_130%)]"
            >
              <div className="mx-auto flex min-h-full w-full max-w-md items-center px-4 py-5 landscape:py-3">
                <div className="glass w-full rounded-[28px] p-6 text-center landscape:p-4">
                  <img
                    src={appIconUrl}
                    alt="404 Runner app icon"
                    className="mx-auto h-20 w-20 rounded-[22%] border-2 border-white/55 object-cover shadow-[0_16px_40px_rgba(0,0,0,0.6)] landscape:h-12 landscape:w-12"
                  />
                  <h2 className="font-display mt-3 text-[34px] leading-none font-bold tracking-tight text-white landscape:mt-2 landscape:text-[26px]">
                    404 RUNNER
                  </h2>
                  <p className="mt-1.5 text-[11px] font-extrabold tracking-[0.34em] text-[#ffc400]">
                    LOGIN TO PLAY
                  </p>
                  <p className="mx-auto mt-3 max-w-xs text-[13px] leading-relaxed text-[#c7d2f5] landscape:mt-2">
                    Sign in with Google to enter the game. Your vada wallet,
                    guns, unlocks and leaderboard rank save to your account
                    — same rules for every player.
                  </p>
                  <button
                    type="button"
                    aria-label="Sign in with Google to enter the game"
                    onClick={() => void signInGoogle()}
                    disabled={authBusy || authChecking}
                    className="btn-push btn-primary mt-5 flex w-full items-center justify-center gap-3 rounded-2xl bg-white px-6 py-4 text-[15px] font-extrabold tracking-wide text-[#1f1f1f] shadow-[0_14px_34px_rgba(0,0,0,0.45)] disabled:opacity-60 landscape:mt-3 landscape:py-3"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[conic-gradient(#ea4335_0_25%,#fbbc05_0_50%,#34a853_0_75%,#4285f4_0)] text-[11px] font-extrabold text-white" aria-hidden="true">
                      G
                    </span>
                    {authChecking
                      ? "CHECKING SESSION..."
                      : authBusy
                        ? "SIGNING IN..."
                        : "Sign in with Google"}
                  </button>
                  {typeof window !== "undefined" &&
                    authEnvironment().embeddedWebView &&
                    !authEnvironment().hasNativeBridge && (
                      <p className="mt-3 text-[11px] leading-relaxed font-bold text-white/60">
                        Playing in the app? Google sign-in opens with the
                        latest 404 Runner APK (native sign-in). On web, open
                        the game in Chrome to sign in.
                      </p>
                    )}
                  {showRedirectSignIn && authEnvironment().authorizedHost && (
                    <button
                      type="button"
                      aria-label="Sign in with Google using redirect"
                      onClick={() => void signInGoogleRedirect()}
                      disabled={authBusy}
                      className="btn-push mt-2.5 w-full rounded-2xl border border-[var(--accent)] bg-[rgba(0,229,255,0.12)] px-6 py-3 text-[13px] font-extrabold tracking-wider text-[var(--accent)] disabled:opacity-60"
                    >
                      USE REDIRECT SIGN-IN INSTEAD
                    </button>
                  )}
                  {authInitFailed && (
                    <button
                      type="button"
                      aria-label="Retry connection to login service"
                      onClick={() => void initAuth()}
                      disabled={authChecking}
                      className="btn-push mt-2.5 w-full rounded-2xl border border-white/30 bg-white/[0.06] px-6 py-3 text-[13px] font-extrabold tracking-wider text-white disabled:opacity-60"
                    >
                      RETRY CONNECTION
                    </button>
                  )}
                  {authMsg && (
                    <p className="mt-3 rounded-2xl border border-[rgba(255,196,0,0.45)] bg-[rgba(60,36,4,0.55)] px-4 py-3 text-left text-[12px] leading-relaxed font-bold text-[#ffcf99]" aria-live="polite">
                      {authMsg}
                    </p>
                  )}
                  <button
                    type="button"
                    aria-label="Open permissions, privacy policy and terms"
                    onClick={() => setLegalOpen(true)}
                    className="btn-push mt-4 rounded-full border border-white/25 bg-white/[0.06] px-5 py-2.5 text-[10px] font-extrabold tracking-[0.18em] text-[#c7d2f5]"
                  >
                    PERMISSIONS · PRIVACY · TERMS
                  </button>
                  <p className="mt-3 text-[9px] font-bold tracking-[0.22em] text-white/45">
                    MADE BY MAHANT · 404 LAB TECH
                    {typeof window !== "undefined" && window.location.hostname
                      ? ` · ${window.location.hostname}`
                      : ""}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* ---- Opening flow: engine splash -> loading -> tutorial -> gameplay ---- */}
          {openingStage !== "done" && (
            <div
              role="status"
              aria-label={
                openingStage === "engine"
                  ? "Made with Mahant Game Engine"
                  : `404 Runner loading, ${loadPct} percent`
              }
              onPointerDown={skipOpening}
              className="absolute inset-0 z-[70] overflow-hidden select-none"
            >
              {openingStage === "engine" ? (
                <div className="flex h-full flex-col items-center justify-center bg-[radial-gradient(80%_60%_at_50%_42%,#101426_0%,#05060a_62%)] px-6 text-center">
                  <svg viewBox="0 0 120 120" className="engine-mark h-24 w-24 sm:h-28 sm:w-28" aria-hidden="true">
                    <defs>
                      <linearGradient id="mahant-engine-grad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#00e5ff" />
                        <stop offset="55%" stopColor="#7c5cff" />
                        <stop offset="100%" stopColor="#ff2e88" />
                      </linearGradient>
                    </defs>
                    <polygon
                      points="60,6 106,33 106,87 60,114 14,87 14,33"
                      fill="rgba(10,14,32,0.65)"
                      stroke="url(#mahant-engine-grad)"
                      strokeWidth="5"
                      strokeLinejoin="round"
                    />
                    <path d="M60 60 L106 33 M60 60 L14 33 M60 60 L60 114" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" />
                    <path
                      d="M37 84 V42 L60 65 L83 42 V84"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <p className="engine-line mt-6 text-[11px] font-extrabold tracking-[0.55em] text-white/60">
                    MADE WITH
                  </p>
                  <p className="engine-line font-display mt-2 text-[44px] leading-none font-bold tracking-[0.08em] text-white sm:text-[56px]" style={{ animationDelay: "0.12s" }}>
                    MAHANT
                  </p>
                  <p className="engine-line mt-2.5 text-[15px] font-extrabold tracking-[0.62em] text-[#8df3ff] sm:text-[17px]" style={{ animationDelay: "0.24s" }}>
                    GAME ENGINE
                  </p>
                  <p className="engine-line mt-7 text-[9px] font-bold tracking-[0.34em] text-white/40" style={{ animationDelay: "0.4s" }}>
                    404 LAB TECH
                  </p>
                </div>
              ) : (
                <div className="relative flex h-full flex-col items-center justify-center gap-2.5 bg-[linear-gradient(180deg,#12082e_0%,#2b0f4d_30%,#6d1458_55%,#c2185b_76%,#ff7a3c_100%)] px-5 py-4 text-center landscape:gap-1.5">
                  <div aria-hidden="true" className="pointer-events-none absolute top-[38%] left-1/2 h-[46vmin] w-[46vmin] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[linear-gradient(180deg,#ffe27a,#ff7a3c_62%,#ff2e88)] opacity-70 [mask-image:repeating-linear-gradient(180deg,#000_0_24px,transparent_24px_29px)]" />
                  <img
                    src={appIconUrl}
                    alt=""
                    className="relative z-[2] h-16 w-16 rounded-[22%] border-2 border-white/55 object-cover shadow-[0_16px_40px_rgba(0,0,0,0.6)] landscape:h-11 landscape:w-11"
                  />
                  <p className="relative z-[2] text-[9px] font-extrabold tracking-[0.42em] text-[#ffe27a]">
                    404 LAB TECH PRESENTS
                  </p>
                  <h1 className="font-display relative z-[2] text-[46px] leading-[0.92] font-bold tracking-tight text-white [text-shadow:0_3px_0_rgba(43,6,54,0.9),0_10px_24px_rgba(0,0,0,0.55)] sm:text-[62px] landscape:text-[40px]">
                    404 RUNNER
                  </h1>
                  <p className="relative z-[2] text-[10px] font-extrabold tracking-[0.32em] text-white">
                    PSG COLLEGE RUN · <span className="text-[#ffc400]">ARREAR DA DEII</span>
                  </p>
                  <div aria-hidden="true" className="relative z-[2] mt-1 flex items-end gap-1.5 [@media(max-height:500px)]:hidden">
                    {[boss1Url, boss3Url, boss4Url, boss5Url, boss6Url, boss7Url].map((u, i) => (
                      <img
                        key={u}
                        src={u}
                        alt=""
                        className="h-12 w-12 rounded-lg border-2 border-white object-cover shadow-[0_10px_22px_rgba(0,0,0,0.55)] sm:h-14 sm:w-14"
                        style={{ transform: `rotate(${i % 2 === 0 ? -3 : 3}deg)` }}
                      />
                    ))}
                    <span className="flex h-12 w-12 items-center justify-center rounded-lg border-2 border-[#ffc400] bg-[#12082e] text-[26px] font-black text-[#ffc400] shadow-[0_10px_22px_rgba(0,0,0,0.55)] sm:h-14 sm:w-14">
                      ?
                    </span>
                  </div>
                  <div className="relative z-[2] mt-2 w-[min(78vw,360px)]">
                    <div className="mb-1.5 flex items-end justify-between text-[10px] font-extrabold tracking-[0.22em] text-white">
                      <span>{loadStatus.toUpperCase()}</span>
                      <span className="font-display text-[20px] leading-none tabular-nums text-[#ffe27a]">{loadPct}%</span>
                    </div>
                    <div className="h-3 overflow-hidden rounded-full border border-white/45 bg-[rgba(10,2,24,0.6)]" aria-hidden="true">
                      <div
                        className="loading-fill h-full rounded-full bg-[linear-gradient(90deg,#00e5ff,#39ff88,#ffc400,#ff2e88)] transition-[width] duration-100"
                        style={{ width: `${loadPct}%` }}
                      />
                    </div>
                    <p key={loadTip} className="tip-fade mt-2.5 min-h-8 text-[12px] leading-snug font-bold text-[#ffe9f4] [text-shadow:0_2px_10px_rgba(0,0,0,0.8)]">
                      💡 {loadTip}
                    </p>
                  </div>
                  <p className="relative z-[2] text-[8.5px] font-extrabold tracking-[0.3em] text-white/80">
                    MADE WITH MAHANT GAME ENGINE · MADE BY MAHANT
                  </p>
                </div>
              )}
              <button
                type="button"
                aria-label="Skip opening screens"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={skipOpening}
                style={{ position: "absolute" }}
                className="btn-push right-4 bottom-4 z-[3] rounded-full border border-white/30 bg-black/45 px-4 py-2 text-[10px] font-extrabold tracking-[0.22em] text-white/85"
              >
                SKIP ≫
              </button>
            </div>
          )}
        </div>
      </OneScreen.Fill>
    </OneScreen>
  );
}
