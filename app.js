import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://ynnafloaqrghmjotbtke.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_2ZbL5d71Fh7tpRiJUCmOyg_EHLVXTGn";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

const HALF_HOUR_SLOTS = [
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "13:00", "13:30", "14:00", "14:30", "15:00", "15:30",
  "16:00", "16:30", "17:00", "17:30", "18:00", "18:30",
];

const state = {
  user: null,
  isAdmin: false,
  dates: [],
  selectedDate: null,
  selectedSlot: null,
  bookedSlots: [],
  myBookings: [],
  showCancelled: false,
  submitting: false,
  lastActionAt: 0,
};

const els = {
  splash: document.getElementById("splash"),
  authLabel: document.getElementById("auth-user-label"),
  authOpenBtn: document.getElementById("auth-open-btn"),
  logoutBtn: document.getElementById("logout-btn"),
  topBookBtn: document.getElementById("top-book-btn"),
  heroBookBtn: document.getElementById("hero-book-btn"),
  authPanel: document.getElementById("auth-panel"),
  closeAuthBtn: document.getElementById("close-auth-btn"),
  authForm: document.getElementById("auth-form"),
  authEmail: document.getElementById("auth-email"),
  authPassword: document.getElementById("auth-password"),
  signupBtn: document.getElementById("signup-btn"),
  resetPwBtn: document.getElementById("reset-pw-btn"),
  authMsg: document.getElementById("auth-msg"),
  panel: document.getElementById("booking-panel"),
  closePanelBtn: document.getElementById("close-panel-btn"),
  dateRow: document.getElementById("date-row"),
  slotGrid: document.getElementById("slot-grid"),
  form: document.getElementById("reserve-form"),
  summary: document.getElementById("selected-summary"),
  nameInput: document.getElementById("name-input"),
  phoneInput: document.getElementById("phone-input"),
  privacyConsent: document.getElementById("privacy-consent"),
  marketingConsent: document.getElementById("marketing-consent"),
  submitBtn: document.getElementById("submit-btn"),
  statusMsg: document.getElementById("status-msg"),
  toggleCancelledBtn: document.getElementById("toggle-cancelled-btn"),
  bookingList: document.getElementById("booking-list"),
  bookingCount: document.getElementById("booking-count"),
  policyBtn: document.getElementById("policy-btn"),
  withdrawGuideBtn: document.getElementById("withdraw-guide-btn"),
  legalNote: document.getElementById("legal-note"),
};

function runSplash() {
  setTimeout(() => {
    els.splash.classList.add("is-hide");
    setTimeout(() => els.splash.remove(), 500);
  }, 3000);
}

function withinCooldown(ms = 2000) {
  const now = Date.now();
  if (now - state.lastActionAt < ms) return true;
  state.lastActionAt = now;
  return false;
}

function sanitizePhone(raw) {
  const cleaned = raw.trim().replace(/[^0-9-]/g, "");
  return /^[0-9-]{8,20}$/.test(cleaned) ? cleaned : null;
}

function buildDates(days = 7) {
  const names = ["일", "월", "화", "수", "목", "금", "토"];
  const base = new Date();
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(base);
    d.setDate(base.getDate() + i);
    return {
      iso: d.toISOString().slice(0, 10),
      dow: i === 0 ? "오늘" : names[d.getDay()],
      label: `${d.getMonth() + 1}/${d.getDate()}`,
    };
  });
}

function isBooked(dateIso, slot) {
  return state.bookedSlots.some((s) => s.date_iso === dateIso && s.time_slot === slot);
}

function updateAuthUI() {
  const loggedIn = Boolean(state.user);
  els.authOpenBtn.hidden = loggedIn;
  els.logoutBtn.hidden = !loggedIn;
  els.authLabel.textContent = loggedIn
    ? `${state.user.email}${state.isAdmin ? " · ADMIN" : ""}`
    : "비로그인";
  updateFormState();
}

function updateFormState() {
  els.summary.textContent = `${state.selectedDate || "날짜 미선택"} · ${state.selectedSlot || "시간 미선택"}`;
  const ready =
    Boolean(state.user) &&
    !state.submitting &&
    Boolean(state.selectedDate && state.selectedSlot) &&
    els.nameInput.value.trim().length > 0 &&
    Boolean(sanitizePhone(els.phoneInput.value)) &&
    els.privacyConsent.checked;
  els.submitBtn.disabled = !ready;
  els.submitBtn.textContent = state.user
    ? (state.submitting ? "저장 중..." : "예약 확정")
    : "로그인 후 예약 가능";
}

function renderDates() {
  els.dateRow.textContent = "";
  for (const d of state.dates) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `date-btn${state.selectedDate === d.iso ? " is-active" : ""}`;
    const small = document.createElement("small");
    small.textContent = d.dow;
    const strong = document.createElement("strong");
    strong.textContent = d.label;
    btn.append(small, strong);
    btn.addEventListener("click", () => {
      state.selectedDate = d.iso;
      if (state.selectedSlot && isBooked(d.iso, state.selectedSlot)) state.selectedSlot = null;
      renderDates();
      renderSlots();
      updateFormState();
    });
    els.dateRow.appendChild(btn);
  }
}

function renderSlots() {
  els.slotGrid.textContent = "";
  for (const slot of HALF_HOUR_SLOTS) {
    const booked = state.selectedDate ? isBooked(state.selectedDate, slot) : false;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `slot-btn${state.selectedSlot === slot ? " is-active" : ""}`;
    btn.textContent = slot;
    btn.disabled = booked;
    btn.addEventListener("click", () => {
      state.selectedSlot = slot;
      renderSlots();
      updateFormState();
    });
    els.slotGrid.appendChild(btn);
  }
}

function renderBookings() {
  const activeCount = state.myBookings.filter((b) => b.status !== "cancelled").length;
  const visible = state.showCancelled
    ? state.myBookings
    : state.myBookings.filter((b) => b.status !== "cancelled");

  els.bookingCount.textContent = `확정 ${activeCount}건`;
  els.toggleCancelledBtn.textContent = state.showCancelled ? "취소 내역 숨김" : "취소 내역 보기";
  els.bookingList.textContent = "";

  if (!state.user) {
    const li = document.createElement("li");
    li.className = "booking-item";
    const span = document.createElement("span");
    span.textContent = "로그인하면 본인 예약 내역만 안전하게 조회됩니다.";
    li.appendChild(span);
    els.bookingList.appendChild(li);
    return;
  }

  if (!visible.length) {
    const li = document.createElement("li");
    li.className = "booking-item";
    const span = document.createElement("span");
    span.textContent = "표시할 예약이 없습니다.";
    li.appendChild(span);
    els.bookingList.appendChild(li);
    return;
  }

  for (const b of visible) {
    const cancelled = b.status === "cancelled";
    const li = document.createElement("li");
    li.className = `booking-item${cancelled ? " is-cancelled" : ""}`;

    const info = document.createElement("div");
    const strong = document.createElement("strong");
    strong.textContent = `${b.date_iso} ${b.time_slot}`;
    const text = document.createTextNode(` · ${b.customer_name} (${b.phone})`);
    info.append(strong, text);

    const meta = document.createElement("div");
    meta.className = "booking-meta";

    const pill = document.createElement("span");
    pill.className = "status-pill";
    pill.textContent = cancelled ? "cancelled" : "confirmed";
    meta.appendChild(pill);

    if (!cancelled) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cancel-btn";
      btn.textContent = "취소";
      btn.addEventListener("click", () => cancelBooking(b.id, btn));
      meta.appendChild(btn);
    }

    li.append(info, meta);
    els.bookingList.appendChild(li);
  }
}

async function writeAudit(action, meta = {}) {
  if (!state.user) return;
  await supabase.from("audit_logs").insert({
    actor_id: state.user.id,
    action,
    target_table: "reservations",
    meta,
  });
}

async function fetchSlotLocks() {
  const { data } = await supabase.from("booked_slots_public").select("date_iso, time_slot, status");
  state.bookedSlots = data || [];
  renderSlots();
}

async function fetchMyBookings() {
  if (!state.user) {
    state.myBookings = [];
    renderBookings();
    return;
  }
  const { data, error } = await supabase
    .from("reservations")
    .select("id, date_iso, time_slot, customer_name, phone, status, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    els.statusMsg.textContent = "예약 내역을 불러오지 못했습니다.";
    return;
  }
  state.myBookings = data || [];
  renderBookings();
}

async function loadRole() {
  if (!state.user) {
    state.isAdmin = false;
    return;
  }
  const { data } = await supabase.from("profiles").select("role").eq("id", state.user.id).maybeSingle();
  state.isAdmin = data?.role === "admin";
}

async function cancelBooking(id, btn) {
  btn.disabled = true;
  const { error } = await supabase.from("reservations").update({ status: "cancelled" }).eq("id", id);
  if (error) {
    els.statusMsg.textContent = "예약 취소에 실패했습니다.";
    btn.disabled = false;
    return;
  }
  await writeAudit("cancel_reservation", { reservation_id: id });
  els.statusMsg.textContent = "예약이 취소 처리되었습니다.";
  await Promise.all([fetchSlotLocks(), fetchMyBookings()]);
}

function openBookingPanel() {
  if (!state.user) {
    els.authPanel.hidden = false;
    els.authMsg.textContent = "예약 및 내역 조회를 위해 먼저 로그인해 주세요.";
    els.authPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  els.panel.hidden = false;
  els.panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function bindEvents() {
  els.topBookBtn.addEventListener("click", openBookingPanel);
  els.heroBookBtn.addEventListener("click", openBookingPanel);
  els.closePanelBtn.addEventListener("click", () => { els.panel.hidden = true; });

  els.authOpenBtn.addEventListener("click", () => { els.authPanel.hidden = false; });
  els.closeAuthBtn.addEventListener("click", () => { els.authPanel.hidden = true; });

  els.authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (withinCooldown(1500)) {
      els.authMsg.textContent = "요청이 너무 빠릅니다. 잠시 후 다시 시도하세요.";
      return;
    }
    const email = els.authEmail.value.trim();
    const password = els.authPassword.value;
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    els.authMsg.textContent = error ? "이메일 또는 비밀번호를 확인해 주세요." : "로그인되었습니다.";
    if (!error) els.authPanel.hidden = true;
  });

  els.signupBtn.addEventListener("click", async () => {
    if (withinCooldown(2000)) return;
    const email = els.authEmail.value.trim();
    const password = els.authPassword.value;
    if (password.length < 8) {
      els.authMsg.textContent = "비밀번호는 8자 이상이어야 합니다.";
      return;
    }
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    els.authMsg.textContent = error ? "회원가입 요청에 실패했습니다." : "인증 메일을 발송했습니다. 메일함을 확인하세요.";
  });

  els.resetPwBtn.addEventListener("click", async () => {
    if (withinCooldown(2000)) return;
    const email = els.authEmail.value.trim();
    if (!email) {
      els.authMsg.textContent = "재설정할 이메일을 입력하세요.";
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    els.authMsg.textContent = error ? "재설정 메일 발송에 실패했습니다." : "비밀번호 재설정 메일을 보냈습니다.";
  });

  els.logoutBtn.addEventListener("click", async () => {
    await supabase.auth.signOut();
    els.panel.hidden = true;
  });

  els.toggleCancelledBtn.addEventListener("click", () => {
    state.showCancelled = !state.showCancelled;
    renderBookings();
  });

  [els.nameInput, els.phoneInput, els.privacyConsent].forEach((el) => {
    el.addEventListener("input", updateFormState);
    el.addEventListener("change", updateFormState);
  });

  els.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.user) {
      openBookingPanel();
      return;
    }
    if (withinCooldown(2000)) {
      els.statusMsg.textContent = "중복 요청 방지 대기 중입니다.";
      return;
    }

    const customerName = els.nameInput.value.trim().slice(0, 60);
    const phone = sanitizePhone(els.phoneInput.value);
    if (!state.selectedDate || !state.selectedSlot || !customerName || !phone || !els.privacyConsent.checked) {
      els.statusMsg.textContent = "날짜, 시간, 이름, 전화번호, 필수 동의를 확인하세요.";
      return;
    }

    state.submitting = true;
    updateFormState();

    await supabase.from("profiles").upsert({
      id: state.user.id,
      display_name: customerName,
      marketing_consent: Boolean(els.marketingConsent.checked),
    }, { onConflict: "id" });

    const { error } = await supabase.from("reservations").insert({
      user_id: state.user.id,
      date_iso: state.selectedDate,
      time_slot: state.selectedSlot,
      customer_name: customerName,
      phone,
      status: "confirmed",
      privacy_consent: true,
    });

    state.submitting = false;

    if (error) {
      els.statusMsg.textContent =
        error.code === "23505"
          ? "방금 예약된 30분 슬롯입니다. 다른 시간을 선택하세요."
          : "예약 저장 중 오류가 발생했습니다.";
      await fetchSlotLocks();
      updateFormState();
      return;
    }

    await writeAudit("create_reservation", { date_iso: state.selectedDate, time_slot: state.selectedSlot });
    state.selectedSlot = null;
    els.nameInput.value = "";
    els.phoneInput.value = "";
    els.statusMsg.textContent = "예약이 안전하게 저장되었습니다.";
    await Promise.all([fetchSlotLocks(), fetchMyBookings()]);
    updateFormState();
  });

  els.policyBtn.addEventListener("click", () => {
    els.legalNote.hidden = false;
    els.legalNote.textContent = "개인정보 처리방침: 예약 목적 외 사용하지 않으며, 선택 동의는 언제든 철회할 수 있습니다.";
  });

  els.withdrawGuideBtn.addEventListener("click", () => {
    els.legalNote.hidden = false;
    els.legalNote.textContent = "회원 탈퇴/삭제: 계정 삭제 요청 시 auth.users 연동 데이터(profiles·reservations)가 삭제되며, 탈퇴는 서버(Edge Function/Admin API)에서 처리합니다.";
  });
}

async function init() {
  runSplash();
  state.dates = buildDates(7);
  state.selectedDate = state.dates[0].iso;
  renderDates();
  bindEvents();

  const { data: { session } } = await supabase.auth.getSession();
  state.user = session?.user ?? null;
  await loadRole();
  updateAuthUI();
  await Promise.all([fetchSlotLocks(), fetchMyBookings()]);

  supabase.auth.onAuthStateChange(async (_event, nextSession) => {
    state.user = nextSession?.user ?? null;
    await loadRole();
    updateAuthUI();
    await fetchMyBookings();
  });
}

init();