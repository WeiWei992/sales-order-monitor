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

// Get the first field that exists (handles small naming differences)
function pick(obj, keys) {
  if (!obj) return undefined;
  for (const k of keys) if (obj[k] !== undefined && obj[k] !== null) return obj[k];
  return undefined;
}

function formatMoney(n) {
  const num = Number(n);
  if (isNaN(num)) return "-";
  return "RM " + num.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatDate(d) {
  if (!d) return "-";
  const date = new Date(d);
  return isNaN(date) ? d : date.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

// Put a status into one of 3 groups for colours and dashboard counts
function statusGroup(status) {
  const s = String(status || "").toLowerCase();
  if (s.includes("cancel")) return "cancel";
  if (s.includes("invoic") || s.includes("deliver") || s.includes("complet")) return "done";
  if (s.includes("open") || s.includes("pending") || s.includes("backorder")) return "open";
  return "";
}

// Turn a list like ["A","B"] or [{id,name}] into simple {value,label} options
function toOptions(list) {
  if (!Array.isArray(list)) return [];
  return list.map((item) => {
    if (typeof item === "string") return { value: item, label: item };
    const value = pick(item, ["InventSiteId", "id", "code", "value", "status", "name"]);
    const name = pick(item, ["name", "label", "description", "SiteName"]);
    return { value, label: name && name !== value ? `${value} - ${name}` : value };
  });
}

// ===== Show / hide states =====
function showState(which) {
  ["loading", "error", "empty", "orderTable"].forEach((id) => $(id).classList.add("hidden"));
  if (which) $(which).classList.remove("hidden");
}

// ===== Load filter options from /meta =====
async function loadMeta() {
  try {
    const meta = await apiGet("/meta");
    const statuses = toOptions(pick(meta, ["statuses", "status", "salesStatuses"]));
    const sites = toOptions(pick(meta, ["sites", "site", "branches", "inventSiteIds"]));
    statuses.forEach((o) => $("statusSelect").add(new Option(o.label, o.value)));
    sites.forEach((o) => $("siteSelect").add(new Option(o.label, o.value)));
  } catch (e) {
    console.warn("Could not load filter options:", e);
  }
}

// ===== Dashboard =====
function renderDashboard(summary) {
  if (!summary) return;
  const total = pick(summary, ["totalOrders", "total", "count", "totalCount"]);
  const value = pick(summary, ["totalOrderValue", "totalValue", "orderValue", "totalAmount"]);

  // Count by status: summary may have an object like { "Open order": 10, ... }
  // or an array like [{ status, count }]
  let byStatus = pick(summary, ["byStatus", "statusCounts", "statuses", "countsByStatus"]) || {};
  if (Array.isArray(byStatus)) {
    const obj = {};
    byStatus.forEach((r) => {
      obj[pick(r, ["status", "name", "SalesStatus"])] = pick(r, ["count", "total", "orders"]);
    });
    byStatus = obj;
  }
  const groups = { open: 0, done: 0, cancel: 0 };
  Object.entries(byStatus).forEach(([status, entry]) => {
    const count = typeof entry === "object" ? pick(entry, ["count", "total", "orders"]) : entry;
    const g = statusGroup(status);
    if (g) groups[g] += Number(count) || 0;
  });

  $("cardTotal").textContent = total !== undefined ? Number(total).toLocaleString() : "-";
  $("cardOpen").textContent = groups.open.toLocaleString();
  $("cardDone").textContent = groups.done.toLocaleString();
  $("cardCancel").textContent = groups.cancel.toLocaleString();
  $("cardValue").textContent = formatMoney(value);
}

// ===== Order table =====
function renderOrders(orders) {
  const body = $("orderBody");
  body.innerHTML = "";
  orders.forEach((o) => {
    const status = pick(o, ["SalesStatus", "status", "Status"]);
    const tr = document.createElement("tr");
    const cells = [
      pick(o, ["SalesId", "salesId", "id"]),
      pick(o, ["CustomerName", "CustName", "customerName", "SalesName", "CustAccount", "customer"]),
      pick(o, ["InventSiteId", "site", "SiteId", "branch"]),
      formatDate(pick(o, ["OrderDate", "CreatedDateTime", "orderDate", "SalesDate", "createdAt"])),
      null, // status badge added below
      formatMoney(pick(o, ["Amount", "SalesAmount", "TotalAmount", "OrderValue", "amount", "LineAmount"])),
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
async function loadOrders() {
  showState("loading");
  try {
    const res = await apiGet("", {
      page: state.page,
      pageSize: PAGE_SIZE,
      q: state.q,
      site: state.site,
      status: state.status,
    });

    const orders = pick(res, ["data", "items", "orders"]) || [];
    renderDashboard(res.summary);

    // Work out total pages from whatever the API returns
    const p = res.pagination || res.meta || res;
    const totalItems = pick(p, ["total", "totalItems", "totalCount", "count"]);
    state.totalPages =
      pick(p, ["totalPages", "pages", "pageCount"]) ||
      (totalItems ? Math.max(1, Math.ceil(totalItems / PAGE_SIZE)) : 1);

    if (orders.length === 0) {
      showState("empty");
    } else {
      renderOrders(orders);
      showState("orderTable");
    }
  } catch (e) {
    console.error(e);
    $("errorText").textContent = "Could not load orders. Please check your connection and try again.";
    showState("error");
  }
  updatePager();
}

function updatePager() {
  $("pageInfo").textContent = `Page ${state.page} of ${state.totalPages}`;
  $("prevBtn").disabled = state.page <= 1;
  $("nextBtn").disabled = state.page >= state.totalPages;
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
  state = { page: 1, q: "", site: "", status: "", totalPages: 1 };
  $("searchInput").value = "";
  $("siteSelect").value = "";
  $("statusSelect").value = "";
  loadOrders();
});

$("prevBtn").addEventListener("click", () => {
  if (state.page > 1) { state.page--; loadOrders(); }
});
$("nextBtn").addEventListener("click", () => {
  if (state.page < state.totalPages) { state.page++; loadOrders(); }
});
$("retryBtn").addEventListener("click", loadOrders);

// ===== Start =====
loadMeta();
loadOrders();
