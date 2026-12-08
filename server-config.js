// server-config.js - where "FFA Online" connects.
//
//  * If you host the game with server.js (it serves the game files too), leave SERVER_URL empty: the game then
//    connects to the same address it was loaded from.
//  * If the game files live somewhere else (e.g. GitHub Pages) and server.js runs elsewhere, put the server's
//    websocket address here, e.g. 'wss://sphere-siege.onrender.com/'.
export const SERVER_URL = 'https://tank-orb.onrender.com';

export function serverUrl() {
  if (SERVER_URL) return SERVER_URL;
  return `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/`;
}
