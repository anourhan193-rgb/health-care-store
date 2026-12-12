"use strict";

const DEFAULT_CONFIG = {
  owner: "anourhan193-rgb",
  repo: "health-care-store",
  branch: "main",
  path: "products.json"
};
const CONFIG_KEY = "healthCare:github";
const TOKEN_KEY = "healthCare:github-token";
const SHEET_CSV_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQX6-lkfwu06oaI2wwGSX2QeNqxqv17CjDn0AuCitC1hISZmcohT4wIr4payb54Urrgd135BpX3nspk/pub?gid=0&single=true&output=csv";
const CATEGORY_NAMES = {
  homecare: "الرعاية الصحية",
  students: "الكليات العلمية",
  laboratory: "معامل التحاليل الطبية"
};

let config = { ...DEFAULT_CONFIG };
let token = "";
let products = [];
let ready = false;
let dirty = false;

const $ = id => document.getElementById(id);

function setStatus(message, kind = "") {
  $("status").textContent = message;
  $("status").className = kind;
}

function encodeBase64(value) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach(byte => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function decodeBase64(value) {
  const binary = atob(value.replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function githubHeaders() {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28"
  };
}

function contentsUrl() {
  const path = config.path.split("/").map(encodeURIComponent).join("/");
  return `https://api.github.com/repos/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/contents/${path}`;
}

function normalizeText(value) {
  return String(value ?? "").trim().toLowerCase()
    .replace(/[أإآ]/g, "ا").replace(/ة/g, "ه")
    .replace(/[\s_\-]+/g, " ");
}

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quoted && next === '"') {
      field += '"';
      i++;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(field.trim());
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i++;
      row.push(field.trim());
      if (row.some(value => value !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  row.push(field.trim());
  if (row.some(value => value !== "")) rows.push(row);
  return rows;
}

function findColumn(headers, aliases, fallback = -1) {
  const normalizedHeaders = headers.map(normalizeText);
  for (const alias of aliases) {
    const target = normalizeText(alias);
    const index = normalizedHeaders.findIndex(header => header === target || header.includes(target));
    if (index !== -1) return index;
  }
  return fallback;
}

function normalizePrice(value) {
  const cleaned = String(value ?? "").trim()
    .replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/[۰-۹]/g, digit => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/جنيه|ج\.م|EGP|LE/gi, "")
    .replace(/[٬,،\s]/g, "").replace(/٫/g, ".")
    .replace(/[^\d.-]/g, "");
  if (!cleaned || !/\d/.test(cleaned)) return "";
  const price = Number(cleaned);
  return Number.isFinite(price) && price >= 0 ? String(price) : "";
}

function mapCategory(value) {
  const category = normalizeText(value);
  if (category.includes("معمل") || category.includes("تحاليل") || category.includes("laboratory") || category === "lab") return "laboratory";
  if (category.includes("كليه") || category.includes("كليات") || category.includes("علميه") || category.includes("علوم") || category.includes("science") || category.includes("طلاب")) return "students";
  return "homecare";
}

function parseSheet(csv) {
  const rows = parseCSV(csv);
  if (rows.length < 2) throw new Error("جدول المنتجات لا يحتوي على بيانات.");
  const headers = rows[0];
  const nameIndex = findColumn(headers, ["name", "product", "product name", "اسم المنتج", "المنتج"], 0);
  const priceIndex = findColumn(headers, ["price", "السعر", "سعر المنتج", "سعر"], 1);
  const descriptionIndex = findColumn(headers, ["description", "الوصف", "وصف المنتج"]);
  const imageIndex = findColumn(headers, ["image", "image url", "الصورة", "رابط الصورة"]);
  const categoryIndex = findColumn(headers, ["category", "القسم", "التصنيف"]);
  const idIndex = findColumn(headers, ["id", "product id", "كود المنتج", "رقم المنتج"]);
  const minimumIndex = findColumn(headers, ["minimum quantity", "min quantity", "اقل كمية", "الحد الادنى للكمية"]);
  const stockIndex = findColumn(headers, ["out of stock", "stock status", "نفذت الكمية", "نفاد الكمية", "حالة المخزون", "التوفر", "متوفر"]);

  return rows.slice(1).map((row, index) => {
    const name = String(row[nameIndex] || "").trim();
    if (!name) return null;
    const category = mapCategory(row[categoryIndex] || "");
    const minimum = Number(String(row[minimumIndex] || "1").replace(/[٠-٩]/g, digit => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit))));
    const unavailable = stockIndex >= 0 && /^(نعم|نفد|نفذت|غير متوفر|غير متاح|out of stock|true|yes|1)$/i.test(String(row[stockIndex] || "").trim());
    return {
      id: String(row[idIndex] || `${category}-${index}-${name}`),
      name,
      price: normalizePrice(row[priceIndex]),
      image: String(row[imageIndex] || "").trim(),
      description: String(row[descriptionIndex] || "").trim(),
      category,
      minQuantity: Number.isInteger(minimum) && minimum >= 1 && minimum <= 50 ? minimum : 1,
      outOfStock: unavailable
    };
  }).filter(Boolean);
}

function validateProducts(value) {
  if (!Array.isArray(value)) throw new Error("ملف المنتجات يجب أن يحتوي على قائمة.");
  return value.map((product, index) => {
    if (!product || typeof product !== "object" || Array.isArray(product)) {
      throw new Error(`بيانات المنتج رقم ${index + 1} غير صالحة.`);
    }
    const name = String(product.name || "").trim();
    const category = String(product.category || "");
    const price = product.price === "" || product.price == null ? "" : Number(product.price);
    if (!name || !Object.hasOwn(CATEGORY_NAMES, category) ||
        (price !== "" && (!Number.isFinite(price) || price < 0))) {
      throw new Error(`بيانات المنتج رقم ${index + 1} غير مكتملة أو غير صالحة.`);
    }
    const minimum = Number(product.minQuantity || 1);
    return {
      ...product,
      id: String(product.id ?? `${category}-${Date.now()}-${index}`),
      name,
      price: price === "" ? "" : String(price),
      category,
      description: String(product.description || ""),
      image: String(product.image || ""),
      minQuantity: Number.isInteger(minimum) && minimum >= 1 && minimum <= 50 ? minimum : 1,
      outOfStock: Boolean(product.outOfStock)
    };
  });
}

async function loadFromSheet() {
  const response = await fetch(SHEET_CSV_URL, { cache: "no-store" });
  if (!response.ok) throw new Error(`تعذر تحميل جدول المنتجات (${response.status}).`);
  return validateProducts(parseSheet(await response.text()));
}

async function readGitHubProducts() {
  const url = `${contentsUrl()}?ref=${encodeURIComponent(config.branch)}`;
  const response = await fetch(url, { headers: githubHeaders() });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`تعذرت قراءة ملف المنتجات (${response.status}). تأكدي من التوكن والصلاحيات.`);
  }
  const file = await response.json();
  return { products: validateProducts(JSON.parse(decodeBase64(file.content))), sha: file.sha };
}

function markChanged(message) {
  dirty = true;
  $("publishBtn").disabled = false;
  setStatus(message);
}

function renderProducts() {
  $("productCount").textContent = `${products.length} منتج`;
  $("productsList").innerHTML = products.map(product => `
    <tr>
      <td>${product.image ? `<img class="product-thumb" src="${escapeHTML(product.image)}" alt="">` : "—"}</td>
      <td>${escapeHTML(product.name)}</td>
      <td>${escapeHTML(CATEGORY_NAMES[product.category])}</td>
      <td>${product.price === "" ? "السعر عند الطلب" : `${escapeHTML(product.price)} ج.م`}</td>
      <td>${product.outOfStock ? "نفذت الكمية" : `متاح — أقل كمية ${Number(product.minQuantity || 1)}`}</td>
      <td><div class="mini-actions">
        <button class="btn add" type="button" data-edit="${escapeHTML(product.id)}">تعديل</button>
        <button class="btn danger" type="button" data-delete="${escapeHTML(product.id)}">حذف</button>
      </div></td>
    </tr>
  `).join("");
  $("emptyMessage").classList.toggle("hidden", products.length > 0);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function resetForm() {
  $("productForm").reset();
  $("productId").value = "";
  $("minQuantity").value = "1";
  $("saveBtn").textContent = "إضافة المنتج";
  $("cancelBtn").classList.add("hidden");
}

function editProduct(product) {
  $("productId").value = product.id;
  $("name").value = product.name;
  $("price").value = product.price;
  $("category").value = product.category;
  $("minQuantity").value = product.minQuantity || 1;
  $("image").value = product.image || "";
  $("description").value = product.description || "";
  $("outOfStock").checked = Boolean(product.outOfStock);
  $("saveBtn").textContent = "حفظ التعديل";
  $("cancelBtn").classList.remove("hidden");
  $("name").focus();
}

function downloadJSON() {
  const blob = new Blob([JSON.stringify(products, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "health-care-products.json";
  link.click();
  URL.revokeObjectURL(url);
}

async function publishProducts() {
  if (!ready || !dirty) return;
  $("publishBtn").disabled = true;
  setStatus("جارٍ الحفظ والنشر... ⏳");
  try {
    const existing = await readGitHubProducts();
    const body = {
      message: `Update store products — ${new Date().toISOString()}`,
      content: encodeBase64(`${JSON.stringify(products, null, 2)}\n`),
      branch: config.branch
    };
    if (existing) body.sha = existing.sha;
    const response = await fetch(contentsUrl(), {
      method: "PUT",
      headers: { ...githubHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || `فشل النشر (${response.status}).`);
    }
    dirty = false;
    setStatus("تم النشر بنجاح ✅ سيظهر التحديث على المتجر بعد اكتمال GitHub Pages.", "ok");
  } catch (error) {
    $("publishBtn").disabled = false;
    setStatus(`خطأ: ${error.message}`, "err");
  }
}

function saveSettings() {
  config = {
    owner: $("cfg-owner").value.trim(),
    repo: $("cfg-repo").value.trim(),
    branch: $("cfg-branch").value.trim() || "main",
    path: $("cfg-path").value.trim() || "products.json"
  };
  token = $("cfg-token").value.trim();
  if (!config.owner || !config.repo || !token) {
    setStatus("أكملي owner وrepo وGitHub Token قبل التحميل.", "err");
    return;
  }
  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  localStorage.setItem(TOKEN_KEY, token);
  $("connectBtn").disabled = true;
  setStatus("جارٍ تحميل المنتجات...");
  loadProducts().finally(() => { $("connectBtn").disabled = false; });
}

async function loadProducts() {
  try {
    const remote = await readGitHubProducts();
    if (remote) {
      products = remote.products;
      setStatus("تم تحميل المنتجات المنشورة من GitHub ✅", "ok");
    } else {
      products = await loadFromSheet();
      setStatus("تم تحميل المنتجات من جدول المتجر. انشريها أول مرة لإنشاء ملف products.json.", "ok");
    }
    ready = true;
    dirty = false;
    $("productsPanel").classList.remove("hidden");
    $("publishBtn").disabled = true;
    renderProducts();
  } catch (error) {
    ready = false;
    $("productsPanel").classList.add("hidden");
    $("publishBtn").disabled = true;
    setStatus(`تعذر تحميل المنتجات: ${error.message}`, "err");
  }
}

$("connectBtn").addEventListener("click", saveSettings);
$("publishBtn").addEventListener("click", publishProducts);
$("cancelBtn").addEventListener("click", resetForm);
$("exportBtn").addEventListener("click", downloadJSON);
$("importBtn").addEventListener("click", () => $("importFile").click());

$("productForm").addEventListener("submit", event => {
  event.preventDefault();
  if (!ready) return;
  const id = $("productId").value;
  const rawPrice = $("price").value.trim();
  const price = rawPrice === "" ? "" : Number(rawPrice);
  const minimum = Number($("minQuantity").value);
  if (!Number.isFinite(price === "" ? 0 : price) || (price !== "" && price < 0) ||
      !Number.isInteger(minimum) || minimum < 1 || minimum > 50) {
    setStatus("راجعي السعر وأقل كمية للطلب.", "err");
    return;
  }
  const product = {
    id: id || (globalThis.crypto?.randomUUID?.() ?? String(Date.now())),
    name: $("name").value.trim(),
    price: price === "" ? "" : String(price),
    category: $("category").value,
    minQuantity: minimum,
    image: $("image").value.trim(),
    description: $("description").value.trim(),
    outOfStock: $("outOfStock").checked
  };
  if (!product.name) {
    setStatus("اكتبي اسم المنتج.", "err");
    return;
  }
  const index = products.findIndex(item => String(item.id) === String(id));
  if (id && index === -1) {
    setStatus("لم يتم العثور على المنتج المراد تعديله.", "err");
    return;
  }
  if (index === -1) products.push(product);
  else products[index] = product;
  renderProducts();
  resetForm();
  markChanged(index === -1 ? "تمت إضافة المنتج. اضغطي حفظ ونشر لتحديث المتجر." : "تم تعديل المنتج. اضغطي حفظ ونشر لتحديث المتجر.");
});

$("productsList").addEventListener("click", event => {
  const button = event.target.closest("button[data-edit], button[data-delete]");
  if (!button) return;
  const id = button.dataset.edit ?? button.dataset.delete;
  const product = products.find(item => String(item.id) === String(id));
  if (!product) return;
  if (button.hasAttribute("data-edit")) {
    editProduct(product);
  } else if (confirm(`هل تريدين حذف المنتج «${product.name}»؟`)) {
    products = products.filter(item => String(item.id) !== String(id));
    renderProducts();
    markChanged("تم حذف المنتج. اضغطي حفظ ونشر لتحديث المتجر.");
  }
});

$("importFile").addEventListener("change", async event => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    products = validateProducts(JSON.parse(await file.text()));
    renderProducts();
    markChanged("تم استيراد المنتجات. اضغطي حفظ ونشر لتحديث المتجر.");
  } catch (error) {
    setStatus(`تعذر استيراد الملف: ${error.message}`, "err");
  } finally {
    event.target.value = "";
  }
});

try {
  config = { ...DEFAULT_CONFIG, ...JSON.parse(localStorage.getItem(CONFIG_KEY) || "{}") };
} catch (error) {
  config = { ...DEFAULT_CONFIG };
}
token = localStorage.getItem(TOKEN_KEY) || "";
$("cfg-owner").value = config.owner;
$("cfg-repo").value = config.repo;
$("cfg-branch").value = config.branch;
$("cfg-path").value = config.path;
$("cfg-token").value = token;
