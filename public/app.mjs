
import { createViews, hash } from "./views.mjs";
import { copy, translate } from "./i18n.mjs";
import { serviceDate } from "./domain/catalog.mjs";
import { validateListing } from "./domain/model.mjs";
import { normalizeContactEmail } from "./domain/contact.mjs";
import { coarsenLocation, DEFAULT_NEARBY_RADIUS_KM, NEARBY_RADII_KM } from "./domain/geo.mjs";
import { readBrowserLocation } from "./geolocation.mjs";

const app = document.querySelector("#app");
const announcement = document.querySelector("#announcement");
const preferenceKey = "retrouve-ui-language";
const pages = new Set(["board", "post", "listing", "matches", "inbox", "mine", "account", "guide"]);
const types = new Set(["lost", "found"]);
const defaultFilters = () => ({ query: "", city: "", category: "", type: "" });
const defaultDraft = (type = "lost") => ({
  type, title: "", description: "", category: "", city: "", area: "", eventDate: serviceDate(),
  languageChoice: "", language: "", image: "", location: null, contactEmail: ""
});

const defaultIdentity = () => ({ account: null, verifiedEmail: null, emailNotifications: false, mailAvailable: false, demoAuth: false });
const defaultAuthDraft = () => ({
  email: "", code: "", mode: "login", passwordMode: "register", phase: "email", demoCode: "", adoptGuest: true
});
const accountForms = new Set(["account-code-form", "account-verify-form", "account-prefs-form", "account-password-form"]);

function getLocale() {
  try {
    const value = localStorage.getItem(preferenceKey);
    if (value === "fr" || value === "en") return value;
  } catch {
    // Language can still be changed for this visit.
  }
  return "fr";
}

function route() {
  const [page = "", id = ""] = location.hash.slice(1).split("/");
  return { page: pages.has(page) ? page : "board", id: /^[\w-]+$/.test(id) ? id : "" };
}

const state = {
  locale: getLocale(), route: route(), filters: defaultFilters(), listings: [], threads: [],
  demo: false, draft: defaultDraft(), fieldErrors: {}, error: "", photoStatus: "", messageDraft: "",
  boardStatus: "loading", inboxStatus: "idle", busy: false, identityLoading: true,
  identity: defaultIdentity(), authDraft: defaultAuthDraft(), claimEmail: "", contactDraft: { listingId: "", contactEmail: "" },
  geo: { nearby: null, radiusKm: DEFAULT_NEARBY_RADIUS_KM, boardStatus: "", postStatus: "" }
};
if (state.route.page === "post" && types.has(state.route.id)) state.draft.type = state.route.id;

const views = createViews(state);
let toastTimer;
let photoRequest = 0;
let boardRequest = 0;
let inboxRequest = 0;
const locationRequests = { nearby: null, post: null };

function render() {
  document.documentElement.lang = state.locale === "fr" ? "fr-CA" : "en-CA";
  document.title = translate(state.locale, "pageTitle");
  app.innerHTML = views.render();
}

function renderResults() {
  const results = document.querySelector("#results");
  if (results) results.innerHTML = views.boardResults();
}

function announce(key) {
  clearTimeout(toastTimer);
  announcement.className = "toast";
  announcement.textContent = translate(state.locale, key);
  toastTimer = setTimeout(() => {
    announcement.className = "sr-only";
    announcement.textContent = "";
  }, 3600);
}

class RequestError extends Error {
  constructor(body) {
    super(body.error ?? "server_error");
    this.fields = body.fields ?? {};
  }
}

async function api(path, options = {}) {
  const response = await fetch("./api/" + path, {
    method: options.method ?? "GET",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
    cache: "no-store"
  });
  const data = await response.json();
  if (!response.ok) throw new RequestError(data);
  return data;
}

async function loadBoard() {
  const request = ++boardRequest;
  try {
    const data = await api("board");
    if (request !== boardRequest) return;
    state.listings = data.listings;
    state.demo = data.demo;
    state.boardStatus = "ready";
  } catch {
    if (request === boardRequest) state.boardStatus = "error";
  } finally {
    if (request === boardRequest && ["board","mine","listing","matches"].includes(state.route.page)) render();
  }
}

async function loadInbox({ quietly = false } = {}) {
  const request = ++inboxRequest;
  if (!quietly && state.inboxStatus !== "ready") state.inboxStatus = "loading";
  try {
    const { threads } = await api("threads");
    if (request !== inboxRequest) return;
    const changed = JSON.stringify(state.threads) !== JSON.stringify(threads);
    const hadData = state.inboxStatus === "ready";
    state.threads = threads;
    state.inboxStatus = "ready";
    if (state.route.page === "inbox" && (changed || !hadData || !quietly)) render();
  } catch {
    if (request !== inboxRequest || quietly) return;
    state.error = "failed";
    state.inboxStatus = "error";
    if (state.route.page === "inbox") render();
  }
}

async function loadIdentity() {
  try {
    state.identity = await api("account");
  } catch {
    if (state.route.page === "account") state.error = "failed";
  } finally {
    state.identityLoading = false;
    if (["board", "account", "post", "listing", "matches"].includes(state.route.page)) render();
  }
}

function verifiedEmail() {
  return state.identity.account?.email || state.identity.verifiedEmail || "";
}

async function synchronizeIdentity(identity) {
  boardRequest += 1;
  inboxRequest += 1;
  state.identity = identity;
  state.authDraft = defaultAuthDraft();
  state.threads = [];
  state.inboxStatus = "idle";
  await Promise.all([loadBoard(), ...(state.route.page === "inbox" ? [loadInbox()] : [])]);
}

async function submitAccount(form) {
  if (state.busy) return;
  const formId = form.id;
  const data = new FormData(form);
  const draft = state.authDraft;
  state.error = "";
  state.fieldErrors = {};
  state.busy = true;
  render();
  let nextFocus;
  try {
    if (formId === "account-password-form") {
      draft.email = String(data.get("email") ?? "").trim();
      draft.passwordMode = data.get("passwordMode") === "login" || !state.identity.passwordSignup ? "login" : "register";
      const registering = draft.passwordMode === "register";
      const body = {
        email: draft.email, password: String(data.get("password") ?? ""), locale: state.locale,
        adoptGuest: data.has("adoptGuest")
      };
      const signedIn = await api(registering ? "account/register" : "account/login-password", { method: "POST", body });
      await synchronizeIdentity(signedIn);
      announce(registering ? "authRegistered" : "authSignedIn");
    } else if (formId === "account-code-form") {
      draft.email = String(data.get("email") ?? "").trim();
      draft.mode = String(data.get("mode") ?? draft.mode);
      const sent = await api("account/code", { method: "POST", body: { email: draft.email, mode: draft.mode, locale: state.locale } });
      Object.assign(draft, { phase: "code", demoCode: sent.demoCode ?? "", code: "" });
      announce("authCodeSent");
      nextFocus = '#account-verify-form [name="code"]';
    } else if (formId === "account-verify-form") {
      draft.code = String(data.get("code") ?? draft.code).trim();
      const method = draft.mode;
      const body = { email: draft.email, code: draft.code, mode: method, adoptGuest: method === "login" && data.has("adoptGuest") };
      const verified = await api("account/verify", { method: "POST", body });
      await synchronizeIdentity(verified);
      announce(method === "login" ? "authSignedIn" : "authVerified");
    } else {
      const body = { emailNotifications: data.has("emailNotifications") };
      state.identity = await api("account", { method: "PATCH", body });
      announce("authSaved");
    }
  } catch (error) {
    if (state.route.page === "account") state.error = translateError(error, formId);
  } finally {
    state.busy = false;
    render();
    app.querySelector(nextFocus ?? "[aria-invalid=true]")?.focus();
  }
}

async function verifyCurrentEmail() {
  const account = state.identity.account;
  if (state.busy || !account || account.emailVerified !== false || !state.identity.mailAvailable) return;
  const { email } = account;
  state.busy = true;
  state.error = "";
  state.fieldErrors = {};
  render();
  try {
    await api("account/code", { method: "POST", body: { email, mode: "verify", locale: state.locale } });
    state.authDraft = { ...defaultAuthDraft(), email, mode: "verify", phase: "account-verification" };
    announce("authCodeSent");
  } catch (error) {
    state.error = translateError(error);
  } finally {
    state.busy = false;
    render();
    app.querySelector('#account-verify-form [name="code"]')?.focus();
  }
}

async function logout() {
  if (state.busy) return;
  state.busy = true;
  state.error = "";
  render();
  try {
    const identity = await api("account/logout", { method: "POST", body: {} });
    await synchronizeIdentity(identity);
    announce("authSignedOut");
  } catch (error) {
    state.error = translateError(error);
  } finally {
    state.busy = false;
    render();
  }
}

async function refresh() {
  state.error = "";
  if (state.route.page === "inbox") {
    await loadInbox();
  } else {
    await loadBoard();
  }
}

function cacheListing(listing) {
  state.listings = [listing, ...state.listings.filter((previous) => previous.id !== listing.id)];
}

function cacheThread(thread) {
  state.threads = [thread, ...state.threads.filter((previous) => previous.id !== thread.id)];
}

function go(page, id) {
  const target = hash(page, id);
  if (location.hash === target) render();
  else location.hash = target;
}

function translateError(error, form) {
  const errors = Object.fromEntries(Object.entries(error.fields ?? {})
    .map(([field, code]) => [field, code === "passwordTooShort" ? "authPasswordTooShort" : code])
    .filter(([, code]) => Object.hasOwn(copy[state.locale], code)));
  state.fieldErrors = form ? errors : {};
  if (Object.keys(state.fieldErrors).length) return "inputErrors";
  const authErrors = {
    invalid_code: "authInvalidCode", authentication_required: "authRequired",
    mail_unavailable: "authMailUnavailable", delivery_failed: "authDeliveryFailed",
    invalid_credentials: "authInvalidCredentials", email_unavailable: "authEmailUnavailable",
    already_signed_in: "authAlreadySignedIn", password_required: "authPasswordRequired"
  };
  if (authErrors[error.message]) return authErrors[error.message];
  if (error.message === "listing_closed") return "closed";
  if (error.message === "rate_limited") return "rateLimited";
  if (["own_listing", "not_found", "thread_exists"].includes(error.message)) return "unavailableAction";
  return "failed";
}

async function submit(form) {
  if (state.busy) return;
  const origin = location.hash;
  const page = state.route.page;
  const onOrigin = () => origin === location.hash && page === state.route.page;
  const formId = form.id;
  if (accountForms.has(formId)) {
    await submitAccount(form);
    return;
  }
  if (formId === "listing-contact-form") {
    const contactEmail = String(new FormData(form).get("contactEmail") ?? "");
    state.contactDraft = { listingId: state.route.id, contactEmail };
    await updateListing({ contactEmail }, "authContactSaved", formId);
    return;
  }
  if (!["post-form", "contact-form", "reply-form"].includes(formId)) return;

  let payload;
  if (formId === "post-form") {
    if (state.photoStatus === "photoProcessing" || state.geo.postStatus === "geoFinding") return;
    const draft = state.draft;
    payload = { ...draft, language: draft.languageChoice === "other" ? draft.language : draft.languageChoice, locale: state.locale };
    if (verifiedEmail()) delete payload.contactEmail;
    delete payload.languageChoice;
    const { errors } = validateListing(payload);
    if (!verifiedEmail() && !normalizeContactEmail(payload.contactEmail)) {
      errors.contactEmail = payload.contactEmail?.trim() ? "invalid" : "required";
    }
    state.fieldErrors = errors;
    if (Object.keys(errors).length) {
      state.error = "inputErrors";
      render();
      app.querySelector("[aria-invalid]")?.focus();
      return;
    }
  } else {
    payload = { text: state.messageDraft.trim() };
    if (formId === "contact-form") {
      payload.contactEmail = String(new FormData(form).get("contactEmail") ?? "");
      payload.locale = state.locale;
    }
    if (payload.text.length < 2) {
      const input = form.querySelector("textarea");
      input.setCustomValidity(translate(state.locale, "invalid"));
      input.reportValidity();
      return;
    }
  }

  const listingId = state.route.id;
  const threadId = form.dataset.thread;
  state.error = "";
  state.busy = true;
  render();
  try {
    if (formId === "post-form") {
      const { listing } = await api("listings", { method: "POST", body: payload });
      cacheListing(listing);
      state.draft = defaultDraft();
      state.geo.postStatus = "";
      state.photoStatus = "";
      if (onOrigin()) go("matches", listing.id);
      announce("posted");
    } else if (formId === "contact-form") {
      let thread = state.threads.find((item) => item.listingId === listingId && item.mine);
      if (thread) {
        ({ thread } = await api("threads/" + thread.id + "/messages", { method: "POST", body: { text: payload.text } }));
      } else {
        try {
          ({ thread } = await api("listings/" + listingId + "/threads", { method: "POST", body: payload }));
        } catch (error) {
          if (error.message !== "thread_exists") throw error;
          const data = await api("threads");
          thread = data.threads.find((item) => item.listingId === listingId && item.mine);
          if (!thread) throw error;
          ({ thread } = await api("threads/" + thread.id + "/messages", { method: "POST", body: { text: payload.text } }));
        }
      }
      cacheThread(thread);
      if (onOrigin()) go("inbox", thread.id);
      state.messageDraft = "";
      state.claimEmail = "";
      announce("sent");
    } else {
      const { thread } = await api("threads/" + threadId + "/messages", { method: "POST", body: payload });
      cacheThread(thread);
      state.messageDraft = "";
      announce("sent");
    }
  } catch (error) {
    if (onOrigin()) state.error = translateError(error, formId);
  } finally {
    state.busy = false;
    if (onOrigin()) render();
  }
}

async function updateListing(patch, confirmation, formId) {
  if (state.busy) return;
  const id = state.route.id;
  state.busy = true;
  state.error = "";
  render();
  try {
    const data = await api("listings/" + id, { method: "PATCH", body: patch });
    cacheListing(data.listing);
    if (formId) state.contactDraft = { listingId: "", contactEmail: "" };
    announce(confirmation);
  } catch (error) {
    state.error = translateError(error, formId);
  } finally {
    state.busy = false;
    render();
  }
}

function locationStatusKey(scope) {
  return scope === "nearby" ? "boardStatus" : "postStatus";
}

function stopLocation(scope) {
  locationRequests[scope]?.abort();
  locationRequests[scope] = null;
  state.geo[locationStatusKey(scope)] = "";
}

function refreshLocationView(scope) {
  const id = scope === "nearby" ? "#board-location" : "#post-location";
  const control = document.activeElement?.closest(id);
  const action = document.activeElement?.dataset.action;
  render();
  if (!control && !(scope === "nearby" && action === "geo-clear")) return;
  const wrapper = app.querySelector(id);
  const buttons = [...(wrapper?.querySelectorAll("button:not([disabled])") ?? [])];
  const replacement = buttons.find((button) => button.dataset.action === action) ?? buttons[0];
  replacement?.focus({ preventScroll: true });
}

function clearLocation(scope) {
  stopLocation(scope);
  if (scope === "nearby") state.geo.nearby = null;
  else state.draft.location = null;
}

async function acquireLocation(scope) {
  if (state.busy || locationRequests[scope]) return;
  const request = new AbortController();
  const statusKey = locationStatusKey(scope);
  locationRequests[scope] = request;
  state.geo[statusKey] = "geoFinding";
  refreshLocationView(scope);
  try {
    const position = await readBrowserLocation({ signal: request.signal, fresh: scope === "post" });
    if (locationRequests[scope] !== request) return;
    if (scope === "nearby") {
      state.geo.nearby = position;
      state.geo.boardStatus = "";
      announce("geoActive");
    } else {
      state.draft.location = coarsenLocation(position);
      state.geo.postStatus = state.draft.location ? "geoAttached" : "geoImprecise";
    }
  } catch (error) {
    if (locationRequests[scope] !== request) return;
    if (scope === "nearby") state.geo.nearby = null;
    const key = error?.code;
    state.geo[statusKey] = key && Object.hasOwn(copy[state.locale], key) ? key : "geoUnavailable";
  } finally {
    if (locationRequests[scope] === request) {
      locationRequests[scope] = null;
      refreshLocationView(scope);
    }
  }
}

async function prepareImage(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error("Invalid file");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Missing canvas");
    for (const [longSide, quality] of [[1100, .79], [820, .71], [600, .64], [450, .57]]) {
      const scale = Math.min(1, longSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.floor(bitmap.width * scale));
      canvas.height = Math.max(1, Math.floor(bitmap.height * scale));
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= 465_000) return data;
    }
    throw new Error("Image too large");
  } finally {
    bitmap.close();
  }
}

async function selectPhoto(file) {
  if (!file) return;
  const request = ++photoRequest;
  state.photoStatus = "photoProcessing";
  state.draft.image = "";
  render();
  try {
    const image = await prepareImage(file);
    if (request !== photoRequest) return;
    state.draft.image = image;
    state.photoStatus = "photoReady";
  } catch {
    if (request !== photoRequest) return;
    state.photoStatus = "photoError";
  }
  if (state.route.page === "post") render();
}

addEventListener("hashchange", () => {
  const previous = state.route.page;
  state.route = route();
  if (previous === "board" && state.route.page !== "board" && locationRequests.nearby) stopLocation("nearby");
  if (previous === "post" && state.route.page !== "post" && locationRequests.post) stopLocation("post");
  if (state.route.page === "post" && types.has(state.route.id)) state.draft.type = state.route.id;
  state.fieldErrors = {};
  state.error = "";
  state.messageDraft = "";
  state.claimEmail = "";
  state.contactDraft = { listingId: state.route.id, contactEmail: "" };
  render();
  document.querySelector("#main")?.focus({ preventScroll: true });
  scrollTo(0, 0);
  if (state.route.page === "inbox") void ready.then(() => loadInbox());
});

app.addEventListener("input", ({ target }) => {
  if (target.id === "search") {
    state.filters.query = target.value;
    renderResults();
  } else if (target.id === "filter-radius") {
    const radius = Number(target.value);
    if (NEARBY_RADII_KM.includes(radius)) {
      state.geo.radiusKm = radius;
      renderResults();
    }
  } else if (target.id === "filter-city" || target.id === "filter-category") {
    state.filters[target.id === "filter-city" ? "city" : "category"] = target.value;
    renderResults();
  } else if (target.form?.id === "post-form" && target.name !== "image") {
    state.draft[target.name] = target.value;
    if (target.name === "languageChoice") {
      render();
      document.querySelector("#post-languageChoice")?.focus();
    }
  } else if (accountForms.has(target.form?.id)) {
    if (target.name === "email" || target.name === "code" || target.name === "mode") state.authDraft[target.name] = target.value;
    if (target.name === "adoptGuest") state.authDraft.adoptGuest = target.checked;
    if (target.name === "passwordMode" && target.checked) {
      state.authDraft.passwordMode = target.value;
      state.error = "";
      state.fieldErrors = {};
      render();
      app.querySelector('#account-password-form [name="passwordMode"]:checked')?.focus();
    }
  } else if (target.form?.id === "listing-contact-form" && target.name === "contactEmail") {
    state.contactDraft = { listingId: state.route.id, contactEmail: target.value };
  } else if (target.form?.id === "contact-form" && target.name === "contactEmail") {
    state.claimEmail = target.value;
  } else if (target.name === "text") {
    state.messageDraft = target.value;
    target.setCustomValidity("");
  }
});

app.addEventListener("change", ({ target }) => {
  if (target.id === "post-image") void selectPhoto(target.files[0]);
});

app.addEventListener("submit", (event) => {
  event.preventDefault();
  void submit(event.target);
});

app.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, value } = button.dataset;
  if (action === "skip") {
    event.preventDefault();
    document.querySelector("#main")?.focus();
  } else if (action === "language") {
    state.locale = state.locale === "fr" ? "en" : "fr";
    try {
      localStorage.setItem(preferenceKey, state.locale);
    } catch {
      // Language can still be changed for this visit.
    }
    render();
    app.querySelector('[data-action="language"]')?.focus();
  } else if (action === "filter-type") {
    state.filters.type = value;
    app.querySelectorAll('[data-action="filter-type"]').forEach((item) => item.setAttribute("aria-pressed", String(item.dataset.value === value)));
    renderResults();
  } else if (action === "clear") {
    state.filters = defaultFilters();
    clearLocation("nearby");
    render();
    app.querySelector("#search")?.focus();
  } else if (action === "draft-type") {
    state.draft.type = value;
    render();
    app.querySelector('[data-action="draft-type"][aria-pressed="true"]')?.focus();
  } else if (action === "remove-photo") {
    photoRequest += 1;
    state.draft.image = "";
    state.photoStatus = "";
    render();
    app.querySelector("#post-image")?.focus();
  } else if (action === "refresh") {
    await refresh();
  } else if (action === "account-logout") {
    await logout();
  } else if (action === "account-verify-current") {
    await verifyCurrentEmail();
  } else if (action === "account-upgrade") {
    state.authDraft = { ...defaultAuthDraft(), email: verifiedEmail(), phase: "upgrade" };
    state.error = "";
    state.fieldErrors = {};
    render();
    app.querySelector('#account-code-form [name="email"]')?.focus();
  } else if (action === "account-restart") {
    state.authDraft = { ...defaultAuthDraft(), email: state.authDraft.email, mode: state.authDraft.mode,
      phase: state.identity.verifiedEmail && !state.identity.account ? "upgrade" : "email" };
    state.error = "";
    state.fieldErrors = {};
    render();
    app.querySelector('#account-code-form [name="email"]')?.focus();
  } else if (action === "status") {
    await updateListing({ status: value }, "updated");
  } else if (action === "geo-nearby" || action === "geo-post") {
    await acquireLocation(action === "geo-nearby" ? "nearby" : "post");
  } else if (action === "geo-clear" || action === "geo-remove-draft") {
    const scope = action === "geo-clear" ? "nearby" : "post";
    if (locationRequests[scope]) {
      stopLocation(scope);
    } else {
      const hadLocation = scope === "nearby" ? state.geo.nearby : state.draft.location;
      clearLocation(scope);
      if (hadLocation) announce(scope === "nearby" ? "geoCleared" : "geoRemoved");
    }
    refreshLocationView(scope);
  } else if (action === "geo-remove-listing") {
    await updateListing({ location: null }, "geoRemoved");
  } else if (action === "share") {
    try {
      await navigator.clipboard.writeText(location.href);
      announce("copied");
    } catch {
      window.prompt(translate(state.locale, "copyFallback"), location.href);
    }
  }
});

render();
const ready = loadBoard();
void ready.then(loadIdentity);
if (state.route.page === "inbox") void ready.then(() => loadInbox());
setInterval(() => {
  if (state.route.page === "inbox" && !state.busy && !state.messageDraft && !document.hidden) {
    void loadInbox({ quietly: true });
  }
}, 12000);
