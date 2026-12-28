import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = "https://ynnafloaqrghmjotbtke.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_2ZbL5d71Fh7tpRiJUCmOyg_EHLVXTGn";
const TABLE_NAME = "reservations";

const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const HALF_HOUR_SLOTS = [
  "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
  "13:00", "13:30", "14:00", "14:30", "15:00", "15:30",
  "16:00", "16:30", "17:00", "17:30", "18:00", "18:30",
];

const state = {
  dates: [],
  selectedDate: null,
  selectedSlot: null,
  bookings: [],
  showCancelled: false,
  submitting: false,
};

const els = {
  splash: document.getElementById("splash"),
  topBookBtn: document.getElementById("top-book-btn"),
  heroBookBtn: document.getElementById("hero-book-btn"),
  closePanelBtn: document.getElementById("close-panel-btn"),
  panel: document.getElementById("booking-panel"),
  dateRow: document.getElementById("date-row"),
  slotGrid: document.getElementById("slot-grid"),
  form: document.getElementById("reserve-form"),
  summary: document.getElementById("selected-summary"),
  nameInput: document.getElementById("name-input"),
  phoneInput: document.getElementById("phone-input"),
  submitBtn: document.getElementById("submit-btn"),
  statusMsg: document.getElementById("status-msg"),
  toggleCancelledBtn: document.getElementById("toggle-cancelled-btn"),
  bookingList: document.getElementById("booking-list"),
  bookingCount: document.getElementById("booking-count"),
};

function runSplash() {
  setTimeout(() => {
    els.splash.classList.add("is-hide");
    setTimeout(() => els.splash.remove(), 500);
  }, 3000);
}

function normalizePhone(raw) {
  const digits = raw.replace(/[^0-9]/g, "");
  return digits.length >= 8 && digits.length <= 15 ? raw.trim() : null;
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
  return state.bookings.some(
    (b) => b.date_iso === dateIso && b.time_slot === slot && b.status !== "cancelled"
  );
}

function updateFormState() {
  els.summary.textContent = `${state.selectedDate || "날짜 미선택"} · ${state.selectedSlot || "시간 미선택"}`;
  const ready =
    !state.submitting &&
    Boolean(state.selectedDate && state.selectedSlot) &&
    els.nameInput.value.trim().length > 0 &&
    Boolean(normalizePhone(els.phoneInput.value));
  els.submitBtn.disabled = !ready;
  els.submitBtn.textContent = state.submitting ? "저장 중..." : "예약 확정";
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
  const activeCount = state.bookings.filter((b) => b.status !== "cancelled").length;
  const visible = state.showCancelled
    ? state.bookings
    : state.bookings.filter((b) => b.status !== "cancelled");

  els.bookingCount.textContent = `확정 ${activeCount}건`;
  els.toggleCancelledBtn.textContent = state.showCancelled ? "취소 내역 숨김" : "취소 내역 보기";
  els.bookingList.textContent = "";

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
    const rest = document.createTextNode(` · ${b.customer_name} (${b.phone})`);
    info.append(strong, rest);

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

async function fetchBookings() {
  const { data, error } = await supabase
    .from(TABLE_NAME)
    .select("id, date_iso, time_slot, customer_name, phone, status, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    els.statusMsg.textContent = `불러오기 실패: ${error.message}`;
    return;
  }

  state.bookings = data || [];
  if (state.selectedDate && state.selectedSlot && isBooked(state.selectedDate, state.selectedSlot)) {
    state.selectedSlot = null;
  }
  renderSlots();
  renderBookings();
  updateFormState();
}

async function cancelBooking(id, btn) {
  btn.disabled = true;
  const { error } = await supabase
    .from(TABLE_NAME)
    .update({ status: "cancelled" })
    .eq("id", id);

  if (error) {
    els.statusMsg.textContent = `취소 실패: ${error.message}`;
    btn.disabled = false;
    return;
  }
  els.statusMsg.textContent = "예약이 취소되었습니다.";
  await fetchBookings();
}

function subscribeRealtime() {
  supabase
    .channel("quriox-reservations-live")
    .on("postgres_changes", { event: "*", schema: "public", table: TABLE_NAME }, () => {
      fetchBookings();
    })
    .subscribe();
}

function openPanel() {
  els.panel.hidden = false;
  els.panel.scrollIntoView({ behavior: "smooth", block: "start" });
}

function bindEvents() {
  els.topBookBtn.addEventListener("click", openPanel);
  els.heroBookBtn.addEventListener("click", openPanel);
  els.closePanelBtn.addEventListener("click", () => { els.panel.hidden = true; });
  els.toggleCancelledBtn.addEventListener("click", () => {
    state.showCancelled = !state.showCancelled;
    renderBookings();
  });

  [els.nameInput, els.phoneInput].forEach((input) => {
    input.addEventListener("input", () => {
      els.statusMsg.textContent = "";
      updateFormState();
    });
  });

  els.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const customerName = els.nameInput.value.trim().slice(0, 60);
    const phone = normalizePhone(els.phoneInput.value);

    if (!state.selectedDate || !state.selectedSlot || !customerName || !phone) {
      els.statusMsg.textContent = "날짜, 30분 시간, 이름, 전화번호(8자리 이상)를 확인하세요.";
      return;
    }

    state.submitting = true;
    updateFormState();

    const { error } = await supabase.from(TABLE_NAME).insert({
      date_iso: state.selectedDate,
      time_slot: state.selectedSlot,
      customer_name: customerName,
      phone,
      status: "confirmed",
    });

    state.submitting = false;

    if (error) {
      els.statusMsg.textContent =
        error.code === "23505"
          ? "방금 예약된 30분 슬롯입니다. 다른 시간을 선택하세요."
          : `저장 실패: ${error.message}`;
      await fetchBookings();
      return;
    }

    state.selectedSlot = null;
    els.nameInput.value = "";
    els.phoneInput.value = "";
    els.statusMsg.textContent = "예약이 Supabase에 저장되었습니다.";
    await fetchBookings();
  });
}

async function init() {
  runSplash();
  state.dates = buildDates(7);
  state.selectedDate = state.dates[0].iso;
  renderDates();
  bindEvents();
  await fetchBookings();
  subscribeRealtime();
}

init();