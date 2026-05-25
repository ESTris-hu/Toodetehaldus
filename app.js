const storageKey = "sales-monitor-products";
const backlogStorageKey = "sales-monitor-photo-backlog";
const defaultCategory = "Naiste riided/jalatsid";

const demoProducts = [
  {
    id: crypto.randomUUID(),
    name: "Linane kleit",
    productCategory: "Naiste riided/jalatsid",
    brand: "Zara",
    location: "Riiul A3",
    description: "Heas korras, beež, vööga mudel",
    size: "M",
    purchasePrice: 8,
    salePrice: 24,
    listedDate: "2026-05-01",
    soldDate: "2026-05-18",
    status: "Müüdud",
    salesChannel: "Yaga",
  },
  {
    id: crypto.randomUUID(),
    name: "Terasest joogipudel",
    productCategory: "Aksessuaarid",
    brand: "Ion8",
    location: "Kast 12",
    description: "Uus, 750 ml, matt must",
    size: "750 ml",
    purchasePrice: 5.5,
    salePrice: 14,
    listedDate: "2026-05-10",
    soldDate: "",
    status: "Pildistatud",
    salesChannel: "Vinted",
  },
  {
    id: crypto.randomUUID(),
    name: "LED laualamp",
    productCategory: "Aksessuaarid",
    brand: "",
    location: "Riiul C1",
    description: "Töökorras, kolm valgusrežiimi",
    size: "38 cm",
    purchasePrice: 12,
    salePrice: 29,
    listedDate: "",
    soldDate: "",
    status: "Ootel",
    salesChannel: "Bažaar",
  },
];

let products = loadProducts().map(normalizeProduct);
let photoBacklog = loadPhotoBacklog().map(normalizeBacklogItem);

const form = document.querySelector("#productForm");
const backlogForm = document.querySelector("#backlogForm");
const tableBody = document.querySelector("#productTable");
const emptyStateTemplate = document.querySelector("#emptyStateTemplate");
const searchInput = document.querySelector("#searchInput");
const chart = document.querySelector("#salesChart");
const chartContext = chart.getContext("2d");
const categoryLeaderboard = document.querySelector("#categoryLeaderboard");
const activeInventoryList = document.querySelector("#activeInventoryList");
const activeInventoryCount = document.querySelector("#activeInventoryCount");
const backlogList = document.querySelector("#backlogList");
const filterButtons = document.querySelectorAll("[data-filter]");
let activeFilter = "inStock";

const fields = {
  editingId: document.querySelector("#editingId"),
  name: document.querySelector("#nameInput"),
  productCategory: document.querySelector("#productCategoryInput"),
  brand: document.querySelector("#brandInput"),
  location: document.querySelector("#locationInput"),
  description: document.querySelector("#descriptionInput"),
  size: document.querySelector("#sizeInput"),
  purchasePrice: document.querySelector("#purchasePriceInput"),
  salePrice: document.querySelector("#salePriceInput"),
  listedDate: document.querySelector("#listedDateInput"),
  soldDate: document.querySelector("#soldDateInput"),
  status: document.querySelector("#statusInput"),
  salesChannels: document.querySelectorAll('input[name="salesChannel"]'),
};

const backlogFields = {
  category: document.querySelector("#backlogCategoryInput"),
  quantity: document.querySelector("#backlogQuantityInput"),
};

const metrics = {
  productCount: document.querySelector("#productCount"),
  waitingCount: document.querySelector("#waitingCount"),
  photoBacklogCount: document.querySelector("#photoBacklogCount"),
  totalCost: document.querySelector("#totalCost"),
  totalRevenue: document.querySelector("#totalRevenue"),
  soldCount: document.querySelector("#soldCount"),
  soldRevenue: document.querySelector("#soldRevenue"),
  topCategory: document.querySelector("#topCategory"),
};

document.querySelector("#seedDemoButton").addEventListener("click", () => {
  products = demoProducts.map((product) => ({ ...product, id: crypto.randomUUID() }));
  photoBacklog = [
    { category: "Naiste riided/jalatsid", quantity: 5 },
  ];
  persist();
  render();
});

document.querySelector("#clearButton").addEventListener("click", () => {
  if (!products.length) return;
  const confirmed = window.confirm("Kas soovid kõik tooted kustutada?");
  if (!confirmed) return;
  products = [];
  photoBacklog = [];
  persist();
  resetForm();
  render();
});

searchInput.addEventListener("input", render);

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    render();
  });
});

fields.salesChannels.forEach((input) => {
  input.addEventListener("change", () => {
    if (input.value === "Ootel" && input.checked) {
      fields.salesChannels.forEach((channelInput) => {
        channelInput.checked = channelInput.value === "Ootel";
      });
      return;
    }

    if (input.value !== "Ootel" && input.checked) {
      const waitingInput = Array.from(fields.salesChannels).find((channelInput) => channelInput.value === "Ootel");
      if (waitingInput) waitingInput.checked = false;
    }

    const hasSelectedChannel = Array.from(fields.salesChannels).some((channelInput) => channelInput.checked);
    if (!hasSelectedChannel) {
      setSelectedSalesChannels(["Ootel"]);
    }
  });
});

fields.status.addEventListener("change", () => {
  if (fields.status.value === "Müüdud" && !fields.soldDate.value) {
    fields.soldDate.value = todayInputValue();
  }
});

form.addEventListener("submit", (event) => {
  event.preventDefault();

  const product = {
    id: fields.editingId.value || crypto.randomUUID(),
    name: fields.name.value.trim(),
    productCategory: fields.productCategory.value,
    brand: fields.brand.value.trim(),
    location: fields.location.value.trim(),
    description: fields.description.value.trim(),
    size: fields.size.value.trim(),
    purchasePrice: Number(fields.purchasePrice.value),
    salePrice: Number(fields.salePrice.value),
    listedDate: fields.listedDate.value || todayInputValue(),
    soldDate: fields.status.value === "Müüdud" ? fields.soldDate.value || todayInputValue() : fields.soldDate.value,
    status: fields.status.value,
    salesChannel: selectedSalesChannels(),
  };

  if (!product.name || !product.location) return;

  const existingIndex = products.findIndex((item) => item.id === product.id);
  if (existingIndex >= 0) {
    products[existingIndex] = product;
  } else {
    products.push(product);
  }

  products.sort((a, b) => statusOrder(a.status) - statusOrder(b.status) || b.salePrice - a.salePrice);
  persist();
  resetForm();
  render();
});

backlogForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const category = backlogFields.category.value;
  const quantity = Number(backlogFields.quantity.value);
  if (!category || quantity <= 0) return;

  const existingItem = photoBacklog.find((item) => item.category === category);
  if (existingItem) {
    existingItem.quantity += quantity;
  } else {
    photoBacklog.push({ category, quantity });
  }

  photoBacklog.sort((a, b) => b.quantity - a.quantity || a.category.localeCompare(b.category));
  backlogFields.quantity.value = 1;
  persist();
  render();
});

backlogList.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-backlog-action]");
  if (!button) return;

  const category = button.dataset.category;
  const item = photoBacklog.find((backlogItem) => backlogItem.category === category);
  if (!item) return;

  if (button.dataset.backlogAction === "decrease") {
    item.quantity -= 1;
  }

  if (button.dataset.backlogAction === "increase") {
    item.quantity += 1;
  }

  if (button.dataset.backlogAction === "delete" || item.quantity <= 0) {
    photoBacklog = photoBacklog.filter((backlogItem) => backlogItem.category !== category);
  }

  persist();
  render();
});

tableBody.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;

  const product = products.find((item) => item.id === button.dataset.id);
  if (!product) return;

  if (button.dataset.action === "edit") {
    fillForm(product);
  }

  if (button.dataset.action === "delete") {
    products = products.filter((item) => item.id !== product.id);
    persist();
    render();
  }
});

window.addEventListener("resize", drawChart);

function render() {
  const visibleProducts = filteredProducts();
  renderMetrics();
  renderTable(visibleProducts);
  drawChart(visibleProducts);
  renderCategoryLeaderboard();
  renderActiveInventory();
  renderPhotoBacklog();
  renderFilterButtons();
}

function renderMetrics() {
  const totalCost = products.reduce((sum, product) => sum + product.purchasePrice, 0);
  const activeSaleRevenue = products
    .filter((product) => product.status === "Müügis")
    .reduce((sum, product) => sum + product.salePrice, 0);
  const waitingCount = products.filter((product) => product.salesChannel.includes("Ootel")).length;
  const soldProducts = products.filter(isSold);
  const soldRevenue = soldProducts.reduce((sum, product) => sum + product.salePrice, 0);
  const topCategory = categoryStats(soldProducts)[0]?.category || "-";
  const photoBacklogCount = photoBacklog.reduce((sum, item) => sum + item.quantity, 0);

  metrics.productCount.textContent = products.length;
  metrics.waitingCount.textContent = waitingCount;
  metrics.photoBacklogCount.textContent = photoBacklogCount;
  metrics.totalCost.textContent = formatMoney(totalCost);
  metrics.totalRevenue.textContent = formatMoney(activeSaleRevenue);
  metrics.soldCount.textContent = soldProducts.length;
  metrics.soldRevenue.textContent = formatMoney(soldRevenue);
  metrics.topCategory.textContent = topCategory;
}

function renderTable(visibleProducts) {
  tableBody.replaceChildren();

  if (!visibleProducts.length) {
    tableBody.append(emptyStateTemplate.content.cloneNode(true));
    return;
  }

  visibleProducts.forEach((product) => {
    const row = document.createElement("tr");
    row.className = `status-row ${statusClass(product.status)}`;
    row.innerHTML = `
      <td>
        <span class="product-name">${escapeHtml(product.name)}</span>
        ${product.description ? `<span class="note">${escapeHtml(product.description)}</span>` : ""}
      </td>
      <td>${escapeHtml(product.productCategory)}</td>
      <td>${escapeHtml(product.brand || "-")}</td>
      <td>${escapeHtml(product.location)}</td>
      <td>${escapeHtml(product.size || "-")}</td>
      <td>${formatMoney(product.purchasePrice)}</td>
      <td>${formatMoney(product.salePrice)}</td>
      <td>${formatMoney(profit(product))}</td>
      <td><span class="pill ${statusClass(product.status)}">${escapeHtml(product.status)}</span></td>
      <td>${saleDuration(product)}</td>
      <td>${isSold(product) ? formatMoney(product.salePrice) : "-"}</td>
      <td>${formatDate(product.listedDate)}</td>
      <td>${formatDate(product.soldDate)}</td>
      <td>${escapeHtml(formatSalesChannels(product.salesChannel))}</td>
      <td>
        <div class="actions">
          <button class="mini-button" data-action="edit" data-id="${product.id}" type="button">Muuda</button>
          <button class="mini-button" data-action="delete" data-id="${product.id}" type="button">Kustuta</button>
        </div>
      </td>
    `;
    tableBody.append(row);
  });
}

function renderActiveInventory() {
  const activeProducts = products
    .filter((product) => !isSold(product))
    .sort((a, b) => statusOrder(b.status) - statusOrder(a.status) || daysSinceListed(b) - daysSinceListed(a));

  const photoBacklogCount = photoBacklog.reduce((sum, item) => sum + item.quantity, 0);
  activeInventoryCount.textContent = activeProducts.length + photoBacklogCount;

  if (!activeProducts.length && !photoBacklog.length) {
    activeInventoryList.innerHTML = `<div class="inventory-empty">Praegu pole laos aktiivseid tooteid.</div>`;
    return;
  }

  const productCards = activeProducts
    .slice(0, 8)
    .map(
      (product) => `
        <article class="inventory-card">
          <div>
            <span class="pill ${statusClass(product.status)}">${escapeHtml(product.status)}</span>
            <h4>${escapeHtml(product.name)}</h4>
            <p>${escapeHtml(product.location)} · ${escapeHtml(formatSalesChannels(product.salesChannel))}</p>
          </div>
          <div class="inventory-card-meta">
            <strong>${formatMoney(product.salePrice)}</strong>
            <span>${saleDuration(product)}</span>
          </div>
        </article>
      `
    )
    .join("");

  const backlogCards = photoBacklog
    .slice(0, 6)
    .map(
      (item) => `
        <article class="inventory-card backlog-card">
          <div>
            <span class="pill backlog">Pildistamata</span>
            <h4>${escapeHtml(item.category)}</h4>
            <p>Vajab pildistamist ja kirjeldamist</p>
          </div>
          <div class="inventory-card-meta">
            <strong>${item.quantity} tk</strong>
            <span>laos</span>
          </div>
        </article>
      `
    )
    .join("");

  activeInventoryList.innerHTML = `${backlogCards}${productCards}`;
}

function renderPhotoBacklog() {
  if (!photoBacklog.length) {
    backlogList.innerHTML = `<div class="backlog-empty">Pildistamist ootavaid üldkoguseid pole lisatud.</div>`;
    return;
  }

  backlogList.innerHTML = photoBacklog
    .map(
      (item) => `
        <div class="backlog-row">
          <div>
            <strong>${escapeHtml(item.category)}</strong>
            <span>${item.quantity} eset ootab pildistamist</span>
          </div>
          <div class="backlog-actions">
            <button class="mini-button" data-backlog-action="decrease" data-category="${escapeHtml(item.category)}" type="button">-</button>
            <button class="mini-button" data-backlog-action="increase" data-category="${escapeHtml(item.category)}" type="button">+</button>
            <button class="mini-button" data-backlog-action="delete" data-category="${escapeHtml(item.category)}" type="button">Kustuta</button>
          </div>
        </div>
      `
    )
    .join("");
}

function renderFilterButtons() {
  filterButtons.forEach((button) => {
    const filter = button.dataset.filter;
    const count = products.filter((product) => matchesStatusFilter(product, filter)).length;
    button.classList.toggle("active", filter === activeFilter);
    button.textContent = `${filterLabel(filter)} ${count}`;
  });
}

function drawChart(sourceProducts = filteredProducts()) {
  const scale = window.devicePixelRatio || 1;
  const rect = chart.getBoundingClientRect();
  chart.width = Math.max(1, Math.floor(rect.width * scale));
  chart.height = Math.max(1, Math.floor(rect.height * scale));
  chartContext.setTransform(scale, 0, 0, scale, 0, 0);
  chartContext.clearRect(0, 0, rect.width, rect.height);

  const padding = { top: 20, right: 18, bottom: 46, left: 54 };
  const width = rect.width - padding.left - padding.right;
  const height = rect.height - padding.top - padding.bottom;

  chartContext.strokeStyle = "#dbe3ec";
  chartContext.lineWidth = 1;
  chartContext.beginPath();
  chartContext.moveTo(padding.left, padding.top);
  chartContext.lineTo(padding.left, padding.top + height);
  chartContext.lineTo(padding.left + width, padding.top + height);
  chartContext.stroke();

  if (activeFilter === "sold") {
    drawSoldCategoryChart(sourceProducts, padding, width, height);
    return;
  }

  drawCategoryCountChart(sourceProducts, padding, width, height);
}

function drawSoldCategoryChart(sourceProducts, padding, width, height) {
  const topCategories = categoryStats(sourceProducts.filter(isSold)).slice(0, 5);
  const maxCount = Math.max(...topCategories.map((item) => item.count), 1);

  if (!topCategories.length) {
    chartContext.fillStyle = "#637083";
    chartContext.font = "14px Arial";
    chartContext.fillText("Müüdud toodete kategooriad ilmuvad siia.", padding.left, padding.top + 32);
    return;
  }

  const gap = 16;
  const barWidth = Math.max(24, (width - gap * (topCategories.length - 1)) / topCategories.length);

  topCategories.forEach((item, index) => {
    const barHeight = Math.max(6, (item.count / maxCount) * (height - 16));
    const x = padding.left + index * (barWidth + gap);
    const y = padding.top + height - barHeight;

    chartContext.fillStyle = "#0f8a5f";
    chartContext.fillRect(x, y, barWidth, barHeight);

    chartContext.fillStyle = "#17202a";
    chartContext.font = "12px Arial";
    chartContext.fillText(`${item.count} tk · ${formatMoney(item.revenue)}`, x, y - 7);

    chartContext.save();
    chartContext.translate(x + 2, padding.top + height + 18);
    chartContext.rotate(-0.35);
    chartContext.fillStyle = "#637083";
    chartContext.fillText(shortLabel(item.category), 0, 0);
    chartContext.restore();
  });
}

function drawCategoryCountChart(sourceProducts, padding, width, height) {
  const topCategories = chartCategoryStats(sourceProducts).slice(0, 5);
  const maxCount = Math.max(...topCategories.map((item) => item.count), 1);

  if (!topCategories.length) {
    chartContext.fillStyle = "#637083";
    chartContext.font = "14px Arial";
    chartContext.fillText(`${filterLabel(activeFilter)} valikus ei ole praegu tooteid.`, padding.left, padding.top + 32);
    return;
  }

  const gap = 16;
  const barWidth = Math.max(24, (width - gap * (topCategories.length - 1)) / topCategories.length);

  topCategories.forEach((item, index) => {
    const barHeight = Math.max(6, (item.count / maxCount) * (height - 16));
    const x = padding.left + index * (barWidth + gap);
    const y = padding.top + height - barHeight;

    chartContext.fillStyle = "#2563eb";
    chartContext.fillRect(x, y, barWidth, barHeight);

    chartContext.fillStyle = "#17202a";
    chartContext.font = "12px Arial";
    chartContext.fillText(`${item.count} tk`, x, y - 7);

    chartContext.save();
    chartContext.translate(x + 2, padding.top + height + 18);
    chartContext.rotate(-0.35);
    chartContext.fillStyle = "#637083";
    chartContext.fillText(shortLabel(item.category), 0, 0);
    chartContext.restore();
  });
}

function renderCategoryLeaderboard() {
  const stats = categoryStats(products.filter(isSold));

  if (!stats.length) {
    categoryLeaderboard.innerHTML = `<span class="leaderboard-empty">Müüdud kategooriate kokkuvõte tekib siis, kui mõni toode on märgitud müüduks.</span>`;
    return;
  }

  categoryLeaderboard.innerHTML = stats
    .slice(0, 5)
    .map(
      (item, index) => `
        <div class="leaderboard-item">
          <span>${index + 1}. ${escapeHtml(item.category)}</span>
          <strong>${item.count} tk · ${formatMoney(item.revenue)}</strong>
        </div>
      `
    )
    .join("");
}

function filteredProducts() {
  const query = searchInput.value.trim().toLowerCase();
  return products.filter((product) => {
    const matchesQuery =
      !query ||
      [
        product.name,
        product.productCategory,
        product.brand,
        product.location,
        product.description,
        product.size,
        product.status,
        product.listedDate,
        product.soldDate,
        formatSalesChannels(product.salesChannel),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query);

    return matchesQuery && matchesStatusFilter(product, activeFilter);
  });
}

function fillForm(product) {
  fields.editingId.value = product.id;
  fields.name.value = product.name;
  fields.productCategory.value = product.productCategory;
  fields.brand.value = product.brand;
  fields.location.value = product.location;
  fields.description.value = product.description;
  fields.size.value = product.size;
  fields.purchasePrice.value = product.purchasePrice;
  fields.salePrice.value = product.salePrice;
  fields.listedDate.value = product.listedDate;
  fields.soldDate.value = product.soldDate;
  fields.status.value = product.status;
  setSelectedSalesChannels(product.salesChannel);
  fields.name.focus();
}

function resetForm() {
  form.reset();
  fields.editingId.value = "";
  fields.productCategory.value = defaultCategory;
  fields.listedDate.value = todayInputValue();
  fields.soldDate.value = "";
  fields.status.value = "Ootel";
  setSelectedSalesChannels(["Ootel"]);
}

function normalizeProduct(product) {
  return {
    id: product.id || crypto.randomUUID(),
    name: product.name || "",
    productCategory: normalizeCategory(product.productCategory),
    brand: product.brand || "",
    location: product.location || product.category || "",
    description: product.description || product.notes || "",
    size: product.size || "",
    purchasePrice: Number(product.purchasePrice ?? product.cost ?? 0),
    salePrice: Number(product.salePrice ?? product.price ?? 0),
    listedDate: product.listedDate || "",
    soldDate: product.soldDate || "",
    status: normalizeStatus(product.status),
    salesChannel: normalizeSalesChannels(product.salesChannel),
  };
}

function normalizeBacklogItem(item) {
  return {
    category: normalizeCategory(item.category),
    quantity: Math.max(0, Number(item.quantity) || 0),
  };
}

function selectedSalesChannels() {
  const selected = Array.from(fields.salesChannels)
    .filter((input) => input.checked)
    .map((input) => input.value);

  return selected.length ? selected : ["Ootel"];
}

function setSelectedSalesChannels(channels) {
  const normalizedChannels = normalizeSalesChannels(channels);
  fields.salesChannels.forEach((input) => {
    input.checked = normalizedChannels.includes(input.value);
  });
}

function normalizeSalesChannels(channels) {
  if (Array.isArray(channels)) return channels.length ? channels : ["Ootel"];
  if (typeof channels === "string" && channels) return [channels];
  return ["Ootel"];
}

function formatSalesChannels(channels) {
  return normalizeSalesChannels(channels).join(", ");
}

function normalizeCategory(category) {
  const categoryMap = {
    "Naiste riided": "Naiste riided/jalatsid",
    "Naiste kleidid": "Naiste riided/jalatsid",
    "Naiste pluusid": "Naiste riided/jalatsid",
    "Naiste püksid": "Naiste riided/jalatsid",
    "Naiste seelikud": "Naiste riided/jalatsid",
    "Naiste kampsunid": "Naiste riided/jalatsid",
    "Naiste jakid/mantlid": "Naiste riided/jalatsid",
    "Naiste jalatsid": "Naiste riided/jalatsid",
    "Naiste kotid": "Naiste riided/jalatsid",
    "Tüdrukute riided": "Tüdrukute riided/jalatsid",
    "Tüdrukute jalatsid": "Tüdrukute riided/jalatsid",
  };

  return categoryMap[category] || category || defaultCategory;
}

function normalizeStatus(status) {
  const allowed = ["Ootel", "Pildistatud", "Müügis", "Müüdud"];
  if (allowed.includes(status)) return status;
  if (status === "Aktiivne") return "Müügis";
  if (status === "Jälgimisel") return "Ootel";
  return "Ootel";
}

function statusOrder(status) {
  return {
    Ootel: 1,
    Pildistatud: 2,
    Müügis: 3,
    Müüdud: 4,
  }[status] || 9;
}

function profit(product) {
  return product.salePrice - product.purchasePrice;
}

function isSold(product) {
  return product.status === "Müüdud" || Boolean(product.soldDate);
}

function saleDuration(product) {
  if (!product.listedDate) return "-";
  const days = daysSinceListed(product);
  return `${days} p`;
}

function daysSinceListed(product) {
  if (!product.listedDate) return 0;
  const start = new Date(`${product.listedDate}T00:00:00`);
  const end = product.soldDate ? new Date(`${product.soldDate}T00:00:00`) : new Date();
  return Math.max(0, Math.round((end - start) / 86400000));
}

function matchesStatusFilter(product, filter) {
  if (filter === "all") return true;
  if (filter === "inStock") return !isSold(product);
  if (filter === "onSale") return product.status === "Müügis";
  if (filter === "photographed") return product.status === "Pildistatud";
  if (filter === "sold") return isSold(product);
  return true;
}

function filterLabel(filter) {
  return {
    all: "Kõik",
    inStock: "Laos",
    onSale: "Müügis",
    photographed: "Pildistatud",
    sold: "Müüdud",
  }[filter];
}

function categoryStats(sourceProducts) {
  const stats = new Map();
  sourceProducts.forEach((product) => {
    const category = product.productCategory || defaultCategory;
    const current = stats.get(category) || { category, count: 0, revenue: 0 };
    current.count += 1;
    current.revenue += product.salePrice;
    stats.set(category, current);
  });

  return Array.from(stats.values()).sort((a, b) => b.count - a.count || b.revenue - a.revenue);
}

function chartCategoryStats(sourceProducts) {
  const stats = categoryStats(sourceProducts);
  const shouldIncludeBacklog = activeFilter === "inStock" || activeFilter === "all";

  if (!shouldIncludeBacklog) return stats;

  const mergedStats = new Map(stats.map((item) => [item.category, { ...item }]));
  photoBacklog.forEach((item) => {
    const current = mergedStats.get(item.category) || { category: item.category, count: 0, revenue: 0 };
    current.count += item.quantity;
    mergedStats.set(item.category, current);
  });

  return Array.from(mergedStats.values()).sort((a, b) => b.count - a.count || b.revenue - a.revenue);
}

function formatMoney(value) {
  return new Intl.NumberFormat("et-EE", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("et-EE").format(new Date(`${value}T00:00:00`));
}

function todayInputValue() {
  const today = new Date();
  const offsetDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000);
  return offsetDate.toISOString().slice(0, 10);
}

function statusClass(status) {
  if (status === "Müügis") return "ok";
  if (status === "Pildistatud") return "watch";
  if (status === "Müüdud") return "sold";
  return "stop";
}

function shortLabel(label) {
  return label.length > 16 ? `${label.slice(0, 15)}...` : label;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };
    return entities[char];
  });
}

function persist() {
  localStorage.setItem(storageKey, JSON.stringify(products));
  localStorage.setItem(backlogStorageKey, JSON.stringify(photoBacklog));
}

function loadProducts() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || [];
  } catch {
    return [];
  }
}

function loadPhotoBacklog() {
  try {
    return JSON.parse(localStorage.getItem(backlogStorageKey)) || [];
  } catch {
    return [];
  }
}

render();
resetForm();
