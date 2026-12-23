// ===== Settings =====
const API_URL = "https://hiring.harrisons.my/api/mock/sales-orders";
const API_KEY = "hssb-assessment-mock-2026"; // public assessment key (read-only mock API)
const PAGE_SIZE = 25;

// ===== App state =====
let state = { page: 1, q: "", site: "", status: "", totalPages: 1 };

// ===== Helpers =====
const $ = (id) => document.getElementById(id);

// Call the API with the auth header. Only GET is used.
async function apiGet(path, params = {}) {
  const url = new URL(API_URL + path);
  Object.entries(params).forEach(([k, v]) => {
    if (v !== "" && v !== null && v !== undefined) url.searchParams.set(k, v);
  });
  const res = await fetch(url, { headers: { "x-assessment-key": API_KEY } });
  if (!res.ok) throw new Error("API error " + res.status);
  return res.json();
}

function formatMoney(n) {
  const num = Number(n);
  if (isNaN(num)) return "-";
  return "RM " + num.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(d) {
  if (!d) return "-";
  const date = new Date(d);
  return isNaN(date) ? d : date.toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
    timeZone: "Asia/Kuala_Lumpur", // API dates are in UTC, so show Malaysia time
  });
}

// Put a status into one of 3 groups for the badge colours
function statusGroup(status) {
  const s = String(status || "").toLowerCase();
  if (s === "cancelled") return "cancel";
  if (s === "invoiced" || s === "delivered") return "done";
  if (s === "open order") return "open";
  return "";
}

// Fill a dropdown from a list like [{ value: "B20", count: 150 }]
function fillSelect(id, list) {
  list.forEach((item) => $(id).add(new Option(item.value, item.value)));
}

// ===== Show / hide states =====
function showState(which) {
  ["loading", "error", "empty", "orderTable"].forEach((id) => $(id).classList.add("hidden"));
  if (which) $(which).classList.remove("hidden");
}

// ===== Load filter options from /meta =====
let metaLoaded = false;
async function loadMeta() {
  if (metaLoaded) return;
  try {
    const meta = await apiGet("/meta");
    if (metaLoaded) return; // another call finished first
    fillSelect("statusSelect", meta.facets.statuses);
    fillSelect("siteSelect", meta.facets.sites);
    metaLoaded = true;
    $("filterError").classList.add("hidden");
  } catch (e) {
    console.warn("Could not load filter options:", e);
    $("filterError").classList.remove("hidden");
  }
}

// ===== Dashboard =====
// The API summary always covers all orders. It does not change with filters.
function renderDashboard(summary) {
  const completed = summary.invoiced_orders + summary.delivered_orders;
  $("cardTotal").textContent = summary.total_orders.toLocaleString();
  $("cardOpen").textContent = summary.open_orders.toLocaleString();
  $("cardDone").textContent = completed.toLocaleString();
  $("cardCancel").textContent = summary.cancelled_orders.toLocaleString();
  $("cardValue").textContent = formatMoney(summary.total_order_value);
}

// ===== Order table =====
function renderOrders(orders) {
  const body = $("orderBody");
  body.innerHTML = "";
  orders.forEach((o) => {
    const status = o.SalesStatus;
    const tr = document.createElement("tr");
    const cells = [
      o.SalesId,
      o.SalesName,
      o.InventSiteId,
      formatDate(o.CreatedDateTime1),
      null, // status badge added below
      formatMoney(o.HAR_TotalSOAmount),
    ];
    cells.forEach((text, i) => {
      const td = document.createElement("td");
      if (i === 4) {
        const span = document.createElement("span");
        span.className = "badge " + statusGroup(status);
        span.textContent = status || "-";
        td.appendChild(span);
      } else {
        td.textContent = text ?? "-"; // textContent prevents HTML injection
      }
      if (i === 5) td.className = "num";
      tr.appendChild(td);
    });
    body.appendChild(tr);
  });
}

// ===== Main load =====
let lastRequest = 0;
async function loadOrders() {
  // Number each request, so a slow old reply cannot replace a newer one
  const requestId = ++lastRequest;
  showState("loading");
  $("resultInfo").textContent = "";
  $("pager").classList.add("hidden");
  try {
    const res = await apiGet("", {
      page: state.page,
      pageSize: PAGE_SIZE,
      q: state.q,
      site: state.site,
      status: state.status,
    });
    if (requestId !== lastRequest) return;

    renderDashboard(res.summary);
    state.totalPages = res.totalPages;
    showResultInfo(res.total);

    if (res.data.length === 0) {
      showState("empty");
    } else {
      renderOrders(res.data);
      showState("orderTable");
      updatePager();
      $("pager").classList.remove("hidden");
    }
  } catch (e) {
    if (requestId !== lastRequest) return;
    console.error(e);
    $("errorText").textContent = "Could not load orders. Please check your connection and try again.";
    showState("error");
  }
}

// Example: "Showing 26–50 of 1,200 orders"
function showResultInfo(total) {
  const first = (state.page - 1) * PAGE_SIZE + 1;
  const last = Math.min(state.page * PAGE_SIZE, total); // the last page may not be full
  $("resultInfo").textContent = total === 0
    ? "0 orders found"
    : `Showing ${first.toLocaleString()}–${last.toLocaleString()} of ${total.toLocaleString()} orders`;
}

function updatePager() {
  $("pageInfo").textContent = `Page ${state.page} of ${state.totalPages}`;
  $("firstBtn").disabled = $("prevBtn").disabled = state.page <= 1;
  $("nextBtn").disabled = $("lastBtn").disabled = state.page >= state.totalPages;
}

// ===== Events =====
let searchTimer;
$("searchInput").addEventListener("input", (e) => {
  clearTimeout(searchTimer);
  // Debounce: wait until the user stops typing for 400 ms
  searchTimer = setTimeout(() => {
    state.q = e.target.value.trim();
    state.page = 1;
    loadOrders();
  }, 400);
});

$("siteSelect").addEventListener("change", (e) => {
  state.site = e.target.value;
  state.page = 1;
  loadOrders();
});

$("statusSelect").addEventListener("change", (e) => {
  state.status = e.target.value;
  state.page = 1;
  loadOrders();
});

$("resetBtn").addEventListener("click", () => {
  clearTimeout(searchTimer); // cancel a search that has not started yet
  state = { page: 1, q: "", site: "", status: "", totalPages: 1 };
  $("searchInput").value = "";
  $("siteSelect").value = "";
  $("statusSelect").value = "";
  loadOrders();
});

$("firstBtn").addEventListener("click", () => {
  state.page = 1;
  loadOrders();
});
$("prevBtn").addEventListener("click", () => {
  if (state.page > 1) { state.page--; loadOrders(); }
});
$("nextBtn").addEventListener("click", () => {
  if (state.page < state.totalPages) { state.page++; loadOrders(); }
});
$("lastBtn").addEventListener("click", () => {
  state.page = state.totalPages;
  loadOrders();
});
$("retryBtn").addEventListener("click", () => {
  loadMeta();
  loadOrders();
});
$("filterRetryBtn").addEventListener("click", loadMeta);

// ===== Start =====
loadMeta();
loadOrders();
