// DEMO backend — stores everything in this browser's localStorage.
// Used automatically when config.js has no Supabase keys, so you can try the UI.
import { routeCategory } from "./constants.js";

const KEY = "campusfix_demo_db_v2";
const SESSION = "campusfix_demo_session";

const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const code = () => "ITM-" + Math.random().toString(36).slice(2, 10).toUpperCase().padEnd(8, "0");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const daysAgo = (d, h = 9) => {
  const t = new Date();
  t.setDate(t.getDate() - d);
  t.setHours(h, 15, 0, 0);
  return t.toISOString();
};

function seed() {
  const items = [
    { name: "Monoblock Chair", category: "furniture", department: "utility", room: "Room 201", quantity: 24, unit: "pcs" },
    { name: "Door Knob Set", category: "door", department: "maintenance", room: "Stockroom A", quantity: 6, unit: "sets" },
    { name: "Steel Filing Cabinet", category: "cabinet", department: "utility", room: "Room 105", quantity: 3, unit: "pcs" },
    { name: "Desktop PC — Lab 1", category: "computer", department: "technical", room: "ComLab 1", quantity: 30, unit: "units" },
    { name: "Epson Projector", category: "projector", department: "technical", room: "AVR", quantity: 4, unit: "units" },
    { name: "HDMI Cable 3m", category: "projector", department: "technical", room: "IT Office", quantity: 12, unit: "pcs" },
    { name: "LED Tube 18W", category: "lighting", department: "maintenance", room: "Supply Room", quantity: 40, unit: "pcs" },
    { name: "Split-type Aircon 1.5HP", category: "aircon", department: "maintenance", room: "Supply Room", quantity: 4, unit: "pcs" },
    { name: "Student Armchair", category: "furniture", department: "utility", room: "Supply Room", quantity: 10, unit: "pcs" },
  ].map((i, n) => ({ id: uid(), code: code(), created_at: daysAgo(40 - n), ...i }));

  const byName = (n) => items.find((i) => i.name === n);
  let seq = 1;
  const mk = (r) => ({
    id: uid(),
    ticket: `REQ-${new Date().toISOString().slice(2, 4)}${new Date().toISOString().slice(5, 7)}-${String(seq++).padStart(4, "0")}`,
    item_id: null,
    item_name: null,
    photo_url: null,
    priority: "normal",
    status: "pending",
    staff_notes: null,
    handled_by: null,
    handled_by_name: null,
    transferred_from: null,
    completed_at: null,
    updated_at: r.created_at,
    ...r,
    department: r.item_id ? items.find((i) => i.id === r.item_id).department : routeCategory(r.category),
  });

  const requests = [
    mk({ requester_name: "Prof. Ana Santos", requester_role: "Instructor", room: "ComLab 1", category: "computer", item_id: byName("Desktop PC — Lab 1").id, item_name: "Desktop PC — Lab 1", description: "PC #14 won't boot, shows a black screen after the logo.", priority: "high", created_at: daysAgo(5, 8) }),
    mk({ requester_name: "Mark Dela Cruz", requester_role: "Student", room: "Room 201", category: "furniture", description: "Two chairs at the back have broken legs.", created_at: daysAgo(4, 10) }),
    mk({ requester_name: "Joy Reyes", requester_role: "Student", room: "Faculty Room", category: "aircon", description: "Aircon is not cooling and drips water.", priority: "urgent", created_at: daysAgo(3, 13) }),
    mk({ requester_name: "Engr. Paolo Lim", requester_role: "Instructor", room: "AVR", category: "projector", item_id: byName("Epson Projector").id, item_name: "Epson Projector", description: "Projector image is very dim and flickers.", created_at: daysAgo(2, 9) }),
    mk({ requester_name: "Carla Mendoza", requester_role: "Student", room: "Library", category: "lighting", description: "3 lights near the reading area are busted.", created_at: daysAgo(1, 15) }),
    mk({ requester_name: "Prof. Ben Torres", requester_role: "Instructor", room: "Room 105", category: "cabinet", description: "Cabinet door hinge is broken, hard to open.", status: "in_progress", created_at: daysAgo(6, 11), handled_by_name: "Utility Staff" }),
    mk({ requester_name: "Liza Gomez", requester_role: "Student", room: "ComLab 2", category: "network", description: "No internet on the left row of PCs.", status: "completed", created_at: daysAgo(8, 9), completed_at: daysAgo(7, 16), handled_by_name: "Tech Staff", staff_notes: "Replaced faulty switch port." }),
  ];

  const txns = [
    { item_id: byName("LED Tube 18W").id, type: "used", quantity: 3, note: "Library lights" },
    { item_id: byName("HDMI Cable 3m").id, type: "replaced", quantity: 1, note: "AVR projector cable" },
    { item_id: byName("Monoblock Chair").id, type: "added", quantity: 10, note: "New delivery" },
  ].map((t, n) => ({
    id: uid(),
    request_id: null,
    created_by: null,
    created_at: daysAgo(3 - n, 14),
    department: items.find((i) => i.id === t.item_id).department,
    ...t,
  }));

  return {
    profiles: [
      { id: uid(), username: "admin", password: "admin123", full_name: "Super Admin", department: "super", created_at: daysAgo(60) },
    ],
    items,
    requests,
    txns,
    seq,
  };
}

const load = () => {
  try {
    const db = JSON.parse(localStorage.getItem(KEY));
    if (db && db.profiles) return db;
  } catch {}
  const db = seed();
  save(db);
  return db;
};
const save = (db) => localStorage.setItem(KEY, JSON.stringify(db));
const pub = (p) => p && { id: p.id, username: p.username, full_name: p.full_name, department: p.department };

const listeners = new Set();
const emit = (payload) => listeners.forEach((l) => l(payload));
window.addEventListener("storage", (e) => {
  if (e.key === KEY) emit({ eventType: "SYNC" });
});

function blobToDataURL(blob) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(blob);
  });
}

const api = {
  async signIn(username, password) {
    await sleep(250);
    const db = load();
    const u = String(username).trim().toLowerCase();
    const p = db.profiles.find((x) => x.username === u && x.password === password);
    if (!p) throw new Error("Wrong username or password.");
    localStorage.setItem(SESSION, p.id);
    return pub(p);
  },

  async signUp({ fullName, username, password, department }) {
    await sleep(250);
    const db = load();
    const u = String(username).trim().toLowerCase();
    if (!["maintenance", "technical", "utility"].includes(department)) throw new Error("Choose a department.");
    if (db.profiles.some((x) => x.username === u)) throw new Error("That username is already taken.");
    const p = { id: uid(), username: u, password, full_name: fullName, department, created_at: new Date().toISOString() };
    db.profiles.push(p);
    save(db);
    return pub(p);
  },

  async signOut() {
    localStorage.removeItem(SESSION);
  },

  async getProfile() {
    const id = localStorage.getItem(SESSION);
    if (!id) return null;
    return pub(load().profiles.find((p) => p.id === id)) || null;
  },

  async getItemByCode(c) {
    const db = load();
    const it = db.items.find((i) => i.code.toUpperCase() === String(c).trim().toUpperCase());
    return it ? { id: it.id, code: it.code, name: it.name, category: it.category, department: it.department, room: it.room } : null;
  },

  async submitRequest(p, photoBlob) {
    await sleep(400);
    const db = load();
    const item = p.item_code ? db.items.find((i) => i.code === p.item_code) : null;
    const now = new Date();
    const ticket = `REQ-${now.toISOString().slice(2, 4)}${now.toISOString().slice(5, 7)}-${String(db.seq++).padStart(4, "0")}`;
    const r = {
      id: uid(),
      ticket,
      requester_name: p.requester_name,
      requester_role: p.requester_role || "Student",
      room: p.room,
      category: p.category || "other",
      item_id: item?.id || null,
      item_name: p.item_name || item?.name || null,
      description: p.description,
      photo_url: photoBlob ? await blobToDataURL(photoBlob) : null,
      priority: p.priority || "normal",
      department: item ? item.department : routeCategory(p.category),
      status: "pending",
      staff_notes: null,
      handled_by: null,
      handled_by_name: null,
      transferred_from: null,
      created_at: now.toISOString(),
      updated_at: now.toISOString(),
      completed_at: null,
    };
    db.requests.push(r);
    save(db);
    emit({ eventType: "INSERT", new: r });
    return { ticket: r.ticket, department: r.department };
  },

  async trackRequest(ticket) {
    await sleep(200);
    const r = load().requests.find((x) => x.ticket.toUpperCase() === String(ticket).trim().toUpperCase());
    if (!r) return null;
    const { ticket: t, status, department, category, room, item_name, created_at, updated_at, completed_at, transferred_from } = r;
    return { ticket: t, status, department, category, room, item_name, created_at, updated_at, completed_at, transferred_from };
  },

  async listRequests(dept) {
    const me = await api.getProfile();
    if (!me) throw new Error("Please log in.");
    if (dept && me.department !== "super" && me.department !== dept) throw new Error("Not for this department.");
    const scope = dept || (me.department === "super" ? null : me.department);
    return load()
      .requests.filter((r) => !scope || r.department === scope)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async updateRequest(id, patch) {
    const db = load();
    const r = db.requests.find((x) => x.id === id);
    if (!r) throw new Error("Request not found.");
    const old = { ...r };
    Object.assign(r, patch, { updated_at: new Date().toISOString() });
    if (patch.department && patch.department !== old.department) {
      r.transferred_from = old.department;
      r.status = "pending";
    }
    if (r.status === "completed" && old.status !== "completed") r.completed_at = new Date().toISOString();
    if (r.status !== "completed") r.completed_at = null;
    save(db);
    emit({ eventType: "UPDATE", new: r });
    return r;
  },

  async listItems(dept) {
    return load()
      .items.filter((i) => !dept || i.department === dept)
      .sort((a, b) => a.name.localeCompare(b.name));
  },

  async createItem(item, initialQty = 0) {
    const db = load();
    const it = { id: uid(), code: code(), created_at: new Date().toISOString(), unit: "pcs", category: "other", ...item, quantity: 0 };
    db.items.push(it);
    save(db);
    if (initialQty > 0) {
      await api.addTransaction({ item_id: it.id, type: "added", quantity: initialQty, note: "Initial stock" });
      it.quantity = initialQty;
    }
    return it;
  },

  async updateItem(id, patch) {
    const db = load();
    const it = db.items.find((i) => i.id === id);
    const { quantity, ...rest } = patch;
    Object.assign(it, rest);
    save(db);
    return it;
  },

  async deleteItem(id) {
    const db = load();
    db.items = db.items.filter((i) => i.id !== id);
    db.txns = db.txns.filter((t) => t.item_id !== id);
    save(db);
  },

  async addTransaction(tx) {
    const db = load();
    const it = db.items.find((i) => i.id === tx.item_id);
    if (!it) throw new Error("Item not found.");
    const q = Number(tx.quantity);
    if (!(q > 0)) throw new Error("Quantity must be at least 1.");
    if (tx.type !== "added" && it.quantity < q) throw new Error(`Not enough stock (only ${it.quantity} left).`);
    it.quantity += tx.type === "added" ? q : -q;
    const t = {
      id: uid(),
      item_id: it.id,
      department: it.department,
      type: tx.type,
      quantity: q,
      request_id: tx.request_id || null,
      note: tx.note || null,
      created_at: new Date().toISOString(),
    };
    db.txns.push(t);
    save(db);
    return t;
  },

  async listTransactions(dept, fromISO, toISO) {
    const db = load();
    return db.txns
      .filter((t) => (!dept || t.department === dept) && (!fromISO || t.created_at >= fromISO) && (!toISO || t.created_at < toISO))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((t) => {
        const it = db.items.find((i) => i.id === t.item_id);
        return { ...t, item: it ? { name: it.name, code: it.code, unit: it.unit } : { name: "(deleted item)", code: "", unit: "" } };
      });
  },

  subscribe(_dept, cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  },
};

export default api;
