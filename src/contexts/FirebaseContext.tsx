import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  setPersistence,
  browserSessionPersistence,
} from "firebase/auth";
import { auth, googleProvider } from "../firebase.ts";
import {
  ActiveLicenseInfo,
  SESSION_REPLACED_EVENT,
  buildApiUrl,
  clearSaasSessionNonce,
  createSaasSessionNonce,
  getDeviceLabel,
  getOrCreateSaasSessionNonce,
  getSaasSessionNonce,
  isExeClientMode,
  normalizeActiveLicense,
} from "../utils/licenseStorage.ts";
import {
  subscribeToUserSession,
  syncUserSessionDoc,
} from "../services/firestoreProjectService.ts";
import {
  LICENSE_TIER_PRIORITY,
  fetchUserLicensesFromFirestoreClient,
  pickBestActiveFirestoreLicense,
  subscribeToUserLicenses,
} from "../services/firebaseLicenseService.ts";

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  saasReady: boolean;
  isAdmin: boolean;
  isSigningIn: boolean;
  authError: string | null;
  sessionNonce: string;
  sessionNotice: string | null;
  activeSubscription: ActiveLicenseInfo | null;
  canClaimTrial: boolean;
  subscriptionMessage: string | null;
  clearSessionNotice: () => void;
  setActiveSubscription: (info: ActiveLicenseInfo | null) => void;
  refreshSubscription: () => Promise<void>;
  claimGmailTrial: () => Promise<{ success: boolean; message: string }>;
  redeemGmailKey: (licenseKey: string) => Promise<{ success: boolean; message: string }>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  saasReady: false,
  isAdmin: false,
  isSigningIn: false,
  authError: null,
  sessionNonce: "",
  sessionNotice: null,
  activeSubscription: null,
  canClaimTrial: false,
  subscriptionMessage: null,
  clearSessionNotice: () => {},
  setActiveSubscription: () => {},
  refreshSubscription: async () => {},
  claimGmailTrial: async () => ({ success: false, message: "Belum siap." }),
  redeemGmailKey: async () => ({ success: false, message: "Belum siap." }),
  signInWithGoogle: async () => {},
  signOutUser: async () => {},
  getIdToken: async () => null,
});

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [saasReady, setSaasReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [sessionNonce, setSessionNonce] = useState<string>(() => getSaasSessionNonce());
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [activeSubscription, setActiveSubscription] = useState<ActiveLicenseInfo | null>(null);
  const [canClaimTrial, setCanClaimTrial] = useState(false);
  const [subscriptionMessage, setSubscriptionMessage] = useState<string | null>(null);

  const pendingLoginNonceRef = useRef<string | null>(null);
  const sessionUnSubRef = useRef<(() => void) | null>(null);
  const licenseUnSubRef = useRef<(() => void) | null>(null);
  const activeSubscriptionRef = useRef<ActiveLicenseInfo | null>(null);
  const seenFirestoreKeysRef = useRef<Set<string>>(new Set());
  const forcingLogoutRef = useRef(false);

  useEffect(() => {
    activeSubscriptionRef.current = activeSubscription;
  }, [activeSubscription]);

  const SAAS_CLAIMED_KEY_PREFIX = "asisten_dosen_saas_claimed_key_v1_";

  const getSavedPaidStatelessKey = (uid: string): string => {
    if (typeof window === "undefined" || !uid) return "";
    try {
      const val = String(localStorage.getItem(`${SAAS_CLAIMED_KEY_PREFIX}${uid}`) || "")
        .trim()
        .toUpperCase();
      return /^AD-(REG7|VIP20|PRO1|DUO2|LAB5)S-[A-Z0-9]+-[A-F0-9]+$/.test(val) ? val : "";
    } catch {
      return "";
    }
  };

  const savePaidStatelessKey = (uid: string, licenseKey: string, tier: string) => {
    if (typeof window === "undefined" || !uid || tier === "trial") return;
    const upper = String(licenseKey || "").trim().toUpperCase();
    if (!/^AD-[A-Z0-9]+S-[A-Z0-9]+-[A-F0-9]+$/.test(upper)) return;
    try {
      localStorage.setItem(`${SAAS_CLAIMED_KEY_PREFIX}${uid}`, upper);
    } catch {
      // Ignore storage quota error
    }
  };

  const clearSavedPaidStatelessKey = (uid: string) => {
    if (typeof window === "undefined" || !uid) return;
    try {
      localStorage.removeItem(`${SAAS_CLAIMED_KEY_PREFIX}${uid}`);
    } catch {
      // Ignore storage error
    }
  };

  const detachSessionListener = () => {
    if (sessionUnSubRef.current) {
      sessionUnSubRef.current();
      sessionUnSubRef.current = null;
    }
    if (licenseUnSubRef.current) {
      licenseUnSubRef.current();
      licenseUnSubRef.current = null;
    }
  };

  const forceLogoutReplacedSession = async (reason?: string) => {
    if (forcingLogoutRef.current) return;
    forcingLogoutRef.current = true;
    try {
      detachSessionListener();
      clearSaasSessionNonce();
      setSessionNonce("");
      setActiveSubscription(null);
      setCanClaimTrial(false);
      setIsAdmin(false);
      setSessionNotice(
        reason ||
          "Akun Gmail Anda baru saja masuk di perangkat atau browser lain. Sesi di perangkat ini otomatis logout (gantian)."
      );
      if (auth.currentUser) {
        await signOut(auth).catch(() => {});
      }
    } finally {
      forcingLogoutRef.current = false;
    }
  };

  useEffect(() => {
    const handleReplacedEvent = (e: Event) => {
      const detail = (e as CustomEvent<{ message?: string }>)?.detail;
      void forceLogoutReplacedSession(detail?.message);
    };
    window.addEventListener(SESSION_REPLACED_EVENT, handleReplacedEvent);
    return () => {
      window.removeEventListener(SESSION_REPLACED_EVENT, handleReplacedEvent);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let checkSequence = 0;

    const unsubscribe = onAuthStateChanged(
      auth,
      async (firebaseUser) => {
        const seq = ++checkSequence;
        if (!active) return;

        detachSessionListener();

        if (!firebaseUser) {
          setUser(null);
          setIsAdmin(false);
          setActiveSubscription(null);
          setCanClaimTrial(false);
          setSubscriptionMessage(null);
          setSaasReady(true);
          setAuthReady(true);
          return;
        }

        setUser(firebaseUser);
        if (!firebaseUser.emailVerified) {
          setIsAdmin(false);
          setActiveSubscription(null);
          setCanClaimTrial(false);
          setSaasReady(true);
          setAuthReady(true);
          return;
        }

        setAuthReady(false);
        setSaasReady(false);

        const pendingNonce = pendingLoginNonceRef.current;
        const mode: "login" | "check" = pendingNonce ? "login" : "check";
        const effectiveNonce = pendingNonce || getOrCreateSaasSessionNonce();
        if (pendingNonce) {
          pendingLoginNonceRef.current = null;
        }
        setSessionNonce(effectiveNonce);

        try {
          const idToken = await firebaseUser.getIdToken();

          const adminPromise = fetch(buildApiUrl("/api/license/firebase/session"), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({}),
          })
            .then((r) => (r.ok ? r.json() : { authorized: false }))
            .catch(() => ({ authorized: false }));

          let saasData: any = null;
          let firestoreBest: ActiveLicenseInfo | null = null;

          if (!isExeClientMode()) {
            let isFirstLogin = false;
            try {
              const fsResult = await syncUserSessionDoc({
                user: firebaseUser,
                sessionNonce: effectiveNonce,
                mode,
                deviceLabel: getDeviceLabel(),
              });
              if (fsResult.replaced) {
                if (!active || seq !== checkSequence) return;
                await forceLogoutReplacedSession(
                  "Akun Gmail Anda sedang aktif di perangkat atau browser lain. Sesi di perangkat ini otomatis logout."
                );
                return;
              }
              isFirstLogin = fsResult.isFirstLogin;
            } catch (fsErr) {
              console.error("Firestore user session sync failed:", fsErr);
            }

            const effectiveMode: "login" | "check" =
              mode === "login" || isFirstLogin ? "login" : "check";
            const endpoint =
              effectiveMode === "login"
                ? "/api/saas/session/login"
                : "/api/saas/session/status";

            const [fsRecords, saasRes] = await Promise.all([
              fetchUserLicensesFromFirestoreClient(firebaseUser.email || "").catch((err) => {
                console.error("Firestore license check failed:", err);
                return [];
              }),
              fetch(buildApiUrl(endpoint), {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${idToken}`,
                  "x-session-id": effectiveNonce,
                },
                body: JSON.stringify({ sessionNonce: effectiveNonce }),
              }),
            ]);

            seenFirestoreKeysRef.current = new Set(
              fsRecords.map((r) => String(r.licenseKey || "").toUpperCase()).filter(Boolean)
            );
            firestoreBest = pickBestActiveFirestoreLicense(fsRecords);

            saasData = await saasRes.json().catch(() => null);

            if (saasRes.status === 401 && saasData?.code === "SESSION_REPLACED") {
              if (!active || seq !== checkSequence) return;
              await forceLogoutReplacedSession(saasData?.error);
              return;
            }
          }

          const adminData = await adminPromise;
          if (!active || seq !== checkSequence) return;

          setIsAdmin(Boolean(adminData?.authorized));

          if (!isExeClientMode()) {
            const serverLicense =
              saasData?.hasLicense && saasData.license
                ? normalizeActiveLicense({
                    ...saasData.license,
                    verifiedAt: new Date().toISOString(),
                  })
                : null;

            const shouldPreferFirestore =
              Boolean(firestoreBest) &&
              (!serverLicense ||
                LICENSE_TIER_PRIORITY[firestoreBest!.tier] >
                  LICENSE_TIER_PRIORITY[serverLicense.tier]);

            if (shouldPreferFirestore && firestoreBest) {
              let syncedLicense: ActiveLicenseInfo = firestoreBest;
              let syncedMsg =
                saasData?.message ||
                `Lisensi ${firestoreBest.tier.toUpperCase()} otomatis disinkronkan dari database.`;

              try {
                const redeemRes = await fetch(buildApiUrl("/api/saas/redeem-key"), {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${idToken}`,
                    "x-session-id": effectiveNonce,
                  },
                  body: JSON.stringify({
                    licenseKey: firestoreBest.licenseKey,
                    sessionNonce: effectiveNonce,
                  }),
                });
                const redeemData = await redeemRes.json().catch(() => null);
                if (redeemRes.ok && redeemData?.success && redeemData?.license) {
                  syncedLicense = normalizeActiveLicense({
                    ...redeemData.license,
                    verifiedAt: new Date().toISOString(),
                  });
                  syncedMsg = redeemData.message || syncedMsg;
                  savePaidStatelessKey(
                    firebaseUser.uid,
                    syncedLicense.licenseKey,
                    syncedLicense.tier
                  );
                }
              } catch {
                // Keep firestoreBest as immediate active subscription fallback
              }

              if (!active || seq !== checkSequence) return;
              setCanClaimTrial(false);
              setSubscriptionMessage(syncedMsg);
              setActiveSubscription(syncedLicense);
            } else if (saasData) {
              let resolvedServerLicense = serverLicense;
              let resolvedMessage = saasData.message || null;
              let resolvedCanClaimTrial = Boolean(saasData.canClaimTrial);

              const savedStatelessKey = getSavedPaidStatelessKey(firebaseUser.uid);
              const wasRevokedMsg = String(saasData?.message || "")
                .toLowerCase()
                .includes("dicabut");
              if (
                savedStatelessKey &&
                !wasRevokedMsg &&
                (!resolvedServerLicense || resolvedServerLicense.tier === "trial")
              ) {
                try {
                  const reclaimRes = await fetch(buildApiUrl("/api/saas/redeem-key"), {
                    method: "POST",
                    headers: {
                      "Content-Type": "application/json",
                      Authorization: `Bearer ${idToken}`,
                      "x-session-id": effectiveNonce,
                    },
                    body: JSON.stringify({
                      licenseKey: savedStatelessKey,
                      sessionNonce: effectiveNonce,
                    }),
                  });
                  const reclaimData = await reclaimRes.json().catch(() => null);
                  if (reclaimRes.ok && reclaimData?.success && reclaimData?.license) {
                    resolvedServerLicense = normalizeActiveLicense({
                      ...reclaimData.license,
                      verifiedAt: new Date().toISOString(),
                    });
                    resolvedMessage = reclaimData.message || resolvedMessage;
                    resolvedCanClaimTrial = false;
                  } else if (reclaimRes.status === 403) {
                    clearSavedPaidStatelessKey(firebaseUser.uid);
                  }
                } catch {
                  // Keep current serverLicense on network error
                }
              }

              if (!active || seq !== checkSequence) return;
              setCanClaimTrial(resolvedCanClaimTrial);
              setSubscriptionMessage(resolvedMessage);
              setActiveSubscription(resolvedServerLicense);
            } else if (firestoreBest) {
              setCanClaimTrial(false);
              setSubscriptionMessage("Lisensi otomatis disinkronkan dari database Firestore.");
              setActiveSubscription(firestoreBest);
            }
          }
        } catch {
          if (!active || seq !== checkSequence) return;
          setIsAdmin(false);
        } finally {
          if (active && seq === checkSequence) {
            setSaasReady(true);
            setAuthReady(true);
          }
        }
      },
      (err) => {
        if (!active) return;
        console.error("Firebase auth state error:", err);
        setAuthError(err?.message || "Gagal memeriksa status autentikasi Firebase.");
        setIsAdmin(false);
        setSaasReady(true);
        setAuthReady(true);
      }
    );

    return () => {
      active = false;
      detachSessionListener();
      unsubscribe();
    };
  }, []);

  // Real-time Firestore listeners:
  // 1) Kick older devices immediately when a newer device signs in
  // 2) Auto-sync subscription whenever Admin/webhook adds or updates a license in Firestore
  useEffect(() => {
    detachSessionListener();
    if (!user || !user.emailVerified || !authReady || !saasReady || isExeClientMode()) {
      return;
    }

    const unsubSession = subscribeToUserSession(
      user.uid,
      (profile) => {
        if (pendingLoginNonceRef.current) return;
        const currentNonce = getSaasSessionNonce();
        if (
          profile?.activeSessionId &&
          currentNonce &&
          profile.activeSessionId !== currentNonce
        ) {
          void forceLogoutReplacedSession(
            `Akun Gmail Anda baru saja login dari ${profile.lastDeviceLabel || "perangkat lain"}. Sesi di perangkat ini otomatis keluar.`
          );
        }
      },
      (err) => {
        console.error("Session listener error:", err);
      }
    );

    let unsubLicenses: (() => void) | null = null;
    if (user.email) {
      unsubLicenses = subscribeToUserLicenses(
        user.email,
        (records) => {
          const nextKeys = new Set(
            records.map((r) => String(r.licenseKey || "").toUpperCase()).filter(Boolean)
          );
          const best = pickBestActiveFirestoreLicense(records);
          const current = activeSubscriptionRef.current;

          const hasUpgradeOrNewDbLicense =
            Boolean(best) &&
            (!current ||
              best!.licenseKey !== current.licenseKey ||
              best!.tier !== current.tier ||
              best!.allowExport !== current.allowExport ||
              best!.expiresAt !== current.expiresAt);

          const currentDbLicenseRevokedOrRemoved =
            Boolean(current) &&
            seenFirestoreKeysRef.current.has(current!.licenseKey.toUpperCase()) &&
            (!best || best.licenseKey !== current!.licenseKey);

          seenFirestoreKeysRef.current = nextKeys;

          if (hasUpgradeOrNewDbLicense || currentDbLicenseRevokedOrRemoved) {
            void refreshSubscription();
          }
        },
        (err) => {
          console.error("License listener error:", err);
        }
      );
    }

    sessionUnSubRef.current = unsubSession;
    licenseUnSubRef.current = unsubLicenses;
    return () => {
      detachSessionListener();
    };
  }, [user?.uid, user?.email, authReady, saasReady]);

  const refreshSubscription = async () => {
    if (!auth.currentUser || isExeClientMode()) return;
    try {
      const idToken = await auth.currentUser.getIdToken();
      const nonce = getOrCreateSaasSessionNonce();
      const email = auth.currentUser.email || "";

      const [fsRecords, res] = await Promise.all([
        fetchUserLicensesFromFirestoreClient(email).catch(() => []),
        fetch(buildApiUrl("/api/saas/session/status"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
            "x-session-id": nonce,
          },
          body: JSON.stringify({ sessionNonce: nonce }),
        }),
      ]);

      const data = await res.json().catch(() => null);
      if (res.status === 401 && data?.code === "SESSION_REPLACED") {
        await forceLogoutReplacedSession(data?.error);
        return;
      }

      const firestoreBest = pickBestActiveFirestoreLicense(fsRecords);
      const serverLicense =
        data?.hasLicense && data?.license
          ? normalizeActiveLicense({
              ...data.license,
              verifiedAt: new Date().toISOString(),
            })
          : null;

      if (
        firestoreBest &&
        (!serverLicense ||
          LICENSE_TIER_PRIORITY[firestoreBest.tier] >
            LICENSE_TIER_PRIORITY[serverLicense.tier])
      ) {
        let finalLicense = firestoreBest;
        let finalMsg = "Lisensi otomatis disinkronkan dari database Firestore.";
        try {
          const redeemRes = await fetch(buildApiUrl("/api/saas/redeem-key"), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken}`,
              "x-session-id": nonce,
            },
            body: JSON.stringify({
              licenseKey: firestoreBest.licenseKey,
              sessionNonce: nonce,
            }),
          });
          const redeemData = await redeemRes.json().catch(() => null);
          if (redeemRes.ok && redeemData?.success && redeemData?.license) {
            finalLicense = normalizeActiveLicense({
              ...redeemData.license,
              verifiedAt: new Date().toISOString(),
            });
            finalMsg = redeemData.message || finalMsg;
          }
        } catch {
          // Keep firestoreBest as immediate fallback
        }
        setCanClaimTrial(false);
        setSubscriptionMessage(finalMsg);
        setActiveSubscription(finalLicense);
        return;
      }

      if (data) {
        let resolvedServerLicense = serverLicense;
        let resolvedMessage = data.message || null;
        let resolvedCanClaimTrial = Boolean(data.canClaimTrial);
        const currentUid = auth.currentUser?.uid || "";
        const savedStatelessKey = getSavedPaidStatelessKey(currentUid);
        const wasRevokedMsg = String(data?.message || "").toLowerCase().includes("dicabut");

        if (
          savedStatelessKey &&
          !wasRevokedMsg &&
          (!resolvedServerLicense || resolvedServerLicense.tier === "trial")
        ) {
          try {
            const reclaimRes = await fetch(buildApiUrl("/api/saas/redeem-key"), {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${idToken}`,
                "x-session-id": nonce,
              },
              body: JSON.stringify({
                licenseKey: savedStatelessKey,
                sessionNonce: nonce,
              }),
            });
            const reclaimData = await reclaimRes.json().catch(() => null);
            if (reclaimRes.ok && reclaimData?.success && reclaimData?.license) {
              resolvedServerLicense = normalizeActiveLicense({
                ...reclaimData.license,
                verifiedAt: new Date().toISOString(),
              });
              resolvedMessage = reclaimData.message || resolvedMessage;
              resolvedCanClaimTrial = false;
            } else if (reclaimRes.status === 403) {
              clearSavedPaidStatelessKey(currentUid);
            }
          } catch {
            // Keep existing server response on transient network issue
          }
        }

        setCanClaimTrial(resolvedCanClaimTrial);
        setSubscriptionMessage(resolvedMessage);
        setActiveSubscription(resolvedServerLicense);
      } else if (firestoreBest) {
        setCanClaimTrial(false);
        setSubscriptionMessage("Lisensi otomatis disinkronkan dari database Firestore.");
        setActiveSubscription(firestoreBest);
      }
    } catch {
      // Ignore network hiccup during manual refresh
    }
  };

  const claimGmailTrial = async (): Promise<{ success: boolean; message: string }> => {
    if (!auth.currentUser) {
      return { success: false, message: "Silakan masuk dengan akun Gmail terlebih dahulu." };
    }
    try {
      const idToken = await auth.currentUser.getIdToken();
      const nonce = getOrCreateSaasSessionNonce();
      const res = await fetch(buildApiUrl("/api/saas/claim-trial"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
          "x-session-id": nonce,
        },
        body: JSON.stringify({ sessionNonce: nonce }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.license) {
        return {
          success: false,
          message: data.message || data.error || "Gagal mengaktifkan Uji Coba Gratis.",
        };
      }
      setActiveSubscription(
        normalizeActiveLicense({
          ...data.license,
          verifiedAt: new Date().toISOString(),
        })
      );
      setCanClaimTrial(false);
      return { success: true, message: data.message };
    } catch (err: any) {
      return {
        success: false,
        message: "Gagal menghubungi server: " + (err?.message || "Koneksi terputus"),
      };
    }
  };

  const redeemGmailKey = async (
    licenseKey: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!auth.currentUser) {
      return { success: false, message: "Silakan masuk dengan akun Gmail terlebih dahulu." };
    }
    try {
      const idToken = await auth.currentUser.getIdToken();
      const nonce = getOrCreateSaasSessionNonce();
      const res = await fetch(buildApiUrl("/api/saas/redeem-key"), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken}`,
          "x-session-id": nonce,
        },
        body: JSON.stringify({
          licenseKey: licenseKey.trim().toUpperCase(),
          sessionNonce: nonce,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.license) {
        return {
          success: false,
          message: data.message || data.error || "Gagal menautkan kode lisensi.",
        };
      }
      const redeemedInfo = normalizeActiveLicense({
        ...data.license,
        verifiedAt: new Date().toISOString(),
      });
      savePaidStatelessKey(auth.currentUser.uid, redeemedInfo.licenseKey, redeemedInfo.tier);
      setActiveSubscription(redeemedInfo);
      return { success: true, message: data.message };
    } catch (err: any) {
      return {
        success: false,
        message: "Gagal menghubungi server: " + (err?.message || "Koneksi terputus"),
      };
    }
  };

  const signInWithGoogle = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    setSessionNotice(null);
    const freshNonce = createSaasSessionNonce();
    pendingLoginNonceRef.current = freshNonce;
    setSessionNonce(freshNonce);

    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      let activeErr = err;
      if (activeErr?.code === "auth/internal-error") {
        try {
          await setPersistence(auth, browserSessionPersistence);
          await signInWithPopup(auth, googleProvider);
          return;
        } catch (retryErr: any) {
          activeErr = retryErr;
        }
      }

      pendingLoginNonceRef.current = null;
      const code = activeErr?.code || "";
      if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
        setAuthError("Jendela login Google ditutup sebelum selesai.");
      } else if (code === "auth/popup-blocked") {
        setAuthError("Pop-up login diblokir peramban. Izinkan pop-up untuk melanjutkan.");
      } else if (code === "auth/internal-error") {
        setAuthError(
          "Login Google diblokir oleh lingkungan iframe/browser (auth/internal-error). Buka aplikasi langsung di tab browser penuh, izinkan pop-up & third-party cookies untuk Google/Firebase, atau nonaktifkan sementara AdBlocker."
        );
      } else if (code === "auth/unauthorized-domain") {
        setAuthError(
          "Domain aplikasi ini belum terdaftar di Authorized Domains Firebase Authentication."
        );
      } else if (code === "auth/network-request-failed") {
        setAuthError("Koneksi jaringan ke server Google/Firebase terputus. Periksa internet Anda.");
      } else {
        setAuthError(activeErr?.message || "Gagal masuk dengan akun Google.");
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    detachSessionListener();
    const currentUser = auth.currentUser;
    const currentNonce = getSaasSessionNonce();
    if (currentUser && !isExeClientMode()) {
      try {
        const idToken = await currentUser.getIdToken();
        await fetch(buildApiUrl("/api/saas/logout"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${idToken}`,
            "x-session-id": currentNonce,
          },
          body: JSON.stringify({ sessionNonce: currentNonce }),
        });
      } catch {
        // Best effort logout
      }
    }
    clearSaasSessionNonce();
    setSessionNonce("");
    setActiveSubscription(null);
    setCanClaimTrial(false);
    await signOut(auth);
  };

  const getIdToken = async (): Promise<string | null> => {
    if (!auth.currentUser) return null;
    return auth.currentUser.getIdToken();
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        saasReady,
        isAdmin,
        isSigningIn,
        authError,
        sessionNonce,
        sessionNotice,
        activeSubscription,
        canClaimTrial,
        subscriptionMessage,
        clearSessionNotice: () => setSessionNotice(null),
        setActiveSubscription,
        refreshSubscription,
        claimGmailTrial,
        redeemGmailKey,
        signInWithGoogle,
        signOutUser,
        getIdToken,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase() {
  return useContext(FirebaseContext);
}
