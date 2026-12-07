// perms.js - what each staff role may do. Shared by the game client (accounts.js, to show the right buttons)
// and by the game server (server.js, which is the one that actually enforces it online).
//   panel: admin panel   storm: the STORM tank   owner: the Owner panel (give roles, verify players)
//   god: god mode   uncapped: the admin 'bypass limit' goes past 100 points per stat
export const PERMS = {
  owner: { panel: true, storm: true, owner: true, god: true, uncapped: true },
  admin: { panel: true, storm: true },
  tester: { panel: true },
};
export const permsOf = (role) => PERMS[String(role || '').toLowerCase()] || {};
