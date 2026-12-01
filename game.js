const VIP = "acaratakan2000@gmail.com";
const STARTER_GEMS = 10;
const ACTIVE_TTL_MS = 35000;
const SUPABASE_URL = "https://uqhzlwjimikcnninykbt.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_0WQlc-k7iLQHm2VmrxBI5Q_CFlrGVwR";
const STATS = ["Yakın Savunma", "Menzil Savunma", "Kritik Direnç", "Sersem Direnç", "Zırh Koruma", "Efsun Vuruşu"];
const WEIGHTS = [[1,16],[2,15],[3,14],[4,13],[5,11],[6,9],[7,7],[8,5],[9,3],[10,2],[11,1.5],[12,1],[13,0.6],[14,0.35],[15,0.2]];
const COVERS = [
  { x: 16, y: 50, w: 17, h: 6.5, label: "SİPER" },
  { x: 67, y: 50, w: 17, h: 6.5, label: "SİPER" },
  { x: 42, y: 38, w: 16, h: 6, label: "SİPER" }
];

function hasSupabaseConfig() {
  return SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("BURAYA_") && SUPABASE_ANON_KEY && !SUPABASE_ANON_KEY.includes("BURAYA_");
}

async function sbFetch(path, options = {}) {
  if (!hasSupabaseConfig()) return { ok: false, error: "Supabase ayarı eksik", data: null };
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
      ...options,
      headers: {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": `Bearer ${SUPABASE_ANON_KEY}`,
        "Content-Type": "application/json",
        "Prefer": options.prefer || "resolution=merge-duplicates,return=representation",
        ...(options.headers || {})
      }
    });
    const txt = await res.text();
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}: ${txt.slice(0, 120)}`, data: null };
    return { ok: true, error: null, data: txt ? JSON.parse(txt) : [] };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : "Ağ hatası", data: null };
  }
}

function defaultItems() {
  return {
    weapon: { name: "Taarruz Tüfeği", desc: "Taban 100 dmage • +0'dan +8'e yükseltme", range: 34, dmg: 100, frag: 0, slot3: false, d1: "Efsun Vuruşu +%15", d2: null, d3: null },
    helmet: { name: "Taktiksel Kask", desc: "1000 HP + hasar azaltma • +0'dan +8'e yükseltme", range: 30, dmg: 0, frag: 0, slot3: false, d1: "Kritik Direnç +%10", d2: null, d3: null },
    belt: { name: "Savaş Kemeri", desc: "Eğilince siper koruması • +0'dan +8'e yükseltme", range: 30, dmg: 0, frag: 0, slot3: false, d1: null, d2: null, d3: null },
    boots: { name: "Çevik Bot", desc: "Adım hızı ve manevra • +0'dan +8'e yükseltme", range: 32, dmg: 0, frag: 0, slot3: false, d1: null, d2: null, d3: null }
  };
}

const g = {
  tab: "lobby", username: "ATTO", reqInput: "", msgInput: "", chatTarget: "",
  lobbyCode: "", joinedLobbyCode: "", lobbyMembers: [], activeRooms: [], lastRoomMatchNonce: "",
  cloudError: "", lastCloudSync: "", remoteOnline: [],
  friends: [], friendInbox: [], sentRequests: [], messages: [],
  matchInvite: null, liveOpponent: null, mailInput: "", user: null, loggedIn: false, vipGems: false,
  mode: "1v1", arena: 1, wins: 0, coins: 4000, gems: STARTER_GEMS, scrolls: 5, slot: "weapon",
  notice: null, status: "Hazır! User adını yazıp Giriş yap (veya 1v1 / Oda Kur / Chat kullan).",
  match: false, crouch: false, aim: false, angle: -Math.PI / 2,
  joyDx: 0, joyDy: 0, joyActive: false, shotLine: null, allies: [], enemies: [], items: defaultItems()
};
const bus = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("tin2_realtime_v18") : null;
let lastArenaPush = 0;

function isTypingInInput() {
  const el = document.activeElement;
  return !!(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"));
}

function isVipUser() { return (g.user || "").trim().toLowerCase() === VIP.toLowerCase(); }
function ensureStarterGems() { if (!g.vipGems && (typeof g.gems !== "number" || g.gems < STARTER_GEMS)) g.gems = STARTER_GEMS; }
function rollRate() {
  if (isVipUser()) return 15;
  const sum = WEIGHTS.reduce((a, b) => a + b[1], 0);
  let r = Math.random() * sum;
  for (const [val, w] of WEIGHTS) { r -= w; if (r <= 0) return Math.min(15, val); }
  return 1;
}
function rollAttr() { const s = STATS[Math.floor(Math.random() * STATS.length)]; const p = rollRate(); return { text: `${s} +%${p}`, p, stat: s }; }
function needWins(a = g.arena) { return 10 + (a - 1) * 5; }
function plusLvOf(frag) { return Math.min(8, Math.max(0, Number(frag) || 0)); }
function getItemDetailText(slotKey) {
  const it = g.items[slotKey];
  const lv = plusLvOf(it.frag);
  if (slotKey === "weapon") return `+${lv}/+8 Seviye • Taban +${lv * 35} dmage (Güncel: ${weaponBaseDmage()} dmage)`;
  if (slotKey === "helmet") return `+${lv}/+8 Seviye • Savunma azaltma +%${lv * 4}`;
  if (slotKey === "belt") return `+${lv}/+8 Seviye • Siper/savunma azaltma +%${lv * 4}`;
  return `+${lv}/+8 Seviye • Hız bonusu +%${lv * 4}`;
}
function weaponBaseDmage() {
  if (isVipUser()) return 1000;
  const lv = plusLvOf(g.items.weapon.frag);
  return 100 + lv * 35;
}
function curRange() { return g.items.weapon.range + plusLvOf(g.items.weapon.frag) * 2 + (g.aim ? 9 : 0); }
function curStep() { const bootBonus = Math.min(0.24, plusLvOf(g.items.boots.frag) * 0.03); const base = Math.min(0.85, 0.58 + bootBonus); return g.crouch ? base * 0.6 : base; }
function parseEnchantPercent(txt) { if (!txt) return 0; const m = txt.match(/\+%(\d+)/); return m ? parseInt(m[1], 10) : 0; }
function getEnchantDmageBonus(baseDmg) {
  const w = g.items.weapon;
  let bonus = 0;
  [w.d1, w.d2, w.slot3 ? w.d3 : null].forEach(slotTxt => {
    if (!slotTxt) return;
    const pct = parseEnchantPercent(slotTxt);
    if (pct > 0 && Math.random() * 100 <= pct) bonus += Math.max(15, Math.round(baseDmg * (pct / 100)));
  });
  return bonus;
}
function applyVip(m) {
  if ((m || "").trim().toLowerCase() === VIP.toLowerCase()) { g.vipGems = true; g.gems = 999999; g.coins = Math.max(g.coins, 50000); g.scrolls = Math.max(g.scrolls, 100); }
  else { ensureStarterGems(); }
}

function getRealOnlinePlayers() {
  const now = Date.now();
  return (g.remoteOnline || []).filter(p => p && p.username && (now - (p.lastSeen || 0)) <= ACTIVE_TTL_MS);
}

function getRoomTargets() {
  const myLower = ((g.username || "").trim() || "ATTO").toLowerCase();
  const codeUpper = (g.joinedLobbyCode || "").trim().toUpperCase();
  if (!codeUpper) return [];
  return getRealOnlinePlayers()
    .filter(p => (p.lobbyCode || "").trim().toUpperCase() === codeUpper && p.username.toLowerCase() !== myLower)
    .map(p => p.username);
}

async function pushCloudSignal(sig) {
  const id = Date.now() + "_" + Math.random().toString(36).slice(2, 9);
  await sbFetch("tin2_signals", {
    method: "POST",
    body: JSON.stringify([{ id, kind: sig.kind, from_user: sig.from, to_user: sig.to, payload: sig, created_at: Date.now() }])
  });
}

async function pushArenaState(force = false) {
  if (!g.match || !g.joinedLobbyCode) return;
  const now = Date.now();
  if (!force && now - lastArenaPush < 160) return;
  lastArenaPush = now;
  const me = g.allies.find(a => a.isPlayer);
  if (!me) return;
  for (const toNick of getRoomTargets()) {
    await pushCloudSignal({
      kind: "arena_state",
      from: (g.username || "").trim() || "ATTO",
      to: toNick,
      roomCode: g.joinedLobbyCode.toUpperCase(),
      x: me.x, y: me.y, angle: me.angle, hp: me.hp,
      crouch: !!g.crouch, aim: !!g.aim, shotLine: g.shotLine || null
    });
  }
}

async function syncCloudPresence(isLeaving = false) {
  const nick = ((g.username || "").trim()) || "ATTO";
  const key = nick.toLowerCase();
  if (isLeaving) {
    await sbFetch(`tin2_online?username_key=eq.${encodeURIComponent(key)}`, { method: "DELETE" });
    return;
  }
  const up = await sbFetch("tin2_online", {
    method: "POST",
    body: JSON.stringify([{
      username_key: key, username: nick, arena: g.arena, mode: g.mode,
      lobby_code: (g.joinedLobbyCode || "").toUpperCase(), in_match: !!g.match, last_seen: Date.now()
    }])
  });
  if (!up || !up.ok) { g.cloudError = up ? up.error : "Online yazma hatası"; return; }
  const cutoff = Date.now() - ACTIVE_TTL_MS;
  const rowsRes = await sbFetch(`tin2_online?last_seen=gte.${cutoff}&order=last_seen.desc`);
  if (rowsRes && rowsRes.ok && Array.isArray(rowsRes.data)) {
    g.cloudError = "";
    g.lastCloudSync = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const allActive = rowsRes.data.filter(r => r && r.username && r.username.trim());
    g.remoteOnline = allActive
      .filter(r => r.username.trim().toLowerCase() !== key)
      .map(r => ({
        username: r.username.trim(), arena: r.arena || 1, mode: r.mode || "1v1",
        lobbyCode: (r.lobby_code || "").trim().toUpperCase(), inMatch: !!r.in_match, lastSeen: r.last_seen || Date.now()
      }));
    if (g.joinedLobbyCode) {
      const codeUpper = g.joinedLobbyCode.toUpperCase();
      const members = allActive.filter(r => (r.lobby_code || "").trim().toUpperCase() === codeUpper).map(r => r.username.trim());
      if (!members.some(m => m.toLowerCase() === key)) members.unshift(nick);
      g.lobbyMembers = members;
    } else {
      g.lobbyMembers = [];
    }
  } else if (rowsRes && rowsRes.error) {
    g.cloudError = rowsRes.error;
  }
}

async function syncCloudLobby(matchActive = false, matchNonce = "") {
  const myNick = ((g.username || "").trim()) || "ATTO";
  const codeUpper = (g.joinedLobbyCode || "").trim().toUpperCase();
  if (codeUpper) {
    g.joinedLobbyCode = codeUpper;
    const nonceVal = matchActive ? (matchNonce || (Date.now() + "_" + Math.random().toString(36).slice(2, 6))) : "";
    if (matchActive) g.lastRoomMatchNonce = nonceVal;
    const up = await sbFetch("tin2_lobbies", {
      method: "POST",
      body: JSON.stringify([{
        room_code: codeUpper, host_user: myNick, mode: g.mode,
        arena: g.arena, match_active: !!matchActive, updated_at: Date.now()
      }])
    });
    if (!up || !up.ok) { g.cloudError = up ? up.error : "Lobi yazma hatası"; return; }
  }
  const roomsRes = await sbFetch(`tin2_lobbies?order=updated_at.desc&limit=20`);
  if (roomsRes && roomsRes.ok && Array.isArray(roomsRes.data)) {
    const now = Date.now();
    g.activeRooms = roomsRes.data.filter(r => r && r.room_code && (now - (r.updated_at || 0)) <= 120000);
    if (codeUpper) {
      const room = g.activeRooms.find(r => r.room_code.toUpperCase() === codeUpper);
      if (room) {
        const isHost = (room.host_user || "").toLowerCase() === myNick.toLowerCase();
        if (!isHost && !g.match) {
          if (room.mode) g.mode = room.mode;
          if (room.arena) g.arena = Number(room.arena) || g.arena;
        }
        if (!matchActive) {
          const sigKey = `${room.updated_at || 0}_${room.host_user || ""}`;
          if (room.match_active && !g.match && !isHost && g.lastRoomMatchNonce !== sigKey) {
            g.lastRoomMatchNonce = sigKey;
            g.mode = room.mode || g.mode;
            g.arena = Number(room.arena) || g.arena;
            startFight(room.host_user, true, codeUpper, true);
          }
          if (!room.match_active) g.lastRoomMatchNonce = "";
        }
      }
    }
  }
}

async function joinRoomByCode(roomCode) {
  const code = (roomCode || "").trim().toUpperCase();
  if (!code) return;
  const foundRoom = (g.activeRooms || []).find(r => (r.room_code || "").toUpperCase() === code);
  g.lobbyCode = code;
  g.joinedLobbyCode = code;
  g.lastRoomMatchNonce = "";
  if (foundRoom) {
    if (foundRoom.mode) g.mode = foundRoom.mode;
    if (foundRoom.arena) g.arena = Number(foundRoom.arena) || g.arena;
  }
  g.status = `${code} odasına girildi! Aynı odadaki oyuncularla aynı arenada karşılaşabilirsin.`;
  save();
  await syncCloudPresence(false);
  await syncCloudLobby(false);
  draw(true);
                   }
  function applyRemoteArenaState(s) {
  if (!g.match || !s || !s.from) return;
  const fromLower = s.from.toLowerCase();
  const targetEnemy = g.enemies.find(e => e.isRealPlayer && e.name.toLowerCase() === fromLower);
  if (targetEnemy && targetEnemy.hp > 0) {
    if (typeof s.x === "number") targetEnemy.x = s.x;
    if (typeof s.y === "number") targetEnemy.y = s.y;
    if (typeof s.angle === "number") targetEnemy.angle = s.angle;
    if (typeof s.hp === "number") targetEnemy.hp = Math.max(0, Math.min(targetEnemy.hp, s.hp));
    if (s.shotLine) g.shotLine = s.shotLine;
  }
}

function applyRemoteHit(s) {
  if (!g.match || !s) return;
  const dmg = Math.max(1, Number(s.dmg) || 100);
  const me = g.allies.find(a => a.isPlayer);
  if (!me || me.hp <= 0) return;
  const red = Math.min(0.65, plusLvOf(g.items.helmet.frag) * 0.04 + plusLvOf(g.items.belt.frag) * 0.04 + (g.crouch ? 0.35 : 0));
  const finalDmg = Math.max(15, Math.round(dmg * (1 - red)));
  me.hp = Math.max(0, me.hp - finalDmg);
  g.status = `${s.from} sana -${finalDmg} dmage vurdu!`;
  pushArenaState(true);
  if (me.hp <= 0 && g.allies.every(a => a.hp <= 0)) endFight(false, true);
}

async function pollCloudSignals() {
  const myNick = ((g.username || "").trim()) || "ATTO";
  const myLower = myNick.toLowerCase();
  const rowsRes = await sbFetch(`tin2_signals?order=created_at.asc`);
  if (!rowsRes || !rowsRes.ok || !Array.isArray(rowsRes.data) || !rowsRes.data.length) return;
  let changed = false;
  for (const row of rowsRes.data) {
    const s = row.payload || {};
    const toLower = (row.to_user || "").trim().toLowerCase();
    const fromLower = (row.from_user || "").trim().toLowerCase();
    if (fromLower === myLower && (s.kind === "friend_accepted" || s.kind === "friend_declined" || s.kind === "match_accepted" || s.kind === "match_declined")) {
      changed = true;
      if (s.kind === "friend_accepted") {
        updateSentRequestStatus(s.to, "Arkadaşlık", "Kabul Edildi");
        if (!g.friends.some(f => f.toLowerCase() === s.to.toLowerCase())) g.friends.push(s.to);
        g.status = `${s.to} arkadaşlık isteğini kabul etti!`;
      } else if (s.kind === "friend_declined") {
        updateSentRequestStatus(s.to, "Arkadaşlık", "Reddedildi");
        g.status = `${s.to} arkadaşlık isteğini reddetti.`;
      } else if (s.kind === "match_accepted") {
        updateSentRequestStatus(s.to, "Maç", "Kabul Edildi");
        if (s.mode) g.mode = s.mode;
        if (s.arena) g.arena = Number(s.arena) || g.arena;
        startFight(s.to, true, s.roomCode || "", true);
      } else if (s.kind === "match_declined") {
        updateSentRequestStatus(s.to, "Maç", "Reddedildi");
        g.status = `${s.to} maç davetini reddetti.`;
      }
      await sbFetch(`tin2_signals?id=eq.${encodeURIComponent(row.id)}`, { method: "DELETE" });
      continue;
    }
    if (toLower === myLower) {
      changed = true;
      if (s.kind === "friend_req") {
        if (!g.friendInbox.some(x => x.toLowerCase() === s.from.toLowerCase()) && !g.friends.some(x => x.toLowerCase() === s.from.toLowerCase())) g.friendInbox.push(s.from);
        g.status = `Bildirim: ${s.from} sana arkadaşlık isteği gönderdi!`;
      } else if (s.kind === "match_invite") {
        g.matchInvite = { from: s.from, mode: s.mode || g.mode, arena: Number(s.arena) || g.arena, roomCode: s.roomCode || "" };
        g.status = `Bildirim: ${s.from} seni Arena ${g.matchInvite.arena} (${g.matchInvite.mode}) maçına davet etti!`;
      } else if (s.kind === "chat_msg") {
        if (!g.chatTarget) g.chatTarget = s.from;
        g.messages.unshift({ from: s.from, to: myNick, text: s.text, time: s.time || "" });
        if (g.messages.length > 40) g.messages.length = 40;
        g.status = `TiN2 Sohbet (${s.from}): ${s.text}`;
      } else if (s.kind === "arena_state") {
        applyRemoteArenaState(s);
      } else if (s.kind === "arena_hit") {
        applyRemoteHit(s);
      } else if (s.kind === "arena_end" && g.match) {
        endFight(!!s.opponentWon, true);
      }
      await sbFetch(`tin2_signals?id=eq.${encodeURIComponent(row.id)}`, { method: "DELETE" });
    }
  }
  if (changed) { save(); draw(); }
}

function pushSignal(sig) { if (bus) bus.postMessage({ type: "signal", sig }); pushCloudSignal(sig); }
function updateSentRequestStatus(toNick, reqType, newState) {
  const idx = g.sentRequests.findIndex(r => r.to.toLowerCase() === toNick.toLowerCase() && r.type === reqType);
  if (idx >= 0) g.sentRequests[idx].state = newState;
}
function profilePayload(mailKey) {
  ensureStarterGems();
  return {
    user: mailKey, username: (g.username || "ATTO").trim() || "ATTO", friends: g.friends, friendInbox: g.friendInbox,
    sentRequests: g.sentRequests, messages: g.messages, chatTarget: g.chatTarget, vipGems: g.vipGems, mode: g.mode, arena: g.arena,
    wins: g.wins, coins: g.coins, gems: g.gems, scrolls: g.scrolls, slot: g.slot,
    joinedLobbyCode: g.joinedLobbyCode, status: g.status, items: g.items
  };
}
function save() {
  const cleanNick = (g.username || "ATTO").trim() || "ATTO";
  g.username = cleanNick;
  ensureStarterGems();
  localStorage.setItem("tin2_active_session_v18", JSON.stringify({ user: g.user, loggedIn: g.loggedIn, username: cleanNick, tab: g.tab, joinedLobbyCode: g.joinedLobbyCode, lobbyCode: g.lobbyCode, chatTarget: g.chatTarget }));
  if (g.user) { applyVip(g.user); localStorage.setItem("tin2_account_v18_" + g.user, JSON.stringify(profilePayload(g.user))); }
}
function loadLastSession() {
  try {
    const sessRaw = localStorage.getItem("tin2_active_session_v18");
    if (!sessRaw) return;
    const sess = JSON.parse(sessRaw);
    if (sess.user) {
      const accRaw = localStorage.getItem("tin2_account_v18_" + sess.user);
      if (accRaw) {
        const acc = JSON.parse(accRaw);
        Object.assign(g, acc, {
          user: sess.user, loggedIn: !!sess.loggedIn, tab: sess.tab || "lobby",
          username: sess.username || acc.username || "ATTO",
          joinedLobbyCode: sess.joinedLobbyCode || acc.joinedLobbyCode || "",
          lobbyCode: sess.lobbyCode || sess.joinedLobbyCode || acc.joinedLobbyCode || "",
          chatTarget: sess.chatTarget || acc.chatTarget || "",
          match: false, liveOpponent: null, shotLine: null, joyDx: 0, joyDy: 0, joyActive: false
        });
        if (!g.items || !g.items.weapon) g.items = defaultItems();
        ["weapon", "helmet", "belt", "boots"].forEach(k => {
          if (!g.items[k]) g.items[k] = defaultItems()[k];
          if (typeof g.items[k].slot3 !== "boolean") g.items[k].slot3 = !!acc.slot3;
        });
        applyVip(sess.user);
      }
    } else {
      if (sess.username) g.username = sess.username;
      if (sess.joinedLobbyCode) { g.joinedLobbyCode = sess.joinedLobbyCode; g.lobbyCode = sess.joinedLobbyCode; }
      if (sess.chatTarget) g.chatTarget = sess.chatTarget;
      ensureStarterGems();
    }
  } catch (e) {}
}
function login() {
  const m = (g.mailInput || "").trim().toLowerCase();
  if (!m || !m.includes("@")) { g.status = "Geçerli bir mail adresi gir."; return draw(); }
  const raw = localStorage.getItem("tin2_account_v18_" + m);
  const typedNick = (g.username || "").trim();
  if (raw) {
    const savedAcc = JSON.parse(raw);
    Object.assign(g, { friends: [], friendInbox: [], sentRequests: [], messages: [], chatTarget: "", vipGems: false, mode: "1v1", arena: 1, wins: 0, coins: 4000, gems: STARTER_GEMS, scrolls: 5, slot: "weapon", joinedLobbyCode: "", items: defaultItems() }, savedAcc, { user: m, loggedIn: true, username: typedNick || savedAcc.username || "ATTO", match: false, liveOpponent: null, shotLine: null, joyDx: 0, joyDy: 0, joyActive: false });
  } else {
    g.user = m; g.loggedIn = true; g.username = typedNick || "ATTO"; g.friends = []; g.friendInbox = []; g.sentRequests = []; g.messages = []; g.chatTarget = ""; g.vipGems = false; g.mode = "1v1"; g.arena = 1; g.wins = 0; g.coins = 4000; g.gems = STARTER_GEMS; g.scrolls = 5; g.slot = "weapon"; g.joinedLobbyCode = ""; g.items = defaultItems();
  }
  applyVip(m);
  g.status = isVipUser() ? `${g.username} VIP girişi yapıldı: 1000 Silah Hasarı, ∞ Elmas, +%15 Efsun!` : `${g.username} hesabı yüklendi (${g.coins}π • ${g.gems} Elmas).`;
  save(); syncCloudPresence(false); pollCloudSignals(); draw();
}
async function createOrJoinLobby() {
  const code = (g.lobbyCode || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  g.joinedLobbyCode = code || ("ODA-" + Math.floor(1000 + Math.random() * 9000));
  g.lobbyCode = g.joinedLobbyCode;
  g.lastRoomMatchNonce = "";
  g.status = `Ortak Lobi Odası: ${g.joinedLobbyCode} • Aktif odalardan veya aynı kodla bağlanabilirsin.`;
  save(); await syncCloudPresence(false); await syncCloudLobby(false); draw(true);
}
async function leaveLobbyCode() {
  g.joinedLobbyCode = ""; g.lobbyCode = ""; g.lobbyMembers = []; g.lastRoomMatchNonce = "";
  g.status = "Ortak lobi kodundan çıkıldı.";
  save(); await syncCloudPresence(false); await syncCloudLobby(false); draw(true);
}
function recordSentRequest(toNick, reqType) {
  g.sentRequests = g.sentRequests.filter(r => !(r.to.toLowerCase() === toNick.toLowerCase() && r.type === reqType));
  g.sentRequests.unshift({ to: toNick, type: reqType, state: "Bildirim Gönderildi", time: new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" }) });
}
function sendFriendRequest(targetOverride) {
  const target = ((targetOverride !== undefined ? targetOverride : g.reqInput) || "").trim();
  if (!target) { g.status = "Arkadaşlık isteği için username gir."; return draw(); }
  if (target.toLowerCase() === (g.username || "").trim().toLowerCase()) { g.status = "Kendine arkadaşlık isteği atamazsın."; return draw(); }
  if (g.friends.some(f => f.toLowerCase() === target.toLowerCase())) { g.status = `${target} zaten arkadaşın.`; return draw(); }
  recordSentRequest(target, "Arkadaşlık");
  pushSignal({ kind: "friend_req", from: g.username, to: target });
  if (targetOverride === undefined) g.reqInput = "";
  g.status = `${target} kişisine arkadaşlık isteği gönderildi!`;
  save(); draw();
}
function acceptFriendRequest(fromNick) {
  g.friendInbox = g.friendInbox.filter(x => x.toLowerCase() !== fromNick.toLowerCase());
  if (!g.friends.some(x => x.toLowerCase() === fromNick.toLowerCase())) g.friends.push(fromNick);
  if (!g.chatTarget) g.chatTarget = fromNick;
  pushSignal({ kind: "friend_accepted", from: g.username, to: fromNick });
  g.status = `${fromNick} arkadaş listesine eklendi!`;
  save(); draw();
}
function declineFriendRequest(fromNick) {
  g.friendInbox = g.friendInbox.filter(x => x.toLowerCase() !== fromNick.toLowerCase());
  pushSignal({ kind: "friend_declined", from: g.username, to: fromNick });
  g.status = `${fromNick} arkadaşlık isteği reddedildi.`;
  save(); draw();
}
function sendMatchRequest(targetNick) {
  const target = (targetNick || "").trim();
  if (!target) return;
  const roomCode = g.joinedLobbyCode || ("ODA-" + Math.floor(1000 + Math.random() * 9000));
  g.joinedLobbyCode = roomCode; g.lobbyCode = roomCode;
  recordSentRequest(target, "Maç");
  pushSignal({ kind: "match_invite", from: g.username, to: target, mode: g.mode, arena: g.arena, roomCode });
  g.status = `${target} kişisine Arena ${g.arena} (${g.mode}) maç daveti gönderildi!`;
  save(); syncCloudPresence(false); syncCloudLobby(false); draw();
}
function sendDirectMessage(targetNick) {
  const text = (g.msgInput || "").trim();
  if (!text) { g.status = "Göndermek için mesaj yaz."; return draw(); }
  const firstOnline = getRealOnlinePlayers()[0]?.username || "";
  const target = (targetNick || g.chatTarget || g.reqInput || firstOnline || (g.friends[0] || "")).trim();
  if (!target) { g.status = "Mesaj göndermek için hedef username seç veya yaz."; return draw(); }
  g.chatTarget = target;
  const tStr = new Date().toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  g.messages.unshift({ from: "Sen → " + target, to: target, text, time: tStr });
  if (g.messages.length > 40) g.messages.length = 40;
  pushSignal({ kind: "chat_msg", from: g.username, to: target, text, time: tStr });
  g.msgInput = "";
  g.status = `${target} kişisine mesaj gönderildi!`;
  save(); draw();
}
function acceptMatchInvite() {
  if (!g.matchInvite) return;
  const hostNick = g.matchInvite.from;
  const invMode = g.matchInvite.mode || g.mode;
  const invArena = Number(g.matchInvite.arena) || g.arena;
  const roomCode = g.matchInvite.roomCode || "";
  g.mode = invMode; g.arena = invArena;
  if (roomCode) { g.joinedLobbyCode = roomCode; g.lobbyCode = roomCode; }
  g.matchInvite = null;
  pushSignal({ kind: "match_accepted", from: g.username, to: hostNick, mode: invMode, arena: invArena, roomCode });
  startFight(hostNick, true, roomCode, false);
}
function declineMatchInvite() {
  if (!g.matchInvite) return;
  const hostNick = g.matchInvite.from;
  g.matchInvite = null;
  pushSignal({ kind: "match_declined", from: g.username, to: hostNick });
  g.status = `${hostNick} maç davetini reddetti.`;
  save(); draw();
}
function upgradeCurrentItem() {
  const it = g.items[g.slot];
  const curLv = plusLvOf(it.frag);
  if (curLv >= 8) { g.status = `${it.name} zaten maksimum +8 seviyede!`; return draw(true); }
  if (g.coins < 800) { g.status = "Yükseltme için 800π lazım!"; return draw(true); }
  g.coins -= 800;
  it.frag = curLv + 1;
  g.status = `${it.name} +${it.frag} seviyeye yükseltildi! (800π)`;
  save(); draw(true);
}
function unlockSlot3() {
  const it = g.items[g.slot];
  if (it.slot3) return;
  if (g.coins < 2000) { g.status = "3. Efsun için 2000π lazım!"; return draw(true); }
  g.coins -= 2000;
  it.slot3 = true;
  g.status = `${it.name} için 3. Efsun yuvası 2000π karşılığında açıldı!`;
  save(); draw(true);
}
function enchant() {
  if (g.scrolls <= 0) { g.status = "Efsun Nesnen bitti!"; return draw(true); }
  g.scrolls -= 1;
  const it = g.items[g.slot];
  const a1 = rollAttr(), a2 = rollAttr(), a3 = it.slot3 ? rollAttr() : null;
  it.d1 = a1.text; it.d2 = a2.text; it.d3 = a3 ? a3.text : null;
  g.notice = { item: it.name, list: [a1, a2, ...(a3 ? [a3] : [])] };
  g.status = `${it.name} efsunlandı! Efsun oranları dmage ve savunmaya yansıyor.`;
  save(); draw(true);
                                }
          let simLoop = null, botTick = 0;
setInterval(() => {
  syncCloudPresence(false).then(() => { if (!g.match && !isTypingInInput() && (g.tab === "social" || g.tab === "chat" || g.tab === "lobby")) draw(); });
  pollCloudSignals();
  if (!g.match) syncCloudLobby(false);
}, 1200);

function resetJoystick() { g.joyActive = false; g.joyDx = 0; g.joyDy = 0; }
function applyPlayerAngle(targetAng) {
  let diff = targetAng - g.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  g.angle += diff * 0.65;
  const me = g.allies.find(a => a.isPlayer);
  if (me) me.angle = g.angle;
}
window.addEventListener("pointerup", () => { if (g.joyActive) { resetJoystick(); if (g.match) draw(); } });
window.addEventListener("pointercancel", () => { if (g.joyActive) { resetJoystick(); if (g.match) draw(); } });

function pointInCover(px, py) { return COVERS.some(c => px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h); }
function traceFrontShot(x1, y1, ang, maxDist, units) {
  const dx = Math.cos(ang), dy = Math.sin(ang), steps = 45;
  for (let i = 1; i <= steps; i++) {
    const d = (maxDist * i) / steps;
    const px = x1 + dx * d, py = y1 + dy * d;
    if (px < 0 || px > 100 || py < 0 || py > 100) return { hitType: "wall", x: Math.max(0, Math.min(100, px)), y: Math.max(0, Math.min(100, py)), unit: null };
    if (pointInCover(px, py)) return { hitType: "cover", x: px, y: py, unit: null };
    for (const u of units) { if (u.hp > 0 && Math.hypot(u.x - px, u.y - py) <= 6.5) return { hitType: "target", x: u.x, y: u.y, unit: u }; }
  }
  return { hitType: "none", x: x1 + dx * maxDist, y: y1 + dy * maxDist, unit: null };
}
function teamCount() {
  if (g.mode === "3v3") return 3;
  if (g.mode === "2v2") return 2;
  return 1;
}
function findRoomPartners() {
  if (!g.joinedLobbyCode) return [];
  const myLower = ((g.username || "").trim() || "ATTO").toLowerCase();
  const codeUpper = g.joinedLobbyCode.trim().toUpperCase();
  return getRealOnlinePlayers()
    .filter(p => (p.lobbyCode || "").trim().toUpperCase() === codeUpper && p.username.toLowerCase() !== myLower)
    .map(p => p.username);
}

function startFight(realOpponentNick, isLiveDuel = false, roomCode = "", fromRemoteSync = false) {
  const activeCode = (roomCode || g.joinedLobbyCode || "").trim().toUpperCase();
  if (activeCode) {
    g.joinedLobbyCode = activeCode;
    g.lobbyCode = activeCode;
    const roomObj = (g.activeRooms || []).find(r => (r.room_code || "").toUpperCase() === activeCode);
    if (roomObj && !fromRemoteSync) {
      if (roomObj.mode) g.mode = roomObj.mode;
      if (roomObj.arena) g.arena = Number(roomObj.arena) || g.arena;
    }
  }

  const n = teamCount();
  const roomPartners = findRoomPartners();
  const oppList = realOpponentNick
    ? [realOpponentNick, ...roomPartners.filter(x => x.toLowerCase() !== realOpponentNick.toLowerCase())]
    : roomPartners;
  const oppName = oppList[0] || null;
  g.liveOpponent = (isLiveDuel || roomPartners.length > 0) && oppName ? oppList.join(", ") : null;

  g.allies = Array.from({ length: n }, (_, i) => ({
    id: "a" + i, name: i === 0 ? (g.username || "ATTO") : "DOST-" + i,
    x: n === 1 ? 50 : (n === 2 ? (i === 0 ? 36 : 64) : (24 + i * 26)), y: 68, hp: 1000, maxHp: 1000,
    angle: -Math.PI / 2, vx: (i % 2 === 0 ? 1 : -1) * 0.75, vy: 0, isPlayer: i === 0
  }));
  g.enemies = Array.from({ length: n }, (_, i) => ({
    id: "e" + i, name: oppList[i] ? oppList[i] : "RAKİP-" + (i + 1),
    x: n === 1 ? 50 : (n === 2 ? (i === 0 ? 36 : 64) : (24 + i * 26)), y: 30, hp: 1000, maxHp: 1000,
    angle: Math.PI / 2, vx: (i % 2 === 0 ? 1.15 : -1.15), vy: 0.35, isRealPlayer: !!oppList[i]
  }));

  g.match = true; g.matchInvite = null; g.crouch = false; g.aim = false; g.angle = -Math.PI / 2;
  resetJoystick(); g.shotLine = null; botTick = 0; lastArenaPush = 0;

  g.status = g.liveOpponent
    ? `Ortak Oda ${activeCode} • Arena ${g.arena} (${g.mode}): ${g.username} vs ${g.liveOpponent}`
    : `Arena ${g.arena} (${g.mode}) başladı! 1000 HP • Joystick daima aktif.`;

  clearInterval(simLoop); simLoop = setInterval(tickArena, 55);
  save(); syncCloudPresence(false); pushArenaState(true);
  if (!fromRemoteSync && g.joinedLobbyCode) syncCloudLobby(true);
  draw(true);
}

function stepBots() {
  const aliveAllies = g.allies.filter(a => a.hp > 0), aliveEnemies = g.enemies.filter(e => e.hp > 0);
  if (!aliveAllies.length || !aliveEnemies.length) return;
  for (const a of aliveAllies) {
    if (a.isPlayer) continue;
    if (Math.random() < 0.04) a.vx = (Math.random() - 0.5) * 1.8;
    let nx = a.x + a.vx;
    if (nx < 10 || nx > 90) { a.vx *= -1; nx = Math.max(10, Math.min(90, nx)); }
    if (!pointInCover(nx, a.y)) a.x = nx;
    a.angle = Math.atan2(aliveEnemies[0].y - a.y, aliveEnemies[0].x - a.x);
  }
  for (const e of aliveEnemies) {
    if (e.isRealPlayer) continue;
    if (Math.random() < 0.04) { e.vx = (Math.random() - 0.5) * 2.1; e.vy = (Math.random() - 0.5) * 1.1; }
    let nx = e.x + e.vx, ny = e.y + e.vy;
    if (nx < 8 || nx > 92) { e.vx *= -1; nx = Math.max(8, Math.min(92, nx)); }
    if (ny < 8 || ny > 45) { e.vy *= -1; ny = Math.max(8, Math.min(45, ny)); }
    if (!pointInCover(nx, ny)) { e.x = nx; e.y = ny; } else { e.vx *= -1; e.vy *= -1; }
    e.angle = Math.atan2(aliveAllies[0].y - e.y, aliveAllies[0].x - e.x);
  }
  botTick += 1;
  if (botTick >= 28) {
    botTick = 0;
    const botAlly = aliveAllies.find(a => !a.isPlayer);
    if (botAlly) {
      const rA = traceFrontShot(botAlly.x, botAlly.y, botAlly.angle, 40, aliveEnemies);
      if (rA.hitType === "target" && rA.unit && !rA.unit.isRealPlayer) rA.unit.hp = Math.max(0, rA.unit.hp - 100);
    }
    const botEnemies = aliveEnemies.filter(e => !e.isRealPlayer);
    if (botEnemies.length) {
      const shooter = botEnemies[Math.floor(Math.random() * botEnemies.length)];
      const rE = traceFrontShot(shooter.x, shooter.y, shooter.angle, 42, aliveAllies);
      if (rE.hitType === "target" && rE.unit) {
        const isMe = !!rE.unit.isPlayer;
        const red = isMe ? Math.min(0.65, plusLvOf(g.items.helmet.frag) * 0.04 + plusLvOf(g.items.belt.frag) * 0.04 + (g.crouch ? 0.35 : 0)) : 0;
        const d = Math.max(25, Math.round((100 + g.arena * 10) * (1 - red)));
        rE.unit.hp = Math.max(0, rE.unit.hp - d);
        g.shotLine = { x1: shooter.x, y1: shooter.y, x2: rE.x, y2: rE.y, color: "#ff4d6d" };
        if (isMe) g.status = `${shooter.name} sana -${d} dmage vurdu!`;
      }
    }
  }
  if (g.enemies.every(e => e.hp <= 0)) endFight(true, false);
  else if (g.allies.every(a => a.hp <= 0)) endFight(false, false);
}

function tickArena() {
  if (!g.match) return;
  let moved = false;
  const me = g.allies.find(a => a.isPlayer);
  if (me && me.hp > 0) {
    const mag = Math.hypot(g.joyDx, g.joyDy);
    if (mag >= 0.06) {
      const ux = g.joyDx / mag, uy = g.joyDy / mag;
      applyPlayerAngle(Math.atan2(uy, ux));
      const spd = curStep() * Math.min(1, mag);
      const nx = Math.max(5, Math.min(95, me.x + ux * spd)), ny = Math.max(6, Math.min(94, me.y + uy * spd));
      if (!pointInCover(nx, ny)) { me.x = nx; me.y = ny; moved = true; }
    }
  }
  stepBots();
  if (moved) pushArenaState(false);
  if (g.match) draw();
}

function updateJoystick(clientX, clientY, boxEl) {
  const rect = boxEl.getBoundingClientRect();
  const maxR = Math.max(1, rect.width * 0.36);
  let dx = (clientX - (rect.left + rect.width / 2)) / maxR;
  let dy = (clientY - (rect.top + rect.height / 2)) / maxR;
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  g.joyDx = dx; g.joyDy = dy;
  if (len > 0.06) applyPlayerAngle(Math.atan2(dy, dx));
  pushArenaState(false);
  draw();
}
function onJoyDown(e) { e.preventDefault(); g.joyActive = true; updateJoystick(e.clientX, e.clientY, e.currentTarget); }
function onJoyMove(e) { if (!g.joyActive) return; e.preventDefault(); updateJoystick(e.clientX, e.clientY, e.currentTarget); }

function fire() {
  const me = g.allies.find(a => a.isPlayer);
  if (!me || me.hp <= 0) return;
  const aliveE = g.enemies.filter(e => e.hp > 0);
  const res = traceFrontShot(me.x, me.y, g.angle, curRange(), aliveE);
  g.shotLine = { x1: me.x, y1: me.y, x2: res.x, y2: res.y, color: res.hitType === "target" ? "#fde047" : (res.hitType === "cover" ? "#e2e8f0" : "#38bdf8") };
  if (res.hitType === "cover") { g.status = "Kurşun sipere çarptı! (Joystick aktif)"; pushArenaState(true); return draw(); }
  if (res.hitType !== "target" || !res.unit) { g.status = `Ön yüzüne ateş edildi. Hedefe dön!`; pushArenaState(true); return draw(); }
  const baseDmg = Math.round(weaponBaseDmage() * (g.aim ? 1.25 : 1));
  const enchDmg = getEnchantDmageBonus(baseDmg);
  const totalDmg = baseDmg + enchDmg;
  res.unit.hp = Math.max(0, res.unit.hp - totalDmg);
  if (res.unit.isRealPlayer) {
    pushCloudSignal({ kind: "arena_hit", from: (g.username || "").trim() || "ATTO", to: res.unit.name, dmg: totalDmg });
  }
  g.status = enchDmg > 0
    ? `${res.unit.name} hedefine <span style="color:#fde047;">-${baseDmg} dmage</span> + <span style="color:#e879f9;font-weight:900;">Efsun -${enchDmg} dmage</span>!`
    : `${res.unit.name} hedefine <span style="color:#fde047;">-${baseDmg} dmage</span> vuruldu!`;
  pushArenaState(true);
  if (g.enemies.every(e => e.hp <= 0)) return endFight(true, false);
  save(); draw();
}

function endFight(win, fromRemoteEnd = false) {
  clearInterval(simLoop); g.match = false; g.liveOpponent = null; g.matchInvite = null; g.lastRoomMatchNonce = ""; resetJoystick(); g.shotLine = null;
  if (!fromRemoteEnd) {
    for (const toNick of getRoomTargets()) {
      pushCloudSignal({ kind: "arena_end", from: (g.username || "").trim() || "ATTO", to: toNick, opponentWon: !win });
    }
  }
  if (win) {
    g.wins += 1;
    const gain = Math.round((500 + (g.arena - 1) * 250) * (g.mode === "3v3" ? 1.25 : (g.mode === "2v2" ? 1.15 : 1.0)));
    g.coins += gain;
    if (Math.random() < 0.25) g.scrolls += 1;
    if (g.wins >= needWins()) { g.arena += 1; g.wins = 0; g.status = `Arena ${g.arena}'e çıktın! Hedef: ${needWins()}`; }
    else { g.status = `KAZANDIN! +${gain}π (${g.wins}/${needWins()})`; }
  } else {
    g.wins = Math.max(0, g.wins - 1);
    g.status = `KAYBETTİN! Galibiyet -1 (${g.wins}/${needWins()})`;
  }
  save(); syncCloudPresence(false);
  if (g.joinedLobbyCode) syncCloudLobby(false);
  draw(true);
    }
                                    function drawFighter(u, isAlly) {
  if (u.hp <= 0) return "";
  const hpPct = Math.max(0, Math.min(100, Math.round((u.hp / (u.maxHp || 1000)) * 100)));
  const barCol = isAlly ? "#22c55e" : "#ef4444";
  const bodyCol = u.isPlayer ? "#facc15" : (isAlly ? "#38bdf8" : "#fb7185");
  const shoulderCol = u.isPlayer ? "#f59e0b" : (isAlly ? "#0284c7" : "#e11d48");
  const sc = (u.isPlayer && g.crouch) ? "scale(0.88)" : "scale(1)";
  const rotDeg = ((u.angle || 0) * 180) / Math.PI;
  return `
    <div style="position:absolute;left:${u.x}%;top:${u.y}%;transform:translate(-50%,-50%) ${sc};text-align:center;z-index:4;">
      <div style="background:rgba(15,23,42,0.92);border:2px solid #090d16;border-radius:7px;padding:2px 5px;margin-bottom:2px;box-shadow:0 2px 0 #090d16;">
        <div style="font-size:9px;font-weight:900;color:#fff;white-space:nowrap;line-height:1.1;">${u.name} • ${u.hp}</div>
        <div style="width:46px;height:5px;background:#1e293b;border-radius:99px;overflow:hidden;margin-top:2px;border:1px solid #090d16;"><div style="width:${hpPct}%;height:100%;background:${barCol};"></div></div>
      </div>
      <div style="width:62px;height:62px;margin:0 auto;transform:rotate(${rotDeg}deg);transform-origin:center center;">
        <svg width="62" height="62" viewBox="0 0 64 64" style="display:block;overflow:visible;">
          <ellipse cx="31" cy="36" rx="16" ry="12" fill="rgba(2,6,23,0.45)" />
          <line x1="34" y1="32" x2="62" y2="32" stroke="${g.aim && u.isPlayer ? "#fde047" : "rgba(255,255,255,0.45)"}" stroke-width="${g.aim && u.isPlayer ? "2.4" : "1.5"}" stroke-dasharray="3 2" />
          <rect x="35" y="28" width="23" height="8" rx="3" fill="#e2e8f0" stroke="#090d16" stroke-width="2.4" />
          <circle cx="59" cy="32" r="3.4" fill="#fb923c" stroke="#090d16" stroke-width="1.8" />
          <circle cx="24" cy="21" r="6" fill="${shoulderCol}" stroke="#090d16" stroke-width="2.2" />
          <circle cx="24" cy="43" r="6" fill="${shoulderCol}" stroke="#090d16" stroke-width="2.2" />
          <circle cx="31" cy="32" r="12" fill="${bodyCol}" stroke="#090d16" stroke-width="2.5" />
          <circle cx="35" cy="32" r="5" fill="#fffbeb" stroke="#090d16" stroke-width="2" />
        </svg>
      </div>
    </div>
  `;
}

function renderTopMatchBanner() {
  if (!g.matchInvite) return "";
  return `
    <div style="background:linear-gradient(180deg,#1d4ed8,#1e3a8a);border:2.5px solid #090d16;box-shadow:0 3px 0 #090d16;padding:10px;border-radius:12px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:12px;">
      <div><b style="color:#fde047;">${g.matchInvite.from}</b> Arena ${g.matchInvite.arena || 1} (${g.matchInvite.mode}) maç daveti attı</div>
      <div style="display:flex;gap:6px;flex-shrink:0;">
        <button onclick="acceptMatchInvite()" style="padding:5px 10px;border:2px solid #090d16;border-radius:8px;background:#22c55e;color:#090d16;font-weight:900;font-size:11px;box-shadow:0 2px 0 #090d16;">Kabul Et</button>
        <button onclick="declineMatchInvite()" style="padding:5px 10px;border:2px solid #090d16;border-radius:8px;background:#ef4444;color:#fff;font-weight:900;font-size:11px;box-shadow:0 2px 0 #090d16;">Reddet</button>
      </div>
    </div>
  `;
}

function draw(force = false) {
  if (!force && !g.match && isTypingInInput()) return;
  const root = document.getElementById("app");
  if (!root) return;
  ensureStarterGems();
  const topBanner = renderTopMatchBanner();

  if (g.match) {
    const knobX = g.joyDx * 30, knobY = g.joyDy * 30;
    root.innerHTML = `
      ${topBanner}
      <div style="background:linear-gradient(180deg,#1e293b,#0f172a);border:2.5px solid #090d16;box-shadow:0 3px 0 #090d16;padding:8px 10px;border-radius:12px;display:flex;justify-content:space-between;align-items:center;font-size:11px;margin-bottom:7px;">
        <b style="color:#facc15;">ARENA ${g.arena} (${g.wins}/${needWins()})</b>
        <span>${g.liveOpponent ? ("VS " + g.liveOpponent) : g.mode} • ${weaponBaseDmage()} dmage</span>
        <button onclick="endFight(false,false)" style="color:#fff;background:#ef4444;border:2px solid #090d16;border-radius:7px;padding:3px 8px;font-weight:900;box-shadow:0 2px 0 #090d16;">Çık</button>
      </div>
      <div style="font-size:12px;color:#fef08a;background:#1e293b;border:2px solid #090d16;padding:7px 10px;border-radius:10px;margin-bottom:7px;font-weight:700;">${g.status}</div>
      <div style="position:relative;height:520px;background:radial-gradient(circle at 50% 50%, #3b82f6 0%, #2563eb 58%, #1d4ed8 100%);border:3px solid #090d16;box-shadow:0 4px 0 #090d16;border-radius:18px;overflow:hidden;margin-bottom:10px;">
        <div style="position:absolute;left:50%;top:50%;width:150px;height:150px;border-radius:50%;border:4px solid rgba(255,255,255,0.25);background:rgba(255,255,255,0.06);transform:translate(-50%,-50%);pointer-events:none;"></div>
        <div style="position:absolute;left:50%;top:0;bottom:0;width:3px;background:rgba(255,255,255,0.16);transform:translateX(-50%);pointer-events:none;"></div>
        ${COVERS.map(c => `<div style="position:absolute;left:${c.x}%;top:${c.y}%;width:${c.w}%;height:${c.h}%;background:linear-gradient(180deg,#f59e0b,#d97706);border:2.5px solid #090d16;box-shadow:0 4px 0 #090d16;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:900;color:#090d16;letter-spacing:0.5px;z-index:2;">${c.label}</div>`).join("")}
        ${g.shotLine ? `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3;"><line x1="${g.shotLine.x1}" y1="${g.shotLine.y1}" x2="${g.shotLine.x2}" y2="${g.shotLine.y2}" stroke="${g.shotLine.color}" stroke-width="1.3" stroke-linecap="round" /></svg>` : ""}
        ${g.enemies.map(e => drawFighter(e, false)).join("")}
        ${g.allies.map(a => drawFighter(a, true)).join("")}
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;">
        <div onpointerdown="onJoyDown(event)" onpointermove="onJoyMove(event)" style="position:relative;width:116px;height:116px;border-radius:50%;background:radial-gradient(circle,#1e293b,#0f172a);border:3px solid #090d16;box-shadow:0 4px 0 #090d16;touch-action:none;flex-shrink:0;">
          <div style="position:absolute;left:50%;top:50%;width:42px;height:42px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#fde047,#f59e0b);border:2.5px solid #090d16;transform:translate(calc(-50% + ${knobX}px), calc(-50% + ${knobY}px));pointer-events:none;box-shadow:0 3px 0 #090d16;"></div>
        </div>
        <div style="flex:1;display:flex;flex-direction:column;gap:7px;">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
            <button onclick="g.aim=!g.aim;draw();" style="padding:9px;background:${g.aim?"#facc15":"#1e293b"};color:${g.aim?"#090d16":"#fff"};border:2.5px solid #090d16;box-shadow:0 3px 0 #090d16;border-radius:10px;font-weight:900;font-size:11px;">NİŞAN</button>
            <button onclick="g.crouch=!g.crouch;draw();" style="padding:9px;background:${g.crouch?"#22c55e":"#1e293b"};color:${g.crouch?"#090d16":"#fff"};border:2.5px solid #090d16;box-shadow:0 3px 0 #090d16;border-radius:10px;font-weight:900;font-size:11px;">EĞİL</button>
          </div>
          <button onclick="fire()" style="padding:13px;background:linear-gradient(180deg,#ff4d6d,#e11d48);color:#fff;border:2.5px solid #090d16;box-shadow:0 4px 0 #090d16;border-radius:12px;font-weight:900;font-size:13px;">ATEŞ ET (${weaponBaseDmage()} dmage)</button>
        </div>
      </div>
    `;
    return;
  }

  const it = g.items[g.slot];
  const gemView = g.vipGems ? "∞" : g.gems;
  const realOnline = getRealOnlinePlayers();
  const plusLv = plusLvOf(it.frag);

  root.innerHTML = `
    ${topBanner}
    <div style="background:linear-gradient(180deg,#1e293b,#0f172a);border:2.5px solid #090d16;box-shadow:0 4px 0 #090d16;padding:12px;border-radius:16px;margin-bottom:10px;">
      <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><b style="color:#facc15;font-size:17px;text-shadow:0 2px 0 #090d16;">TiN 2</b><span style="font-size:12px;color:#e2e8f0;font-weight:800;">Arena ${g.arena} (${g.wins}/${needWins()})</span></div>
      ${!g.loggedIn ? `
        <div style="display:flex;gap:6px;margin-bottom:8px;">
          <input value="${g.username}" oninput="g.username=this.value;save();syncCloudPresence(false);" placeholder="Username" style="width:105px;padding:7px 8px;border-radius:9px;border:2px solid #090d16;background:#090d16;color:#facc15;font-weight:800;font-size:12px;" />
          <input value="${g.mailInput}" oninput="g.mailInput=this.value;" placeholder="Mail gir" style="flex:1;padding:7px 9px;border-radius:9px;border:2px solid #090d16;background:#090d16;color:#fff;font-size:12px;" />
          <button onclick="login()" style="padding:7px 11px;border-radius:9px;border:2px solid #090d16;box-shadow:0 2px 0 #090d16;background:#facc15;color:#090d16;font-weight:900;font-size:12px;">Giriş</button>
        </div>
      ` : `
        <div style="display:flex;justify-content:space-between;align-items:center;background:#090d16;padding:7px 10px;border-radius:10px;margin-bottom:8px;font-size:12px;">
          <span>User: <b style="color:#facc15;">${g.username}</b>${g.joinedLobbyCode ? ` • Oda: <b style="color:#4ade80;">${g.joinedLobbyCode}</b>` : ""}</span>
          <button onclick="save();g.loggedIn=false;g.mailInput='';draw(true);" style="padding:4px 8px;border:2px solid #334155;border-radius:7px;background:#1e293b;color:#f8fafc;font-size:11px;font-weight:800;">Hesap Değiştir</button>
        </div>
      `}
      <div style="display:flex;justify-content:space-between;font-size:12px;background:#090d16;padding:8px;border-radius:10px;margin-bottom:8px;font-weight:800;">
        <span>Para: <b style="color:#facc15;">${g.coins}π</b></span><span>Elmas: <b style="color:#38bdf8;">${gemView}</b></span><span>Efsun: <b style="color:#e879f9;">${g.scrolls}</b></span>
      </div>
      <div style="font-size:12px;color:#fef08a;background:#1e293b;border:2px solid #090d16;padding:8px;border-radius:10px;font-weight:700;">${g.status}</div>
    </div>

    ${g.notice ? `
      <div style="background:#581c87;border:2.5px solid #090d16;box-shadow:0 3px 0 #090d16;padding:10px;border-radius:14px;margin-bottom:10px;font-size:12px;">
        <div style="display:flex;justify-content:space-between;margin-bottom:6px;"><b>EFSUN BİLDİRİMİ • ${g.notice.item}</b><button onclick="g.notice=null;draw(true);" style="background:#090d16;border:none;border-radius:6px;padding:2px 7px;color:#fff;font-weight:800;">Kapat</button></div>
        ${g.notice.list.map((x, i) => `<div style="margin-bottom:3px;">${i+1}. Özellik: <b style="color:#e879f9;">${x.text}</b> <span style="color:#86efac;">(Yüzdesel Şans • ${isVipUser() ? "VIP +%15" : "Max +%15"})</span></div>`).join("")}
      </div>
    ` : ""}

    ${g.tab === "lobby" ? `
      <div style="background:linear-gradient(180deg,#1e293b,#0f172a);border:2.5px solid #090d16;box-shadow:0 4px 0 #090d16;padding:14px;border-radius:16px;margin-bottom:10px;">
        <div style="font-weight:900;margin-bottom:4px;">User: ${g.username || "ATTO"} • Can: 1000 HP • Silah: ${weaponBaseDmage()} dmage</div>
        <div style="font-size:11px;color:#cbd5e1;margin-bottom:10px;">Mod: ${g.mode} (${teamCount()}v${teamCount()}) • Arena: ${g.arena} • Hedef: ${needWins()} Galibiyet • Menzil: ${curRange()}br</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-bottom:10px;">
          ${["1v1","2v2","3v3"].map(m => `<button onclick="g.mode='${m}';save();syncCloudLobby(false);draw(true);" style="padding:9px;border:2.5px solid #090d16;box-shadow:0 3px 0 #090d16;border-radius:10px;font-weight:900;background:${g.mode===m?"#facc15":"#1e293b"};color:${g.mode===m?"#090d16":"#fff"};">${m}</button>`).join("")}
        </div>
        <div style="background:#090d16;border:2px solid #1e293b;border-radius:12px;padding:9px;margin-bottom:10px;">
          <div style="font-size:11px;color:#38bdf8;font-weight:900;margin-bottom:6px;">Ortak Lobi Odası (Kur / Koda Gir)</div>
          <div style="display:flex;gap:6px;">
            <input value="${g.lobbyCode}" oninput="g.lobbyCode=this.value.toUpperCase();" placeholder="Örn: ODA-1234" style="flex:1;padding:7px 8px;border-radius:8px;border:2px solid #1e293b;background:#0f172a;color:#facc15;font-weight:800;font-size:12px;" />
            <button onclick="createOrJoinLobby()" style="padding:7px 10px;border:2px solid #090d16;background:${g.joinedLobbyCode?"#22c55e":"#38bdf8"};color:#090d16;font-weight:900;font-size:11px;">${g.joinedLobbyCode ? "Güncelle" : "Oda Kur/Gir"}</button>
            ${g.joinedLobbyCode ? `<button onclick="leaveLobbyCode()" style="padding:7px 8px;border:2px solid #090d16;background:#ef4444;color:#fff;font-weight:900;font-size:11px;">Çık</button>` : ""}
          </div>
          ${g.joinedLobbyCode ? `
            <div style="font-size:11px;color:#4ade80;margin-top:6px;font-weight:800;">Aktif Oda: ${g.joinedLobbyCode} • Odadakiler: ${(g.lobbyMembers && g.lobbyMembers.length ? g.lobbyMembers.join(", ") : (g.username || "ATTO"))}</div>
          ` : `<div style="font-size:11px;color:#94a3b8;margin-top:6px;">Bir oda kodu girip 'Oda Kur/Gir' butonuna bas veya aşağıdaki aktif odalardan Gir de.</div>`}
          <div style="margin-top:8px;border-top:1px solid #1e293b;padding-top:7px;">
            <div style="font-size:10px;color:#facc15;font-weight:900;margin-bottom:5px;">Aktif Odalar (${g.activeRooms.length})</div>
            ${g.activeRooms.length ? g.activeRooms.map(r => {
              const codeU = (r.room_code || "").toUpperCase();
              const roomPlayers = [
                r.host_user,
                ...realOnline.filter(p => (p.lobbyCode || "").toUpperCase() === codeU).map(p => p.username),
                ...(g.joinedLobbyCode === codeU ? [g.username] : [])
              ].filter((v, i, arr) => v && arr.findIndex(x => x.toLowerCase() === v.toLowerCase()) === i);
              const isIn = g.joinedLobbyCode === codeU;
              return `<div style="display:flex;justify-content:space-between;align-items:center;background:#0f172a;border:1.5px solid #1e293b;padding:5px 8px;border-radius:8px;margin-bottom:4px;font-size:11px;gap:6px;">
                <span><b style="color:#38bdf8;">${codeU}</b> <span style="color:#94a3b8;">(${r.mode || "1v1"} • Ar.${r.arena || 1} • ${roomPlayers.join(", ") || r.host_user})</span></span>
                <button onclick="joinRoomByCode('${codeU.replace(/'/g, "")}')" style="padding:4px 9px;border:2px solid #090d16;border-radius:7px;background:${isIn?"#22c55e":"#facc15"};color:#090d16;font-weight:900;font-size:10px;flex-shrink:0;">${isIn ? "Odada" : "Gir"}</button>
              </div>`;
            }).join("") : `<div style="font-size:10px;color:#94a3b8;">Şu an açık oda yok; kod yazıp Oda Kur/Gir ile oda açabilirsin.</div>`}
          </div>
        </div>
        <button onclick="startFight()" style="width:100%;padding:12px;border:2.5px solid #090d16;box-shadow:0 4px 0 #090d16;border-radius:12px;background:linear-gradient(180deg,#4ade80,#22c55e);color:#090d16;font-weight:900;font-size:13px;">ARENAYA GİR (${g.mode} • Arena ${g.arena})</button>
      </div>
    ` : ""}

    ${g.tab === "eq" ? `
      <div style="background:linear-gradient(180deg,#1e293b,#0f172a);border:2.5px solid #090d16;box-shadow:0 4px 0 #090d16;padding:12px;border-radius:16px;margin-bottom:10px;">
        <div style="display:flex;gap:4px;margin-bottom:8px;">
          ${[["weapon","Silah"],["helmet","Kask"],["belt","Kemer"],["boots","Bot"]].map(([k,l]) => `<button onclick="g.slot='${k}';draw(true);" style="flex:1;padding:7px;border:2px solid #090d16;border-radius:8px;font-size:11px;font-weight:900;background:${g.slot===k?"#facc15":"#1e293b"};color:${g.slot===k?"#090d16":"#fff"};">${l}</button>`).join("")}
        </div>
        <div style="font-weight:900;font-size:13px;">${it.name} • +${plusLv} / +8</div>
        <div style="font-size:11px;color:#cbd5e1;margin-bottom:4px;">${it.desc}</div>
        <div style="font-size:11px;color:#4ade80;font-weight:800;margin-bottom:8px;">${getItemDetailText(g.slot)}</div>
        <div style="background:#090d16;border:1.5px solid #1e293b;border-radius:9px;padding:7px 8px;margin-bottom:8px;font-size:10px;color:#cbd5e1;">
          ${["weapon","helmet","belt","boots"].map(k => `<div style="margin-bottom:2px;"><b style="color:${g.slot===k?"#facc15":"#e2e8f0"};">${g.items[k].name}:</b> ${getItemDetailText(k)} • 3. Efsun: ${g.items[k].slot3 ? "Açık" : "2000π"}</div>`).join("")}
        </div>
        <button onclick="upgradeCurrentItem()" style="width:100%;padding:8px;border:2px solid #090d16;border-radius:9px;background:#1e293b;color:#facc15;font-weight:900;font-size:12px;margin-bottom:8px;">Yükselt +${Math.min(8, plusLv + 1)} (800π)</button>
        <div style="font-size:12px;margin-bottom:8px;">
          <div>1. Efsun: <span style="color:#e879f9;font-weight:800;">${it.d1 || "Boş"}</span></div>
          <div>2. Efsun: <span style="color:#e879f9;font-weight:800;">${it.d2 || "Boş"}</span></div>
          <div>3. Efsun: ${it.slot3 ? `<span style="color:#e879f9;font-weight:800;">${it.d3 || "Açık"}</span>` : `<span style="color:#94a3b8;">Kilitli</span> <button onclick="unlockSlot3()" style="padding:2px 7px;border:2px solid #090d16;border-radius:6px;background:#facc15;color:#090d16;font-weight:900;font-size:10px;">2000π ile Aç</button>`}</div>
        </div>
        <button onclick="enchant()" style="width:100%;padding:10px;border:2.5px solid #090d16;box-shadow:0 3px 0 #090d16;border-radius:10px;background:#d946ef;color:#fff;font-weight:900;font-size:12px;">Efsun Nesnesi Bas (${g.scrolls}) • ${isVipUser() ? "VIP +%15" : "Max +%15"}</button>
      </div>
    ` : ""}
                                                                                ${g.tab === "social" ? `
      <div style="background:linear-gradient(180deg,#1e293b,#0f172a);border:2.5px solid #090d16;box-shadow:0 4px 0 #090d16;padding:12px;border-radius:16px;margin-bottom:10px;font-size:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:11px;">
          <span style="color:${g.cloudError?"#f87171":"#4ade80"};font-weight:800;">${g.cloudError ? ("Bulut Hatası: " + g.cloudError) : ("Supabase Aktif • Son Sync: " + (g.lastCloudSync || "Bekleniyor"))}</span>
          <button onclick="syncCloudPresence(false).then(()=>pollCloudSignals()).then(()=>draw(true));" style="padding:4px 8px;border:2px solid #090d16;border-radius:7px;background:#38bdf8;color:#090d16;font-weight:900;font-size:10px;">Yenile</button>
        </div>
        <div style="font-weight:900;margin-bottom:6px;color:#38bdf8;">Username Girerek Arkadaşlık İsteği Gönder</div>
        <div style="display:flex;gap:6px;margin-bottom:10px;">
          <input value="${g.reqInput}" oninput="g.reqInput=this.value" placeholder="Hedef username yaz" style="flex:1;padding:7px 9px;border-radius:9px;border:2px solid #090d16;background:#090d16;color:#fff;font-size:12px;" />
          <button onclick="sendFriendRequest()" style="padding:7px 11px;border:2px solid #090d16;box-shadow:0 2px 0 #090d16;border-radius:9px;background:#38bdf8;color:#090d16;font-weight:900;font-size:12px;">İstek At</button>
        </div>
        <div style="font-weight:900;margin-bottom:6px;color:#f0abfc;">Attığın İstekler (${g.sentRequests.length})</div>
        <div style="margin-bottom:10px;">${g.sentRequests.length ? g.sentRequests.map(sr => `<div style="display:flex;justify-content:space-between;align-items:center;background:#090d16;border:1.5px solid #1e293b;padding:6px 9px;border-radius:9px;margin-bottom:4px;"><span>📤 <b>${sr.to}</b> <span style="color:#94a3b8;font-size:10px;">(${sr.type} • ${sr.time})</span></span><span style="color:#fde047;font-size:11px;font-weight:800;">${sr.state}</span></div>`).join("") : `<div style="color:#94a3b8;font-size:11px;">Henüz attığın istek yok.</div>`}</div>
        ${g.friendInbox.length ? `<div style="font-weight:900;margin-bottom:6px;color:#38bdf8;">Sana Gelen Arkadaşlık İstekleri (${g.friendInbox.length})</div><div style="margin-bottom:10px;">${g.friendInbox.map(fn => `<div style="display:flex;justify-content:space-between;align-items:center;background:#090d16;padding:6px 9px;border-radius:9px;margin-bottom:4px;gap:6px;"><span>📩 <b>${fn}</b></span><div style="display:flex;gap:5px;"><button onclick="acceptFriendRequest('${fn.replace(/'/g, "")}')" style="padding:4px 8px;border:2px solid #090d16;border-radius:7px;background:#22c55e;color:#090d16;font-weight:900;font-size:11px;">Kabul Et</button><button onclick="declineFriendRequest('${fn.replace(/'/g, "")}')" style="padding:4px 8px;border:2px solid #090d16;border-radius:7px;background:#ef4444;color:#fff;font-weight:900;font-size:11px;">Reddet</button></div></div>`).join("")}</div>` : ""}
        <div style="font-weight:900;margin-bottom:6px;color:#facc15;">Arkadaşların (${g.friends.length})</div>
        <div style="margin-bottom:10px;">${g.friends.length ? g.friends.map(fn => `<div style="display:flex;justify-content:space-between;align-items:center;background:#090d16;padding:6px 9px;border-radius:9px;margin-bottom:4px;"><span>${fn}</span><div style="display:flex;gap:5px;"><button onclick="g.chatTarget='${fn.replace(/'/g, "")}';g.tab='chat';save();draw(true);" style="padding:4px 8px;border:2px solid #090d16;border-radius:7px;background:#a855f7;color:#fff;font-weight:800;font-size:11px;">Chat</button><button onclick="sendMatchRequest('${fn.replace(/'/g, "")}')" style="padding:4px 8px;border:2px solid #090d16;border-radius:7px;background:#22c55e;color:#090d16;font-weight:900;font-size:11px;">Davet At</button></div></div>`).join("") : `<div style="color:#94a3b8;font-size:11px;">Henüz arkadaş yok.</div>`}</div>
        <div style="font-weight:900;margin-bottom:6px;color:#4ade80;">Şu An Aktif Oyuncular (${realOnline.length})</div>
        ${realOnline.length ? realOnline.map(p => {
          const isFr = g.friends.some(x => x.toLowerCase() === p.username.toLowerCase());
          return `<div style="display:flex;justify-content:space-between;align-items:center;background:#090d16;padding:6px 9px;border-radius:9px;margin-bottom:4px;"><span>🟢 ${p.username} <span style="color:#94a3b8;font-size:10px;">(Ar.${p.arena || 1}${p.lobbyCode ? " • " + p.lobbyCode : ""})</span></span><div style="display:flex;gap:5px;">${!isFr ? `<button onclick="sendFriendRequest('${p.username.replace(/'/g, "")}')" style="padding:4px 8px;border:2px solid #090d16;border-radius:7px;background:#38bdf8;color:#090d16;font-weight:800;font-size:11px;">Arkadaş Ekle</button>` : `<span style="color:#94a3b8;font-size:11px;">Arkadaş</span>`}<button onclick="g.chatTarget='${p.username.replace(/'/g, "")}';g.tab='chat';save();draw(true);" style="padding:4px 8px;border:2px solid #090d16;border-radius:7px;background:#a855f7;color:#fff;font-weight:800;font-size:11px;">Chat</button><button onclick="sendMatchRequest('${p.username.replace(/'/g, "")}')" style="padding:4px 8px;border:2px solid #090d16;border-radius:7px;background:#facc15;color:#090d16;font-weight:800;font-size:11px;">Davet At</button></div></div>`;
        }).join("") : `<div style="color:#94a3b8;font-size:11px;">Şu an aktif başka oyuncu yok.</div>`}
      </div>
    ` : ""}

    ${g.tab === "chat" ? `
      <div style="background:linear-gradient(180deg,#1e1b4b,#0f172a);border:2.5px solid #090d16;box-shadow:0 4px 0 #090d16;padding:12px;border-radius:16px;margin-bottom:10px;font-size:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <div>
            <b style="color:#f0abfc;font-size:14px;">TiN2 Sohbet</b>
            <span style="font-size:10px;color:#4ade80;margin-left:6px;">● ${realOnline.length + 1} Online</span>
          </div>
          <button onclick="syncCloudPresence(false).then(()=>pollCloudSignals()).then(()=>draw(true));" style="padding:4px 8px;border:2px solid #090d16;border-radius:7px;background:#38bdf8;color:#090d16;font-weight:900;font-size:10px;">Yenile</button>
        </div>
        <div style="margin-bottom:8px;">
          <input value="${g.chatTarget}" oninput="g.chatTarget=this.value;save();" placeholder="Hedef online oyuncu username'i" style="width:100%;padding:7px 9px;border-radius:9px;border:2px solid #090d16;background:#090d16;color:#facc15;font-weight:800;font-size:12px;box-sizing:border-box;" />
        </div>
        ${(realOnline.length || g.friends.length) ? `
          <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:8px;">
            ${[...new Map([...realOnline.map(p => [p.username.toLowerCase(), p.username]), ...g.friends.map(fn => [fn.toLowerCase(), fn])]).values()].map(nick => `<button onclick="g.chatTarget='${nick.replace(/'/g, "")}';save();draw(true);" style="padding:4px 8px;border:2px solid #090d16;border-radius:7px;font-size:11px;font-weight:800;background:${g.chatTarget.toLowerCase()===nick.toLowerCase()?"#facc15":"#090d16"};color:${g.chatTarget.toLowerCase()===nick.toLowerCase()?"#090d16":"#e2e8f0"};">🟢 ${nick}</button>`).join("")}
          </div>
        ` : `<div style="font-size:10px;color:#cbd5e1;margin-bottom:8px;">Online oyuncu görünürse tek dokunuşla seçip TiN2 Sohbet'te yazışabilirsin.</div>`}
        <div style="background:#090d16;border:2px solid #312e81;border-radius:10px;padding:8px;max-height:215px;overflow-y:auto;margin-bottom:8px;">
          ${g.messages.length ? g.messages.slice(0, 25).map(m => `<div style="background:#111827;border:1.5px solid #1f2937;padding:6px 8px;border-radius:8px;margin-bottom:5px;font-size:11px;"><b style="color:#f0abfc;">${m.from}</b> <span style="color:#94a3b8;font-size:10px;">(${m.time || ""})</span><div style="color:#f8fafc;margin-top:2px;">${m.text}</div></div>`).join("") : `<div style="color:#94a3b8;font-size:11px;">TiN2 Sohbet boş. Online bir oyuncu seçip mesaj atmaya başla!</div>`}
        </div>
        <div style="display:flex;gap:6px;">
          <input value="${g.msgInput}" oninput="g.msgInput=this.value" placeholder="Sohbete mesaj yaz..." style="flex:1;padding:8px 9px;border-radius:9px;border:2px solid #090d16;background:#090d16;color:#fff;font-size:12px;" />
          <button onclick="sendDirectMessage(g.chatTarget)" style="padding:8px 12px;border:2px solid #090d16;box-shadow:0 2px 0 #090d16;border-radius:9px;background:#d946ef;color:#fff;font-weight:900;font-size:12px;">Gönder</button>
        </div>
      </div>
    ` : ""}

    ${g.tab === "shop" ? `
      <div style="background:linear-gradient(180deg,#1e293b,#0f172a);border:2.5px solid #090d16;box-shadow:0 4px 0 #090d16;padding:12px;border-radius:16px;margin-bottom:10px;font-size:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span>3. Arena Özel Silah (150π + 2 Elmas)</span>
          <button onclick="if(g.arena<3||g.coins<150||(!g.vipGems&&g.gems<2)){g.status='Şartlar eksik';return draw(true);}g.coins-=150;if(!g.vipGems)g.gems-=2;save();g.status='Silah alındı!';draw(true);" style="padding:6px 10px;border:2px solid #090d16;border-radius:8px;background:#38bdf8;color:#090d16;font-weight:900;">Al</button>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span>Silah +4 Yükseltme</span>
          <button onclick="g.items.weapon.frag=Math.min(8,plusLvOf(g.items.weapon.frag)+4);save();g.status='Silah +4 yükseltildi!';draw(true);" style="padding:6px 10px;border:2px solid #090d16;border-radius:8px;background:#facc15;color:#090d16;font-weight:900;">Al</button>
        </div>
      </div>
    ` : ""}

    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:5px;background:linear-gradient(180deg,#1e293b,#0f172a);border:2.5px solid #090d16;box-shadow:0 4px 0 #090d16;padding:7px;border-radius:14px;">
      ${[["lobby","Lobi"],["eq","Efsun"],["social","Online"],["chat","Chat"],["shop","Mağaza"]].map(([k,l]) => `<button onclick="g.tab='${k}';save();draw(true);" style="padding:8px 2px;border:2px solid #090d16;border-radius:9px;font-weight:900;font-size:10px;background:${g.tab===k?"#facc15":"#090d16"};color:${g.tab===k?"#090d16":"#f8fafc"};">${l}</button>`).join("")}
    </div>
  `;
}

window.addEventListener("beforeunload", () => { save(); syncCloudPresence(true); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { save(); syncCloudPresence(true); }
  else { syncCloudPresence(false); pollCloudSignals(); draw(true); }
});

loadLastSession();
syncCloudPresence(false);
syncCloudLobby(false);
pollCloudSignals();
draw(true);
