import { api } from "./api.js";
import { DEPARTMENTS, DEPT_KEYS, categoryLabel, STATUS } from "./constants.js";
import { icon, esc, toast, fmtDay, timeAgo, registerSW } from "./ui.js";
import { mountShell, renderWall } from "./shell.js";

registerSW();

const me = await api.getProfile();
if (!me) {
  location.replace("login.html?portal=super");
  await new Promise(() => {}); // stop here (page is redirecting)
}
if (me.department !== "super") {
  renderWall({ me, wantedDept: "super" });
  await new Promise(() => {}); // stop here: "Not for this department" screen shown
}

const shell = mountShell({
  me,
  accent: "super",
  header: { icon: "shield", title: "Super Admin", sub: "All departments" },
  nav: [],
  onNav: () => {},
});
shell.setTitle("Overview");

async function render() {
  let reqs = [], items = [];
  try {
    [reqs, items] = await Promise.all([api.listRequests(null), api.listItems(null)]);
  } catch (e) {
    toast(e.message, "error");
  }
  const now = new Date();
  const ms = new Date(now.getFullYear(), now.getMonth(), 1);
  const inMonth = (iso) => iso && new Date(iso) >= ms;

  const card = (k) => {
    const d = DEPARTMENTS[k];
    const r = reqs.filter((x) => x.department === k);
    const it = items.filter((x) => x.department === k);
    const pending = r.filter((x) => x.status === "pending");
    const oldest = pending.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))[0];
    return `<div class="card dept-card" data-dept="${k}">
      <div class="dc-head"><span class="dc-ic">${icon(d.icon, 22)}</span><div><h3>${d.full}</h3><small class="muted">${d.blurb}</small></div></div>
      <div class="dc-stats">
        <div class="dc-stat"><b style="color:var(--warn)">${pending.length}</b><small>Pending</small></div>
        <div class="dc-stat"><b style="color:var(--info)">${r.filter((x) => x.status === "in_progress").length}</b><small>In progress</small></div>
        <div class="dc-stat"><b style="color:var(--ok)">${r.filter((x) => x.status === "completed" && inMonth(x.completed_at)).length}</b><small>Done (month)</small></div>
      </div>
      <div class="mini-list">
        <div class="mini-row"><span>${icon("box", 14)} Items in inventory</span><b>${it.length}</b></div>
        <div class="mini-row"><span>${icon("alert", 14)} Low stock (≤ 5)</span><b style="color:${it.some((i) => i.quantity <= 5) ? "var(--danger)" : "inherit"}">${it.filter((i) => i.quantity <= 5).length}</b></div>
        <div class="mini-row"><span>${icon("clock", 14)} Oldest pending</span><b>${oldest ? timeAgo(oldest.created_at) : "—"}</b></div>
      </div>
      <a class="btn btn-accent btn-block" href="dashboard.html?dept=${k}">Open ${d.name} dashboard ${icon("arrowRight", 16)}</a>
    </div>`;
  };

  const recent = [...reqs].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 12);
  const total = (s) => reqs.filter((r) => r.status === s).length;

  shell.view.innerHTML = `
    <div class="stats">
      ${stat("Requests this month", reqs.filter((r) => inMonth(r.created_at)).length, "inbox", "accent")}
      ${stat("Pending (all depts)", total("pending"), "clock", "warn")}
      ${stat("In progress", total("in_progress"), "wrench", "info")}
      ${stat("Completed this month", reqs.filter((r) => r.status === "completed" && inMonth(r.completed_at)).length, "checkCircle", "ok")}
    </div>
    <div class="dept-cards">${DEPT_KEYS.map(card).join("")}</div>
    <div class="card">
      <div class="card-head"><div><h3>Latest requests — all departments</h3><p class="muted" style="font-size:13px">Automatically routed on submission</p></div></div>
      ${recent.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Request</th><th>Department</th><th>Room</th><th>Status</th><th>Submitted</th></tr></thead><tbody>
        ${recent.map((r) => `<tr class="clickable" data-href="dashboard.html?dept=${r.department}#requests">
          <td><div class="t-main">${esc(r.item_name || categoryLabel(r.category))}</div><div class="t-sub"><span class="mono">${esc(r.ticket)}</span> · ${esc(r.requester_name)}</div></td>
          <td><span class="dept-pill" data-dept="${r.department}">${icon(DEPARTMENTS[r.department].icon, 13)} ${DEPARTMENTS[r.department].name}</span></td>
          <td>${esc(r.room)}</td>
          <td><span class="badge ${STATUS[r.status].cls}">${STATUS[r.status].label}</span></td>
          <td>${fmtDay(r.created_at)}<div class="t-sub">${timeAgo(r.created_at)}</div></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="empty"><strong>No requests yet</strong></div>`}
    </div>`;
  shell.view.querySelectorAll("tr[data-href]").forEach((tr) => (tr.onclick = () => location.assign(tr.dataset.href)));
}

function stat(label, val, ic, tone) {
  return `<div class="card stat ${tone}"><div class="s-top"><span class="s-label">${esc(label)}</span><span class="s-ic">${icon(ic, 18)}</span></div><div class="s-val">${val}</div></div>`;
}

await render();
api.subscribe(null, () => render());
setInterval(render, 60000);
