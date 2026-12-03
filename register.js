import { api } from "./api.js";
import { DEPARTMENTS } from "./constants.js";
import { icon, hydrateIcons, initTheme, registerSW, setLoading, toast } from "./ui.js";

initTheme();
registerSW();
const $ = (s) => document.querySelector(s);

const pre = new URLSearchParams(location.search).get("dept");
if (DEPARTMENTS[pre]) document.querySelector(`input[name=dept][value=${pre}]`).checked = true;

const dept = () => document.querySelector("input[name=dept]:checked").value;
function sync() {
  document.body.dataset.dept = dept();
  $("#loginLink").href = `login.html?portal=${dept()}`;
}
$("#deptChoices").addEventListener("change", sync);
sync();

function showErr(msg) {
  const el = $("#err");
  el.innerHTML = `${icon("alert", 18)}<span>${msg}</span>`;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
}

$("#regForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const fullName = $("#fullName").value.trim();
  const username = $("#username").value.trim().toLowerCase();
  const password = $("#password").value;
  if (!fullName) return showErr("Enter your full name.");
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return showErr("Username must be 3–30 characters: letters, numbers, dot, dash or underscore.");
  if (username === "admin") return showErr("That username is reserved.");
  if (password.length < 6) return showErr("Password must be at least 6 characters.");
  if (password !== $("#confirm").value) return showErr("Passwords don't match.");

  const btn = $("#regBtn");
  setLoading(btn, true, "Creating…");
  try {
    const res = await api.signUp({ fullName, username, password, department: dept() });
    if (res?.pendingConfirmation) {
      showErr("Account created, but email confirmation is turned on in Supabase. Turn off “Confirm email” in Authentication → Providers → Email.");
      return;
    }
    toast(`Account created for ${DEPARTMENTS[dept()].full}. Please sign in.`, "success");
    setTimeout(() => location.assign(`login.html?portal=${dept()}`), 900);
  } catch (err) {
    showErr(err.message || "Registration failed.");
  } finally {
    setLoading(btn, false);
  }
});

hydrateIcons();
