let pending = null;
/** Loads the locally bundled official SDK only once and uses Android's Firebase project. @returns {Promise<object>} Auth, Firestore and SDK operations. */
export function firebaseClient() {
  pending ||= (async () => {
    const [sdk, response] = await Promise.all([
      import("../../vendor/firebase.js"),
      fetch("/api/firebase-config", { cache: "no-store" }),
    ]);
    if (!response.ok) throw Error("Firebase configuration is unavailable.");
    const config = await response.json();
    if (
      config.projectId !== "context-haveitall" ||
      !config.appId?.includes(":web:")
    )
      throw Error("The website account configuration is invalid.");
    const app = sdk.initializeApp(config),
      auth = sdk.getAuth(app),
      db = sdk.initializeFirestore(app, { localCache: sdk.memoryLocalCache() });
    return { sdk, auth, db };
  })();
  return pending;
}
