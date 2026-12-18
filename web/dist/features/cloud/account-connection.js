import { firebaseClient } from "./firebase-client.js";
import {
  setAccountSession,
  signedInAccount,
  setAccountPlan,
  setSyncPhase,
  rememberedAccount,
  rememberAccount,
  rememberedSignIn,
  rememberSignIn,
  workspaceStorageKey,
} from "./account-session.js";
import { firestoreWorkspace } from "./firestore-workspace.js";
import { createWorkspaceSync } from "./workspace-sync.js";
import { toNative, importGuestWorkspace } from "./workspace-adapter.js";
import { seedStarterWorkspace } from "./starter-workspace.js";
import {
  factorView,
  verifyView,
  usernameView,
  setPasswordView,
  syncLabel,
  guestImportView,
  WIZARD_TIPS as TIP_POOL,
} from "./auth-view.js";
import { cleanUsername, usernameProblem, displayNameProblem } from "./username-rules.js";
import { authError } from "./auth-errors.js";
import { createTwoFactor } from "./two-factor.js";
import "../auth/auth-enhance.js";
import { authScreen as signInView } from "../auth/auth-markup.js";
import { createSocialController } from "../social/social-controller.js";
import { createCloudChat } from "./cloud-chat.js";
import { sameData } from "./workspace-merge.js";
import { checkSignupRateLimit, recordSignupAttempt } from "./signup-rate-limit.js";

/** Connects real Firebase identity to account-private Android-compatible workspace sync. @param {object} host Storage, rendering and dialog callbacks. @returns {object} Local-save and connection controls. */
export function createAccountConnection(host) {
  let client = null,
    engine = null,
    authOff = null,
    billingOff = null,
    photoOff = null,
    generation = 0,
    resolver = null,
    busy = false,
    desiredUsername = "",
    currentUid = null,
    chat = null,
    social = null,
    lastName = "",
    tabFallback = null,
    pendingOnboarding = null,
    pendingProfile = null,
    pendingStarter = null,
    currentPlanName = "Free";
  const hasPasswordProvider = (user) =>
    Boolean(user?.providerData?.some((provider) => provider?.providerId === "password"));
  const twoFactor = createTwoFactor({
    client: () => client,
    dialog: (title, html) => host.openDialog(title, html),
    authorize: (operation) => authorize(operation),
    refreshed: async (user) => {
      await user.getIdToken(true);
      await changed(user);
      verified();
    },
  });
  /** Closes the two-factor dialog once a code has been accepted. */
  function verified() {
    document.querySelector("#modal")?.close();
    host.onChange();
    host.onNotice("Two-factor confirmed.");
  }
  /** Paints a lightweight sync control without rerendering editors or message composers. */
  function paintStatus() {
    let button = document.querySelector("#account-sync-status");
    if (!button) {
      button = document.createElement("button");
      button.id = "account-sync-status";
      button.className = "cloud-sync-status";
      button.type = "button";
      button.dataset.cloudAction = "account";
      document.querySelector(".top-actions")?.prepend(button);
    }
    const signed = signedInAccount();
    const cached = rememberedAccount();
    const isRemembered = !signed && (!!cached || rememberedSignIn());
    button.textContent = signed ? syncLabel() : isRemembered ? "Synced with your account" : "Sign in";
    button.title = signed
      ? `${signed.email} · ${syncLabel()}`
      : cached?.email
        ? `${cached.email} · Synced with your account`
        : "Sign in to sync with Android";
    button.dataset.phase = signed || isRemembered ? "account" : "guest";
  }
  /** Updates a live status independently of the saved document. @param {string} phase Sync phase. */
  function status(phase) {
    setSyncPhase(phase);
    paintStatus();
    document
      .querySelectorAll("[data-account-sync-label]")
      .forEach((element) => (element.textContent = syncLabel()));
  }
  /** Writes only generic errors to the current account dialog. @param {unknown} error Failure. */
  function report(error) {
    const field = document.querySelector("#cloud-auth-error");
    if (field) {
      field.dataset.code = String(error?.code || "");
      field.textContent = authError(error);
      const target =
        document.querySelector('[data-auth-screen] input[aria-invalid="true"], #modal input[aria-invalid="true"]') ||
        document.querySelector(
          '#modal input[name="code"],[data-auth-screen] input[name="password"],#modal input[name="password"]',
        );
      if (target) {
        target.setAttribute("aria-invalid", "true");
        target.focus();
      }
    } else host.onNotice(authError(error));
  }
  /** Opens a real sign-in form. @param {string} mode Login/signup. */
  function open(mode = "login") {
    resolver = null;
    host.openDialog(
      mode === "signup" ? "Create account" : "Sign in to NOX Archive",
      signInView(mode),
    );
  }
  /** Reserves an immutable username atomically using the existing Android rule paths. @param {string} value Chosen handle. @returns {Promise<void>} Completion. */
  async function claimUsername(value) {
    const username = value.trim().toLowerCase(),
      { sdk, db, auth } = client,
      user = auth.currentUser;
    if (usernameProblem(username))
      throw { code: "bulletin/username-invalid" };
    if (!user?.emailVerified) throw Error("Verify your email first.");
    await sdk.runTransaction(db, async (transaction) => {
      const identity = sdk.doc(
          db,
          "contextAccounts",
          user.uid,
          "identity",
          "username",
        ),
        handle = sdk.doc(db, "contextUsernames", username),
        [old, taken] = await Promise.all([
          transaction.get(identity),
          transaction.get(handle),
        ]);
      if (old.exists()) {
        if (old.data().username !== username)
          throw { code: "bulletin/username-taken" };
        return;
      }
      if (taken.exists()) throw { code: "bulletin/username-taken" };
      transaction.set(identity, { username, claimedAt: sdk.serverTimestamp() });
      transaction.set(handle, {
        ownerUid: user.uid,
        claimedAt: sdk.serverTimestamp(),
      });
    });
    desiredUsername = "";
  }
  /** Stops listeners before any account switch can publish into a different owner's cache. */
  function disconnect() {
    clearTimeout(tabFallback);
    tabFallback = null;
    currentPlanName = "Free";
    engine?.stop();
    engine = null;
    billingOff?.();
    billingOff = null;
    photoOff?.();
    photoOff = null;
    social?.stop();
    social = null;
    chat?.stop();
    chat = null;
  }
  /** Activates a verified account and restores only its own offline cache. @param {object|null} user Firebase identity. @returns {Promise<void>} Ready state. */
  async function changed(user) {
    if (user && resolver) return;
    const turn =
      user?.emailVerified && user.uid === currentUid
        ? generation
        : ++generation;
    try {
      if (!user || !user.emailVerified) {
        pendingOnboarding = null;
        pendingProfile = null;
        pendingStarter = null;
        rememberAccount(null);
        disconnect();
        if (currentUid !== null) {
          if ((await host.switchOwner(null, { force: true })) === false) return;
          setAccountSession(null);
          currentUid = null;
        }
        status("guest");
        if (user) host.openDialog("Verify email", verifyView(user.email));
        return;
      }
      if (
        pendingOnboarding?.uid === user.uid &&
        document.querySelector("#cloud-link-password-form")
      )
        return;
      const { sdk, db } = client,
        cached = rememberedAccount(),
        sameCached = cached?.uid === user.uid && !!cached.username,
        token = await user.getIdTokenResult();
      if (turn !== generation || resolver) return;
      let username = sameCached ? cached.username : "";
      const needsIdentityVerify = sameCached;
      if (!username) {
        const identity = await sdk.getDocFromServer(
          sdk.doc(db, "contextAccounts", user.uid, "identity", "username"),
        );
        if (turn !== generation || resolver) return;
        if (!identity.exists()) {
          rememberAccount(null);
          disconnect();
          host.openDialog(
            "Welcome to NOX Archive",
            usernameView({
              displayName: user.displayName || "",
              username: desiredUsername || "",
              needsPassword: !hasPasswordProvider(user),
            }),
          );
          return;
        }
        username = identity.data().username;
      }
      const account = {
        uid: user.uid,
        email: user.email,
        username,
        hasPassword: hasPasswordProvider(user),
        mfa:
          !!token.claims.firebase?.sign_in_second_factor ||
          !!sdk.multiFactor?.(user)?.enrolledFactors?.some(
            (f) => f.factorId === "totp",
          ),
        authTime: Number(token.claims.auth_time) * 1000,
      };
      if (currentUid === user.uid) {
        setAccountSession(account);
        rememberAccount({ ...account, planName: currentPlanName });
        paintStatus();
        return;
      }
      disconnect();
      if (
        (await host.switchOwner(account, {
          sameRemembered: cached?.uid === user.uid,
        })) === false
      ) {
        await sdk.signOut(client.auth);
        return;
      }
      setAccountSession(account);
      rememberAccount({
        ...account,
        planName: cached?.uid === user.uid && cached.planName ? cached.planName : "Free",
      });
      currentUid = user.uid;
      if (turn !== generation) return;
      const remote = firestoreWorkspace(client, user.uid);
      engine = createWorkspaceSync({
        remote,
        capture: () => ({
          document: toNative(host.getState()),
          baseline: host.getState()._cloud?.baseline || null,
        }),
        apply: (local, frame) => {
          if (turn !== generation) return false;
          return host.applyRemote(local, frame);
        },
        onStatus: (nextPhase) => {
          status(nextPhase);
          if (
            pendingStarter?.uid === user.uid &&
            ["synced", "synced-conflicts"].includes(nextPhase)
          ) {
            pendingStarter = null;
            const seededState = host.getState();
            if (seedStarterWorkspace(seededState)) {
              host.onChange();
              engine?.schedule(true);
            }
          }
        },
      });
      if (pendingProfile?.uid === user.uid) {
        const currentState = host.getState();
        currentState.profile = {
          ...currentState.profile,
          ...(pendingProfile.displayName
            ? { displayName: pendingProfile.displayName }
            : {}),
          ...(pendingProfile.birthDate
            ? { birthDate: pendingProfile.birthDate }
            : {}),
          ...(pendingProfile.onboardingSurvey
            ? { onboardingSurvey: pendingProfile.onboardingSurvey }
            : {}),
        };
        pendingProfile = null;
        host.onChange();
      }
      engine.start();
      if (needsIdentityVerify) {
        void sdk
          .getDocFromServer(
            sdk.doc(db, "contextAccounts", user.uid, "identity", "username"),
          )
          .then((identity) => {
            if (turn !== generation || resolver) return;
            if (!identity.exists()) {
              rememberAccount(null);
              disconnect();
              host.openDialog(
                "Welcome to NOX Archive",
                usernameView({
                  displayName: user.displayName || "",
                  username: desiredUsername || "",
                  needsPassword: !hasPasswordProvider(user),
                }),
              );
              return;
            }
            const realName = identity.data().username;
            if (realName && realName !== account.username) {
              const updated = { ...signedInAccount(), username: realName };
              setAccountSession(updated);
              rememberAccount({ ...updated, planName: currentPlanName });
              host.onChange();
            }
          })
          .catch(() => {});
      }
      billingOff = sdk.onSnapshot(
        sdk.doc(db, "billingAccounts", user.uid),
        (snapshot) => {
          if (turn !== generation) return;
          const data = snapshot.data();
          const resolvedPlan =
            data && ["active", "trialing"].includes(data.status)
              ? data.plan
              : "free";
          setAccountPlan(
            resolvedPlan,
            !!data || !snapshot.metadata?.fromCache,
          );
          currentPlanName =
            {
              free: "Free",
              premium: "Premium",
              business: "Business",
              solo: "Unlimited Solo",
            }[resolvedPlan] || "Free";
          if (signedInAccount())
            rememberAccount({ ...signedInAccount(), planName: currentPlanName });
          host.onChange();
        },
        () => {
          setAccountPlan("free", false);
        },
      );
      photoOff = sdk.onSnapshot(
        sdk.doc(db, "contextAccounts", user.uid, "profile", "photo"),
        (snapshot) => {
          if (turn !== generation || snapshot.metadata.hasPendingWrites) return;
          host.applyPhoto(snapshot.data()?.photo || null);
        },
        () => {},
      );
      social = createSocialController(client, account, {
        getState: host.getState,
        cache: host.cacheChat,
        refreshInbox: host.refreshInbox,
        dialog: host.openDialog,
        notice: host.onNotice,
      });
      chat = createCloudChat(client, {
        newConversation: () => social.create(),
        getState: host.getState,
        ui: host.ui,
        cache: host.cacheChat,
        refresh: host.refreshChat,
        notice: host.onNotice,
        dialog: host.openDialog,
      });
      window.dispatchEvent(new CustomEvent("nox-signed-in"));
      if (document.querySelector("#modal .cloud-auth"))
        document.querySelector("#modal").close();
      paintStatus();
    } catch (error) {
      if (turn === generation) {
        if (currentUid !== user?.uid) disconnect();
        status("pending");
        report(error);
        // A dropped connection must not leave a signed-in person looking signed out.
        if (user && currentUid !== user.uid) setTimeout(retry, 4000);
      }
    }
  }
  /** Finishes a sign-in that could not complete, once the network or the tab is back. */
  function retry() {
    const user = client?.auth.currentUser;
    if (user?.emailVerified && currentUid !== user.uid && !document.hidden) void changed(user);
  }
  /** Completes either a first-factor sign-in or the Firebase TOTP challenge it returns. @param {Function} operation Firebase credential operation. @returns {Promise<void>} Completion. */
  async function authorize(operation) {
    try {
      await operation();
    } catch (error) {
      if (error.code === "auth/multi-factor-auth-required") {
        resolver = client.sdk.getMultiFactorResolver(client.auth, error);
        const factors = resolver.hints.filter(
          (factor) => factor.factorId === "totp",
        );
        if (!factors.length) throw Error("No supported authenticator.");
        host.openDialog("Two-factor authentication", factorView(factors));
        return;
      }
      throw error;
    }
  }
  /** Imports guest content only after an explicit choice and successful local save. */
  function importGuest() {
    const guest = JSON.parse(
      localStorage.getItem("bulletin.workspace.v1") || "null",
    );
    if (!guest?.projects?.length) {
      host.onNotice("There is no guest project to import.");
      return;
    }
    host.openDialog(
      "Import guest workspace",
      guestImportView(guest.projects.length, signedInAccount().email),
    );
  }
  /** Handles account buttons without changing workspace data until authentication succeeds. @param {MouseEvent} event Activation. @returns {Promise<void>} Completion. */
  async function click(event) {
    const button = event.target.closest?.("[data-cloud-action]");
    if (!button) return;
    event.preventDefault();
    if (busy) return;
    const action = button.dataset.cloudAction;
    try {
      if (["login", "signup"].includes(action)) {
        open(action);
        return;
      }
      if (action === "account") {
        if (signedInAccount()) host.openSettings();
        else open();
        return;
      }
      if (action === "import-guest") {
        importGuest();
        return;
      }
      if (action === "confirm-import") {
        const guest = JSON.parse(
          localStorage.getItem("bulletin.workspace.v1") || "null",
        );
        if (
          host.importState(importGuestWorkspace(host.getState(), guest)) !==
          false
        ) {
          engine?.schedule(true);
          document.querySelector("#modal").close();
          host.onNotice("Guest project imported. Account sync is queued.");
        }
        return;
      }
      if (action === "retry") {
        engine?.schedule(true);
        return;
      }
      busy = true;
      client ||= await firebaseClient();
      const { sdk, auth } = client;
      if (action === "two-factor") await twoFactor.begin();
      if (action === "two-factor-google") await twoFactor.google();
      if (action === "set-password") {
        const user = auth.currentUser;
        if (!user?.email) throw Error("Sign in again first.");
        host.openDialog("Set email password", setPasswordView(user.email, "settings"));
      }
      if (action === "reset-password") {
        const email = auth.currentUser?.email || signedInAccount()?.email;
        if (!email) throw Error("No account email found.");
        await sdk.sendPasswordResetEmail(auth, email);
        host.onNotice(`Password reset email sent to ${email}.`);
      }
      if (action === "skip-onboarding-password") {
        pendingOnboarding = null;
        if (auth.currentUser) await changed(auth.currentUser);
      }
      if (action === "google") {
        await authorize(() =>
          sdk.signInWithPopup(auth, new sdk.GoogleAuthProvider()),
        );
      }
      if (action === "signout") {
        await host.beforeSignOut?.();
        await sdk.signOut(auth);
        document.querySelector("#modal").close();
      }
      if (action === "verified") {
        await sdk.reload(auth.currentUser);
        await auth.currentUser.getIdToken(true);
        await changed(auth.currentUser);
      }
      if (action === "resend") {
        await sdk.sendEmailVerification(auth.currentUser, {
          url: "https://noxarchive.web.app/auth/verified",
          handleCodeInApp: true,
          android: { packageName: "ca.noxarchive", installApp: false },
        });
        host.onNotice("Verification email sent.");
      }
      if (action === "reset") {
        const email = document
          .querySelector('#cloud-auth-form [name="email"]')
          ?.value?.trim();
        if (
          !email ||
          !document
            .querySelector('#cloud-auth-form [name="email"]')
            .checkValidity()
        ) {
          host.onNotice("Enter your email in the sign-in form first.");
          return;
        }
        await sdk.sendPasswordResetEmail(auth, email);
        host.onNotice(
          "If this email has an account, a password reset email has been sent.",
        );
      }
    } catch (error) {
      report(error);
    } finally {
      busy = false;
    }
  }
  /** Shows one onboarding step, with its progress and a fresh did-you-know tip. */
  function showOnboardStep(form, n) {
    const total = Number(form.dataset.steps);
    form.dataset.step = String(n);
    form.querySelectorAll("[data-wizard-step]").forEach((el) => { el.hidden = Number(el.dataset.wizardStep) !== n; });
    const percent = Math.round((n / total) * 100), root = form.closest(".cloud-wizard");
    root.querySelector("[data-wizard-percent]").textContent = `${percent}% done`;
    root.querySelector("[data-wizard-count]").textContent = `Step ${n} of ${total}`;
    const meter = root.querySelector(".cloud-wizard-meter");
    meter.setAttribute("aria-valuenow", String(percent)); meter.firstElementChild.style.width = `${percent}%`;
    const last = n === total, next = form.querySelector("button[type=submit]");
    next.textContent = last ? next.dataset.finalLabel : "Next";
    form.querySelector("[data-onboard-back]").hidden = n === 1;
    form.querySelector("[data-onboard-skip]").hidden = n < 3 || last;
    form.querySelector("#cloud-auth-error").textContent = "";
    form.querySelector(`[data-wizard-step="${n}"] input:not([type=hidden]):not([type=radio]):not([type=checkbox])`)?.focus();
    const tip = TIP_POOL[Math.floor(Math.random() * TIP_POOL.length)];
    root.querySelector("[data-tip-title]").textContent = tip[0]; root.querySelector("[data-tip-body]").textContent = tip[1];
  }
  /** Validates the current onboarding step, then moves forward (dir 1) or back (dir -1). */
  function onboardStep(form, dir) {
    const n = Number(form.dataset.step), say = (t, field) => { form.querySelector("#cloud-auth-error").textContent = t; form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid")); if (field) form.querySelector(field)?.setAttribute("aria-invalid", "true"); };
    if (dir > 0) {
      if (n === 1) {
        const name = cleanUsername(form.elements.username.value), problem = usernameProblem(name);
        if (problem) return say(problem, "[name=username]");
        if (form.querySelector("#cloud-username-state")?.dataset.tone === "bad") return say(`@${name} is taken`, "[name=username]");
      }
      if (n === 2) {
        const nameProblem = displayNameProblem(form.elements.displayName.value);
        if (nameProblem) return say(nameProblem, "[name=displayName]");
        const dob = form.elements.birthDate.value, today = new Date().toISOString().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || dob < "1900-01-01" || dob > today) return say("Choose your full date of birth.", "[data-dob-part]");
      }
    }
    say("");
    showOnboardStep(form, Math.max(1, Math.min(Number(form.dataset.steps), n + dir)));
  }
  document.addEventListener("click", (event) => {
    const form = event.target.closest?.("#cloud-username-form");
    if (!form) return;
    if (event.target.closest("[data-onboard-back]")) onboardStep(form, -1);
    else if (event.target.closest("[data-onboard-skip]")) { form.querySelectorAll(`[data-wizard-step="${form.dataset.step}"] input`).forEach((i) => { if (i.type === "radio" || i.type === "checkbox") i.checked = false; else i.value = ""; }); onboardStep(form, 1); }
  }, true);
  document.addEventListener("change", (event) => {
    const part = event.target.closest?.("[data-dob-part]");
    if (!part) return;
    const box = part.closest(".cloud-dob"), v = (k) => box.querySelector(`[data-dob-part=${k}]`).value;
    const [m, d, y] = [v("month"), v("day"), v("year")];
    box.querySelector("[name=birthDate]").value = m && d && y ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : "";
  }, true);
  let availability = 0;
  /** Keeps the username allowed as it is typed and says whether it is free. */
  function typedUsername(event) {
    const input = event.target;
    if (input?.name !== "username" || !["cloud-username-form", "cloud-auth-form"].includes(input.form?.id)) return;
    const name = cleanUsername(input.value);
    if (input.value !== name) input.value = name;
    const line = input.form.querySelector("#cloud-username-state");
    if (!line) return;
    clearTimeout(availability);
    const say = (text, tone = "") => { line.textContent = text; line.dataset.tone = tone; };
    const problem = usernameProblem(name);
    if (problem) return say(problem);
    say("Checking…");
    availability = setTimeout(async () => {
      try {
        const { sdk, db } = client;
        const taken = (await sdk.getDocFromServer(sdk.doc(db, "contextUsernames", name))).exists();
        if (input.value === name) say(taken ? `@${name} is taken` : `@${name} is available`, taken ? "bad" : "good");
      } catch {
        if (input.value === name) say(`You'll be @${name}`);
      }
    }, 350);
  }
  /** Submits credentials without saving passwords to application state or logs. @param {SubmitEvent} event Account form. @returns {Promise<void>} Completion. */
  async function submit(event) {
    const form = event.target;
    if (
      ![
        "cloud-auth-form",
        "cloud-factor-form",
        "cloud-username-form",
        "cloud-link-password-form",
        "cloud-enroll-form",
        "cloud-reauth-form",
      ].includes(form.id)
    )
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (form.id === "cloud-username-form" && Number(form.dataset.step) < Number(form.dataset.steps)) { onboardStep(form, 1); return; }
    if (busy || (form.id !== "cloud-username-form" && !form.reportValidity()))
      return;
    busy = true;
    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;
    const data = new FormData(form);
    form
      .querySelectorAll('[type="password"]')
      .forEach((field) => (field.value = ""));
    try {
      client ||= await firebaseClient();
      const { sdk, auth } = client;
      if (form.id === "cloud-enroll-form") {
        await twoFactor.enroll(String(data.get("code")));
      } else if (form.id === "cloud-reauth-form") {
        await twoFactor.password(String(data.get("password")));
      } else if (form.id === "cloud-username-form") {
        form
          .querySelectorAll("[aria-invalid]")
          .forEach((el) => el.removeAttribute("aria-invalid"));
        const username = String(data.get("username") || "").trim().toLowerCase();
        const displayName = String(data.get("displayName") || "").trim();
        const birthDate = String(data.get("birthDate") || "").trim();
        const today = new Date().toISOString().slice(0, 10);
        if (displayNameProblem(displayName)) {
          form.querySelector('[name="displayName"]')?.setAttribute("aria-invalid", "true");
          throw Error(displayNameProblem(displayName));
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate) || birthDate < "1900-01-01" || birthDate > today) {
          form.querySelector('[name="birthDate"]')?.setAttribute("aria-invalid", "true");
          throw Error("Enter a valid date of birth.");
        }
        await claimUsername(username);
        const surveyVal = (field) => data.getAll(field).map((v) => String(v).trim()).filter(Boolean).join(",").slice(0, 120);
        const onboardingSurvey = {
          profession: surveyVal("surveyProfession"),
          professionOther: surveyVal("surveyProfessionOther"),
          industry: surveyVal("surveyIndustry"),
          industryOther: surveyVal("surveyIndustryOther"),
          useCase: surveyVal("surveyUseCase"),
          useCaseOther: surveyVal("surveyUseCaseOther"),
          answeredAt: Date.now(),
        };
        const hasSurveyAnswer =
          onboardingSurvey.profession || onboardingSurvey.industry || onboardingSurvey.useCase;
        const user = auth.currentUser;
        if (user && displayName)
          await sdk.updateProfile(user, { displayName }).catch(() => {});
        if (user) {
          pendingProfile = {
            uid: user.uid,
            displayName,
            birthDate,
            ...(hasSurveyAnswer ? { onboardingSurvey } : {}),
          };
          pendingStarter = { uid: user.uid };
          if (!hasPasswordProvider(user)) {
            pendingOnboarding = { uid: user.uid, username, displayName, birthDate };
            host.openDialog(
              "Set a sign-in password",
              setPasswordView(user.email, "onboarding"),
            );
            return;
          }
        }
        pendingOnboarding = null;
        await changed(auth.currentUser);
      } else if (form.id === "cloud-link-password-form") {
        form
          .querySelectorAll("[aria-invalid]")
          .forEach((el) => el.removeAttribute("aria-invalid"));
        const password = String(data.get("password") || "");
        const confirm = String(data.get("confirmPassword") || "");
        const context = form.dataset.context || "onboarding";
        if (password.length < 12) {
          form.querySelector('[name="password"]')?.setAttribute("aria-invalid", "true");
          throw Error("Use at least 12 characters for your password.");
        }
        if (password !== confirm) {
          form.querySelector('[name="confirmPassword"]')?.setAttribute("aria-invalid", "true");
          throw Error("Passwords do not match.");
        }
        const user = auth.currentUser;
        if (!user?.email) throw Error("Sign in again to set a password.");
        const credential = sdk.EmailAuthProvider.credential(user.email, password);
        try {
          await sdk.linkWithCredential(user, credential);
        } catch (linkError) {
          if (linkError?.code === "auth/requires-recent-login") {
            await authorize(() =>
              sdk.reauthenticateWithPopup(user, new sdk.GoogleAuthProvider()),
            );
            await sdk.linkWithCredential(user, credential);
          } else throw linkError;
        }
        if (context === "onboarding") {
          pendingOnboarding = null;
          await changed(auth.currentUser);
          host.onNotice("Password saved. You can sign in with email or Google.");
        } else {
          const current = signedInAccount();
          if (current) {
            const nextAccount = { ...current, hasPassword: true };
            setAccountSession(nextAccount);
            rememberAccount({ ...nextAccount, planName: currentPlanName });
          }
          document.querySelector("#modal")?.close();
          host.onChange();
          host.onNotice("Password added. You can sign in with email or Google.");
        }
      } else if (form.id === "cloud-factor-form") {
        if (!resolver) throw Error("Challenge expired.");
        const assertion = sdk.TotpMultiFactorGenerator.assertionForSignIn(
          String(data.get("factor")),
          String(data.get("code")),
        );
        const result = await resolver.resolveSignIn(assertion);
        resolver = null;
        const again = currentUid === result.user.uid;
        await changed(result.user);
        if (again) verified();
      } else if (form.dataset.mode === "signup") {
        const rate = checkSignupRateLimit();
        if (!rate.ok) throw Error(rate.reason);
        desiredUsername = String(data.get("username")).trim().toLowerCase();
        const result = await sdk.createUserWithEmailAndPassword(
          auth,
          String(data.get("email")).trim(),
          String(data.get("password")),
        );
        recordSignupAttempt();
        await sdk.sendEmailVerification(result.user, {
          url: "https://noxarchive.web.app/auth/verified",
          handleCodeInApp: true,
          android: { packageName: "ca.noxarchive", installApp: false },
        });
        host.openDialog("Verify email", verifyView(result.user.email));
      } else
        await authorize(() =>
          sdk.signInWithEmailAndPassword(
            auth,
            String(data.get("email")).trim(),
            String(data.get("password")),
          ),
        );
    } catch (error) {
      report(error);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      data.delete("password");
      data.delete("code");
      busy = false;
    }
  }
  /** Loads returning sessions and handles Firebase verification action codes in place. @returns {Promise<void>} Startup completion. */
  async function start() {
    paintStatus();
    try {
      client = await firebaseClient();
      const params = new URLSearchParams(location.search);
      if (params.get("mode") === "verifyEmail" && params.get("oobCode")) {
        await client.sdk.applyActionCode(client.auth, params.get("oobCode"));
        if (client.auth.currentUser)
          await client.sdk.reload(client.auth.currentUser);
        history.replaceState(null, "", location.pathname + location.hash);
        host.onNotice("Email verified. You can sign in on this device.");
      }
      authOff = client.sdk.onIdTokenChanged(
        client.auth,
        (user) => void changed(user),
      );
    } catch {
      status("error");
    }
  }
  function wakeup() {
    retry();
    if (!document.hidden && currentUid) engine?.schedule(true);
  }
  window.addEventListener("online", retry);
  window.addEventListener("focus", wakeup);
  document.addEventListener("visibilitychange", wakeup);
  document.addEventListener("click", (event) => void click(event));
  /** Synchronizes visual 6-digit OTP boxes with the underlying numeric input. */
  function syncOtp(input, clearError = false) {
    const field = input.closest?.("[data-otp-field]");
    if (!field) return;
    const digits = input.value.replace(/\D/g, "").slice(0, 6);
    if (input.value !== digits) input.value = digits;
    if (clearError) {
      input.removeAttribute("aria-invalid");
      const err = document.querySelector("#cloud-auth-error");
      if (err) err.textContent = "";
    }
    const focused = document.activeElement === input;
    const allSelected =
      focused &&
      digits.length > 0 &&
      input.selectionStart === 0 &&
      input.selectionEnd === digits.length;
    const caret = focused
      ? Math.min(input.selectionStart ?? digits.length, digits.length, 5)
      : -1;
    field.querySelectorAll(".otp-slot").forEach((slot, i) => {
      slot.textContent = digits[i] || "";
      slot.classList.toggle("is-filled", i < digits.length);
      slot.classList.toggle("is-active", focused && !allSelected && i === caret);
      slot.classList.toggle("is-selected", allSelected && i < digits.length);
    });
  }
  document.addEventListener("input", (event) => {
    if (event.target.matches?.(".otp-input")) syncOtp(event.target, true);
  }, true);
  for (const type of ["focusin", "focusout", "keyup", "click"]) {
    document.addEventListener(type, (event) => {
      if (event.target.matches?.(".otp-input")) syncOtp(event.target);
    });
  }
  document.addEventListener("submit", (event) => void submit(event), true);
  document.addEventListener("input", typedUsername, true);
  document.addEventListener("change", (event) => {
    const select = event.target.closest?.("[data-survey-select]");
    if (!select) return;
    const other = select.form?.querySelector?.(`[data-survey-other="${select.dataset.surveySelect}"]`);
    if (!other) return;
    const show = select.type === "checkbox" ? (select.value === "other" && select.checked) : select.value === "other";
    other.hidden = !show;
    if (show) other.focus();
  }, true);
  document.addEventListener(
    "beforetoggle",
    (event) => {
      if (
        event.target.id !== "modal" ||
        event.newState !== "closed" ||
        !event.target.querySelector(".cloud-auth")
      )
        return;
      event.target
        .querySelectorAll('input[type="password"],input[name="code"]')
        .forEach((field) => {
          field.value = "";
          field.defaultValue = "";
          if (field.classList.contains("otp-input")) syncOtp(field);
        });
      resolver = null;
      twoFactor.forget();
    },
    true,
  );
  window.addEventListener("storage", (event) => {
    if (event.key !== workspaceStorageKey() || !currentUid) return;
    host.syncFromStorage?.();
    engine?.noteRevision?.(host.getState()._cloud?.baseline?.revision);
    clearTimeout(tabFallback);
    tabFallback = setTimeout(() => {
      if (!currentUid || !engine) return;
      const state = host.getState();
      if (!sameData(toNative(state), state._cloud?.baseline?.document))
        engine.schedule(true);
    }, 2000);
  });
  return {
    start,
    /** Queues only changed account data and preserves a truthful pending status. */
    localSaved() {
      if (
        engine &&
        !sameData(
          toNative(host.getState()),
          host.getState()._cloud?.baseline?.document,
        )
      ) {
        status("pending");
        engine.schedule();
      } else paintStatus();
      const name = host.getState().profile?.displayName;
      if (name !== lastName) {
        lastName = name;
        void chat?.syncIdentity().catch(() => {});
      }
    },
    /** Maintains listeners for the currently visible conversation. */
    routeChanged() {
      void chat?.route();
    },
    open,
    paintStatus,
    /** Publishes the canonical Android-compatible account thumbnail. @param {string|null} photo Cropped JPEG data URL. @returns {Promise<void>} Acknowledged write. */
    async savePhoto(photo) {
      if (!client || !currentUid) return;
      await client.sdk.setDoc(
        client.sdk.doc(
          client.db,
          "contextAccounts",
          currentUid,
          "profile",
          "photo",
        ),
        {
          photo: photo ? photo.replace(/^data:image\/jpeg;base64,/, "") : null,
          updatedAt: client.sdk.serverTimestamp(),
        },
      );
      await chat?.syncIdentity();
    },
    /** Invalidates account callbacks and releases every owned subscription. */
    stop() {
      generation++;
      disconnect();
      authOff?.();
    },
  };
}
