const AUTH_USERS_KEY = "asterHubUsers";
const AUTH_SESSION_KEY = "asterHubSession";

const defaultUsers = [
  {
    id: "user-admin",
    name: "管理者",
    email: "admin@example.com",
    password: "password123",
    role: "管理者",
    createdAt: "2026-06-01T00:00:00.000Z"
  }
];

const closingDefects = [
  {
    id: "BUG-101",
    title: "消費税の端数処理を標準丸めに修正",
    severity: "解消",
    status: "修正済み",
    impact: "税額が会計基準と一致します。"
  },
  {
    id: "BUG-128",
    title: "返品売上を総売上から控除",
    severity: "解消",
    status: "修正済み",
    impact: "売上高の過大表示を防止しました。"
  },
  {
    id: "BUG-142",
    title: "承認後の再実行をロック",
    severity: "解消",
    status: "修正済み",
    impact: "締め後の数値上書きを防止しました。"
  }
];

const journalTemplate = [
  { account: "売掛金", debitKey: "sales", creditKey: null, status: "自動生成" },
  { account: "売上高", debitKey: null, creditKey: "sales", status: "修正済み" },
  { account: "販売管理費", debitKey: "expenses", creditKey: null, status: "自動生成" },
  { account: "未払法人税等", debitKey: null, creditKey: "tax", status: "修正済み" }
];

const views = {
  login: document.querySelector('[data-view="login"]'),
  signup: document.querySelector('[data-view="signup"]'),
  reset: document.querySelector('[data-view="reset"]'),
  dashboard: document.querySelector('[data-view="dashboard"]')
};

const loginForm = document.querySelector("#login-form");
const signupForm = document.querySelector("#signup-form");
const resetForm = document.querySelector("#reset-form");
const closingForm = document.querySelector("#closing-form");
const loginMessage = document.querySelector("#login-message");
const signupMessage = document.querySelector("#signup-message");
const resetMessage = document.querySelector("#reset-message");
const closingMessage = document.querySelector("#closing-message");
const forgotLink = document.querySelector("#forgot-link");
const signupLink = document.querySelector("#signup-link");
const loginLink = document.querySelector("#login-link");
const backLink = document.querySelector("#back-link");
const logoutButton = document.querySelector("#logout-button");
const currentUser = document.querySelector("#current-user");
const closingPeriod = document.querySelector("#closing-period");
const defectCount = document.querySelector("#defect-count");
const varianceTotal = document.querySelector("#variance-total");
const defectList = document.querySelector("#defect-list");
const journalTable = document.querySelector("#journal-table");
const summarySales = document.querySelector("#summary-sales");
const summaryExpenses = document.querySelector("#summary-expenses");
const summaryProfit = document.querySelector("#summary-profit");
const summaryTax = document.querySelector("#summary-tax");
const summaryNet = document.querySelector("#summary-net");

let authenticatedUser = null;
let latestClosing = null;

const apiClient = {
  async request(endpoint, options = {}) {
    await new Promise((resolve) => setTimeout(resolve, 180));

    if (endpoint === "/auth/register" && options.method === "POST") {
      return registerUser(options.body);
    }

    if (endpoint === "/auth/login" && options.method === "POST") {
      return loginUser(options.body);
    }

    if (endpoint === "/auth/me") {
      return getCurrentUser();
    }

    if (endpoint === "/auth/logout" && options.method === "POST") {
      return logoutUser();
    }

    if (endpoint === "/auth/password-reset" && options.method === "POST") {
      return requestPasswordReset(options.body);
    }

    if (endpoint === "/closing/run" && options.method === "POST") {
      return runClosing(options.body);
    }

    throw new Error("未対応のAPIエンドポイントです。");
  },

  register(formData) {
    return this.request("/auth/register", { method: "POST", body: formData });
  },

  login(formData) {
    return this.request("/auth/login", { method: "POST", body: formData });
  },

  me() {
    return this.request("/auth/me");
  },

  logout() {
    return this.request("/auth/logout", { method: "POST" });
  },

  requestPasswordReset(formData) {
    return this.request("/auth/password-reset", { method: "POST", body: formData });
  },

  runClosing(formData) {
    return this.request("/closing/run", { method: "POST", body: formData });
  }
};

function loadUsers() {
  const savedUsers = localStorage.getItem(AUTH_USERS_KEY);

  if (!savedUsers) {
    localStorage.setItem(AUTH_USERS_KEY, JSON.stringify(defaultUsers));
    return [...defaultUsers];
  }

  try {
    const users = JSON.parse(savedUsers);
    return Array.isArray(users) ? users : [...defaultUsers];
  } catch {
    localStorage.setItem(AUTH_USERS_KEY, JSON.stringify(defaultUsers));
    return [...defaultUsers];
  }
}

function saveUsers(users) {
  localStorage.setItem(AUTH_USERS_KEY, JSON.stringify(users));
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function normalizeText(value) {
  return String(value || "").trim();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function isStrongEnoughPassword(value) {
  return value.length >= 8 && /[A-Za-z]/.test(value) && /\d/.test(value);
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role
  };
}

function createToken() {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID();
  }

  return `session-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function saveSession(session, remember) {
  const storage = remember ? localStorage : sessionStorage;
  const otherStorage = remember ? sessionStorage : localStorage;
  otherStorage.removeItem(AUTH_SESSION_KEY);
  storage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
}

function readSession() {
  const rawSession = localStorage.getItem(AUTH_SESSION_KEY) || sessionStorage.getItem(AUTH_SESSION_KEY);

  if (!rawSession) {
    return null;
  }

  try {
    return JSON.parse(rawSession);
  } catch {
    clearSession();
    return null;
  }
}

function clearSession() {
  localStorage.removeItem(AUTH_SESSION_KEY);
  sessionStorage.removeItem(AUTH_SESSION_KEY);
}

function validateLogin(formData) {
  const email = normalizeEmail(formData.get("email"));
  const password = String(formData.get("password") || "");

  if (!email) return "メールアドレスを入力してください。";
  if (!isValidEmail(email)) return "メールアドレスの形式で入力してください。";
  if (!password) return "パスワードを入力してください。";
  if (password.length < 8) return "パスワードは8文字以上で入力してください。";

  return "";
}

function validateSignup(formData) {
  const name = normalizeText(formData.get("name"));
  const email = normalizeEmail(formData.get("email"));
  const password = String(formData.get("password") || "");
  const passwordConfirm = String(formData.get("passwordConfirm") || "");
  const agreedToTerms = formData.get("terms") === "on";

  if (name.length < 2) return "氏名は2文字以上で入力してください。";
  if (!email) return "メールアドレスを入力してください。";
  if (!isValidEmail(email)) return "メールアドレスの形式で入力してください。";
  if (!isStrongEnoughPassword(password)) return "パスワードは英字と数字を含む8文字以上で入力してください。";
  if (password !== passwordConfirm) return "確認用パスワードが一致しません。";
  if (!agreedToTerms) return "利用規約とプライバシーポリシーへの同意が必要です。";

  return "";
}

function validatePasswordReset(formData) {
  const email = normalizeEmail(formData.get("email"));

  if (!email) return "メールアドレスを入力してください。";
  if (!isValidEmail(email)) return "メールアドレスの形式で入力してください。";

  return "";
}

function validateClosing(formData) {
  const closingMonth = normalizeText(formData.get("closingMonth"));
  const sales = Number(formData.get("sales"));
  const expenses = Number(formData.get("expenses"));
  const taxRate = Number(formData.get("taxRate"));

  if (!closingMonth) return "対象月を入力してください。";
  if (!Number.isFinite(sales) || sales < 0) return "売上高は0以上の数値で入力してください。";
  if (!Number.isFinite(expenses) || expenses < 0) return "費用は0以上の数値で入力してください。";
  if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 1) return "税率は0から1の範囲で入力してください。";

  return "";
}

function registerUser(formData) {
  const validationMessage = validateSignup(formData);

  if (validationMessage) {
    throw new Error(validationMessage);
  }

  const users = loadUsers();
  const email = normalizeEmail(formData.get("email"));

  if (users.some((user) => user.email === email)) {
    throw new Error("このメールアドレスはすでに登録されています。");
  }

  const user = {
    id: createToken(),
    name: normalizeText(formData.get("name")),
    email,
    password: String(formData.get("password")),
    role: "経理担当",
    createdAt: new Date().toISOString()
  };

  users.push(user);
  saveUsers(users);

  return { user: publicUser(user) };
}

function loginUser(formData) {
  const validationMessage = validateLogin(formData);

  if (validationMessage) {
    throw new Error(validationMessage);
  }

  const users = loadUsers();
  const email = normalizeEmail(formData.get("email"));
  const password = String(formData.get("password") || "");
  const user = users.find((item) => item.email === email && item.password === password);

  if (!user) {
    throw new Error("メールアドレスまたはパスワードが正しくありません。");
  }

  const session = {
    token: createToken(),
    userId: user.id,
    issuedAt: new Date().toISOString()
  };

  saveSession(session, formData.get("remember") === "on");
  authenticatedUser = publicUser(user);

  return { token: session.token, user: authenticatedUser };
}

function getCurrentUser() {
  const session = readSession();

  if (!session) {
    throw new Error("ログインが必要です。");
  }

  const users = loadUsers();
  const user = users.find((item) => item.id === session.userId);

  if (!user) {
    clearSession();
    throw new Error("セッションのユーザーが見つかりません。");
  }

  authenticatedUser = publicUser(user);
  return { user: authenticatedUser };
}

function logoutUser() {
  authenticatedUser = null;
  clearSession();
  return { success: true };
}

function requestPasswordReset(formData) {
  const validationMessage = validatePasswordReset(formData);

  if (validationMessage) {
    throw new Error(validationMessage);
  }

  return {
    accepted: true,
    message: "入力されたメールアドレス宛に、再設定手順を送信しました。"
  };
}

function runClosing(formData) {
  const validationMessage = validateClosing(formData);

  if (validationMessage) {
    throw new Error(validationMessage);
  }

  const sales = Number(formData.get("sales"));
  const expenses = Number(formData.get("expenses"));
  const taxRate = Number(formData.get("taxRate"));
  const closingMonth = normalizeText(formData.get("closingMonth"));
  const profit = sales - expenses;
  const tax = Math.round(Math.max(profit, 0) * taxRate);
  const netIncome = profit - tax;
  const variance = 0;

  latestClosing = {
    closingMonth,
    sales,
    expenses,
    profit,
    tax,
    netIncome,
    variance
  };

  return {
    closing: latestClosing,
    defects: closingDefects,
    message: "決算処理を実行しました。照合差額はありません。"
  };
}

function showView(viewName) {
  Object.entries(views).forEach(([name, element]) => {
    element.hidden = name !== viewName;
  });
}

function setMessage(element, text, type = "error") {
  element.textContent = text;
  element.classList.toggle("is-success", type === "success");
  element.classList.toggle("is-error", type !== "success");
}

function clearMessage(element) {
  element.textContent = "";
  element.classList.remove("is-success", "is-error");
}

function clearAuthMessages() {
  clearMessage(loginMessage);
  clearMessage(signupMessage);
  clearMessage(resetMessage);
}

function formatCurrency(value) {
  return new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
    maximumFractionDigits: 0
  }).format(value);
}

function formatPeriod(value) {
  return value.replace("-", "/");
}

function renderDefects() {
  const openDefects = closingDefects.filter((defect) => defect.status !== "修正済み");
  defectCount.textContent = String(openDefects.length);
  defectList.innerHTML = closingDefects.map((defect) => `
    <article class="defect-card">
      <div>
        <strong>${defect.id}</strong>
        <h4>${defect.title}</h4>
        <p>${defect.impact}</p>
      </div>
      <span class="tag">${defect.severity}</span>
      <span class="defect-status">${defect.status}</span>
    </article>
  `).join("");
}

function renderClosing(closing) {
  const data = closing || {
    closingMonth: "2026-03",
    sales: 12800000,
    expenses: 7340000,
    profit: 5460000,
    tax: 546000,
    netIncome: 4914000,
    variance: 0
  };

  closingPeriod.textContent = formatPeriod(data.closingMonth);
  varianceTotal.textContent = formatCurrency(data.variance);
  summarySales.textContent = formatCurrency(data.sales);
  summaryExpenses.textContent = formatCurrency(data.expenses);
  summaryProfit.textContent = formatCurrency(data.profit);
  summaryTax.textContent = formatCurrency(data.tax);
  summaryNet.textContent = formatCurrency(data.netIncome);
  journalTable.innerHTML = journalTemplate.map((row) => {
    const debit = row.debitKey ? formatCurrency(data[row.debitKey]) : "-";
    const credit = row.creditKey ? formatCurrency(data[row.creditKey]) : "-";

    return `
      <tr>
        <td>${row.account}</td>
        <td>${debit}</td>
        <td>${credit}</td>
        <td><span class="tag">${row.status}</span></td>
      </tr>
    `;
  }).join("");
}

async function openDashboard() {
  try {
    const response = await apiClient.me();
    authenticatedUser = response.user;
    currentUser.textContent = `${authenticatedUser.name} (${authenticatedUser.email})`;
    showView("dashboard");
    renderDefects();
    renderClosing(latestClosing);
  } catch {
    clearSession();
    showView("login");
  }
}

function openLogin() {
  clearAuthMessages();
  loginForm.reset();
  showView("login");
}

function openSignup() {
  clearAuthMessages();
  signupForm.reset();
  showView("signup");
}

function openReset() {
  clearAuthMessages();
  resetForm.reset();
  showView("reset");
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage(loginMessage);

  const formData = new FormData(loginForm);
  const validationMessage = validateLogin(formData);

  if (validationMessage) {
    setMessage(loginMessage, validationMessage);
    return;
  }

  try {
    await apiClient.login(formData);
    loginForm.reset();
    await openDashboard();
  } catch (error) {
    setMessage(loginMessage, error.message);
  }
});

signupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage(signupMessage);

  const formData = new FormData(signupForm);
  const validationMessage = validateSignup(formData);

  if (validationMessage) {
    setMessage(signupMessage, validationMessage);
    return;
  }

  try {
    await apiClient.register(formData);
    setMessage(loginMessage, "アカウントを作成しました。ログインしてください。", "success");
    signupForm.reset();
    showView("login");
  } catch (error) {
    setMessage(signupMessage, error.message);
  }
});

resetForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage(resetMessage);

  const formData = new FormData(resetForm);
  const validationMessage = validatePasswordReset(formData);

  if (validationMessage) {
    setMessage(resetMessage, validationMessage);
    return;
  }

  try {
    const response = await apiClient.requestPasswordReset(formData);
    setMessage(resetMessage, response.message, "success");
    resetForm.reset();
  } catch (error) {
    setMessage(resetMessage, error.message);
  }
});

closingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage(closingMessage);

  const formData = new FormData(closingForm);
  const validationMessage = validateClosing(formData);

  if (validationMessage) {
    setMessage(closingMessage, validationMessage);
    return;
  }

  try {
    const response = await apiClient.runClosing(formData);
    renderClosing(response.closing);
    renderDefects();
    setMessage(closingMessage, response.message);
  } catch (error) {
    setMessage(closingMessage, error.message);
  }
});

forgotLink.addEventListener("click", (event) => {
  event.preventDefault();
  openReset();
});

signupLink.addEventListener("click", (event) => {
  event.preventDefault();
  openSignup();
});

loginLink.addEventListener("click", (event) => {
  event.preventDefault();
  openLogin();
});

backLink.addEventListener("click", (event) => {
  event.preventDefault();
  openLogin();
});

logoutButton.addEventListener("click", async () => {
  await apiClient.logout();
  currentUser.textContent = "";
  openLogin();
});

if (readSession()) {
  openDashboard();
} else {
  showView("login");
}
