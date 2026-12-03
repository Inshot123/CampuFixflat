import { api, isDemo } from "./api.js";
import { CATEGORIES, DEPARTMENTS, categoryLabel, routeCategory, STATUS } from "./constants.js";
import { icon, hydrateIcons, initTheme, toast, openModal, esc, fmtDate, compressImage, registerSW, setLoading } from "./ui.js";

initTheme();
registerSW();

const $ = (s) => document.querySelector(s);
const app = $("#app");

const state = {
  item: null, // scanned item {code, name, department, room, category}
  photo: null, // compressed Blob
  category: "other",
};

if (isDemo) {
  const b = $("#demoBanner");
  b.innerHTML = `${icon("sparkle", 15)} Demo mode — data is saved in this browser only. Add your Supabase keys in <span class="mono">config.js</span> to go live.`;
  b.classList.remove("hidden");
}

// ---------- Tabs ----------
document.querySelectorAll(".tab").forEach((t) =>
  t.addEventListener("click", () => switchTab(t.dataset.tab))
);
function switchTab(name) {
  document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x.dataset.tab === name));
  $("#tab-report").classList.toggle("hidden", name !== "report");
  $("#tab-track").classList.toggle("hidden", name !== "track");
}

// ---------- Categories ----------
$("#catGrid").innerHTML = CATEGORIES.map(
  (c) => `<label class="cat" data-dept="${c.dept}"><input type="radio" name="category" value="${c.key}" ${c.key === "other" ? "checked" : ""}/>${icon(c.icon, 22)}<span>${esc(c.label)}</span></label>`
).join("");
$("#catGrid").addEventListener("change", (e) => {
  if (e.target.name === "category") {
    state.category = e.target.value;
    updateRoute();
  }
});

function currentDept() {
  return state.item?.department || routeCategory(state.category);
}
function updateRoute() {
  const d = DEPARTMENTS[currentDept()];
  app.dataset.dept = d.key;
  $("#routeIc").innerHTML = icon(d.icon, 20);
  $("#routeName").textContent = d.full + (state.item ? " (from QR item)" : "");
}
updateRoute();

// ---------- QR scanning ----------
let scanner = null;
$("#scanBtn").addEventListener("click", openScanner);

async function openScanner() {
  if (!window.Html5Qrcode) return toast("Scanner is still loading, try again in a second.", "error");
  const m = openModal({
    title: "Scan item QR code",
    body: `
      <div class="scanner-box"><div id="reader"></div><div class="scanner-frame"></div><div class="scanner-corners"><i></i><i></i><i></i><i></i></div></div>
      <p class="muted" style="text-align:center;margin-top:14px;font-size:13px">Hold steady — the QR sticker should fill the frame.</p>
      <div style="display:flex;gap:10px;justify-content:center;margin-top:12px;flex-wrap:wrap">
        <label class="btn btn-soft btn-sm" for="qrImgInput">${icon("image", 16)} Scan from image</label>
        <input type="file" id="qrImgInput" accept="image/*" class="sr-only" />
      </div>
      <div class="field" style="margin-top:16px"><label for="manualCode">Or type the code on the sticker</label>
        <div style="display:flex;gap:8px"><input class="input mono" id="manualCode" placeholder="ITM-XXXXXXXX" autocapitalize="characters"/><button class="btn btn-primary" id="manualGo" type="button">Go</button></div>
      </div>`,
    onClose: stopScanner,
  });

  const handle = async (text) => {
    await stopScanner();
    m.close();
    await applyQr(text);
  };

  m.el.querySelector("#manualGo").addEventListener("click", () => {
    const v = m.el.querySelector("#manualCode").value.trim();
    if (v) handle(v);
  });
  m.el.querySelector("#qrImgInput").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      await stopScanner();
      const s = new Html5Qrcode("reader");
      const text = await s.scanFile(f, false);
      handle(text);
    } catch {
      toast("No QR code found in that image.", "error");
    }
  });

  try {
    scanner = new Html5Qrcode("reader", { verbose: false });
    await scanner.start(
      { facingMode: "environment" },
      { fps: 12, qrbox: (w, h) => ({ width: Math.floor(Math.min(w, h) * 0.7), height: Math.floor(Math.min(w, h) * 0.7) }), aspectRatio: 1 },
      (text) => handle(text),
      () => {}
    );
  } catch (err) {
    m.el.querySelector("#reader").innerHTML = `<div style="color:#fff;display:grid;place-items:center;height:100%;padding:24px;text-align:center;font-size:14px">${icon("camera", 32)}<br/>Camera not available.<br/><span style="opacity:.7">Allow camera access, or use “Scan from image” / type the code below.</span></div>`;
  }
}
async function stopScanner() {
  if (scanner) {
    try {
      if (scanner.isScanning) await scanner.stop();
      scanner.clear();
    } catch {}
    scanner = null;
  }
}

function parseQr(text) {
  const t = String(text).trim();
  try {
    const u = new URL(t);
    return u.searchParams.get("item") || t;
  } catch {
    return t;
  }
}

async function applyQr(text) {
  const code = parseQr(text);
  try {
    const item = await api.getItemByCode(code);
    if (!item) return toast(`No item found for "${code}".`, "error");
    setItem(item);
    toast(`Found: ${item.name}`, "success");
  } catch (e) {
    toast(e.message, "error");
  }
}

function setItem(item) {
  state.item = item;
  const d = DEPARTMENTS[item.department];
  const box = $("#scannedItem");
  box.className = "scanned-item";
  box.dataset.dept = item.department;
  box.innerHTML = `
    <span class="si-ic">${icon("qr", 22)}</span>
    <div class="si-body"><strong>${esc(item.name)}</strong><small class="mono">${esc(item.code)}</small> <small>· ${esc(item.room || "No room set")} · ${esc(d.name)}</small></div>
    <button type="button" class="icon-btn" id="clearItem" aria-label="Remove scanned item">${icon("x", 16)}</button>`;
  $("#clearItem").onclick = () => {
    state.item = null;
    box.className = "hidden";
    updateRoute();
  };
  if (item.room && !$("#room").value) $("#room").value = item.room;
  if (!$("#itemName").value) $("#itemName").value = item.name;
  if (item.category) {
    const r = document.querySelector(`input[name=category][value="${item.category}"]`);
    if (r) {
      r.checked = true;
      state.category = item.category;
    }
  }
  updateRoute();
}

// ---------- Photo upload ----------
$("#photoInput").addEventListener("change", async (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  try {
    state.photo = await compressImage(f);
    const url = URL.createObjectURL(state.photo);
    const box = $("#photoPreview");
    box.className = "photo-preview";
    box.innerHTML = `<img src="${url}" alt="Photo of the damaged item"/><button type="button" class="icon-btn remove" aria-label="Remove photo">${icon("trash", 16)}</button>`;
    box.querySelector(".remove").onclick = () => {
      state.photo = null;
      box.className = "hidden";
    };
    // Bonus: if the photo contains a QR sticker, detect it automatically
    if (window.Html5Qrcode && !state.item) {
      try {
        const s = new Html5Qrcode("qrFileReader");
        const text = await s.scanFile(f, false);
        if (text) await applyQr(text);
      } catch {}
    }
  } catch (err) {
    toast(err.message, "error");
  }
});

// ---------- Submit ----------
$("#reportForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#name").value.trim();
  const room = $("#room").value.trim();
  const desc = $("#desc").value.trim();
  if (!name) return focusErr("#name", "Please enter your name.");
  if (!room) return focusErr("#room", "Please enter the room or location.");
  if (!desc) return focusErr("#desc", "Please describe the problem.");

  const btn = $("#submitBtn");
  setLoading(btn, true, "Sending…");
  try {
    const res = await api.submitRequest(
      {
        requester_name: name,
        requester_role: document.querySelector("input[name=role]:checked").value,
        room,
        category: state.category,
        item_code: state.item?.code || null,
        item_name: $("#itemName").value.trim(),
        description: desc,
        priority: $("#priority").value,
      },
      state.photo
    );
    localStorage.setItem("campusfix_last_name", name);
    showSuccess(res);
  } catch (err) {
    toast(err.message || "Could not send request.", "error");
  } finally {
    setLoading(btn, false);
  }
});

function focusErr(sel, msg) {
  toast(msg, "error");
  $(sel).focus();
}

function showSuccess({ ticket, department }) {
  const d = DEPARTMENTS[department];
  app.dataset.dept = department;
  $("#reportForm").classList.add("hidden");
  const c = $("#successCard");
  c.classList.remove("hidden");
  c.innerHTML = `
    <div class="success-ic">${icon("check", 38)}</div>
    <h2>Request sent!</h2>
    <p class="muted" style="margin-top:6px">It was delivered automatically to the</p>
    <div style="margin-top:10px"><span class="dept-pill" data-dept="${d.key}">${icon(d.icon, 14)} ${esc(d.full)}</span></div>
    <div class="ticket"><span>${esc(ticket)}</span><button class="icon-btn" id="copyTicket" aria-label="Copy ticket" style="width:34px;height:34px">${icon("copy", 16)}</button></div>
    <p class="muted" style="font-size:13px">Save this ticket number to track your request.</p>
    <div style="display:flex;gap:10px;justify-content:center;margin-top:20px;flex-wrap:wrap">
      <button class="btn btn-soft" id="trackThis">${icon("search", 16)} Track it</button>
      <button class="btn btn-primary" id="newReq">${icon("plus", 16)} New request</button>
    </div>`;
  window.scrollTo({ top: 0, behavior: "smooth" });
  $("#copyTicket").onclick = () => navigator.clipboard?.writeText(ticket).then(() => toast("Ticket copied", "success"));
  $("#trackThis").onclick = () => {
    switchTab("track");
    $("#ticketInput").value = ticket;
    doTrack();
  };
  $("#newReq").onclick = resetForm;
}

function resetForm() {
  $("#reportForm").reset();
  state.item = null;
  state.photo = null;
  state.category = "other";
  $("#scannedItem").className = "hidden";
  $("#photoPreview").className = "hidden";
  $("#successCard").classList.add("hidden");
  $("#reportForm").classList.remove("hidden");
  $("#name").value = localStorage.getItem("campusfix_last_name") || "";
  updateRoute();
}
$("#name").value = localStorage.getItem("campusfix_last_name") || "";

// ---------- Track ----------
$("#trackForm").addEventListener("submit", (e) => {
  e.preventDefault();
  doTrack();
});
async function doTrack() {
  const t = $("#ticketInput").value.trim();
  if (!t) return;
  const btn = $("#trackBtn");
  setLoading(btn, true);
  try {
    const r = await api.trackRequest(t);
    const out = $("#trackResult");
    if (!r) {
      out.innerHTML = `<p class="muted" style="text-align:center;padding:16px">${icon("alert", 18)} No request found with that ticket.</p>`;
      return;
    }
    const d = DEPARTMENTS[r.department];
    const st = STATUS[r.status];
    const order = ["pending", "in_progress", "completed"];
    const idx = r.status === "rejected" ? 0 : order.indexOf(r.status);
    const step = (i, title, sub) =>
      `<div class="tl-step ${i < idx || r.status === "completed" ? "done" : ""} ${i === idx && r.status !== "completed" ? "current" : ""}"><span class="tl-dot">${icon(i < idx || r.status === "completed" ? "check" : "clock", 14)}</span><div><strong>${title}</strong><small>${sub}</small></div></div>`;
    out.innerHTML = `
      <div class="card card-pad" style="box-shadow:none;background:var(--surface-2)" data-dept="${d.key}">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center">
          <span class="mono" style="font-weight:700">${esc(r.ticket)}</span>
          <span class="badge ${st.cls}">${st.label}</span>
        </div>
        <p style="margin-top:8px"><strong>${esc(r.item_name || categoryLabel(r.category))}</strong> <span class="muted">· ${esc(r.room)}</span></p>
        <div style="margin-top:8px"><span class="dept-pill">${icon(d.icon, 14)} ${esc(d.full)}</span></div>
        ${r.transferred_from ? `<p class="muted" style="font-size:12.5px;margin-top:8px">${icon("swap", 14)} Transferred from ${esc(DEPARTMENTS[r.transferred_from]?.name || r.transferred_from)}</p>` : ""}
        <div class="timeline">
          ${step(0, "Received", fmtDate(r.created_at))}
          ${step(1, "Being worked on", r.status === "in_progress" || r.status === "completed" ? fmtDate(r.updated_at) : "Waiting for staff")}
          ${step(2, r.status === "rejected" ? "Rejected" : "Completed", r.completed_at ? fmtDate(r.completed_at) : "—")}
        </div>
      </div>`;
  } catch (err) {
    toast(err.message, "error");
  } finally {
    setLoading(btn, false);
  }
}

// ---------- Deep links: /?item=ITM-XXXX (from scanning a printed QR with the phone camera) ----------
const params = new URLSearchParams(location.search);
if (params.get("item")) applyQr(params.get("item"));
if (params.get("ticket")) {
  switchTab("track");
  $("#ticketInput").value = params.get("ticket");
  doTrack();
}

// ---------- PWA install prompt (Android / desktop) ----------
let deferred;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferred = e;
  $("#installBtn").hidden = false;
});
$("#installBtn").addEventListener("click", async () => {
  if (!deferred) return;
  deferred.prompt();
  await deferred.userChoice;
  deferred = null;
  $("#installBtn").hidden = true;
});
// iOS hint
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
if (isIOS && !standalone && !localStorage.getItem("campusfix_ios_hint")) {
  setTimeout(() => {
    toast("Install: tap Share ⎋ then “Add to Home Screen”");
    localStorage.setItem("campusfix_ios_hint", "1");
  }, 2500);
}

hydrateIcons();
