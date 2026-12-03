import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { CONFIG } from "./config.js";

const sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

const toEmail = (username) => {
  const u = String(username || "").trim().toLowerCase();
  return u.includes("@") ? u : `${u}@${CONFIG.AUTH_EMAIL_DOMAIN}`;
};

const unwrap = ({ data, error }) => {
  if (error) throw new Error(friendly(error.message));
  return data;
};

function friendly(msg = "") {
  if (/Invalid login credentials/i.test(msg)) return "Wrong username or password.";
  if (/already registered/i.test(msg)) return "That username is already taken.";
  if (/Email not confirmed/i.test(msg))
    return "Account not confirmed. In Supabase → Authentication → Providers → Email, turn off “Confirm email”.";
  if (/row-level security/i.test(msg)) return "Not for this department.";
  return msg;
}

async function fetchProfile(uid) {
  return unwrap(await sb.from("profiles").select("*").eq("id", uid).single());
}

const api = {
  async signIn(username, password) {
    const data = unwrap(await sb.auth.signInWithPassword({ email: toEmail(username), password }));
    return fetchProfile(data.user.id);
  },

  async signUp({ fullName, username, password, department }) {
    const data = unwrap(
      await sb.auth.signUp({
        email: toEmail(username),
        password,
        options: { data: { full_name: fullName, department } },
      })
    );
    if (!data.session) {
      // email confirmation is on — user must confirm first
      return { pendingConfirmation: true };
    }
    const profile = await fetchProfile(data.user.id);
    await sb.auth.signOut();
    return profile;
  },

  async signOut() {
    await sb.auth.signOut();
  },

  async getProfile() {
    const { data } = await sb.auth.getSession();
    if (!data.session) return null;
    try {
      return await fetchProfile(data.session.user.id);
    } catch {
      return null;
    }
  },

  async getItemByCode(code) {
    const rows = unwrap(await sb.rpc("get_item_public", { p_code: code }));
    return rows?.[0] || null;
  },

  async submitRequest(p, photoBlob) {
    let photo_url = null;
    if (photoBlob) {
      const d = new Date();
      const path = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}.jpg`;
      unwrap(
        await sb.storage.from("request-photos").upload(path, photoBlob, {
          contentType: "image/jpeg",
          upsert: false,
        })
      );
      photo_url = sb.storage.from("request-photos").getPublicUrl(path).data.publicUrl;
    }
    const rows = unwrap(
      await sb.rpc("submit_request", {
        p_name: p.requester_name,
        p_role: p.requester_role,
        p_room: p.room,
        p_category: p.category,
        p_item_code: p.item_code || null,
        p_item_name: p.item_name || null,
        p_description: p.description,
        p_photo_url: photo_url,
        p_priority: p.priority,
      })
    );
    return rows[0];
  },

  async trackRequest(ticket) {
    const rows = unwrap(await sb.rpc("track_request", { p_ticket: ticket }));
    return rows?.[0] || null;
  },

  async listRequests(dept) {
    let q = sb.from("requests").select("*").order("created_at", { ascending: false }).limit(1000);
    if (dept) q = q.eq("department", dept);
    return unwrap(await q);
  },

  async updateRequest(id, patch) {
    return unwrap(await sb.from("requests").update(patch).eq("id", id).select().maybeSingle());
  },

  async listItems(dept) {
    let q = sb.from("items").select("*").order("name");
    if (dept) q = q.eq("department", dept);
    return unwrap(await q);
  },

  async createItem(item, initialQty = 0) {
    const created = unwrap(
      await sb.from("items").insert({ ...item, quantity: 0 }).select().single()
    );
    if (initialQty > 0) {
      await api.addTransaction({
        item_id: created.id,
        department: created.department,
        type: "added",
        quantity: initialQty,
        note: "Initial stock",
      });
      created.quantity = initialQty;
    }
    return created;
  },

  async updateItem(id, patch) {
    const { quantity, ...rest } = patch; // quantity only changes through transactions
    return unwrap(await sb.from("items").update(rest).eq("id", id).select().single());
  },

  async deleteItem(id) {
    unwrap(await sb.from("items").delete().eq("id", id));
  },

  async addTransaction(tx) {
    return unwrap(await sb.from("item_transactions").insert(tx).select().single());
  },

  async listTransactions(dept, fromISO, toISO) {
    let q = sb
      .from("item_transactions")
      .select("*, item:items(name, code, unit)")
      .order("created_at", { ascending: false });
    if (dept) q = q.eq("department", dept);
    if (fromISO) q = q.gte("created_at", fromISO);
    if (toISO) q = q.lt("created_at", toISO);
    return unwrap(await q);
  },

  subscribe(dept, cb) {
    const ch = sb
      .channel(`requests-${dept || "all"}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "requests",
          ...(dept ? { filter: `department=eq.${dept}` } : {}),
        },
        (payload) => cb(payload)
      )
      .subscribe();
    return () => sb.removeChannel(ch);
  },
};

export default api;
