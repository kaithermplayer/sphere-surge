// protocol.js - numbers both the client and the server must agree on.
import { CLASS_KEYS, UPGRADES } from './logic.js';

export const PROTOCOL = 1;
export const TICK_HZ = 40;        // server simulation steps per second
export const SNAP_EVERY = 2;      // ...and one snapshot to every player every 2nd step (20 per second)
export const INPUT_HZ = 60;       // most often a client reports its controls (it sends at once when they change, and 5 times a second when idle)
export const VIEW = 150;          // default distance around a player the server sends things (world units). Each client asks for its own render distance, up to CFG.RENDER_MAX.

// A short fingerprint of the rules both sides must share (class list, stats). If a player has a stale cached
// copy of the game, the server refuses them instead of letting them misread its messages.
export function fingerprint() {
  let h = 7;
  for (const ch of CLASS_KEYS.join(',') + '|' + UPGRADES.join(',')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}
