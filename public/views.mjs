
import { icon } from "./icons.mjs";
import { translate } from "./i18n.mjs";
import { CATEGORIES, CITIES, SERVICE_TIME_ZONE, serviceDate } from "./domain/catalog.mjs";
import { NEARBY_RADII_KM, nearbyListings } from "./domain/geo.mjs";
import { LISTING_LIMITS, rankMatches, filterListings } from "./domain/model.mjs";
import { accountPage, claimantContactFields, ownerContactForm, publishContactFields } from "./contact-views.mjs";

export function escape(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

export const hash = (page, id) => "#" + page + (id ? "/" + encodeURIComponent(id) : "");
const reasonKeys = { category: "reasonCategory", place: "reasonPlace", nearby: "reasonNearby", gps: "reasonGps", date: "reasonDate", words: "reasonWords" };
const validLanguage = /^[a-zA-Z0-9-]{1,63}$/;
const MATCH_PREVIEW_LIMIT = 6;

export function createViews(state) {
  const t = (key, args) => escape(translate(state.locale, key, args));
  const active = (page) => state.route.page === page ? ' aria-current="page"' : "";
  const local = state.locale === "fr" ? "fr-CA" : "en-CA";
  const distanceLabel = (kilometres) => {
    const wholeKilometres = new Intl.NumberFormat(local).format(Math.max(1, Math.round(kilometres)));
    return t("geoDistance", { n: wholeKilometres });
  };
  const catalogLabel = (entries, id) => entries.find((entry) => entry.id === id)?.label[state.locale] ?? "";
  const place = (listing) => escape([listing.area, catalogLabel(CITIES, listing.city)].filter(Boolean).join(" · "));
  const category = (listing) => escape(catalogLabel(CATEGORIES, listing.category));
  const date = (value, full = false) => {
    if (!value) return "";
    const parsed = new Date(value.length === 10 ? value + "T12:00:00Z" : value);
    if (!Number.isFinite(parsed.getTime())) return "";
    const style = full ? { dateStyle: "long" } : { month: "short", day: "numeric" };
    return escape(new Intl.DateTimeFormat(local, { ...style, timeZone: SERVICE_TIME_ZONE }).format(parsed));
  };
  const postLanguage = (listing) => listing.language && validLanguage.test(listing.language)
    ? ` lang="${escape(listing.language)}"` : "";
  const locationLine = (listing) => `${icon("pin")} ${place(listing)}`;
  const typeLabel = (listing) => listing.status === "resolved" ? "resolved" : (listing.type === "found" ? "found" : "lost");
  const badge = (listing) => `<span class="badge ${typeLabel(listing)}">${t(typeLabel(listing))}</span>`;
  const imgPath = (listing) => {
    const value = listing.image ?? "";
    return /^(assets\/[a-z0-9-]+\.webp|data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/=]+)$/.test(value) ? escape(value) : "";
  };
  const picture = (listing, detail = false) => imgPath(listing)
    ? `<img src="${imgPath(listing)}" alt="" ${detail ? "" : 'loading="lazy"'} decoding="async">`
    : `<div class="picture-empty ${escape(listing.category)}">${icon("photo")}</div>`;
  const logo = () => `<a class="brand" href="#board"><img src="./assets/mark.svg" alt="" width="38" height="38"><span>Retrouve<span class="brand-period">.</span></span></a>`;
  const options = (entries, selected, placeholder) => `<option value="">${t(placeholder)}</option>` + entries
    .map(({ id, label }) => `<option value="${escape(id)}" ${id === selected ? "selected" : ""}>${escape(label[state.locale])}</option>`).join("");
  const error = (field) => state.fieldErrors[field]
    ? `<small class="field-error" id="error-${field}">${t(state.fieldErrors[field])}</small>` : "";
  const invalid = (field) => state.fieldErrors[field] ? ` aria-invalid="true" aria-describedby="error-${field}"` : "";
  const contactView = { t, escape, error, invalid };
  function header() {
    return `<a class="skip" href="#main" data-action="skip">${t("skip")}</a>
      <header class="site-header"><div class="container header-row">
        ${logo()}
        <nav aria-label="${t("navLabel")}" class="top-nav">
          <a href="#board"${active("board")}>${t("browse")}</a>
          <a href="#matches"${active("matches")}>${t("matchesNav")}</a>
          <a href="#guide"${active("guide")}>${t("guide")}</a>
        </nav>
        <div class="header-actions">
          <a href="#mine" class="nav-icon" title="${t("myPosts")}" aria-label="${t("myPosts")}"${active("mine")}>${icon("list")}</a>
          <a href="#inbox" class="nav-icon" title="${t("messages")}" aria-label="${t("messages")}"${active("inbox")}>${icon("mail")}</a>
          <a href="#account" class="nav-icon" title="${t(state.identity?.account ? "accountSignedInNav" : "accountNav")}" aria-label="${t(state.identity?.account ? "accountSignedInNav" : "accountNav")}"${active("account")}>${icon("user")}</a>
          <button class="locale" type="button" data-action="language" aria-label="${t("language")} – ${t("localeSwitch")}">${icon("globe")}<span>${t("localeSwitch")}</span></button>
          <a href="#post" class="button primary header-post"${active("post")}>${icon("plus")}${t("post")}</a>
        </div>
      </div></header>`;
  }
  function footer() {
    return `<footer class="site-footer"><div class="container footer-row">${logo()}<p>${t("footer")}</p><nav><a href="#matches">${t("matchesNav")}</a><a href="#guide">${t("guide")}</a><a href="#mine">${t("myPosts")}</a></nav></div></footer>`;
  }
  function hero() {
    return `<section class="hero-wrap" aria-labelledby="hero-heading"><div class="container hero">
      <div class="hero-copy">
        <div class="hero-region">${icon("pin")}${t("regional")}</div>
        <h1 id="hero-heading">${t("heroFirst")}<br><i>${t("heroSecond")}</i></h1>
        <p>${t("heroIntro")}</p>
        <div class="hero-actions">
          <a class="button light" href="#post/lost">${icon("search")}${t("lostAction")}</a>
          <a class="button outline" href="#post/found">${icon("check")}${t("foundAction")}</a>
        </div>
      </div>
      <div class="hero-art" aria-hidden="true">
        <span class="art-orbit o1"></span><span class="art-orbit o2"></span><span class="art-orbit o3"></span>
        <span class="art-star s1">✦</span><span class="art-star s2">✦</span><span class="art-star s3">✧</span>
        <span class="art-photo a1"><img src="./assets/keys.webp" alt=""></span>
        <span class="art-photo a2"><img src="./assets/wallet.webp" alt=""></span>
        <span class="art-pin">${icon("pin")}</span>
      </div>
    </div></section>`;
  }
  function card(listing, reasons = [], distanceKm = null) {
    return `<article class="listing-card"><a class="card-link" href="${hash("listing", listing.id)}" aria-label="${escape(listing.title)}">
      <div class="card-image">${picture(listing)}<div class="image-badges">${badge(listing)}${listing.demo ? `<span class="badge sample">${t("demo")}</span>` : ""}</div></div>
      <div class="card-body"><p class="eyebrow">${category(listing)}</p><h3${postLanguage(listing)} dir="auto">${escape(listing.title)}</h3>
        <p class="meta card-place">${locationLine(listing)}</p><p class="meta">${icon("calendar")}<time datetime="${escape(listing.eventDate)}">${date(listing.eventDate)}</time></p>
        ${distanceKm === null ? "" : `<p class="meta listing-distance">${icon("pin")}${distanceLabel(distanceKm)}</p>`}
        ${reasons.length ? `<div class="reason-row" aria-label="${t("matchReasons")}">${reasons.filter((reason) => reasonKeys[reason]).map((reason) => `<span>${t(reasonKeys[reason])}</span>`).join("")}</div>` : ""}
      </div></a></article>`;
  }
  function notice(key) {
    return `<p class="notice" role="alert">${t(key)}</p>`;
  }
  function errorPanel() {
    return `<div class="empty">${notice("failed")}<button class="button secondary" data-action="refresh">${t("retry")}</button></div>`;
  }
  function matchCards(matches) {
    if (!matches.length) return `<div class="empty compact"><h3>${t("noMatches")}</h3><p>${t("noMatchesNext")}</p></div>`;
    return `<div class="card-grid">${matches.slice(0, MATCH_PREVIEW_LIMIT).map(({ listing, reasons }) => card(listing, reasons)).join("")}</div>`;
  }
  function matchesPage() {
    if (state.boardStatus === "loading") return section("matchesNav", "matchesPageIntro", `<p class="empty" role="status">${t("loading")}</p>`);
    if (state.boardStatus === "error") return section("matchesNav", "matchesPageIntro", errorPanel());

    const mine = state.listings.filter((listing) => listing.mine && listing.status === "open")
      .sort((left, right) => (right.createdAt ?? "").localeCompare(left.createdAt ?? ""));
    const selected = mine.find(({ id }) => id === state.route.id) ?? mine[0];
    let demo;
    if (state.demo) {
      const samples = state.listings.filter((listing) => listing.demo && listing.status === "open");
      const requested = samples.find(({ id }) => id === state.route.id);
      if (requested) demo = requested;
      else if (!selected) demo = samples.find((listing) => rankMatches(listing, samples).length > 0);
    }
    const subject = demo ?? selected;
    const switcher = mine.length > 1 || (demo && mine.length) ? `<nav class="match-switcher" aria-label="${t("matchesChooseListing")}">
      ${mine.map((listing) => `<a class="button secondary" href="${hash("matches", listing.id)}"${subject?.id === listing.id ? ' aria-current="page"' : ""}><span dir="auto"${postLanguage(listing)}>${escape(listing.title)}</span></a>`).join("")}
    </nav>` : "";
    if (!subject) return section("matchesNav", "matchesPageIntro", `<div class="empty"><h2>${t("matchesNoListings")}</h2><p>${t("matchesNoListingsHelp")}</p><a href="#post" class="button primary">${icon("plus")}${t("post")}</a></div>`);

    const candidates = rankMatches(subject, demo ? state.listings.filter((listing) => listing.demo) : state.listings);
    return section("matchesNav", "matchesPageIntro", `<div class="match-dashboard">
      ${switcher}
      <article class="panel match-subject"><div><div class="match-subject-label">${badge(subject)}${demo ? `<span class="badge sample">${t("matchesDemo")}</span>` : ""}</div>
        <h2 dir="auto"${postLanguage(subject)}>${escape(subject.title)}</h2><p class="meta">${locationLine(subject)}</p></div>
        <a class="button secondary" href="${hash("listing", subject.id)}">${t("matchesOpenListing")}</a>
      </article>
      ${demo ? `<p class="tip">${icon("shield")}${t("matchesDemoNote")}</p>` : ""}
      <section class="matches match-results" aria-labelledby="match-results-title"><div class="section-heading">
        <div><h2 id="match-results-title">${t("matchTitle")}</h2><p>${t("matchesReview")}</p></div>
        <button type="button" class="button secondary" data-action="refresh">${icon("refresh")}${t("refresh")}</button>
      </div>${matchCards(candidates)}</section>
    </div>`);
  }
  function geoFeedback(status, id) {
    if (!status) return "";
    const informative = status === "geoFinding" || status === "geoAttached" || status === "geoRemoved";
    return `<p id="${id}" class="geo-feedback${informative ? "" : " geo-feedback-error"}" role="${informative ? "status" : "alert"}">${t(status)}</p>`;
  }
  function nearbyControls() {
    const { nearby, radiusKm, boardStatus } = state.geo ?? {};
    const finding = boardStatus === "geoFinding";
    const clearAction = nearby ? "geoClear" : (finding ? "geoCancel" : "geoDismiss");
    return `<div class="nearby-controls" id="board-location">
      <button type="button" class="button secondary nearby-button" data-action="geo-nearby" aria-describedby="nearby-help" ${finding ? "disabled" : ""}>${icon("pin")}${t(nearby ? "geoRefresh" : "geoNear")}</button>
      ${nearby ? `<div class="select-icon plain nearby-radius"><label class="sr-only" for="filter-radius">${t("geoRadius")}</label>
        <select id="filter-radius" aria-describedby="nearby-help">${NEARBY_RADII_KM.map((radius) => `<option value="${radius}"${radius === radiusKm ? " selected" : ""}>${t("geoRadiusOption", { n: radius })}</option>`).join("")}</select>${icon("chevron", "chev")}</div>` : ""}
      ${nearby || boardStatus ? `<button type="button" class="button secondary" data-action="geo-clear">${t(clearAction)}</button>` : ""}
    </div>`;
  }
  function boardResults() {
    if (state.boardStatus === "loading") return `<div class="empty" role="status">${t("loading")}</div>`;
    if (state.boardStatus === "error") return errorPanel();
    const filtered = filterListings(state.listings, { ...state.filters, status: "open" });
    const nearby = state.geo?.nearby;
    const results = nearby ? nearbyListings(filtered, nearby, state.geo.radiusKm) : filtered.map((listing) => ({ listing, distanceKm: null }));
    if (!results.length) {
      return `<div class="empty">${icon("search")}<h3>${t(nearby ? "geoEmpty" : "noResults")}</h3>
        <p>${t(nearby ? "geoEmptyHelp" : "noResultsBody")}</p>
        <button type="button" class="button secondary" data-action="${nearby ? "geo-clear" : "clear"}">${t(nearby ? "geoClear" : "clear")}</button></div>`;
    }
    return `<p class="result-count" role="status">${t(results.length === 1 ? "itemCount" : "itemCountMany", { n: results.length })}</p>
      <div class="card-grid">${results.map(({ listing, distanceKm }) => card(listing, [], distanceKm)).join("")}</div>`;
  }
  function board() {
    const { query, city, category: kind, type } = state.filters;
    return `${hero()}<section class="container board" aria-labelledby="recent"><div class="section-heading">
      <div><h2 id="recent">${t("boardTitle")}</h2><p>${t("boardIntro")}</p></div>
      ${state.demo ? `<span class="demo-note">${t("demoNote")}</span>` : ""}
      </div>
      <div class="filters" aria-label="${t("filters")}">
        <div class="input-icon">${icon("search")}<label class="sr-only" for="search">${t("search")}</label><input id="search" type="search" placeholder="${t("searchPlaceholder")}" value="${escape(query)}"></div>
        <div class="select-icon">${icon("pin")}<label class="sr-only" for="filter-city">${t("city")}</label><select id="filter-city">${options(CITIES, city, "anyCity")}</select>${icon("chevron", "chev")}</div>
        <div class="select-icon">${icon("tag")}<label class="sr-only" for="filter-category">${t("category")}</label><select id="filter-category">${options(CATEGORIES, kind, "anyCategory")}</select>${icon("chevron", "chev")}</div>
      </div>
      <div class="board-controls"><div class="segments" role="group" aria-label="${t("type")}">
        ${[["","all"],["lost","lostPlural"],["found","foundPlural"]].map(([value,key]) => `<button class="segment" data-action="filter-type" data-value="${value}" aria-pressed="${value === type}">${t(key)}</button>`).join("")}
      </div><div class="board-control-actions">${nearbyControls()}<button type="button" class="icon-button" aria-label="${t("refresh")}" title="${t("refresh")}" data-action="refresh">${icon("refresh")}</button></div></div>
      <p id="nearby-help" class="${state.geo?.nearby ? "nearby-help" : "sr-only"}">${t("geoNearbyHelp")}</p>
      ${geoFeedback(state.geo?.boardStatus, "nearby-status")}
      <div id="results">${boardResults()}</div></section>`;
  }
  function section(title, intro, content) {
    return `<section class="container inner-page"><a class="back-link" href="#board">${t("back")}</a><h1>${t(title)}</h1><p class="page-intro">${t(intro)}</p>${content}</section>`;
  }
  function listingForm() {
    const d = state.draft;
    const geoStatus = state.geo?.postStatus;
    const finding = geoStatus === "geoFinding";
    const input = (field, label, hint, limit) => `<div class="field"><label for="post-${field}">${t(label)}</label><input id="post-${field}" name="${field}" dir="auto" value="${escape(d[field])}" placeholder="${t(hint)}" maxlength="${limit}" required${invalid(field)}>${error(field)}</div>`;
    const select = (field, label, entries) => `<div class="field"><label for="post-${field}">${t(label)}</label><div class="select-icon plain"><select id="post-${field}" name="${field}" required${invalid(field)}>${options(entries, d[field], "pick")}</select>${icon("chevron", "chev")}</div>${error(field)}</div>`;
    return section("newTitle", "newIntro", `<form class="panel post-form" id="post-form" novalidate>
      ${state.error ? notice(state.error) : ""}
      <fieldset><legend>${t("type")}</legend><div class="segments">
        ${["lost","found"].map((type) => `<button type="button" data-action="draft-type" data-value="${type}" aria-pressed="${d.type === type}" class="segment">${icon(type === "lost" ? "search" : "check")}${t(type === "lost" ? "lostAction" : "foundAction")}</button>`).join("")}
      </div></fieldset>
      ${input("title","title","titleHint",LISTING_LIMITS.title)}
      <div class="field"><label for="post-description">${t("desc")}</label><textarea id="post-description" name="description" dir="auto" placeholder="${t("descHint")}" maxlength="${LISTING_LIMITS.description}" required${invalid("description")}>${escape(d.description)}</textarea>${error("description")}</div>
      <div class="form-cols">${select("category","category",CATEGORIES)}${select("city","city",CITIES)}</div>
      <div class="form-cols">${input("area","area","areaHint",LISTING_LIMITS.area)}<div class="field"><label for="post-eventDate">${t("eventDate")}</label><input id="post-eventDate" name="eventDate" type="date" value="${escape(d.eventDate)}" max="${serviceDate()}" required${invalid("eventDate")}>${error("eventDate")}</div></div>
      <fieldset class="post-location" id="post-location" aria-describedby="post-geo-help">
        <legend>${t("geoPostLabel")}</legend>
        <p id="post-geo-help">${t("geoPostHelp")}</p>
        <div class="post-location-controls">
          ${d.location ? `<span class="geo-tagged">${icon("check")}${t("geoTagged")}</span>` :
            `<button type="button" class="button secondary" data-action="geo-post" aria-describedby="post-geo-help" ${finding || state.busy ? "disabled" : ""}>${icon("pin")}${t("geoUse")}</button>`}
          ${d.location || finding ? `<button type="button" class="button secondary" data-action="geo-remove-draft" ${state.busy ? "disabled" : ""}>${t(finding ? "geoCancel" : "geoDetach")}</button>` : ""}
        </div>
        ${geoStatus === "geoAttached" && d.location ? "" : geoFeedback(geoStatus, "post-geo-status")}
        ${error("location")}
      </fieldset>
      <div class="form-cols"><div class="field"><label for="post-languageChoice">${t("languageOfPost")}</label><div class="select-icon plain"><select id="post-languageChoice" name="languageChoice">
        <option value="">${t("languageAutomatic")}</option><option value="fr" ${d.languageChoice === "fr" ? "selected" : ""}>Français</option><option value="en" ${d.languageChoice === "en" ? "selected" : ""}>English</option><option value="other" ${d.languageChoice === "other" ? "selected" : ""}>${t("otherLanguage")}</option>
      </select>${icon("chevron", "chev")}</div><small>${t("languageHint")}</small></div>
      ${d.languageChoice === "other" ? `<div class="field"><label for="post-language">${t("languageTag")}</label><input id="post-language" name="language" maxlength="${LISTING_LIMITS.language}" value="${escape(d.language)}" placeholder="${t("languageTagHint")}"${invalid("language")}>${error("language")}</div>` : ""}</div>
      <div class="field"><label for="post-image">${t("photo")}</label><input id="post-image" name="image" type="file" accept="image/jpeg,image/png,image/webp"><small>${t("photoHelp")}</small>${error("image")}
        ${state.photoStatus ? `<p role="status">${t(state.photoStatus)}</p>` : ""}
        ${d.image ? `<div class="photo-preview"><img src="${imgPath(d)}" alt=""><button class="button secondary" data-action="remove-photo" type="button">${t("removePhoto")}</button></div>` : ""}</div>
      <p class="tip">${icon("shield")}${t("publicHint")}</p>
      ${publishContactFields(state, contactView)}
      <button type="submit" class="button primary" ${state.busy || finding || state.photoStatus === "photoProcessing" ? "disabled" : ""}>${t(state.busy ? "publishing" : "publish")}</button></form>`);
  }
  function detail() {
    if (state.boardStatus === "loading") return `<div class="container empty">${t("loading")}</div>`;
    if (state.boardStatus === "error") return `<div class="container">${errorPanel()}</div>`;
    const listing = state.listings.find(({ id }) => id === state.route.id);
    if (!listing) return `<div class="container empty"><p>${t("unavailable")}</p><a href="#board">${t("back")}</a></div>`;
    const matches = rankMatches(listing, state.listings);
    const contactTitle = listing.type === "found" ? "contactFound" : "contactLost";
    return `<section class="container inner-page detail-page"><a class="back-link" href="#board">${t("back")}</a>
      <div class="detail-grid"><article class="panel detail-card">
        <div class="detail-picture">${picture(listing, true)}</div><div class="detail-body">
        <div class="detail-badges">${badge(listing)}${listing.demo ? `<span class="badge sample">${t("demo")}</span>` : ""}<span class="eyebrow">${category(listing)}</span></div>
        <h1${postLanguage(listing)} dir="auto">${escape(listing.title)}</h1>
        <p class="meta">${locationLine(listing)}</p><p class="meta">${icon("calendar")}<time datetime="${escape(listing.eventDate)}">${date(listing.eventDate, true)}</time></p>
        ${listing.location ? `<p class="meta listing-distance">${icon("pin")}${t("geoTagged")}</p>` : ""}
        <hr><h2>${t("listingDetails")}</h2><p class="original-text"${postLanguage(listing)} dir="auto">${escape(listing.description)}</p>
        <button class="button secondary" data-action="share">${icon("share")}${t("share")}</button></div></article>
        <aside class="panel contact-panel">
          ${state.error ? notice(state.error) : ""}
          ${listing.mine ? `<h2>${t("myPosts")}</h2><p>${t(state.identity?.account ? "accountOwnerNote" : "sessionNote")}</p>
            ${listing.status === "open" ? `<a class="button primary" href="${hash("matches", listing.id)}">${icon("search")}${t("matchesView")}</a>` : ""}
            <button class="button secondary" data-action="status" data-value="${listing.status === "open" ? "resolved" : "open"}" ${state.busy ? "disabled" : ""}>${t(listing.status === "open" ? "markResolved" : "reopen")}</button>
            ${listing.location ? `<button type="button" class="button secondary" data-action="geo-remove-listing" ${state.busy ? "disabled" : ""}>${t("geoDetach")}</button>` : ""}
            ${ownerContactForm(listing, state, contactView)}` :
            listing.status === "resolved" ? `<h2>${t("resolved")}</h2><p>${t("closed")}</p>` :
            `<h2>${t(contactTitle)}</h2><p>${t(listing.type === "found" ? "contactHint" : "contactNoteLost")}</p>
            ${listing.demo ? `<p class="tip">${icon("shield")}${t("demoSeed")}</p>` : ""}
            <form id="contact-form">${claimantContactFields(state, contactView)}<label class="sr-only" for="contact-text">${t("contactPlaceholder")}</label><textarea dir="auto" id="contact-text" name="text" placeholder="${t("contactPlaceholder")}" required maxlength="2000">${escape(state.messageDraft)}</textarea>
            <button class="button primary" type="submit" ${state.busy ? "disabled" : ""}>${icon("mail")}${t("send")}</button></form>`}
        </aside></div>
      <section class="matches"><h2>${t("matchTitle")}</h2><p>${t("matchIntro")}</p>
        ${matchCards(matches)}
      </section></section>`;
  }
  function inbox() {
    const selected = state.threads.find(({ id }) => id === state.route.id) ?? state.threads[0];
    return section("messages", "inboxIntro", `<button class="button secondary inbox-refresh" data-action="refresh">${icon("refresh")}${t("refresh")}</button>
      ${state.error ? notice(state.error) : ""}
      ${state.inboxStatus === "loading" && !state.threads.length ? `<div class="empty" role="status">${t("loading")}</div>` :
        !selected ? `<div class="empty"><h2>${t("inboxEmpty")}</h2><p>${t("inboxEmptyBody")}</p></div>` :
        `<div class="inbox-grid panel"><nav aria-label="${t("messages")}">
          ${state.threads.map((thread) => `<a dir="auto" href="${hash("inbox", thread.id)}" ${thread.id === selected.id ? 'aria-current="true"' : ""}>${escape(thread.listingTitle)}<small>${date(thread.updatedAt)}</small></a>`).join("")}</nav>
          <section class="chat"><h2 dir="auto"><a href="${hash("listing", selected.listingId)}">${escape(selected.listingTitle)}</a></h2>
          <ol aria-label="${t("conversation")}">${selected.messages.map((message) => `<li class="${message.mine ? "own-message" : "peer-message"}"><small>${t(message.mine ? "yours" : "peer")} · ${date(message.createdAt)}</small><p dir="auto">${escape(message.text)}</p></li>`).join("")}</ol>
          <form id="reply-form" data-thread="${escape(selected.id)}"><label class="sr-only" for="reply-text">${t("reply")}</label><textarea dir="auto" id="reply-text" name="text" placeholder="${t("reply")}" required maxlength="2000">${escape(state.messageDraft)}</textarea><button class="button primary" type="submit" ${state.busy ? "disabled" : ""}>${t("send")}</button></form>
          </section></div>`}`);
  }
  function mine() {
    const items = state.listings.filter((listing) => listing.mine);
    return section("myPosts", "mineIntro", state.boardStatus === "error" ? errorPanel() :
      state.boardStatus === "loading" ? `<div class="empty" role="status">${t("loading")}</div>` :
      items.length ? `<div class="card-grid">${items.map((item) => card(item)).join("")}</div>` :
      `<div class="empty"><p>${t("mineEmpty")}</p><a href="#post" class="button primary">${t("post")}</a></div>`);
  }
  function guide() {
    return section("guide", "footer", `<div class="guide-grid">
      ${[["search","step1","step1Body"],["tag","step2","step2Body"],["mail","step3","step3Body"]].map(([symbol,title,desc]) => `<article class="panel guide-card">${icon(symbol)}<h2>${t(title)}</h2><p>${t(desc)}</p></article>`).join("")}
      </div><p class="tip">${icon("shield")}${t("sessionNote")}</p>`);
  }
  const pages = { board, post: listingForm, listing: detail, inbox, mine, matches: matchesPage, account: () => accountPage(state, contactView), guide };
  return { render: () => `${header()}<main id="main" tabindex="-1">${pages[state.route.page]()}</main>${footer()}`, boardResults };
}
