import { CONTACT_EMAIL_MAX_LENGTH } from "./domain/contact.mjs";

export const contactCopy = {
  fr: {
    authPasswordRequired: "Connectez-vous avec le mot de passe de ce compte.",
    authAlreadySignedIn: "Vous êtes déjà connecté.",
    accountVerifyCurrent: "Vérifier ce courriel",
    accountVerifyBack: "Revenir au compte",
    passwordAccountMode: "Inscription ou connexion",
    passwordRegister: "Créer un compte",
    passwordLogin: "Se connecter",
    passwordLabel: "Mot de passe",
    passwordLengthNote: "Choisissez au moins 15 caractères.",
    passwordAccountWorking: "Un instant…",
    accountUnverifiedAs: "Connecté avec {email}. Courriel non vérifié.",
    accountNotifyNeedsVerification: "Vérifiez votre courriel pour recevoir les avis.",
    contactEmailOnAccount: "Votre courriel de compte sera utilisé pour ce contact.",
    authEmailUnavailable: "Cette adresse ne peut pas servir à créer un compte. Essayez de vous connecter ou utilisez une autre adresse.",
    authInvalidCredentials: "Le courriel ou le mot de passe est incorrect.",
    authPasswordTooShort: "Choisissez un mot de passe d’au moins 15 caractères.",
    authRegistered: "Votre compte est créé et vous êtes connecté.",
    accountTitle: "Compte et courriel",
    accountIntro: "Connectez-vous pour retrouver vos annonces et vos messages sur un autre appareil, ou vérifiez votre courriel en mode invité.",
    accountMode: "Choisir comment continuer",
    accountLogin: "Utiliser un compte",
    accountLoginHelp: "Le même code sert à créer un compte ou à vous connecter.",
    accountGuest: "Vérifier comme invité",
    accountGuestHelp: "Votre courriel est vérifié. Vos annonces et messages d’invité restent liés à ce navigateur.",
    accountSignedInAs: "Connecté avec {email}",
    accountGuestVerifiedAs: "Courriel invité vérifié pour {email}",
    accountPrivate: "Votre adresse n’apparaît pas dans les annonces ni dans les conversations.",
    accountCodeEmail: "Courriel",
    accountCodeSend: "Recevoir un code",
    accountCodeSending: "Envoi du code…",
    accountCodeLabel: "Code de huit caractères",
    accountCodeHelp: "Saisissez le code associé à {email}.",
    accountCodeSubmit: "Confirmer le code",
    accountCodeSubmitting: "Vérification…",
    accountCodeRestart: "Changer d’adresse ou redemander un code",
    accountAdoptGuest: "Ajouter les annonces et conversations de ce navigateur à mon compte",
    accountLogout: "Se déconnecter",
    accountUpgrade: "Créer un compte ou se connecter",
    accountClearGuest: "Effacer le courriel vérifié de ce navigateur",
    accountDemoHelp: "Utilisez une adresse fictive qui se termine par @example.test pour afficher un code de démonstration.",
    accountDemoCode: "Code de démonstration",
    authMailUnavailable: "L’envoi de courriels est indisponible ici. Vous pouvez publier et écrire en mode invité.",
    accountNotificationTitle: "Avis par courriel",
    accountNotify: "M’avertir quand je reçois un nouveau message privé",
    accountNotifyHelp: "L’avis vous invite à consulter votre boîte de réception Retrouve.",
    accountNotifyUnavailable: "L’envoi d’avis par courriel est indisponible ici.",
    accountNotifySave: "Enregistrer les préférences",
    contactEmailLabel: "Courriel de contact (privé)",
    contactPublishHelp: "Votre adresse reste privée. Les personnes intéressées vous écrivent dans Retrouve.",
    contactClaimHelp: "Votre adresse reste privée. L’échange se poursuit dans Retrouve.",
    contactEmailVerified: "Votre adresse vérifiée sera utilisée pour ce contact.",
    contactNotifyLink: "Gérer les avis dans Compte et courriel",
    contactOwnerTitle: "Courriel privé de cette annonce",
    contactOwnerExisting: "Un courriel de contact est enregistré pour cette annonce.",
    contactOwnerLegacy: "Ajoutez un courriel de contact à cette annonce.",
    contactOwnerReplace: "Nouveau courriel de contact",
    contactOwnerSave: "Enregistrer le courriel",
    authSignedIn: "Vous êtes connecté.",
    authSignedOut: "La session de compte est terminée.",
    authVerified: "Votre courriel est vérifié.",
    accountGuestCleared: "La vérification du courriel invité a été effacée.",
    authCodeSent: "Votre code est prêt.",
    authSaved: "Préférences enregistrées.",
    authContactSaved: "Courriel de contact enregistré.",
    authInvalidCode: "Le code est invalide ou expiré. Demandez un nouveau code au besoin.",
    authRequired: "Vérifiez votre courriel avant d’activer les avis.",
    authDeliveryFailed: "Le code n’a pas pu être envoyé. Réessayez dans quelques instants."
  },
  en: {
    authPasswordRequired: "Sign in with this account’s password.",
    authAlreadySignedIn: "You’re already signed in.",
    accountVerifyCurrent: "Verify this email",
    accountVerifyBack: "Back to account",
    passwordAccountMode: "Registration or sign-in",
    passwordRegister: "Create an account",
    passwordLogin: "Sign in",
    passwordLabel: "Password",
    passwordLengthNote: "Choose at least 15 characters.",
    passwordAccountWorking: "Working…",
    accountUnverifiedAs: "Signed in as {email}. Email unverified.",
    accountNotifyNeedsVerification: "Verify your email to receive notifications.",
    contactEmailOnAccount: "Your account email will be used for this contact.",
    authEmailUnavailable: "This email can’t be used to create an account. Try signing in or use another address.",
    authInvalidCredentials: "The email or password is incorrect.",
    authPasswordTooShort: "Choose a password with at least 15 characters.",
    authRegistered: "Your account is ready and you’re signed in.",
    accountTitle: "Account and email",
    accountIntro: "Sign in to access your listings and messages on another device, or verify your email as a guest.",
    accountMode: "Choose how to continue",
    accountLogin: "Use an account",
    accountLoginHelp: "The same code creates an account or signs you into an existing one.",
    accountGuest: "Verify as a guest",
    accountGuestHelp: "This verifies your email. Your guest listings and messages stay linked to this browser.",
    accountSignedInAs: "Signed in as {email}",
    accountGuestVerifiedAs: "Guest email verified for {email}",
    accountPrivate: "Your address stays private in listings and conversations.",
    accountCodeEmail: "Email address",
    accountCodeSend: "Get a code",
    accountCodeSending: "Sending code…",
    accountCodeLabel: "Eight-character code",
    accountCodeHelp: "Enter the code for {email}.",
    accountCodeSubmit: "Confirm code",
    accountCodeSubmitting: "Verifying…",
    accountCodeRestart: "Change email or request another code",
    accountAdoptGuest: "Add listings and conversations from this browser to my account",
    accountLogout: "Sign out",
    accountUpgrade: "Create an account or sign in",
    accountClearGuest: "Clear verified email from this browser",
    accountDemoHelp: "Use a fictional address ending in @example.test to see a demo code.",
    accountDemoCode: "Demo code",
    authMailUnavailable: "Email delivery is unavailable here. You can still post and send messages as a guest.",
    accountNotificationTitle: "Email notifications",
    accountNotify: "Email me when I receive a new private message",
    accountNotifyHelp: "The alert invites you to check your Retrouve inbox.",
    accountNotifyUnavailable: "Email notifications are unavailable here.",
    accountNotifySave: "Save preferences",
    contactEmailLabel: "Contact email (private)",
    contactPublishHelp: "Your address stays private. People interested in this listing can reach you in Retrouve.",
    contactClaimHelp: "Your address stays private. The conversation continues in Retrouve.",
    contactEmailVerified: "Your verified email will be used for this contact.",
    contactNotifyLink: "Manage notifications in Account and email",
    contactOwnerTitle: "Private email for this listing",
    contactOwnerExisting: "A contact email is saved for this listing.",
    contactOwnerLegacy: "Add a contact email to this listing.",
    contactOwnerReplace: "New contact email",
    contactOwnerSave: "Save email",
    authSignedIn: "You’re signed in.",
    authSignedOut: "You’re signed out.",
    authVerified: "Your email is verified.",
    accountGuestCleared: "Guest email verification has been cleared.",
    authCodeSent: "Your code is ready.",
    authSaved: "Preferences saved.",
    authContactSaved: "Contact email saved.",
    authInvalidCode: "The code is invalid or has expired. Request a new code if needed.",
    authRequired: "Verify your email before turning on notifications.",
    authDeliveryFailed: "The code couldn’t be sent. Try again in a few moments."
  }
};

function contactAddress(identity) {
  return identity?.account?.email || identity?.verifiedEmail || "";
}

function hasVerifiedAddress(identity) {
  return identity?.account ? identity.account.emailVerified === true : Boolean(identity?.verifiedEmail);
}

function emailField({ id, name, value, label, hint, required = false, autocomplete = "email" }, ui) {
  const { t, escape, error, invalid } = ui;
  const scopedError = (markup) => markup?.replace("error-" + name, id + "-error");
  const fieldInvalid = scopedError(invalid?.(name));
  const fieldError = scopedError(error?.(name));
  const hintId = id + "-help";
  return `<div class="field"><label for="${id}">${t(label)}</label>
    <input id="${id}" name="${name}" type="email" autocomplete="${autocomplete}" autocapitalize="none" spellcheck="false" maxlength="${CONTACT_EMAIL_MAX_LENGTH}" value="${escape(value ?? "")}"${required ? " required" : ""}${fieldInvalid || (hint ? ` aria-describedby="${hintId}"` : "")}>
    ${hint ? `<small id="${hintId}">${t(hint)}</small>` : ""}${fieldError ?? ""}</div>`;
}

function contactFields(state, ui, { id, value, hint }) {
  const { t } = ui;
  if (contactAddress(state.identity)) {
    return `<div class="field"><small>${t(hasVerifiedAddress(state.identity) ? "contactEmailVerified" : "contactEmailOnAccount")} ${t("accountPrivate")}</small>
      <small><a href="#account">${t("contactNotifyLink")}</a></small></div>`;
  }

  return emailField({ id, name: "contactEmail", label: "contactEmailLabel", value, hint, required: true }, ui);
}

export function publishContactFields(state, ui) {
  return contactFields(state, ui, {
    id: "post-contact-email", value: state.draft?.contactEmail, hint: "contactPublishHelp"
  });
}

export function claimantContactFields(state, ui) {
  if (state.threads?.some((thread) => thread.mine === true && thread.listingId === state.route?.id)) return "";
  return contactFields(state, ui, {
    id: "claim-contact-email", value: state.claimEmail, hint: "contactClaimHelp"
  });
}

export function ownerContactForm(listing, state, ui) {
  if (!listing.mine) return "";
  const { t, escape } = ui;
  const draft = state.contactDraft?.listingId === listing.id ? state.contactDraft : null;
  const field = emailField({
    id: "owner-contact-email", name: "contactEmail", label: listing.hasContact ? "contactOwnerReplace" : "contactEmailLabel",
    required: !listing.hasContact, value: draft?.contactEmail
  }, ui);
  return `<form id="listing-contact-form" class="contact-settings" data-listing-id="${escape(listing.id)}">
    <h3>${t("contactOwnerTitle")}</h3>
    <p>${t(listing.hasContact ? "contactOwnerExisting" : "contactOwnerLegacy")}</p>
    ${field}
    <button class="button secondary" type="submit"${state.busy ? " disabled" : ""}>${t("contactOwnerSave")}</button>
    <p><a href="#account">${t("contactNotifyLink")}</a></p>
  </form>`;
}

function checkbox({ name, id, label, checked, disabled = false, describedBy }, t) {
  return `<div class="check-field">
    <input type="checkbox" name="${name}" id="${id}"${checked ? " checked" : ""}${disabled ? " disabled" : ""}${describedBy ? ` aria-describedby="${describedBy}"` : ""}>
    <label for="${id}">${t(label)}</label>
  </div>`;
}

function accountOptions(state, draft, ui) {
  const { t } = ui;
  return `<form id="account-code-form" class="panel post-form" novalidate>
    <fieldset class="account-mode">
      <legend>${t("accountMode")}</legend>
      ${[["login", "accountLogin"], ["verify", "accountGuest"]].map(([mode, label]) => `<label class="account-option">
        <input type="radio" name="mode" value="${mode}"${(draft.mode ?? "login") === mode ? " checked" : ""}>
        <span><strong>${t(label)}</strong><small>${t(label + "Help")}</small></span>
      </label>`).join("")}
    </fieldset>
    ${emailField({ id: "account-email", name: "email", value: draft.email, label: "accountCodeEmail", required: true }, ui)}
    ${state.identity?.demoAuth ? `<p class="tip">${t("accountDemoHelp")}</p>` : ""}
    <button class="button primary" type="submit"${state.busy ? " disabled" : ""}>${t(state.busy ? "accountCodeSending" : "accountCodeSend")}</button>
  </form>`;
}

function accountVerify(state, draft, ui) {
  const { t, escape, error, invalid } = ui;
  return `<form id="account-verify-form" class="panel post-form" novalidate>
    <p id="account-code-help">${t("accountCodeHelp", { email: draft.email || state.identity?.account?.email })}</p>
    ${draft.demoCode ? `<p class="tip account-code">${t("accountDemoCode")} <code>${escape(draft.demoCode)}</code></p>` : ""}
    <div class="field">
      <label for="account-code">${t("accountCodeLabel")}</label>
      <input id="account-code" name="code" type="text" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="24" value="${escape(draft.code ?? "")}" required${invalid?.("code") || ' aria-describedby="account-code-help"'}>
      ${error?.("code") ?? ""}
    </div>
    ${draft.mode === "login" && draft.phase !== "account-verification" ? checkbox({
      id: "account-adopt-guest", name: "adoptGuest", label: "accountAdoptGuest", checked: draft.adoptGuest !== false
    }, t) : ""}
    <div class="account-actions">
      <button class="button primary" type="submit"${state.busy ? " disabled" : ""}>${t(state.busy ? "accountCodeSubmitting" : "accountCodeSubmit")}</button>
      <button class="button secondary" type="button" data-action="account-restart"${state.busy ? " disabled" : ""}>${t(draft.phase === "account-verification" ? "accountVerifyBack" : "accountCodeRestart")}</button>
    </div>
  </form>`;
}

function passwordForm(state, draft, ui) {
  const { t, error, invalid } = ui;
  const mode = draft.passwordMode === "login" || !state.identity?.passwordSignup ? "login" : "register";
  const registering = mode === "register";
  const label = registering ? "passwordRegister" : "passwordLogin";
  return `<form id="account-password-form" class="panel post-form">
    <fieldset class="account-mode">
      <legend>${t("passwordAccountMode")}</legend>
      ${[["register", "passwordRegister"], ["login", "passwordLogin"]].filter(([value]) => value === "login" || state.identity?.passwordSignup).map(([value, option]) => `<label class="account-option">
        <input type="radio" name="passwordMode" value="${value}"${mode === value ? " checked" : ""}>
        <span><strong>${t(option)}</strong></span>
      </label>`).join("")}
    </fieldset>
    ${emailField({ id: "password-account-email", name: "email", autocomplete: "username", value: draft.email, label: "accountCodeEmail", required: true }, ui)}
    <div class="field">
      <label for="account-password">${t("passwordLabel")}</label>
      <input id="account-password" name="password" type="password" autocomplete="${registering ? "new-password" : "current-password"}" maxlength="128"${registering ? ' minlength="15"' : ""} required${invalid?.("password") || (registering ? ' aria-describedby="password-length-note"' : "")}>
      ${registering ? `<small id="password-length-note">${t("passwordLengthNote")}</small>` : ""}
      ${error?.("password") ?? ""}
    </div>
    ${checkbox({
      id: "password-adopt-guest", name: "adoptGuest", label: "accountAdoptGuest", checked: draft.adoptGuest !== false
    }, t)}
    <button class="button primary" type="submit"${state.busy ? " disabled" : ""}>${t(state.busy ? "passwordAccountWorking" : label)}</button>
  </form>`;
}

function accountPreferences(state, ui) {
  const { t } = ui;
  const identity = state.identity;
  const isVerified = hasVerifiedAddress(identity);
  const canEnable = isVerified && Boolean(identity.mailAvailable);
  const checked = identity.emailNotifications === true;
  const address = contactAddress(identity);
  const addressLabel = identity.account ? (isVerified ? "accountSignedInAs" : "accountUnverifiedAs") : "accountGuestVerifiedAs";
  const notice = isVerified ? (canEnable ? "accountNotifyHelp" : "accountNotifyUnavailable") : "accountNotifyNeedsVerification";
  return `<form id="account-prefs-form" class="panel post-form">
    <div><p><strong>${t(addressLabel, { email: address })}</strong></p>
      <p>${t("accountPrivate")}</p></div>
    <fieldset>
      <legend>${t("accountNotificationTitle")}</legend>
      ${checkbox({
        id: "account-notifications", name: "emailNotifications", label: "accountNotify", checked,
        disabled: state.busy || (!canEnable && !checked), describedBy: "account-notify-help"
      }, t)}
      <p id="account-notify-help">${t(notice)}</p>
    </fieldset>
    <div class="account-actions">
      <button class="button primary" type="submit"${state.busy || (!canEnable && !checked) ? " disabled" : ""}>${t("accountNotifySave")}</button>
      ${!identity.account && (identity.mailAvailable || identity.demoAuth) ? `<button class="button secondary" type="button" data-action="account-upgrade" ${state.busy ? "disabled" : ""}>${t("accountUpgrade")}</button>` : ""}
      ${identity.account && !isVerified && identity.mailAvailable ? `<button class="button secondary" type="button" data-action="account-verify-current"${state.busy ? " disabled" : ""}>${t("accountVerifyCurrent")}</button>` : ""}
      <button class="button secondary" type="button" data-action="account-logout"${state.busy ? " disabled" : ""}>${t(identity.account ? "accountLogout" : "accountClearGuest")}</button>
    </div>
  </form>`;
}

export function accountPage(state, ui) {
  const { t } = ui;
  const identity = state.identity;
  const draft = state.authDraft ?? {};
  let content = `<p class="notice" role="status">${t("authMailUnavailable")}</p>`;
  if (state.identityLoading) content = `<p role="status">${t("loading")}</p>`;
  else if (draft.phase === "code" || draft.phase === "account-verification") content = accountVerify(state, draft, ui);
  else if (draft.phase === "upgrade") content = accountOptions(state, draft, ui);
  else if (contactAddress(identity)) content = accountPreferences(state, ui);
  else if (identity?.passwordSignup || identity?.passwordLogin) {
    const password = passwordForm(state, draft, ui);
    const code = identity.mailAvailable || identity.demoAuth ? accountOptions(state, draft, ui) : "";
    content = `<div class="account-methods">${password}${code}</div>`;
  }
  else if (identity?.mailAvailable || identity?.demoAuth) content = accountOptions(state, draft, ui);

  return `<section class="container inner-page" aria-labelledby="account-heading">
    <a class="back-link" href="#board">${t("back")}</a>
    <h1 id="account-heading">${t("accountTitle")}</h1>
    <p class="page-intro">${t("accountIntro")}</p>
    ${state.error ? `<p class="notice" role="alert">${t(state.error)}</p>` : ""}
    ${content}
  </section>`;
}
