const STORAGE_KEY = "fwmedical-management-v1";
const DEFAULT_QUOTE_COMPANY_LINE = "富旺國際有限公司　Tel：04-7359288　Fax：04-7356669　E-mail：y0978550699@yahoo.com.tw";
const DEFAULT_PO_COMPANY_LINE = "通訊地址：508彰化縣和美郵政51號信箱　電話：04-7359288　傳真：04-7356669　統編：53471887";
const state = {
  categories: [],
  products: [],
  customers: [],
  orders: [],
  quotations: [],
  purchaseOrders: [],
  quoteDraft: null,
  purchaseOrderDraft: null,
  view: "dashboard",
  editing: null,
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const money = (value) =>
  new Intl.NumberFormat("zh-TW", { style: "currency", currency: "TWD", maximumFractionDigits: 0 }).format(value || 0);
const today = () => new Date().toISOString().slice(0, 10);
const uid = (prefix) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }[char]));

async function boot() {
  $("#todayLabel").textContent = new Intl.DateTimeFormat("zh-TW", {
    dateStyle: "medium",
    timeZone: "Asia/Taipei",
  }).format(new Date());

  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    Object.assign(state, JSON.parse(saved));
    migrateVendorFields();
    state.purchaseOrders = state.purchaseOrders || [];
    state.quotations = state.quotations || [];
    save();
  } else {
    await loadSeedData();
    save();
  }

  initOverviewReportControls();
  bindEvents();
  render();
}

async function loadSeedData() {
  const seed = window.FW_SEED_DATA || (await fetch("products-scraped.json").then((response) => response.json()));
  state.categories = seed.categories;
  state.products = seed.products.map((product, index) => ({
    ...product,
    sku: `FW-${product.categoryId.slice(-3)}-${String(index + 1).padStart(4, "0")}`,
    stock: 3 + ((index * 7) % 28),
    safetyStock: 5 + (index % 6),
    cost: 0,
    price: defaultPrice(product.name, index),
    location: ["A區", "B區", "展示區", "待確認"][index % 4],
    status: "正常",
    note: "",
  }));
  state.customers = [
    {
      id: "CUS-001",
      name: "彰化市立醫院",
      type: "醫院",
      mainCategory: "醫院",
      subCategory: "區域醫院",
      contact: "採購組",
      phone: "04-0000-0000",
      email: "",
      taxId: "",
      address: "彰化縣",
      note: "範例廠商，可自行修改。",
    },
    {
      id: "CUS-002",
      name: "和美長照中心",
      type: "長照機構",
      mainCategory: "醫院",
      subCategory: "長照機構",
      contact: "陳主任",
      phone: "04-1111-1111",
      email: "",
      taxId: "",
      address: "彰化縣和美鎮",
      note: "",
    },
  ];
  state.orders = [
    {
      id: "ORD-20260612-001",
      customerId: "CUS-001",
      customerName: "彰化市立醫院",
      date: today(),
      status: "處理中",
      lines: [
        { productId: state.products[0]?.id, name: state.products[0]?.name, qty: 1, price: state.products[0]?.price || 0 },
        { productId: state.products[10]?.id, name: state.products[10]?.name, qty: 2, price: state.products[10]?.price || 0 },
      ],
      note: "範例訂單。",
    },
  ];
  state.purchaseOrders = [];
  state.quotations = [];
}

function migrateVendorFields() {
  state.customers = (state.customers || []).map((customer) => ({
    ...customer,
    mainCategory: customer.mainCategory || customer.type || "未分類",
    subCategory: customer.subCategory || "",
    area: customer.area || customer.subCategory || "",
    postalCode: customer.postalCode || "",
    phone2: customer.phone2 || "",
    fax: customer.fax || "",
    mobile: customer.mobile || "",
    type: customer.type || customer.mainCategory || "未分類",
  }));
}

function defaultPrice(name, index) {
  if (name.includes("床")) return 78000 + (index % 8) * 6000;
  if (name.includes("磅秤") || name.includes("體重")) return 52000 + (index % 7) * 4500;
  if (name.includes("車")) return 18000 + (index % 9) * 2800;
  if (name.includes("防護") || name.includes("隔離")) return 350 + (index % 6) * 120;
  return 12000 + (index % 10) * 1600;
}

function bindEvents() {
  $$(".nav-btn").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.view)));
  $$("[data-view-jump]").forEach((button) => button.addEventListener("click", () => switchView(button.dataset.viewJump)));
  $("#productSearch").addEventListener("input", renderInventory);
  $("#categoryFilter").addEventListener("change", renderInventory);
  $("#customerSearch").addEventListener("input", renderCustomers);
  $("#vendorMainFilter").addEventListener("change", () => {
    renderVendorFilterOptions();
    renderCustomers();
  });
  $("#vendorSubFilter").addEventListener("change", renderCustomers);
  $("#orderSearch").addEventListener("input", renderOrders);
  $("#orderStatusFilter").addEventListener("change", renderOrders);
  $("#quotationSearch").addEventListener("input", renderQuotations);
  $("#purchaseOrderSearch").addEventListener("input", renderPurchaseOrders);
  $("#overviewSearch")?.addEventListener("input", renderOverview);
  $("#overviewReportType")?.addEventListener("change", () => {
    syncOverviewReportControls();
    renderOverview();
  });
  $("#overviewMonth")?.addEventListener("change", renderOverview);
  $("#overviewYear")?.addEventListener("input", renderOverview);
  $("#downloadOverviewPdf")?.addEventListener("click", downloadOverviewPdf);
  $("#downloadOverviewExcel")?.addEventListener("click", downloadOverviewExcel);
  bindDocumentBuilders();
  $("#newProduct")?.addEventListener("click", () => openProductEditor());
  $("#newCustomer")?.addEventListener("click", () => openCustomerEditor());
  $("#newOrder")?.addEventListener("click", () => openOrderEditor());
  $("#newQuotation")?.addEventListener("click", () => openQuotationEditor());
  $("#newPurchaseOrder")?.addEventListener("click", () => openPurchaseOrderEditor());
  $("#importInstrumentVendors")?.addEventListener("click", importInstrumentVendors);
  $("#closeDialog")?.addEventListener("click", closeDialog);
  $("#cancelDialog")?.addEventListener("click", closeDialog);
  $("#editorForm")?.addEventListener("submit", submitEditor);
  $("#deleteRecord")?.addEventListener("click", deleteEditingRecord);
  $("#exportData")?.addEventListener("click", exportData);
  $("#importData")?.addEventListener("change", importData);
  $("#resetData")?.addEventListener("click", resetData);
}

function save() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      categories: state.categories,
      products: state.products,
      customers: state.customers,
      orders: state.orders,
      quotations: state.quotations,
      purchaseOrders: state.purchaseOrders,
    }),
  );
}

function switchView(view) {
  state.view = view;
  render();
}

function render() {
  $$(".view").forEach((view) => view.classList.toggle("active-view", view.id === state.view));
  $$(".nav-btn").forEach((button) => button.classList.toggle("active", button.dataset.view === state.view));
  const titles = {
    overview: ["財務總覽", "彙整出貨售價、進貨成本、毛利率、估價單與運費項目。"],
    dashboard: ["總覽", "追蹤庫存警示、廠商數與訂單狀態。"],
    inventory: ["庫存管理", "管理產品、庫存量、安全庫存與倉位，低庫存會明顯提醒。"],
    customers: ["廠商管理", "建立醫院、儀器行、長照機構等廠商資料，可自訂大分類與小分類。"],
    orders: ["訂單管理", "建立詢價、報價、出貨與完成狀態的訂單。"],
    quotations: ["估價單", "建立接近現有 Excel 版面的估價單，可列印與下載 PDF。"],
    purchaseOrders: ["訂購單", "建立可列印與留存收發章圖片的訂購單。"],
  };
  $("#pageTitle").textContent = titles[state.view][0];
  $("#pageSubtitle").textContent = titles[state.view][1];
  renderCategoryOptions();
  renderVendorFilterOptions();
  renderDashboard();
  renderOverview();
  renderInventory();
  renderCustomers();
  renderOrders();
  renderQuotations();
  renderPurchaseOrders();
  renderDocumentBuilders();
}

function renderCategoryOptions() {
  const select = $("#categoryFilter");
  const current = select.value;
  select.innerHTML = `<option value="">全部分類</option>${state.categories
    .map((category) => `<option value="${escapeHtml(category.name)}">${escapeHtml(category.name)}</option>`)
    .join("")}`;
  select.value = current;
}

function renderVendorFilterOptions() {
  const mainSelect = $("#vendorMainFilter");
  const subSelect = $("#vendorSubFilter");
  if (!mainSelect || !subSelect) return;
  const currentMain = mainSelect.value;
  const currentSub = subSelect.value;
  const mainOptions = [...new Set(state.customers.map(vendorMainCategory).filter(Boolean))].sort();
  mainSelect.innerHTML = `<option value="">全部大分類</option>${mainOptions.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`).join("")}`;
  mainSelect.value = mainOptions.includes(currentMain) ? currentMain : "";
  const subOptions = [
    ...new Set(
      state.customers
        .filter((customer) => !mainSelect.value || vendorMainCategory(customer) === mainSelect.value)
        .map(vendorSubCategory)
        .filter(Boolean),
    ),
  ].sort();
  subSelect.innerHTML = `<option value="">全部小分類</option>${subOptions.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`).join("")}`;
  subSelect.value = subOptions.includes(currentSub) ? currentSub : "";
}

function renderDashboard() {
  const lowStock = state.products.filter((product) => Number(product.stock) <= Number(product.safetyStock));
  const month = today().slice(0, 7);
  const revenue = state.orders
    .filter((order) => order.date?.slice(0, 7) === month && order.status !== "取消")
    .reduce((sum, order) => sum + orderTotal(order), 0);
  $("#metricProducts").textContent = state.products.length;
  $("#metricLowStock").textContent = lowStock.length;
  $("#metricLowStock").closest(".metric").classList.toggle("alert", lowStock.length > 0);
  $("#metricCustomers").textContent = state.customers.length;
  $("#metricRevenue").textContent = money(revenue);
  $("#pendingOrders").innerHTML = compactOrders(state.orders.filter((order) => !["已完成", "取消"].includes(order.status)).slice(0, 6));
  $("#lowStockList").innerHTML = lowStock
    .slice(0, 7)
    .map(
      (product) => `<div class="compact-item stock-alert"><span>${escapeHtml(product.name)}</span><strong>⚠ ${product.stock}/${product.safetyStock}</strong></div>`,
    )
    .join("") || emptyState();
}

function renderOverview() {
  if (!$("#overview")) return;
  syncOverviewReportControls();
  const criteria = overviewReportCriteria();
  const query = ($("#overviewSearch")?.value || "").trim().toLowerCase();
  const summary = buildOverviewSummary(criteria, query);

  setText("overviewSalesAmount", money(summary.salesAmount));
  setText("overviewSalesCost", money(summary.salesCost));
  setText("overviewGrossProfit", money(summary.grossProfit));
  setText("overviewGrossMargin", `${summary.grossMargin.toFixed(1)}%`);
  setText("overviewPurchaseAmount", money(summary.purchaseAmount));
  setText("overviewQuoteAmount", money(summary.quoteAmount));
  setText("overviewFreightAmount", money(summary.freightAmount));
  setText("overviewInventoryValue", money(summary.inventoryValue));
  setText("overviewRangeLabel", summary.rangeLabel);

  $("#overviewProductRows").innerHTML =
    summary.products
      .map(
        (item) => `
          <tr>
            <td>
              <strong>${escapeHtml(item.name)}</strong>
              <span class="muted">${escapeHtml(item.category || "")}</span>
            </td>
            <td>${item.salesQty}</td>
            <td>${money(item.salesAmount)}</td>
            <td>${money(item.salesCost)}</td>
            <td class="${item.grossProfit < 0 ? "negative-amount" : "positive-amount"}">${money(item.grossProfit)}</td>
            <td>${formatPercent(item.grossMargin)}</td>
            <td>${item.purchaseQty}</td>
            <td>${money(item.purchaseAmount)}</td>
            <td>${money(item.freightAmount)}</td>
          </tr>`,
      )
      .join("") || `<tr><td colspan="9">${emptyState()}</td></tr>`;

  $("#overviewCustomerRows").innerHTML = overviewRankList(summary.customers, "salesAmount");
  $("#overviewVendorRows").innerHTML = overviewRankList(summary.vendors, "purchaseAmount");
}

function initOverviewReportControls() {
  const monthInput = $("#overviewMonth");
  const yearInput = $("#overviewYear");
  const current = today();
  if (monthInput && !monthInput.value) monthInput.value = current.slice(0, 7);
  if (yearInput && !yearInput.value) yearInput.value = current.slice(0, 4);
  syncOverviewReportControls();
}

function syncOverviewReportControls() {
  const type = $("#overviewReportType")?.value || "month";
  $("#overviewMonth")?.classList.toggle("hidden-control", type !== "month");
  $("#overviewYear")?.classList.toggle("hidden-control", type !== "year");
}

function overviewReportCriteria() {
  const type = $("#overviewReportType")?.value || "month";
  if (type === "year") {
    const year = $("#overviewYear")?.value || today().slice(0, 4);
    return { type, year };
  }
  const month = $("#overviewMonth")?.value || today().slice(0, 7);
  return { type: "month", month };
}

function buildOverviewSummary(criteria = overviewReportCriteria(), query = "") {
  const range = overviewDateRange(criteria);
  const products = new Map();
  const customers = new Map();
  const vendors = new Map();

  const ensureProduct = (line) => {
    const product = findOverviewProduct(line);
    const key = product?.id || line.productId || line.name || "未命名產品";
    if (!products.has(key)) {
      products.set(key, {
        key,
        name: product?.name || line.name || "未命名產品",
        category: product?.category || line.category || "",
        salesQty: 0,
        salesAmount: 0,
        salesCost: 0,
        grossProfit: 0,
        grossMargin: 0,
        purchaseQty: 0,
        purchaseAmount: 0,
        freightAmount: 0,
      });
    }
    return products.get(key);
  };

  const orders = state.orders.filter((order) => isInOverviewRange(order.date, range) && !isCanceled(order));
  orders.forEach((order) => {
    const total = orderTotal(order);
    const freight = documentFreight(order);
    addRank(customers, order.customerName || "未填客戶", total, "salesAmount", freight);
    (order.lines || []).forEach((line) => {
      const row = ensureProduct(line);
      const qty = Number(line.qty || 0);
      const amount = qty * Number(line.price || 0);
      const cost = overviewLineCost(line);
      const allocatedFreight = lineFreight(line) + allocateFreight(amount, total, freight);
      row.salesQty += qty;
      row.salesAmount += amount;
      row.salesCost += cost;
      row.freightAmount += allocatedFreight;
    });
  });

  const purchaseOrders = state.purchaseOrders.filter((order) => isInOverviewRange(order.date, range) && !isCanceled(order));
  purchaseOrders.forEach((order) => {
    const total = purchaseOrderTotal(order);
    const freight = documentFreight(order);
    addRank(vendors, order.vendorName || "未填廠商", total, "purchaseAmount", freight);
    (order.lines || []).forEach((line) => {
      const row = ensureProduct(line);
      const qty = Number(line.qty || 0);
      const amount = qty * Number(line.price || 0);
      const allocatedFreight = lineFreight(line) + allocateFreight(amount, total, freight);
      row.purchaseQty += qty;
      row.purchaseAmount += amount;
      row.freightAmount += allocatedFreight;
    });
  });

  products.forEach((row) => {
    row.grossProfit = row.salesAmount - row.salesCost;
    row.grossMargin = row.salesAmount ? (row.grossProfit / row.salesAmount) * 100 : 0;
  });

  const quotations = state.quotations.filter((quote) => isInOverviewRange(quote.date, range) && !isCanceled(quote));
  const quoteAmount = quotations.reduce((sum, quote) => sum + documentTotal(quote), 0);
  const quoteFreight = quotations.reduce((sum, quote) => sum + documentFreight(quote), 0);
  const productRows = [...products.values()].filter((row) =>
    [row.name, row.category].join(" ").toLowerCase().includes(query),
  );

  return {
    rangeLabel: range.label,
    filenameKey: range.filenameKey,
    products: productRows.sort((a, b) => b.salesAmount + b.purchaseAmount - (a.salesAmount + a.purchaseAmount)),
    customers: [...customers.values()]
      .filter((row) => row.name.toLowerCase().includes(query))
      .sort((a, b) => b.salesAmount - a.salesAmount)
      .slice(0, 8),
    vendors: [...vendors.values()]
      .filter((row) => row.name.toLowerCase().includes(query))
      .sort((a, b) => b.purchaseAmount - a.purchaseAmount)
      .slice(0, 8),
    salesAmount: orders.reduce((sum, order) => sum + orderTotal(order), 0),
    salesCost: [...products.values()].reduce((sum, row) => sum + row.salesCost, 0),
    purchaseAmount: purchaseOrders.reduce((sum, order) => sum + purchaseOrderTotal(order), 0),
    quoteAmount,
    freightAmount:
      orders.reduce((sum, order) => sum + documentFreight(order), 0) +
      purchaseOrders.reduce((sum, order) => sum + documentFreight(order), 0) +
      quoteFreight,
    inventoryValue: state.products.reduce((sum, product) => sum + Number(product.stock || 0) * Number(product.cost || 0), 0),
    get grossProfit() {
      return this.salesAmount - this.salesCost;
    },
    get grossMargin() {
      return this.salesAmount ? (this.grossProfit / this.salesAmount) * 100 : 0;
    },
  };
}

function overviewDateRange(criteria = {}) {
  if (criteria.type === "year") {
    const year = String(criteria.year || today().slice(0, 4));
    return { start: `${year}-01-01`, end: `${year}-12-31`, label: `${year} 年報`, filenameKey: `${year}` };
  }
  const month = String(criteria.month || today().slice(0, 7));
  const [year, monthNumber] = month.split("-");
  const lastDay = new Date(Number(year), Number(monthNumber), 0).getDate();
  return {
    start: `${month}-01`,
    end: `${month}-${String(lastDay).padStart(2, "0")}`,
    label: `${year} 年 ${Number(monthNumber)} 月報`,
    filenameKey: month,
  };
}

function isInOverviewRange(date, range) {
  if (!range.start || !date) return true;
  const value = String(date).slice(0, 10);
  return value >= range.start && value <= range.end;
}

function isCanceled(record = {}) {
  const status = String(record.status || "").toLowerCase();
  return status.includes("取消") || status.includes("cancel") || status === "??";
}

function findOverviewProduct(line = {}) {
  return (
    state.products.find((product) => product.id === line.productId) ||
    state.products.find((product) => product.name === line.name) ||
    null
  );
}

function overviewLineCost(line = {}) {
  const qty = Number(line.qty || 0);
  const explicitCost = Number(line.cost || line.unitCost || 0);
  const productCost = Number(findOverviewProduct(line)?.cost || 0);
  return qty * (explicitCost || productCost);
}

function documentFreight(record = {}) {
  return ["freight", "shipping", "shippingFee", "deliveryFee", "transportFee", "otherFee"].reduce(
    (sum, key) => sum + Number(record[key] || 0),
    0,
  );
}

function lineFreight(line = {}) {
  return ["freight", "shipping", "shippingFee", "deliveryFee", "transportFee"].reduce((sum, key) => sum + Number(line[key] || 0), 0);
}

function allocateFreight(amount, total, freight) {
  if (!total || !freight) return 0;
  return (amount / total) * freight;
}

function addRank(map, name, amount, field, freight = 0) {
  if (!map.has(name)) map.set(name, { name, salesAmount: 0, purchaseAmount: 0, freightAmount: 0 });
  const row = map.get(name);
  row[field] += Number(amount || 0);
  row.freightAmount += Number(freight || 0);
}

function overviewRankList(rows, field) {
  return (
    rows
      .map(
        (row) => `
          <div class="compact-item overview-rank-item">
            <span>${escapeHtml(row.name)}<br><small class="muted">運費 ${money(row.freightAmount)}</small></span>
            <strong>${money(row[field])}</strong>
          </div>`,
      )
      .join("") || emptyState()
  );
}

function formatPercent(value) {
  return `${Number(value || 0).toFixed(1)}%`;
}

function setText(id, value) {
  const element = $(`#${id}`);
  if (element) element.textContent = value;
}

function currentOverviewSummary() {
  const criteria = overviewReportCriteria();
  const query = ($("#overviewSearch")?.value || "").trim().toLowerCase();
  return buildOverviewSummary(criteria, query);
}

function downloadOverviewPdf() {
  const summary = currentOverviewSummary();
  const html = printableOverviewReport(summary);
  const filename = `富旺國際醫療-${summary.filenameKey}-財務報表.pdf`;
  if (window.html2pdf) {
    exportHtmlToPdf(html, filename);
    return;
  }
  const printWindow = window.open("", "_blank");
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${summary.rangeLabel}</title></head><body>${html}</body></html>`);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function downloadOverviewExcel() {
  const summary = currentOverviewSummary();
  const workbook = overviewWorkbookXml(summary);
  const blob = new Blob([workbook], { type: "application/vnd.ms-excel;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `富旺國際醫療-${summary.filenameKey}-財務報表.xls`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function printableOverviewReport(summary) {
  const metrics = [
    ["出貨售價總額", money(summary.salesAmount)],
    ["出貨成本總額", money(summary.salesCost)],
    ["毛利", money(summary.grossProfit)],
    ["毛利率", `${summary.grossMargin.toFixed(1)}%`],
    ["進貨金額", money(summary.purchaseAmount)],
    ["估價單金額", money(summary.quoteAmount)],
    ["運費 / 其他費用", money(summary.freightAmount)],
    ["庫存成本估值", money(summary.inventoryValue)],
  ];
  return `<section class="overview-report-sheet">
    <div class="overview-report-brand">
      <div class="logo-card"><img src="assets/fw-logo.png" alt="富旺國際醫療"></div>
      <div>
        <h1>財務總覽報表</h1>
        <p>${escapeHtml(summary.rangeLabel)}｜匯出日期 ${escapeHtml(today())}</p>
      </div>
    </div>
    <div class="overview-report-metrics">
      ${metrics.map(([label, value]) => `<div><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}
    </div>
    <h2>產品進出貨明細</h2>
    <table>
      <thead><tr><th>產品</th><th>出貨數量</th><th>售價</th><th>成本</th><th>毛利</th><th>毛利率</th><th>進貨數量</th><th>進貨金額</th><th>運費</th></tr></thead>
      <tbody>${summary.products.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${item.salesQty}</td><td>${money(item.salesAmount)}</td><td>${money(item.salesCost)}</td><td>${money(item.grossProfit)}</td><td>${formatPercent(item.grossMargin)}</td><td>${item.purchaseQty}</td><td>${money(item.purchaseAmount)}</td><td>${money(item.freightAmount)}</td></tr>`).join("") || `<tr><td colspan="9">沒有符合條件的資料</td></tr>`}</tbody>
    </table>
    <div class="overview-report-columns">
      <div>
        <h2>客戶銷售排行</h2>
        <table>
          <thead><tr><th>客戶</th><th>銷售金額</th><th>運費</th></tr></thead>
          <tbody>${summary.customers.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${money(item.salesAmount)}</td><td>${money(item.freightAmount)}</td></tr>`).join("") || `<tr><td colspan="3">沒有符合條件的資料</td></tr>`}</tbody>
        </table>
      </div>
      <div>
        <h2>廠商進貨排行</h2>
        <table>
          <thead><tr><th>廠商</th><th>進貨金額</th><th>運費</th></tr></thead>
          <tbody>${summary.vendors.map((item) => `<tr><td>${escapeHtml(item.name)}</td><td>${money(item.purchaseAmount)}</td><td>${money(item.freightAmount)}</td></tr>`).join("") || `<tr><td colspan="3">沒有符合條件的資料</td></tr>`}</tbody>
        </table>
      </div>
    </div>
  </section>`;
}

function overviewWorkbookXml(summary) {
  const summaryRows = [
    ["報表期間", summary.rangeLabel],
    ["匯出日期", today()],
    ["出貨售價總額", summary.salesAmount],
    ["出貨成本總額", summary.salesCost],
    ["毛利", summary.grossProfit],
    ["毛利率", `${summary.grossMargin.toFixed(1)}%`],
    ["進貨金額", summary.purchaseAmount],
    ["估價單金額", summary.quoteAmount],
    ["運費 / 其他費用", summary.freightAmount],
    ["庫存成本估值", summary.inventoryValue],
  ];
  const productRows = [
    ["產品", "分類", "出貨數量", "售價", "成本", "毛利", "毛利率", "進貨數量", "進貨金額", "運費"],
    ...summary.products.map((item) => [
      item.name,
      item.category,
      item.salesQty,
      item.salesAmount,
      item.salesCost,
      item.grossProfit,
      `${item.grossMargin.toFixed(1)}%`,
      item.purchaseQty,
      item.purchaseAmount,
      item.freightAmount,
    ]),
  ];
  const customerRows = [["客戶", "銷售金額", "運費"], ...summary.customers.map((item) => [item.name, item.salesAmount, item.freightAmount])];
  const vendorRows = [["廠商", "進貨金額", "運費"], ...summary.vendors.map((item) => [item.name, item.purchaseAmount, item.freightAmount])];
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Title"><Font ss:Bold="1" ss:Size="16" ss:Color="#0a4548"/><Interior ss:Color="#eef8f7" ss:Pattern="Solid"/></Style>
    <Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#ffffff"/><Interior ss:Color="#15383b" ss:Pattern="Solid"/></Style>
    <Style ss:ID="Money"><NumberFormat ss:Format="&quot;$&quot;#,##0"/></Style>
    <Style ss:ID="Text"><Alignment ss:Vertical="Center"/></Style>
  </Styles>
  ${worksheetXml("摘要", [["富旺國際醫療財務總覽報表"], ...summaryRows], 1)}
  ${worksheetXml("產品明細", productRows)}
  ${worksheetXml("客戶排行", customerRows)}
  ${worksheetXml("廠商排行", vendorRows)}
</Workbook>`;
}

function worksheetXml(name, rows, titleRows = 0) {
  return `<Worksheet ss:Name="${xmlEscape(name)}"><Table>
    ${rows.map((row, rowIndex) => `<Row>${row.map((cell, index) => cellXml(cell, rowIndex < titleRows, rowIndex === titleRows && titleRows > 0 ? false : rowIndex === 0 && !titleRows, index)).join("")}</Row>`).join("")}
  </Table></Worksheet>`;
}

function cellXml(value, isTitle = false, isHeader = false, index = 0) {
  const isNumber = typeof value === "number" && Number.isFinite(value);
  const style = isTitle ? "Title" : isHeader ? "Header" : "Text";
  const type = isNumber ? "Number" : "String";
  return `<Cell ss:StyleID="${style}"><Data ss:Type="${type}">${xmlEscape(value)}</Data></Cell>`;
}

function xmlEscape(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[char]));
}

function compactOrders(orders) {
  return (
    orders
      .map(
        (order) =>
          `<div class="compact-item"><span>${escapeHtml(order.id)}<br><small class="muted">${escapeHtml(order.customerName)}</small></span><strong>${escapeHtml(order.status)}</strong></div>`,
      )
      .join("") || emptyState()
  );
}

function renderInventory() {
  const query = $("#productSearch").value.trim().toLowerCase();
  const category = $("#categoryFilter").value;
  const rows = state.products
    .filter((product) => !category || product.category === category)
    .filter((product) => [product.name, product.category, product.sku].join(" ").toLowerCase().includes(query))
    .map(
      (product) => `
        <tr class="${Number(product.stock) <= Number(product.safetyStock) ? "low-stock-row" : ""}">
          <td>
            <div class="product-cell">
              <img src="${escapeHtml(product.image)}" alt="">
              <div>
                <strong>${escapeHtml(product.name)}</strong>
                <span class="muted">廠牌型號：${escapeHtml(product.sku || product.id)} · 來源資料：${escapeHtml(product.id)}</span>
              </div>
            </div>
          </td>
          <td>${escapeHtml(product.category)}</td>
          <td><strong>${product.stock}</strong></td>
          <td>${product.safetyStock}</td>
          <td>${escapeHtml(product.location || "")}</td>
          <td>${stockBadge(product)}</td>
          <td>
            <div class="row-actions">
              <button data-adjust="${escapeHtml(product.id)}">調整</button>
              <button data-edit-product="${escapeHtml(product.id)}">編輯</button>
            </div>
          </td>
        </tr>`,
    )
    .join("");
  $("#productRows").innerHTML = rows || `<tr><td colspan="7">${emptyState()}</td></tr>`;
  $$("[data-edit-product]").forEach((button) =>
    button.addEventListener("click", () => openProductEditor(state.products.find((product) => product.id === button.dataset.editProduct))),
  );
  $$("[data-adjust]").forEach((button) =>
    button.addEventListener("click", () => openStockAdjuster(state.products.find((product) => product.id === button.dataset.adjust))),
  );
}

function stockBadge(product) {
  if (Number(product.stock) <= Number(product.safetyStock)) return `<span class="badge low">⚠ 低庫存：請補貨</span>`;
  return `<span class="badge ok">${escapeHtml(product.status || "正常")}</span>`;
}

function renderCustomers() {
  const query = $("#customerSearch").value.trim().toLowerCase();
  const mainFilter = $("#vendorMainFilter").value;
  const subFilter = $("#vendorSubFilter").value;
  const cards = state.customers
    .filter((customer) => !mainFilter || vendorMainCategory(customer) === mainFilter)
    .filter((customer) => !subFilter || vendorSubCategory(customer) === subFilter)
    .filter((customer) =>
      [customer.name, customer.contact, customer.phone, vendorMainCategory(customer), vendorSubCategory(customer)]
        .join(" ")
        .toLowerCase()
        .includes(query),
    )
    .map(
      (customer) => `
        <article class="customer-card">
          <div>
            <strong>${escapeHtml(customer.name)}</strong>
            <span class="badge">${escapeHtml(vendorMainCategory(customer))}</span>
            ${vendorSubCategory(customer) ? `<span class="badge">${escapeHtml(vendorSubCategory(customer))}</span>` : ""}
          </div>
          <div class="customer-meta">
            <span>聯絡人：${escapeHtml(customer.contact || "-")}</span>
            <span>電話：${escapeHtml([customer.phone, customer.phone2].filter(Boolean).join(" / ") || "-")}</span>
            <span>傳真：${escapeHtml(customer.fax || "-")}　行動：${escapeHtml(customer.mobile || "-")}</span>
            <span>地址：${escapeHtml(customer.address || "-")}</span>
            <span>Email：${escapeHtml(customer.email || "-")}</span>
            <span class="muted">${escapeHtml(customer.note || "")}</span>
          </div>
          <div class="row-actions">
            <button data-edit-customer="${escapeHtml(customer.id)}">編輯</button>
          </div>
        </article>`,
    )
    .join("");
  $("#customerGrid").innerHTML = cards || emptyState();
  $$("[data-edit-customer]").forEach((button) =>
    button.addEventListener("click", () => openCustomerEditor(state.customers.find((customer) => customer.id === button.dataset.editCustomer))),
  );
}

function vendorMainCategory(customer) {
  return customer.mainCategory || customer.type || "未分類";
}

function vendorSubCategory(customer) {
  return customer.subCategory || "";
}

function renderOrders() {
  const query = $("#orderSearch").value.trim().toLowerCase();
  const status = $("#orderStatusFilter").value;
  const cards = state.orders
    .filter((order) => !status || order.status === status)
    .filter((order) => [order.id, order.customerName, order.status].join(" ").toLowerCase().includes(query))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map(
      (order) => `
        <article class="order-card">
          <div class="order-title">
            <div>
              <strong>${escapeHtml(order.id)}</strong>
              <span class="muted">${escapeHtml(order.customerName)} · ${escapeHtml(order.date)}</span>
            </div>
            <span class="badge">${escapeHtml(order.status)}</span>
          </div>
          <div class="order-lines">
            ${order.lines
              .map(
                (line) =>
                  `<div class="order-line"><span>${escapeHtml(line.name)}</span><span>x ${line.qty}</span><span>${money(line.qty * line.price)}</span></div>`,
              )
              .join("")}
          </div>
          <div class="order-total"><span>合計</span><span>${money(orderTotal(order))}</span></div>
          <div class="row-actions">
            <button data-edit-order="${escapeHtml(order.id)}">編輯</button>
          </div>
        </article>`,
    )
    .join("");
  $("#orderList").innerHTML = cards || emptyState();
  $$("[data-edit-order]").forEach((button) =>
    button.addEventListener("click", () => openOrderEditor(state.orders.find((order) => order.id === button.dataset.editOrder))),
  );
}

function renderQuotations() {
  const query = $("#quotationSearch").value.trim().toLowerCase();
  const cards = state.quotations
    .filter((quote) => [quote.id, quote.customerName, quote.attn, quote.status, ...quote.lines.map((line) => line.name)].join(" ").toLowerCase().includes(query))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map(
      (quote) => `
        <article class="order-card">
          <div class="order-title">
            <div>
              <strong>${escapeHtml(quote.id)}</strong>
              <span class="muted">${escapeHtml(quote.customerName || "-")} · ${escapeHtml(quote.date)}</span>
            </div>
            <span class="badge">${escapeHtml(quote.status || "草稿")}</span>
          </div>
          <div class="order-meta"><span>ATTN：${escapeHtml(quote.attn || "-")}</span><span>${escapeHtml(quote.tel || "")}</span></div>
          <div class="order-lines">
            ${quote.lines
              .map((line) => `<div class="order-line"><span>${escapeHtml(line.name)}</span><span>x ${line.qty}</span><span>${money(line.qty * line.price)}</span></div>`)
              .join("")}
          </div>
          <div class="order-total"><span>總金額</span><span>${money(documentTotal(quote))}</span></div>
          <div class="row-actions">
            <button data-print-quote="${escapeHtml(quote.id)}">列印</button>
            <button data-pdf-quote="${escapeHtml(quote.id)}">下載PDF</button>
            <button data-edit-quote="${escapeHtml(quote.id)}">編輯</button>
          </div>
        </article>`,
    )
    .join("");
  $("#quotationList").innerHTML = cards || emptyState();
  $$("[data-edit-quote]").forEach((button) => button.addEventListener("click", () => openQuotationEditor(state.quotations.find((quote) => quote.id === button.dataset.editQuote))));
  $$("[data-print-quote]").forEach((button) => button.addEventListener("click", () => printDocument("quotation", button.dataset.printQuote)));
  $$("[data-pdf-quote]").forEach((button) => button.addEventListener("click", () => downloadDocumentPdf("quotation", button.dataset.pdfQuote)));
}

function renderPurchaseOrders() {
  const query = $("#purchaseOrderSearch").value.trim().toLowerCase();
  const cards = state.purchaseOrders
    .filter((order) => [order.id, order.vendorName, order.mainCategory, order.subCategory, order.status, ...order.lines.map((line) => line.name)].join(" ").toLowerCase().includes(query))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map(
      (order) => `
        <article class="order-card">
          <div class="order-title">
            <div>
              <strong>${escapeHtml(order.id)}</strong>
              <span class="muted">${escapeHtml(order.vendorName || "-")} · ${escapeHtml(order.date)}</span>
            </div>
            <span class="badge">${escapeHtml(order.status || "草稿")}</span>
          </div>
          <div class="order-meta">
            <span>${escapeHtml(order.mainCategory || "未分類")} / ${escapeHtml(order.subCategory || "未分類")}</span>
            <span>${escapeHtml(order.contact || "")} ${escapeHtml(order.phone || "")}</span>
          </div>
          <div class="order-lines">
            ${order.lines
              .map(
                (line) =>
                  `<div class="order-line"><span>${escapeHtml(line.name)}</span><span>x ${line.qty}</span><span>${money(line.qty * line.price)}</span></div>`,
              )
              .join("")}
          </div>
          <div class="order-total"><span>總金額</span><span>${money(purchaseOrderTotal(order))}</span></div>
          <div class="row-actions">
            ${order.stampDataUrl ? `<a class="stamp-link" href="${order.stampDataUrl}" target="_blank" rel="noopener">查看收發章</a>` : ""}
            <button data-print-po="${escapeHtml(order.id)}">列印</button>
            <button data-pdf-po="${escapeHtml(order.id)}">下載PDF</button>
            <button data-edit-purchase-order="${escapeHtml(order.id)}">編輯</button>
          </div>
        </article>`,
    )
    .join("");
  $("#purchaseOrderList").innerHTML = cards || emptyState();
  $$("[data-edit-purchase-order]").forEach((button) =>
    button.addEventListener("click", () => openPurchaseOrderEditor(state.purchaseOrders.find((order) => order.id === button.dataset.editPurchaseOrder))),
  );
  $$("[data-print-po]").forEach((button) => button.addEventListener("click", () => printDocument("purchaseOrder", button.dataset.printPo)));
  $$("[data-pdf-po]").forEach((button) => button.addEventListener("click", () => downloadDocumentPdf("purchaseOrder", button.dataset.pdfPo)));
}

function orderTotal(order) {
  return order.lines.reduce((sum, line) => sum + Number(line.qty || 0) * Number(line.price || 0), 0);
}

function purchaseOrderTotal(order) {
  return order.lines.reduce((sum, line) => sum + Number(line.qty || 0) * Number(line.price || 0), 0);
}

function documentTotal(document) {
  return document.lines.reduce((sum, line) => sum + Number(line.qty || 0) * Number(line.price || 0), 0);
}

function emptyState() {
  return $("#emptyStateTemplate").innerHTML;
}

function openProductEditor(product = null) {
  state.editing = { type: "product", id: product?.id || null };
  $("#dialogTitle").textContent = product ? "編輯產品" : "新增產品";
  $("#deleteRecord").style.visibility = product ? "visible" : "hidden";
  $("#dialogBody").innerHTML = `
    ${field("產品名稱", "name", product?.name, "full")}
    ${field("廠牌型號", "sku", product?.sku)}
    ${selectField("分類", "category", state.categories.map((category) => category.name), product?.category)}
    ${field("庫存數量", "stock", product?.stock ?? 0, "", "number")}
    ${field("安全庫存", "safetyStock", product?.safetyStock ?? 5, "", "number")}
    ${field("成本", "cost", product?.cost ?? 0, "", "number")}
    ${field("倉位", "location", product?.location || "")}
    ${field("圖片網址", "image", product?.image || "", "full")}
    ${textareaField("備註", "note", product?.note || "")}
  `;
  $("#editorDialog").showModal();
}

function openStockAdjuster(product) {
  state.editing = { type: "stock", id: product.id };
  $("#dialogTitle").textContent = "調整庫存";
  $("#deleteRecord").style.visibility = "hidden";
  $("#dialogBody").innerHTML = `
    <div class="field full"><label>產品</label><input value="${escapeHtml(product.name)}" disabled></div>
    ${field("目前庫存", "current", product.stock, "", "number")}
    ${field("調整數量", "delta", 0, "", "number")}
    ${textareaField("調整原因", "note", "")}
  `;
  $("#editorDialog").showModal();
}

function openCustomerEditor(customer = null) {
  state.editing = { type: "customer", id: customer?.id || null };
  $("#dialogTitle").textContent = customer ? "編輯廠商" : "新增廠商";
  $("#deleteRecord").style.visibility = customer ? "visible" : "hidden";
  $("#dialogBody").innerHTML = `
    ${field("廠商名稱", "name", customer?.name, "full")}
    ${dataListField("大分類", "mainCategory", customer?.mainCategory || customer?.type || "", vendorCategoryOptions("main"))}
    ${dataListField("小分類", "subCategory", customer?.subCategory || "", vendorCategoryOptions("sub"))}
    ${field("區域", "area", customer?.area || customer?.subCategory || "")}
    ${field("郵遞區號", "postalCode", customer?.postalCode || "")}
    ${field("聯絡人", "contact", customer?.contact || "")}
    ${field("電話", "phone", customer?.phone || "")}
    ${field("電話2", "phone2", customer?.phone2 || "")}
    ${field("傳真", "fax", customer?.fax || "")}
    ${field("行動電話", "mobile", customer?.mobile || "")}
    ${field("Email", "email", customer?.email || "", "", "email")}
    ${field("統一編號", "taxId", customer?.taxId || "")}
    ${field("地址", "address", customer?.address || "", "full")}
    ${textareaField("備註", "note", customer?.note || "")}
  `;
  $("#editorDialog").showModal();
}

function openOrderEditor(order = null) {
  state.editing = { type: "order", id: order?.id || null };
  $("#dialogTitle").textContent = order ? "編輯訂單" : "新增訂單";
  $("#deleteRecord").style.visibility = order ? "visible" : "hidden";
  $("#dialogBody").innerHTML = `
    ${field("訂單編號", "id", order?.id || `ORD-${today().replaceAll("-", "")}-${String(state.orders.length + 1).padStart(3, "0")}`)}
    ${selectField("廠商", "customerId", state.customers.map((customer) => `${customer.id}｜${customer.name}`), order?.customerId)}
    ${field("日期", "date", order?.date || today(), "", "date")}
    ${selectField("狀態", "status", ["詢價", "已報價", "處理中", "已出貨", "已完成", "取消"], order?.status || "詢價")}
    ${textareaField("備註", "note", order?.note || "")}
    <div class="line-editor">
      <label>訂單明細</label>
      <div id="lineRows"></div>
      <button type="button" class="ghost-btn" id="addLine">新增明細</button>
    </div>
  `;
  const lines = order?.lines?.length ? order.lines : [{ productId: state.products[0]?.id, qty: 1, price: state.products[0]?.price || 0 }];
  renderLineEditors(lines);
  $("#addLine").addEventListener("click", () => renderLineEditors([...readLineEditors(), { productId: state.products[0]?.id, qty: 1, price: state.products[0]?.price || 0 }]));
  $("#editorDialog").showModal();
}

function openQuotationEditor(quote = null) {
  state.editing = { type: "quotation", id: quote?.id || null };
  $("#dialogTitle").textContent = quote ? "編輯估價單" : "新增估價單";
  $("#deleteRecord").style.visibility = quote ? "visible" : "hidden";
  $("#dialogBody").innerHTML = `
    ${field("估價單編號", "id", quote?.id || `QT-${today().replaceAll("-", "")}-${String(state.quotations.length + 1).padStart(3, "0")}`)}
    ${field("日期", "date", quote?.date || today(), "", "date")}
    ${selectField("狀態", "status", ["草稿", "已送出", "已成交", "未成交", "取消"], quote?.status || "草稿")}
    ${field("估價對象", "customerName", quote?.customerName || "", "full")}
    ${field("ATTN", "attn", quote?.attn || "")}
    ${field("TEL NO", "tel", quote?.tel || "")}
    ${field("FAX NO", "fax", quote?.fax || "")}
    ${field("有效期限", "validUntil", quote?.validUntil || "報價有效期至112年12月31日")}
    <div class="line-editor">
      <label>估價明細</label>
      <div id="quoteLineRows"></div>
      <button type="button" class="ghost-btn" id="addQuoteLine">新增品項</button>
    </div>
    <div class="po-summary"><span>總金額</span><span id="quoteGrandTotal">$0</span></div>
    ${textareaField("備註", "note", quote?.note || "以上報價為含稅價。")}
    ${textareaField("保固說明", "warranty", quote?.warranty || "保固：整體材質保固3年。電池跟輪子屬耗材保固1年。")}
  `;
  renderQuoteLineEditors(quote?.lines?.length ? quote.lines : [{ name: "", model: "", unit: "台", qty: 1, price: 0 }]);
  $("#addQuoteLine").addEventListener("click", () => renderQuoteLineEditors([...readQuoteLineEditors(), { name: "", model: "", unit: "台", qty: 1, price: 0 }]));
  $("#editorDialog").showModal();
}

function openPurchaseOrderEditor(order = null) {
  const vendor = state.customers.find((customer) => customer.id === order?.customerId) || state.customers[0];
  state.editing = { type: "purchaseOrder", id: order?.id || null, stampDataUrl: order?.stampDataUrl || "" };
  $("#dialogTitle").textContent = order ? "編輯訂購單" : "新增訂購單";
  $("#deleteRecord").style.visibility = order ? "visible" : "hidden";
  $("#dialogBody").innerHTML = `
    ${field("訂購單編號", "id", order?.id || `PO-${today().replaceAll("-", "")}-${String(state.purchaseOrders.length + 1).padStart(3, "0")}`)}
    ${field("日期", "date", order?.date || today(), "", "date")}
    ${selectField("狀態", "status", ["草稿", "已送出", "已收件", "已完成", "取消"], order?.status || "草稿")}
    <div class="po-vendor-grid">
      ${plainSelectField("大分類", "poMainCategory", purchaseMainCategories(), order?.mainCategory || vendorMainCategory(vendor))}
      ${plainSelectField("小分類", "poSubCategory", purchaseSubCategories(order?.mainCategory || vendorMainCategory(vendor)), order?.subCategory || vendorSubCategory(vendor))}
      ${plainSelectField("廠商", "customerId", purchaseVendorOptions(order?.mainCategory || vendorMainCategory(vendor), order?.subCategory || vendorSubCategory(vendor)), order?.customerId || vendor?.id || "")}
    </div>
    ${field("廠商名稱", "vendorName", order?.vendorName || vendor?.name || "", "full")}
    ${field("聯絡人", "contact", order?.contact || vendor?.contact || "")}
    ${field("電話", "phone", order?.phone || vendor?.phone || "")}
    ${field("統一編號", "taxId", order?.taxId || vendor?.taxId || "")}
    ${field("地址", "address", order?.address || vendor?.address || "", "full")}
    <div class="line-editor">
      <label>訂購明細</label>
      <div id="poLineRows"></div>
      <button type="button" class="ghost-btn" id="addPoLine">新增品項</button>
    </div>
    <div class="po-summary"><span>總金額</span><span id="poGrandTotal">$0</span></div>
    <div class="field full">
      <label>收發章圖片</label>
      <input id="stampUpload" type="file" accept="image/*">
    </div>
    <div class="stamp-preview" id="stampPreview"></div>
    ${textareaField("備註", "note", order?.note || "")}
  `;
  renderPurchaseLineEditors(order?.lines?.length ? order.lines : [{ name: "", qty: 1, price: 0 }]);
  bindPurchaseOrderEditor();
  updatePurchaseVendorFields();
  updateStampPreview();
  $("#editorDialog").showModal();
}

function renderLineEditors(lines) {
  $("#lineRows").innerHTML = lines
    .map(
      (line, index) => `
      <div class="line-row">
        <select data-line-product="${index}">
          ${state.products
            .map((product) => `<option value="${escapeHtml(product.id)}" ${product.id === line.productId ? "selected" : ""}>${escapeHtml(product.name)}</option>`)
            .join("")}
        </select>
        <input type="number" min="1" value="${Number(line.qty || 1)}" data-line-qty="${index}">
        <input type="number" min="0" value="${Number(line.price || 0)}" data-line-price="${index}">
        <button type="button" class="ghost-btn" data-remove-line="${index}">×</button>
      </div>`,
    )
    .join("");
  $$("[data-line-product]").forEach((select) =>
    select.addEventListener("change", () => {
      readLineEditors();
    }),
  );
  $$("[data-remove-line]").forEach((button) =>
    button.addEventListener("click", () => {
      const next = readLineEditors().filter((_, index) => index !== Number(button.dataset.removeLine));
      renderLineEditors(next.length ? next : [{ productId: state.products[0]?.id, qty: 1, price: state.products[0]?.price || 0 }]);
    }),
  );
}

function bindPurchaseOrderEditor() {
  $("#poMainCategory").addEventListener("change", () => {
    refreshPurchaseSubCategoryOptions();
    refreshPurchaseVendorOptions();
    updatePurchaseVendorFields();
  });
  $("#poSubCategory").addEventListener("change", () => {
    refreshPurchaseVendorOptions();
    updatePurchaseVendorFields();
  });
  $("#customerId").addEventListener("change", updatePurchaseVendorFields);
  $("#addPoLine").addEventListener("click", () => renderPurchaseLineEditors([...readPurchaseLineEditors(), { name: "", qty: 1, price: 0 }]));
  $("#stampUpload").addEventListener("change", handleStampUpload);
}

function renderPurchaseLineEditors(lines) {
  $("#poLineRows").innerHTML = lines
    .map(
      (line, index) => `
      <div class="line-row">
        <input list="productNameOptions" value="${escapeHtml(line.name || "")}" data-po-line-name="${index}" placeholder="品名">
        <input value="${escapeHtml(line.model || "")}" data-po-line-model="${index}" placeholder="廠牌型號">
        <input type="number" min="1" value="${Number(line.qty || 1)}" data-po-line-qty="${index}" placeholder="數量">
        <input type="number" min="0" value="${Number(line.price || 0)}" data-po-line-price="${index}" placeholder="單價">
        <button type="button" class="ghost-btn" data-remove-po-line="${index}">×</button>
      </div>`,
    )
    .join("");
  ensureProductNameList();
  $$("[data-po-line-name], [data-po-line-model], [data-po-line-qty], [data-po-line-price]").forEach((input) => input.addEventListener("input", updatePurchaseGrandTotal));
  $$("[data-po-line-name]").forEach((input) =>
    input.addEventListener("change", () => {
      const product = state.products.find((item) => item.name === input.value);
      const index = input.dataset.poLineName;
      const modelInput = $(`[data-po-line-model="${index}"]`);
      if (product && modelInput) modelInput.value = productModel(product);
      updatePurchaseGrandTotal();
    }),
  );
  $$("[data-remove-po-line]").forEach((button) =>
    button.addEventListener("click", () => {
      const next = readPurchaseLineEditors().filter((_, index) => index !== Number(button.dataset.removePoLine));
      renderPurchaseLineEditors(next.length ? next : [{ name: "", model: "", qty: 1, price: 0 }]);
    }),
  );
  updatePurchaseGrandTotal();
}

function readPurchaseLineEditors() {
  return $$("[data-po-line-name]").map((input, index) => ({
    name: input.value,
    model: $(`[data-po-line-model="${index}"]`)?.value || "",
    qty: Number($(`[data-po-line-qty="${index}"]`)?.value || 1),
    price: Number($(`[data-po-line-price="${index}"]`)?.value || 0),
  }));
}

function readLineEditors() {
  return $$("[data-line-product]").map((select, index) => {
    const product = state.products.find((item) => item.id === select.value);
    return {
      productId: select.value,
      name: product?.name || "",
      qty: Number($(`[data-line-qty="${index}"]`)?.value || 1),
      price: Number($(`[data-line-price="${index}"]`)?.value || product?.price || 0),
    };
  });
}

function renderQuoteLineEditors(lines) {
  $("#quoteLineRows").innerHTML = lines
    .map(
      (line, index) => `
      <div class="quote-line-row">
        <input list="productNameOptions" value="${escapeHtml(line.name || "")}" data-quote-line-name="${index}" placeholder="品名">
        <input value="${escapeHtml(line.model || "")}" data-quote-line-model="${index}" placeholder="廠牌型號">
        <input value="${escapeHtml(line.unit || "台")}" data-quote-line-unit="${index}" placeholder="單位">
        <input type="number" min="1" value="${Number(line.qty || 1)}" data-quote-line-qty="${index}" placeholder="數量">
        <input type="number" min="0" value="${Number(line.price || 0)}" data-quote-line-price="${index}" placeholder="單價">
        <button type="button" class="ghost-btn" data-remove-quote-line="${index}">×</button>
      </div>`,
    )
    .join("");
  ensureProductNameList();
  $$("[data-quote-line-name], [data-quote-line-model], [data-quote-line-unit], [data-quote-line-qty], [data-quote-line-price]").forEach((input) =>
    input.addEventListener("input", updateQuoteGrandTotal),
  );
  $$("[data-remove-quote-line]").forEach((button) =>
    button.addEventListener("click", () => {
      const next = readQuoteLineEditors().filter((_, index) => index !== Number(button.dataset.removeQuoteLine));
      renderQuoteLineEditors(next.length ? next : [{ name: "", model: "", unit: "台", qty: 1, price: 0 }]);
    }),
  );
  updateQuoteGrandTotal();
}

function readQuoteLineEditors() {
  return $$("[data-quote-line-name]").map((input, index) => ({
    name: input.value,
    model: $(`[data-quote-line-model="${index}"]`)?.value || "",
    unit: $(`[data-quote-line-unit="${index}"]`)?.value || "台",
    qty: Number($(`[data-quote-line-qty="${index}"]`)?.value || 1),
    price: Number($(`[data-quote-line-price="${index}"]`)?.value || 0),
  }));
}

function updateQuoteGrandTotal() {
  const target = $("#quoteGrandTotal");
  if (!target) return;
  target.textContent = money(readQuoteLineEditors().reduce((sum, line) => sum + line.qty * line.price, 0));
}

function field(label, name, value = "", className = "", type = "text") {
  return `<div class="field ${className}"><label>${label}</label><input name="${name}" type="${type}" value="${escapeHtml(value ?? "")}"></div>`;
}

function textareaField(label, name, value = "") {
  return `<div class="field full"><label>${label}</label><textarea name="${name}">${escapeHtml(value)}</textarea></div>`;
}

function selectField(label, name, options, value = "") {
  const optionHtml = options
    .map((option) => {
      const optionValue = option.includes("｜") ? option.split("｜")[0] : option;
      const selected = optionValue === value || option === value ? "selected" : "";
      return `<option value="${escapeHtml(optionValue)}" ${selected}>${escapeHtml(option)}</option>`;
    })
    .join("");
  return `<div class="field"><label>${label}</label><select name="${name}">${optionHtml}</select></div>`;
}

function plainSelectField(label, name, options, value = "") {
  const optionHtml = options
    .map((option) => {
      const optionValue = option.includes("｜") ? option.split("｜")[0] : option;
      const selected = optionValue === value || option === value ? "selected" : "";
      return `<option value="${escapeHtml(optionValue)}" ${selected}>${escapeHtml(option)}</option>`;
    })
    .join("");
  return `<div class="field"><label>${label}</label><select id="${name}" name="${name}">${optionHtml}</select></div>`;
}

function dataListField(label, name, value = "", options = []) {
  const listId = `${name}Options`;
  const optionHtml = [...new Set(options.filter(Boolean))]
    .map((option) => `<option value="${escapeHtml(option)}"></option>`)
    .join("");
  return `
    <div class="field">
      <label>${label}</label>
      <input name="${name}" list="${listId}" value="${escapeHtml(value ?? "")}" placeholder="可自行輸入">
      <datalist id="${listId}">${optionHtml}</datalist>
    </div>`;
}

function vendorCategoryOptions(level) {
  const defaults =
    level === "main"
      ? ["醫院", "儀器行", "診所", "長照機構", "安養院", "藥局", "經銷商", "供應商", "其他"]
      : ["醫學中心", "區域醫院", "地區醫院", "復健科", "護理之家", "長照中心", "醫療器材行", "代理商", "採購窗口", "其他"];
  const saved = state.customers.map((customer) => (level === "main" ? vendorMainCategory(customer) : vendorSubCategory(customer)));
  return [...defaults, ...saved];
}

async function importInstrumentVendors() {
  const vendors = window.FW_INSTRUMENT_VENDORS || (await fetch("references/instrument-vendors.json").then((response) => response.json()));
  const existingIds = new Set(state.customers.map((customer) => customer.id));
  const existingNames = new Set(state.customers.map((customer) => customer.name));
  const next = vendors.filter((vendor) => !existingIds.has(vendor.id) && !existingNames.has(vendor.name));
  state.customers = [...state.customers, ...next];
  save();
  render();
  alert(`已匯入 ${next.length} 筆儀器行聯絡簿資料。`);
}

function purchaseMainCategories() {
  return [...new Set(state.customers.map(vendorMainCategory).filter(Boolean))];
}

function purchaseSubCategories(mainCategory) {
  const defaults = vendorCategoryOptions("sub");
  const options = state.customers
    .filter((customer) => !mainCategory || vendorMainCategory(customer) === mainCategory)
    .map(vendorSubCategory)
    .filter(Boolean);
  return [...new Set([...options, ...defaults])];
}

function purchaseVendorOptions(mainCategory, subCategory) {
  const filtered = state.customers.filter(
    (customer) =>
      (!mainCategory || vendorMainCategory(customer) === mainCategory) &&
      (!subCategory || vendorSubCategory(customer) === subCategory),
  );
  const vendors = filtered.length ? filtered : state.customers;
  return vendors.map((customer) => `${customer.id}｜${customer.name}`);
}

function refreshPurchaseSubCategoryOptions() {
  const subSelect = $("#poSubCategory");
  const options = purchaseSubCategories($("#poMainCategory").value);
  subSelect.innerHTML = options.map((option) => `<option value="${escapeHtml(option)}">${escapeHtml(option)}</option>`).join("");
}

function refreshPurchaseVendorOptions() {
  const vendorSelect = $("#customerId");
  const options = purchaseVendorOptions($("#poMainCategory").value, $("#poSubCategory").value);
  vendorSelect.innerHTML = options
    .map((option) => {
      const value = option.split("｜")[0];
      return `<option value="${escapeHtml(value)}">${escapeHtml(option)}</option>`;
    })
    .join("");
}

function updatePurchaseVendorFields() {
  const vendor = state.customers.find((customer) => customer.id === $("#customerId")?.value);
  if (!vendor) return;
  const mainSelect = $("#poMainCategory");
  const subSelect = $("#poSubCategory");
  if (mainSelect && mainSelect.value !== vendorMainCategory(vendor)) mainSelect.value = vendorMainCategory(vendor);
  if (subSelect && subSelect.value !== vendorSubCategory(vendor)) subSelect.value = vendorSubCategory(vendor);
  setFormValue("vendorName", vendor.name);
  setFormValue("contact", vendor.contact);
  setFormValue("phone", vendor.phone);
  setFormValue("taxId", vendor.taxId);
  setFormValue("address", vendor.address);
}

function setFormValue(name, value = "") {
  const input = $(`[name="${name}"]`);
  if (input) input.value = value || "";
}

function updatePurchaseGrandTotal() {
  const target = $("#poGrandTotal");
  if (!target) return;
  target.textContent = money(readPurchaseLineEditors().reduce((sum, line) => sum + line.qty * line.price, 0));
}

function handleStampUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    state.editing.stampDataUrl = reader.result;
    updateStampPreview();
  };
  reader.readAsDataURL(file);
}

function updateStampPreview() {
  const preview = $("#stampPreview");
  if (!preview) return;
  const stamp = state.editing?.stampDataUrl;
  preview.innerHTML = stamp
    ? `<a class="stamp-link" href="${stamp}" target="_blank" rel="noopener"><img src="${stamp}" alt="收發章圖片">點擊查看收發章圖片</a>`
    : `<span class="muted">尚未上傳收發章圖片</span>`;
}

function printDocument(type, id) {
  const html = printableDocumentHtml(type, id);
  const printWindow = window.open("", "_blank");
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function downloadDocumentPdf(type, id) {
  const html = printableDocumentBody(type, id);
  const filename = `${type}-${id}.pdf`;
  if (window.html2pdf) {
    exportHtmlToPdf(html, filename);
  } else {
    printDocument(type, id);
  }
}

function printableDocumentHtml(type, id) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(id)}</title>${printStyle()}</head><body>${printableDocumentBody(type, id)}</body></html>`;
}

function printableDocumentBody(type, id) {
  return type === "quotation" ? printableQuotation(state.quotations.find((quote) => quote.id === id)) : printablePurchaseOrder(state.purchaseOrders.find((order) => order.id === id));
}

function printStyle() {
  return `<style>
    @page { size: A4; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin:0; font-family: "Microsoft JhengHei", Arial, sans-serif; color:#1f2933; background:#fff; }
    .print-sheet { width:188mm; max-width:188mm; margin:0 auto; font-size:12px; overflow:hidden; }
    .print-brand { position:relative; display:flex; align-items:center; justify-content:space-between; gap:16px; padding:14px 16px; border:1px solid #d8e3e5; border-radius:14px; background:linear-gradient(135deg,#f8fbfb 0%,#fff 48%,#edf6f5 100%); overflow:hidden; }
    .logo-card { width:144px; min-height:52px; display:flex; align-items:center; justify-content:center; padding:6px 10px; border:0; border-radius:12px; background:linear-gradient(135deg,#0a4548 0%,#15383b 62%,#0f5f62 100%); box-shadow: inset 0 0 0 1px rgba(255,255,255,.18), 0 8px 18px rgba(10,69,72,.18); }
    .print-logo { width:122px; max-height:40px; object-fit:contain; filter: drop-shadow(0 1px 1px rgba(0,0,0,.2)); }
    .doc-title { text-align:right; position:relative; z-index:1; }
    .doc-title h1 { margin:0; color:#15383b; letter-spacing:4px; font-size:44px; line-height:1.05; }
    .doc-title span { display:inline-block; margin-top:7px; padding:5px 10px; border-radius:999px; background:#fff; border:1px solid #d8e3e5; color:#607174; font-size:12px; }
    .company-line { margin-top:10px; padding:10px 14px; border-radius:12px; background:#f4f8f8; color:#475b5e; font-size:15px; font-weight:800; line-height:1.55; text-align:center; white-space:pre-wrap; overflow-wrap:anywhere; }
    .print-meta { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-top:12px; }
    .print-meta div, .info-grid div { min-height:34px; padding:7px 9px; border:1px solid #d8e3e5; border-radius:8px; background:#fff; }
    .print-meta span, .info-grid span { display:block; color:#607174; font-size:10px; font-weight:700; letter-spacing:1px; }
    .print-meta strong, .info-grid strong { display:block; margin-top:2px; color:#1f2933; font-size:12px; }
    .info-grid { display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:10px; padding:10px; border:1px solid #d8e3e5; border-radius:12px; background:#fbfdfd; }
    .info-grid .wide { grid-column:1 / -1; }
    .print-section-label { display:flex; align-items:center; gap:8px; margin-top:12px; color:#15383b; font-weight:800; }
    .print-section-label::before { content:""; width:18px; height:4px; border-radius:999px; background:#b91c1c; }
    table { width:100%; max-width:100%; min-width:0; table-layout:fixed; border-collapse:separate; border-spacing:0; margin-top:8px; border:1px solid #cbdada; border-radius:12px; overflow:hidden; }
    th, td { border-right:1px solid #cbdada; border-bottom:1px solid #cbdada; padding:7px; vertical-align:top; overflow-wrap:anywhere; word-break:break-word; }
    th:last-child, td:last-child { border-right:0; }
    tbody tr:last-child td { border-bottom:0; }
    th { background:#15383b; color:#fff; font-weight:700; }
    tbody tr:nth-child(even) td { background:#f8fbfb; }
    .right { text-align:right; }
    .total-row td { background:#eef8f7; font-weight:800; color:#0a4548; border-bottom:0; }
    .amount-box { display:flex; justify-content:flex-end; align-items:center; gap:16px; margin-top:10px; padding:10px 12px; border-radius:12px; background:#15383b; color:#fff; }
    .amount-box span { color:#d8e3e5; }
    .amount-box strong { font-size:20px; letter-spacing:1px; }
    .print-notes { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:10px; }
    .note { min-height:66px; padding:10px 12px; border:1px solid #d8e3e5; border-left:5px solid #0f5f62; border-radius:10px; background:#fbfdfd; line-height:1.5; white-space:pre-wrap; overflow-wrap:anywhere; }
    .note strong { display:block; margin-bottom:4px; color:#15383b; }
    .sign { display:grid; grid-template-columns:1fr 1fr; gap:18px; margin-top:18px; }
    .sign span { display:block; min-height:70px; padding:10px; border:1px dashed #8aa0a4; border-radius:10px; background:#fbfdfd; }
    .sign b { display:block; margin-bottom:22px; color:#15383b; }
    .stamp-box { margin-top:10px; padding:10px 12px; border:1px solid #d8e3e5; border-radius:10px; background:#fff; }
    .stamp { max-width:120px; max-height:80px; object-fit:contain; display:block; margin-top:6px; }
    @media print { .print-sheet { width:188mm; max-width:188mm; } }
  </style>`;
}

function printableQuotation(quote) {
  if (!quote) return "";
  const total = documentTotal(quote);
  const quoteFax = quote.fax || "";
  const quoteCurrency = quote.currency || quote.currencyText || "";
  return `<section class="print-sheet" id="printArea">
    <div class="print-brand">
      <div class="logo-card"><img class="print-logo" src="assets/fw-logo.png"></div>
      <div class="doc-title"><h1>估價單</h1><span>${escapeHtml(quote.id || "")}</span></div>
    </div>
    <div class="company-line">${escapeHtml(quote.companyLine ?? DEFAULT_QUOTE_COMPANY_LINE)}</div>
    <div class="print-meta">
      <div><span>DOCUMENT NO.</span><strong>${escapeHtml(quote.id || "")}</strong></div>
      <div><span>DATE</span><strong>${escapeHtml(quote.date || "")}</strong></div>
      <div><span>VALID UNTIL</span><strong>${escapeHtml(quote.validUntil || quote.validUntilText || "")}</strong></div>
    </div>
    <div class="print-section-label">估價對象資料</div>
    <div class="info-grid">
      <div class="wide"><span>估價對象</span><strong>${escapeHtml(quote.customerName || "")}</strong></div>
      <div><span>ATTN</span><strong>${escapeHtml(quote.attn || "")}</strong></div>
      <div><span>TEL NO</span><strong>${escapeHtml(quote.tel || "")}</strong></div>
      ${quoteFax ? `<div><span>FAX NO</span><strong>${escapeHtml(quoteFax)}</strong></div>` : ""}
      ${quoteCurrency ? `<div><span>幣別</span><strong>${escapeHtml(quoteCurrency)}</strong></div>` : ""}
    </div>
    <div class="print-section-label">估價明細</div>
    <table>
      <thead><tr><th style="width:34px">#</th><th>品名</th><th>廠牌型號</th><th style="width:54px">單位</th><th style="width:58px">數量</th><th style="width:78px">單價</th><th style="width:86px">總價</th></tr></thead>
      <tbody>${quote.lines.map((line, index) => `<tr><td class="right">${index + 1}</td><td>${escapeHtml(line.name)}</td><td>${escapeHtml(line.model || "")}</td><td>${escapeHtml(line.unit || "")}</td><td class="right">${line.qty}</td><td class="right">${money(line.price)}</td><td class="right">${money(line.qty * line.price)}</td></tr>`).join("")}</tbody>
      <tfoot><tr class="total-row"><td colspan="6" class="right">總金額</td><td class="right">${money(total)}</td></tr></tfoot>
    </table>
    <div class="amount-box"><span>報價總額</span><strong>${money(total)}</strong></div>
    <div class="print-section-label">備註與條款</div>
    <div class="print-notes">
      <div class="note"><strong>備註 / 付款條件</strong>${escapeHtml(quote.note || "")}</div>
      <div class="note"><strong>保固說明</strong>${escapeHtml(quote.warranty || "")}</div>
    </div>
  </section>`;
}

function printablePurchaseOrder(order) {
  if (!order) return "";
  const total = documentTotal(order);
  return `<section class="print-sheet" id="printArea">
    <div class="print-brand">
      <div class="logo-card"><img class="print-logo" src="assets/fw-logo.png"></div>
      <div class="doc-title"><h1>訂購單</h1><span>${escapeHtml(order.id || "")}</span></div>
    </div>
    <div class="company-line">${escapeHtml(order.companyLine ?? DEFAULT_PO_COMPANY_LINE)}</div>
    <div class="print-meta">
      <div><span>PURCHASE NO.</span><strong>${escapeHtml(order.id || "")}</strong></div>
      <div><span>DATE</span><strong>${escapeHtml(order.date || "")}</strong></div>
      <div><span>統一編號</span><strong>${escapeHtml(order.taxId || "")}</strong></div>
    </div>
    <div class="print-section-label">廠商資料</div>
    <div class="info-grid">
      <div class="wide"><span>廠商名稱</span><strong>${escapeHtml(order.vendorName || "")}</strong></div>
      <div><span>聯絡人</span><strong>${escapeHtml(order.contact || "")}</strong></div>
      <div><span>電話</span><strong>${escapeHtml(order.phone || "")}</strong></div>
      <div class="wide"><span>地址</span><strong>${escapeHtml(order.address || "")}</strong></div>
    </div>
    <div class="print-section-label">訂購明細</div>
    <table>
      <thead><tr><th style="width:34px">#</th><th>品名</th><th>廠牌型號</th><th style="width:64px">數量</th><th style="width:88px">單價</th><th style="width:96px">總金額</th></tr></thead>
      <tbody>${order.lines.map((line, index) => `<tr><td class="right">${index + 1}</td><td>${escapeHtml(line.name)}</td><td>${escapeHtml(line.model || "")}</td><td class="right">${line.qty}</td><td class="right">${money(line.price)}</td><td class="right">${money(line.qty * line.price)}</td></tr>`).join("")}</tbody>
      <tfoot><tr class="total-row"><td colspan="5" class="right">總計</td><td class="right">${money(total)}</td></tr></tfoot>
    </table>
    <div class="amount-box"><span>訂購總額</span><strong>${money(total)}</strong></div>
    <div class="print-section-label">備註與簽章</div>
    <div class="note"><strong>備註</strong>${escapeHtml(order.note || "以上採購價含稅，含運費。")}</div>
    <div class="sign"><span><b>買方簽章</b>富旺國際有限公司</span><span><b>賣方簽章</b>${escapeHtml(order.vendorName || "")}</span></div>
    ${order.stampDataUrl ? `<div class="stamp-box"><strong>收發章</strong><img class="stamp" src="${order.stampDataUrl}"></div>` : ""}
  </section>`;
}

function bindDocumentBuilders() {
  if (bindDocumentBuilders.bound) return;
  bindDocumentBuilders.bound = true;
  const quoteInputs = ["quoteDocId", "quoteDate", "quoteCustomerName", "quoteAttn", "quoteTel", "quoteFax", "quoteValidUntil", "quoteCompanyLine", "quotePaper", "quoteFontSize", "quotePrintGuide", "quoteNote", "quoteWarranty"];
  quoteInputs.forEach((id) => $(`#${id}`)?.addEventListener("input", syncQuoteDraftFromForm));
  quoteInputs.forEach((id) => $(`#${id}`)?.addEventListener("change", syncQuoteDraftFromForm));
  $("#quoteCustomerSelect")?.addEventListener("change", () => {
    fillQuoteCustomerFields();
    syncQuoteDraftFromForm();
  });
  $("#addQuoteDraftLine")?.addEventListener("click", () => {
    ensureQuoteDraft();
    state.quoteDraft.lines.push({ name: "", model: "", unit: "台", qty: 1, price: 0 });
    renderQuoteDraftForm();
  });
  $("#newQuotationDraft")?.addEventListener("click", () => {
    state.quoteDraft = createQuoteDraft();
    renderQuoteDraftForm();
  });
  $("#saveQuotationDraft")?.addEventListener("click", saveQuoteDraft);
  $("#printQuotationDraft")?.addEventListener("click", () => printDraftDocument("quotation"));
  $("#pdfQuotationDraft")?.addEventListener("click", () => downloadDraftPdf("quotation"));

  const poInputs = ["poDocId", "poDate", "poVendorName", "poContact", "poPhone", "poTaxId", "poAddress", "poCompanyLine", "poPrintGuide", "poNote"];
  poInputs.forEach((id) => $(`#${id}`)?.addEventListener("input", syncPurchaseDraftFromForm));
  poInputs.forEach((id) => $(`#${id}`)?.addEventListener("change", syncPurchaseDraftFromForm));
  $("#poDraftMain")?.addEventListener("change", () => {
    refreshDraftPoSubOptions();
    refreshDraftPoVendorOptions();
    fillDraftVendorFields();
    syncPurchaseDraftFromForm();
  });
  $("#poDraftSub")?.addEventListener("change", () => {
    refreshDraftPoVendorOptions();
    fillDraftVendorFields();
    syncPurchaseDraftFromForm();
  });
  $("#poDraftVendor")?.addEventListener("change", () => {
    fillDraftVendorFields();
    syncPurchaseDraftFromForm();
  });
  $("#addPoDraftLine")?.addEventListener("click", () => {
    ensurePurchaseDraft();
    state.purchaseOrderDraft.lines.push({ name: "", qty: 1, price: 0 });
    renderPurchaseDraftForm();
  });
  $("#newPurchaseOrderDraft")?.addEventListener("click", () => {
    state.purchaseOrderDraft = createPurchaseDraft();
    renderPurchaseDraftForm();
  });
  $("#savePurchaseOrderDraft")?.addEventListener("click", savePurchaseDraft);
  $("#printPurchaseOrderDraft")?.addEventListener("click", () => printDraftDocument("purchaseOrder"));
  $("#pdfPurchaseOrderDraft")?.addEventListener("click", () => downloadDraftPdf("purchaseOrder"));
  $("#poStampDraftUpload")?.addEventListener("change", handleDraftStampUpload);
}

function renderDocumentBuilders() {
  if ($("#quotationPreview")) renderQuoteDraftForm();
  if ($("#purchaseOrderPreview")) renderPurchaseDraftForm();
}

function createQuoteDraft() {
  return {
    id: `QT-${today().replaceAll("-", "")}-${String(state.quotations.length + 1).padStart(3, "0")}`,
    date: today(),
    customerName: "",
    attn: "",
    tel: "",
    fax: "",
    validUntil: "報價有效期至112年12月31日",
    companyLine: DEFAULT_QUOTE_COMPANY_LINE,
    paper: "white",
    fontSize: "13",
    printGuide: "show",
    customerId: "",
    lines: [{ name: "", model: "", unit: "台", qty: 1, price: 0 }],
    note: "以上報價為含稅價。",
    warranty: "保固：整體材質保固3年。電池跟輪子屬耗材保固1年。",
    status: "草稿",
  };
}

function createPurchaseDraft() {
  const vendor = state.customers[0] || {};
  return {
    id: `PO-${today().replaceAll("-", "")}-${String(state.purchaseOrders.length + 1).padStart(3, "0")}`,
    date: today(),
    customerId: vendor.id || "",
    mainCategory: vendorMainCategory(vendor),
    subCategory: vendorSubCategory(vendor),
    vendorName: vendor.name || "",
    contact: vendor.contact || "",
    phone: vendor.phone || "",
    taxId: vendor.taxId || "",
    address: vendor.address || "",
    companyLine: DEFAULT_PO_COMPANY_LINE,
    lines: [{ name: "", model: "", qty: 1, price: 0 }],
    note: "以上採購價含稅，含運費。",
    stampDataUrl: "",
    printGuide: "show",
    status: "草稿",
  };
}

function ensureQuoteDraft() {
  if (!state.quoteDraft) state.quoteDraft = createQuoteDraft();
}

function ensurePurchaseDraft() {
  if (!state.purchaseOrderDraft) state.purchaseOrderDraft = createPurchaseDraft();
}

function renderQuoteDraftForm() {
  ensureQuoteDraft();
  const draft = state.quoteDraft;
  renderQuoteCustomerOptions();
  setValue("quoteCustomerSelect", draft.customerId);
  setValue("quoteDocId", draft.id);
  setValue("quoteDate", draft.date);
  setValue("quoteCustomerName", draft.customerName);
  setValue("quoteAttn", draft.attn);
  setValue("quoteTel", draft.tel);
  setValue("quoteFax", draft.fax);
  setValue("quoteValidUntil", draft.validUntil || "報價有效期至112年12月31日");
  setValue("quoteCompanyLine", draft.companyLine ?? DEFAULT_QUOTE_COMPANY_LINE);
  setValue("quotePaper", draft.paper || "white");
  setValue("quoteFontSize", draft.fontSize || "13");
  setValue("quotePrintGuide", draft.printGuide || "show");
  setValue("quoteNote", draft.note);
  setValue("quoteWarranty", draft.warranty);
  renderQuoteDraftLines();
  renderQuoteDraftPreview();
}

function renderQuoteCustomerOptions() {
  const select = $("#quoteCustomerSelect");
  if (!select) return;
  const current = state.quoteDraft?.customerId || "";
  select.innerHTML = `<option value="">手動輸入估價對象</option>${state.customers
    .map((customer) => `<option value="${escapeHtml(customer.id)}" ${customer.id === current ? "selected" : ""}>${escapeHtml(vendorMainCategory(customer))}｜${escapeHtml(customer.name)}</option>`)
    .join("")}`;
}

function fillQuoteCustomerFields() {
  const vendor = state.customers.find((customer) => customer.id === $("#quoteCustomerSelect")?.value);
  if (!vendor) return;
  setValue("quoteCustomerName", vendor.name);
  setValue("quoteAttn", vendor.contact || "");
  setValue("quoteTel", vendor.phone || "");
  setValue("quoteFax", vendor.fax || "");
}

function renderQuoteDraftLines() {
  const wrap = $("#quoteDraftLines");
  if (!wrap) return;
  wrap.innerHTML = state.quoteDraft.lines
    .map(
      (line, index) => `
        <div class="draft-line quote">
          <select data-quote-category-select="${index}">
            <option value="">全部分類</option>
            ${inventoryCategoryOptions(line.category || findInventoryProductByName(line.name)?.category || "")}
          </select>
          <select data-quote-product-select="${index}">
            <option value="">選擇品名</option>
            ${inventoryProductOptions(line.productId || findInventoryProductByName(line.name)?.id || "", line.category || findInventoryProductByName(line.name)?.category || "")}
          </select>
          <input placeholder="品名" list="productNameOptions" value="${escapeHtml(line.name || "")}" data-quote-draft-name="${index}">
          <input placeholder="廠牌型號" value="${escapeHtml(line.model || "")}" data-quote-draft-model="${index}">
          <input placeholder="單位" value="${escapeHtml(line.unit || "台")}" data-quote-draft-unit="${index}">
          <input type="number" min="1" placeholder="數量" value="${Number(line.qty || 1)}" data-quote-draft-qty="${index}">
          <input type="number" min="0" placeholder="單價" value="${Number(line.price || 0)}" data-quote-draft-price="${index}">
          <button type="button" class="ghost-btn" data-remove-quote-draft-line="${index}">×</button>
          <span class="inventory-hint ${inventoryHintClass(line.name)}">${inventoryHintText(line.name)}</span>
        </div>`,
    )
    .join("");
  ensureProductNameList();
  $$("[data-quote-draft-name], [data-quote-draft-model], [data-quote-draft-unit], [data-quote-draft-qty], [data-quote-draft-price]").forEach((input) =>
    input.addEventListener("input", syncQuoteDraftFromForm),
  );
  $$("[data-quote-category-select]").forEach((select) => select.addEventListener("change", () => handleQuoteCategorySelect(Number(select.dataset.quoteCategorySelect), select.value)));
  $$("[data-quote-product-select]").forEach((select) => select.addEventListener("change", () => handleQuoteProductSelect(Number(select.dataset.quoteProductSelect), select.value)));
  $$("[data-quote-draft-name]").forEach((input) => input.addEventListener("change", () => handleQuoteProductPick(Number(input.dataset.quoteDraftName))));
  $$("[data-remove-quote-draft-line]").forEach((button) =>
    button.addEventListener("click", () => {
      state.quoteDraft.lines = state.quoteDraft.lines.filter((_, index) => index !== Number(button.dataset.removeQuoteDraftLine));
      if (!state.quoteDraft.lines.length) state.quoteDraft.lines.push({ name: "", model: "", unit: "台", qty: 1, price: 0 });
      renderQuoteDraftForm();
    }),
  );
}

function syncQuoteDraftFromForm() {
  ensureQuoteDraft();
  Object.assign(state.quoteDraft, {
    id: valueOf("quoteDocId"),
    date: valueOf("quoteDate"),
    customerName: valueOf("quoteCustomerName"),
    customerId: valueOf("quoteCustomerSelect"),
    attn: valueOf("quoteAttn"),
    tel: valueOf("quoteTel"),
    fax: valueOf("quoteFax"),
    validUntil: valueOf("quoteValidUntil"),
    companyLine: valueOf("quoteCompanyLine"),
    paper: valueOf("quotePaper"),
    fontSize: valueOf("quoteFontSize"),
    printGuide: valueOf("quotePrintGuide"),
    note: valueOf("quoteNote"),
    warranty: valueOf("quoteWarranty"),
    lines: readQuoteDraftLines(),
  });
  updateQuoteDraftInventoryHints();
  renderQuoteDraftPreview();
}

function readQuoteDraftLines() {
  return $$("[data-quote-draft-name]").map((input, index) => ({
    name: input.value,
    productId: findInventoryProductByName(input.value)?.id || "",
    category: $(`[data-quote-category-select="${index}"]`)?.value || findInventoryProductByName(input.value)?.category || "",
    model: $(`[data-quote-draft-model="${index}"]`)?.value || "",
    unit: $(`[data-quote-draft-unit="${index}"]`)?.value || "台",
    qty: Number($(`[data-quote-draft-qty="${index}"]`)?.value || 1),
    price: Number($(`[data-quote-draft-price="${index}"]`)?.value || 0),
  }));
}

function renderQuoteDraftPreview() {
  const preview = $("#quotationPreview");
  if (!preview || !state.quoteDraft) return;
  preview.className = `print-sheet-preview ${state.quoteDraft.paper || "white"}`;
  preview.classList.toggle("hide-guide", state.quoteDraft.printGuide === "hide");
  preview.style.fontSize = `${state.quoteDraft.fontSize || 13}px`;
  preview.innerHTML = printableQuotation({
    ...state.quoteDraft,
    customerName: state.quoteDraft.customerName || "估價對象",
  });
}

function renderPurchaseDraftForm() {
  ensurePurchaseDraft();
  const draft = state.purchaseOrderDraft;
  setValue("poDocId", draft.id);
  setValue("poDate", draft.date);
  refreshDraftPoMainOptions();
  setValue("poDraftMain", draft.mainCategory);
  refreshDraftPoSubOptions();
  setValue("poDraftSub", draft.subCategory);
  refreshDraftPoVendorOptions();
  setValue("poDraftVendor", draft.customerId);
  setValue("poVendorName", draft.vendorName);
  setValue("poContact", draft.contact);
  setValue("poPhone", draft.phone);
  setValue("poTaxId", draft.taxId);
  setValue("poAddress", draft.address);
  setValue("poCompanyLine", draft.companyLine ?? DEFAULT_PO_COMPANY_LINE);
  setValue("poNote", draft.note);
  setValue("poPrintGuide", draft.printGuide || "show");
  renderPurchaseDraftLines();
  renderDraftStampPreview();
  renderPurchaseDraftPreview();
}

function refreshDraftPoMainOptions() {
  const select = $("#poDraftMain");
  if (!select) return;
  const options = purchaseMainCategories();
  select.innerHTML = options.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`).join("");
}

function refreshDraftPoSubOptions() {
  const select = $("#poDraftSub");
  if (!select) return;
  const options = purchaseSubCategories($("#poDraftMain").value);
  select.innerHTML = options.map((item) => `<option value="${escapeHtml(item)}">${escapeHtml(item)}</option>`).join("");
}

function refreshDraftPoVendorOptions() {
  const select = $("#poDraftVendor");
  if (!select) return;
  const options = purchaseVendorOptions($("#poDraftMain").value, $("#poDraftSub").value);
  select.innerHTML = options
    .map((option) => {
      const value = option.split("｜")[0];
      return `<option value="${escapeHtml(value)}">${escapeHtml(option)}</option>`;
    })
    .join("");
}

function fillDraftVendorFields() {
  const vendor = state.customers.find((customer) => customer.id === $("#poDraftVendor")?.value);
  if (!vendor) return;
  setValue("poVendorName", vendor.name);
  setValue("poContact", vendor.contact);
  setValue("poPhone", vendor.phone);
  setValue("poTaxId", vendor.taxId);
  setValue("poAddress", vendor.address);
}

function renderPurchaseDraftLines() {
  const wrap = $("#poDraftLines");
  if (!wrap) return;
  wrap.innerHTML = state.purchaseOrderDraft.lines
    .map(
      (line, index) => `
        <div class="draft-line purchase">
          <select data-po-category-select="${index}">
            <option value="">全部分類</option>
            ${inventoryCategoryOptions(line.category || findInventoryProductByName(line.name)?.category || "")}
          </select>
          <select data-po-product-select="${index}">
            <option value="">選擇品名</option>
            ${inventoryProductOptions(line.productId || findInventoryProductByName(line.name)?.id || "", line.category || findInventoryProductByName(line.name)?.category || "")}
          </select>
          <input placeholder="品名" list="productNameOptions" value="${escapeHtml(line.name || "")}" data-po-draft-name="${index}">
          <input placeholder="廠牌型號" value="${escapeHtml(line.model || "")}" data-po-draft-model="${index}">
          <input type="number" min="1" placeholder="數量" value="${Number(line.qty || 1)}" data-po-draft-qty="${index}">
          <input type="number" min="0" placeholder="單價" value="${Number(line.price || 0)}" data-po-draft-price="${index}">
          <button type="button" class="ghost-btn" data-remove-po-draft-line="${index}">×</button>
          <span class="inventory-hint ${inventoryHintClass(line.name)}">${inventoryHintText(line.name)}</span>
        </div>`,
    )
    .join("");
  ensureProductNameList();
  $$("[data-po-draft-name], [data-po-draft-model], [data-po-draft-qty], [data-po-draft-price]").forEach((input) => input.addEventListener("input", syncPurchaseDraftFromForm));
  $$("[data-po-category-select]").forEach((select) => select.addEventListener("change", () => handlePurchaseCategorySelect(Number(select.dataset.poCategorySelect), select.value)));
  $$("[data-po-product-select]").forEach((select) => select.addEventListener("change", () => handlePurchaseProductSelect(Number(select.dataset.poProductSelect), select.value)));
  $$("[data-po-draft-name]").forEach((input) => input.addEventListener("change", () => handlePurchaseProductPick(Number(input.dataset.poDraftName))));
  $$("[data-remove-po-draft-line]").forEach((button) =>
    button.addEventListener("click", () => {
      state.purchaseOrderDraft.lines = state.purchaseOrderDraft.lines.filter((_, index) => index !== Number(button.dataset.removePoDraftLine));
      if (!state.purchaseOrderDraft.lines.length) state.purchaseOrderDraft.lines.push({ name: "", model: "", qty: 1, price: 0 });
      renderPurchaseDraftForm();
    }),
  );
}

function syncPurchaseDraftFromForm() {
  ensurePurchaseDraft();
  Object.assign(state.purchaseOrderDraft, {
    id: valueOf("poDocId"),
    date: valueOf("poDate"),
    mainCategory: valueOf("poDraftMain"),
    subCategory: valueOf("poDraftSub"),
    customerId: valueOf("poDraftVendor"),
    vendorName: valueOf("poVendorName"),
    contact: valueOf("poContact"),
    phone: valueOf("poPhone"),
    taxId: valueOf("poTaxId"),
    address: valueOf("poAddress"),
    companyLine: valueOf("poCompanyLine"),
    note: valueOf("poNote"),
    printGuide: valueOf("poPrintGuide"),
    lines: readPurchaseDraftLines(),
  });
  updatePurchaseDraftInventoryHints();
  renderPurchaseDraftPreview();
}

function readPurchaseDraftLines() {
  return $$("[data-po-draft-name]").map((input, index) => ({
    name: input.value,
    productId: findInventoryProductByName(input.value)?.id || "",
    category: $(`[data-po-category-select="${index}"]`)?.value || findInventoryProductByName(input.value)?.category || "",
    model: $(`[data-po-draft-model="${index}"]`)?.value || "",
    qty: Number($(`[data-po-draft-qty="${index}"]`)?.value || 1),
    price: Number($(`[data-po-draft-price="${index}"]`)?.value || 0),
  }));
}

function handleQuoteProductPick(index) {
  syncQuoteDraftFromForm();
  const line = state.quoteDraft.lines[index];
  const product = findInventoryProductByName(line?.name);
  if (product) {
    state.quoteDraft.lines[index] = {
      ...line,
      productId: product.id,
      name: product.name,
      model: productModel(product),
    };
  }
  renderQuoteDraftForm();
}

function handleQuoteCategorySelect(index, category) {
  syncQuoteDraftFromForm();
  if (!state.quoteDraft?.lines[index]) return;
  state.quoteDraft.lines[index] = {
    ...state.quoteDraft.lines[index],
    category,
    productId: "",
    name: "",
  };
  renderQuoteDraftForm();
}

function handleQuoteProductSelect(index, productId) {
  syncQuoteDraftFromForm();
  const product = state.products.find((item) => item.id === productId);
  if (!product || !state.quoteDraft?.lines[index]) return;
  state.quoteDraft.lines[index] = {
    ...state.quoteDraft.lines[index],
    productId: product.id,
    category: product.category,
    name: product.name,
    model: productModel(product),
  };
  renderQuoteDraftForm();
}

function handlePurchaseProductPick(index) {
  syncPurchaseDraftFromForm();
  const line = state.purchaseOrderDraft.lines[index];
  const product = findInventoryProductByName(line?.name);
  if (product) {
    state.purchaseOrderDraft.lines[index] = {
      ...line,
      productId: product.id,
      name: product.name,
      model: productModel(product),
    };
  }
  renderPurchaseDraftForm();
}

function handlePurchaseCategorySelect(index, category) {
  syncPurchaseDraftFromForm();
  if (!state.purchaseOrderDraft?.lines[index]) return;
  state.purchaseOrderDraft.lines[index] = {
    ...state.purchaseOrderDraft.lines[index],
    category,
    productId: "",
    name: "",
  };
  renderPurchaseDraftForm();
}

function handlePurchaseProductSelect(index, productId) {
  syncPurchaseDraftFromForm();
  const product = state.products.find((item) => item.id === productId);
  if (!product || !state.purchaseOrderDraft?.lines[index]) return;
  state.purchaseOrderDraft.lines[index] = {
    ...state.purchaseOrderDraft.lines[index],
    productId: product.id,
    category: product.category,
    name: product.name,
    model: productModel(product),
  };
  renderPurchaseDraftForm();
}

function findInventoryProductByName(name = "") {
  const normalized = String(name).trim();
  if (!normalized) return null;
  return state.products.find((product) => product.name === normalized) || null;
}

function productModel(product) {
  if (!product) return "";
  return product.model || product.sku || product.id || "";
}

function inventoryHintText(name = "") {
  const product = findInventoryProductByName(name);
  if (!product) return "未連動庫存";
  const isLow = Number(product.stock) <= Number(product.safetyStock);
  return `${product.category}｜庫存 ${product.stock} / 安全 ${product.safetyStock}${isLow ? "｜低庫存" : ""}`;
}

function inventoryHintClass(name = "") {
  const product = findInventoryProductByName(name);
  if (!product) return "muted";
  return Number(product.stock) <= Number(product.safetyStock) ? "low" : "ok";
}

function inventoryCategoryOptions(selectedCategory = "") {
  return [...new Set(state.products.map((product) => product.category).filter(Boolean))]
    .sort()
    .map((category) => `<option value="${escapeHtml(category)}" ${category === selectedCategory ? "selected" : ""}>${escapeHtml(category)}</option>`)
    .join("");
}

function inventoryProductOptions(selectedId = "", category = "") {
  return state.products
    .filter((product) => !category || product.category === category)
    .map((product) => {
      const low = Number(product.stock) <= Number(product.safetyStock) ? " ⚠低庫存" : "";
      const selected = product.id === selectedId ? "selected" : "";
      return `<option value="${escapeHtml(product.id)}" ${selected}>${escapeHtml(product.name)}｜庫存 ${product.stock}${low}</option>`;
    })
    .join("");
}

function updateQuoteDraftInventoryHints() {
  $$("[data-quote-draft-name]").forEach((input, index) => {
    const hint = input.closest(".draft-line")?.querySelector(".inventory-hint");
    if (!hint) return;
    hint.textContent = inventoryHintText(input.value);
    hint.className = `inventory-hint ${inventoryHintClass(input.value)}`;
    if (state.quoteDraft?.lines[index]) state.quoteDraft.lines[index].productId = findInventoryProductByName(input.value)?.id || "";
  });
}

function updatePurchaseDraftInventoryHints() {
  $$("[data-po-draft-name]").forEach((input, index) => {
    const hint = input.closest(".draft-line")?.querySelector(".inventory-hint");
    if (!hint) return;
    hint.textContent = inventoryHintText(input.value);
    hint.className = `inventory-hint ${inventoryHintClass(input.value)}`;
    if (state.purchaseOrderDraft?.lines[index]) state.purchaseOrderDraft.lines[index].productId = findInventoryProductByName(input.value)?.id || "";
  });
}

function renderPurchaseDraftPreview() {
  const preview = $("#purchaseOrderPreview");
  if (!preview || !state.purchaseOrderDraft) return;
  preview.classList.toggle("hide-guide", state.purchaseOrderDraft.printGuide === "hide");
  preview.innerHTML = printablePurchaseOrder({
    ...state.purchaseOrderDraft,
    vendorName: state.purchaseOrderDraft.vendorName || "廠商名稱",
  });
}

function handleDraftStampUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    ensurePurchaseDraft();
    state.purchaseOrderDraft.stampDataUrl = reader.result;
    renderDraftStampPreview();
    renderPurchaseDraftPreview();
  };
  reader.readAsDataURL(file);
}

function renderDraftStampPreview() {
  const preview = $("#poStampDraftPreview");
  if (!preview) return;
  const stamp = state.purchaseOrderDraft?.stampDataUrl;
  preview.innerHTML = stamp
    ? `<a class="stamp-link" href="${stamp}" target="_blank" rel="noopener"><img src="${stamp}" alt="收發章圖片">點擊查看收發章圖片</a>`
    : `<span class="muted">尚未上傳收發章圖片</span>`;
}

function saveQuoteDraft() {
  syncQuoteDraftFromForm();
  upsert(state.quotations, { ...state.quoteDraft, status: "草稿" }, "id");
  save();
  renderQuotations();
}

function savePurchaseDraft() {
  syncPurchaseDraftFromForm();
  upsert(state.purchaseOrders, { ...state.purchaseOrderDraft, status: "草稿" }, "id");
  save();
  renderPurchaseOrders();
}

function printDraftDocument(type) {
  const body = type === "quotation" ? printableQuotation(state.quoteDraft) : printablePurchaseOrder(state.purchaseOrderDraft);
  const printWindow = window.open("", "_blank");
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${type}</title>${printStyle()}</head><body>${body}</body></html>`);
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

function downloadDraftPdf(type) {
  const body = type === "quotation" ? printableQuotation(state.quoteDraft) : printablePurchaseOrder(state.purchaseOrderDraft);
  const id = type === "quotation" ? state.quoteDraft.id : state.purchaseOrderDraft.id;
  if (window.html2pdf) {
    exportHtmlToPdf(body, `${id}.pdf`);
  } else {
    printDraftDocument(type);
  }
}

async function exportHtmlToPdf(html, filename) {
  const wrapper = document.createElement("div");
  wrapper.className = "pdf-export-stage";
  wrapper.innerHTML = html;
  document.body.appendChild(wrapper);
  await waitForImages(wrapper);
  const options = {
    margin: 8,
    filename,
    image: { type: "jpeg", quality: 0.98 },
    html2canvas: {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      scrollX: 0,
      scrollY: 0,
      windowWidth: wrapper.scrollWidth,
      windowHeight: wrapper.scrollHeight,
    },
    jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
    pagebreak: { mode: ["avoid-all", "css", "legacy"] },
  };
  return window.html2pdf().set(options).from(wrapper).save().finally(() => wrapper.remove());
}

function waitForImages(root) {
  const images = [...root.querySelectorAll("img")];
  return Promise.all(
    images.map((image) => {
      if (image.complete) return Promise.resolve();
      return new Promise((resolve) => {
        image.onload = resolve;
        image.onerror = resolve;
      });
    }),
  );
}

function ensureProductNameList() {
  if ($("#productNameOptions")) return;
  const list = document.createElement("datalist");
  list.id = "productNameOptions";
  list.innerHTML = state.products.map((product) => `<option value="${escapeHtml(product.name)}"></option>`).join("");
  document.body.appendChild(list);
}

function setValue(id, value = "") {
  const element = $(`#${id}`);
  if (element) element.value = value || "";
}

function valueOf(id) {
  return $(`#${id}`)?.value || "";
}

function submitEditor(event) {
  event.preventDefault();
  const form = new FormData($("#editorForm"));
  if (state.editing.type === "product") saveProduct(form);
  if (state.editing.type === "stock") saveStockAdjustment(form);
  if (state.editing.type === "customer") saveCustomer(form);
  if (state.editing.type === "order") saveOrder(form);
  if (state.editing.type === "quotation") saveQuotation(form);
  if (state.editing.type === "purchaseOrder") savePurchaseOrder(form);
  save();
  closeDialog();
  render();
}

function saveProduct(form) {
  const existing = state.products.find((product) => product.id === state.editing.id);
  const category = form.get("category");
  const payload = {
    id: existing?.id || uid("PROD"),
    categoryId: state.categories.find((item) => item.name === category)?.id || "CUSTOM",
    category,
    name: form.get("name"),
    sku: form.get("sku") || uid("SKU"),
    stock: Number(form.get("stock") || 0),
    safetyStock: Number(form.get("safetyStock") || 0),
    cost: Number(form.get("cost") || 0),
    price: 0,
    location: form.get("location"),
    status: "正常",
    image: form.get("image"),
    source: existing?.source || "",
    note: form.get("note"),
  };
  upsert(state.products, payload);
}

function saveStockAdjustment(form) {
  const product = state.products.find((item) => item.id === state.editing.id);
  if (!product) return;
  product.stock = Number(form.get("current") || product.stock) + Number(form.get("delta") || 0);
  product.note = [product.note, form.get("note")].filter(Boolean).join("\n");
}

function saveCustomer(form) {
  const existing = state.customers.find((customer) => customer.id === state.editing.id);
  const payload = {
    id: existing?.id || uid("CUS"),
    name: form.get("name"),
    mainCategory: form.get("mainCategory") || "未分類",
    subCategory: form.get("subCategory") || "",
    area: form.get("area") || form.get("subCategory") || "",
    postalCode: form.get("postalCode"),
    type: form.get("mainCategory") || "未分類",
    contact: form.get("contact"),
    phone: form.get("phone"),
    phone2: form.get("phone2"),
    fax: form.get("fax"),
    mobile: form.get("mobile"),
    email: form.get("email"),
    taxId: form.get("taxId"),
    address: form.get("address"),
    note: form.get("note"),
  };
  upsert(state.customers, payload);
}

function saveOrder(form) {
  const customer = state.customers.find((item) => item.id === form.get("customerId"));
  const existing = state.orders.find((order) => order.id === state.editing.id);
  const oldStatus = existing?.status;
  const payload = {
    id: form.get("id"),
    customerId: customer?.id || "",
    customerName: customer?.name || "",
    date: form.get("date"),
    status: form.get("status"),
    lines: readLineEditors(),
    note: form.get("note"),
  };
  upsert(state.orders, payload, "id");
  if (payload.status === "已出貨" && oldStatus !== "已出貨") {
    payload.lines.forEach((line) => {
      const product = state.products.find((item) => item.id === line.productId);
      if (product) product.stock = Math.max(0, Number(product.stock) - Number(line.qty || 0));
    });
  }
}

function saveQuotation(form) {
  const payload = {
    id: form.get("id"),
    date: form.get("date"),
    status: form.get("status"),
    customerName: form.get("customerName"),
    attn: form.get("attn"),
    tel: form.get("tel"),
    fax: form.get("fax"),
    validUntil: form.get("validUntil"),
    lines: readQuoteLineEditors().filter((line) => line.name || line.model || line.price),
    note: form.get("note"),
    warranty: form.get("warranty"),
  };
  upsert(state.quotations, payload, "id");
}

function savePurchaseOrder(form) {
  const vendor = state.customers.find((item) => item.id === form.get("customerId"));
  const payload = {
    id: form.get("id"),
    date: form.get("date"),
    status: form.get("status"),
    customerId: vendor?.id || "",
    vendorName: form.get("vendorName") || vendor?.name || "",
    mainCategory: form.get("poMainCategory") || vendorMainCategory(vendor || {}),
    subCategory: form.get("poSubCategory") || vendorSubCategory(vendor || {}),
    contact: form.get("contact"),
    phone: form.get("phone"),
    taxId: form.get("taxId"),
    address: form.get("address"),
    lines: readPurchaseLineEditors().filter((line) => line.name || line.qty || line.price),
    stampDataUrl: state.editing.stampDataUrl || "",
    note: form.get("note"),
  };
  upsert(state.purchaseOrders, payload, "id");
}

function upsert(collection, payload, key = "id") {
  const index = collection.findIndex((item) => item[key] === payload[key]);
  if (index >= 0) collection[index] = payload;
  else collection.unshift(payload);
}

function deleteEditingRecord() {
  if (!state.editing?.id) return;
  if (!confirm("確定要刪除這筆資料？")) return;
  if (state.editing.type === "product") state.products = state.products.filter((product) => product.id !== state.editing.id);
  if (state.editing.type === "customer") state.customers = state.customers.filter((customer) => customer.id !== state.editing.id);
  if (state.editing.type === "order") state.orders = state.orders.filter((order) => order.id !== state.editing.id);
  if (state.editing.type === "quotation") state.quotations = state.quotations.filter((quote) => quote.id !== state.editing.id);
  if (state.editing.type === "purchaseOrder") state.purchaseOrders = state.purchaseOrders.filter((order) => order.id !== state.editing.id);
  save();
  closeDialog();
  render();
}

function closeDialog() {
  $("#editorDialog").close();
  state.editing = null;
}

function exportData() {
  const blob = new Blob([localStorage.getItem(STORAGE_KEY)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `fwmedical-data-${today()}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

function importData(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    Object.assign(state, JSON.parse(reader.result));
    save();
    render();
  };
  reader.readAsText(file);
}

async function resetData() {
  if (!confirm("確定要清除目前資料並回復網站產品範例？")) return;
  localStorage.removeItem(STORAGE_KEY);
  state.categories = [];
  state.products = [];
  state.customers = [];
  state.orders = [];
  state.quotations = [];
  state.purchaseOrders = [];
  await loadSeedData();
  save();
  render();
}

boot().catch((error) => {
  document.body.innerHTML = `<main class="main"><h1>載入失敗</h1><p>請用本機伺服器開啟此系統，例如執行 <code>npx serve .</code>，或檢查 products-scraped.json 是否存在。</p><pre>${escapeHtml(error.message)}</pre></main>`;
});
