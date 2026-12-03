import { CONTACT_EMAIL_MAX_LENGTH } from "./domain/contact.mjs";

export const contactCopy = {
  fr: {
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

function verifiedAddress(identity) {
  return identity?.account?.email || identity?.verifiedEmail || "";
}

function emailField({ id, name, value, label, hint, required = false }, ui) {
  const { t, escape, error, invalid } = ui;
  const fieldInvalid = invalid?.(name);
  const hintId = id + "-help";
  return `<div class="field"><label for="${id}">${t(label)}</label>
    <input id="${id}" name="${name}" type="email" autocomplete="email" maxlength="${CONTACT_EMAIL_MAX_LENGTH}" value="${escape(value ?? "")}"${required ? " required" : ""}${fieldInvalid || (hint ? ` aria-describedby="${hintId}"` : "")}>
    ${hint ? `<small id="${hintId}">${t(hint)}</small>` : ""}${error?.(name) ?? ""}</div>`;
}

function contactFields(state, ui, { id, value, hint }) {
  const { t } = ui;
  if (verifiedAddress(state.identity)) {
    return `<div class="field"><small>${t("contactEmailVerified")} ${t("accountPrivate")}</small>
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
    <p id="account-code-help">${t("accountCodeHelp", { email: draft.email })}</p>
    ${draft.demoCode ? `<p class="tip account-code">${t("accountDemoCode")} <code>${escape(draft.demoCode)}</code></p>` : ""}
    <div class="field">
      <label for="account-code">${t("accountCodeLabel")}</label>
      <input id="account-code" name="code" type="text" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="24" value="${escape(draft.code ?? "")}" required${invalid?.("code") || ' aria-describedby="account-code-help"'}>
      ${error?.("code") ?? ""}
    </div>
    ${draft.mode === "login" ? checkbox({
      id: "account-adopt-guest", name: "adoptGuest", label: "accountAdoptGuest", checked: draft.adoptGuest !== false
    }, t) : ""}
    <div class="account-actions">
      <button class="button primary" type="submit"${state.busy ? " disabled" : ""}>${t(state.busy ? "accountCodeSubmitting" : "accountCodeSubmit")}</button>
      <button class="button secondary" type="button" data-action="account-restart"${state.busy ? " disabled" : ""}>${t("accountCodeRestart")}</button>
    </div>
  </form>`;
}

function accountPreferences(state, ui) {
  const { t } = ui;
  const identity = state.identity;
  const canEnable = Boolean(identity.mailAvailable);
  const checked = identity.emailNotifications === true;
  const address = verifiedAddress(identity);
  return `<form id="account-prefs-form" class="panel post-form">
    <div><p><strong>${t(identity.account ? "accountSignedInAs" : "accountGuestVerifiedAs", { email: address })}</strong></p>
      <p>${t("accountPrivate")}</p></div>
    <fieldset>
      <legend>${t("accountNotificationTitle")}</legend>
      ${checkbox({
        id: "account-notifications", name: "emailNotifications", label: "accountNotify", checked,
        disabled: state.busy || (!canEnable && !checked), describedBy: "account-notify-help"
      }, t)}
      <p id="account-notify-help">${t(canEnable ? "accountNotifyHelp" : "accountNotifyUnavailable")}</p>
    </fieldset>
    <div class="account-actions">
      <button class="button primary" type="submit"${state.busy || (!canEnable && !checked) ? " disabled" : ""}>${t("accountNotifySave")}</button>
      ${!identity.account && (identity.mailAvailable || identity.demoAuth) ? `<button class="button secondary" type="button" data-action="account-upgrade" ${state.busy ? "disabled" : ""}>${t("accountUpgrade")}</button>` : ""}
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
  else if (draft.phase === "code") content = accountVerify(state, draft, ui);
  else if (draft.phase === "upgrade") content = accountOptions(state, draft, ui);
  else if (verifiedAddress(identity)) content = accountPreferences(state, ui);
  else if (identity?.mailAvailable || identity?.demoAuth) content = accountOptions(state, draft, ui);

  return `<section class="container inner-page" aria-labelledby="account-heading">
    <a class="back-link" href="#board">${t("back")}</a>
    <h1 id="account-heading">${t("accountTitle")}</h1>
    <p class="page-intro">${t("accountIntro")}</p>
    ${state.error ? `<p class="notice" role="alert">${t(state.error)}</p>` : ""}
    ${content}
  </section>`;
}
