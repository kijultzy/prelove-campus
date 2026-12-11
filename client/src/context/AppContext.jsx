import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Api } from '../lib/api.js';
import { OTP_STORAGE_KEY } from '../lib/config.js';
import { NotificationsModal } from '../components/Modals.jsx';

const AppContext = createContext(null);

export function clearPendingOtp() {
  try { sessionStorage.removeItem(OTP_STORAGE_KEY); } catch { /* abaikan */ }
}

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [wishIds, setWishIds] = useState([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [booted, setBooted] = useState(false);
  const [toast, setToast] = useState(null);
  const [modal, setModal] = useState(null);
  const [lightbox, setLightbox] = useState(null);

  const toastTimerRef = useRef(null);
  const lastSyncRef = useRef(0);
  const lastFocusedRef = useRef(null);

  const showToast = useCallback((msg, icon = 'check-circle-2') => {
    clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now() + Math.random(), msg, icon });
    toastTimerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const refreshCounters = useCallback(async (force = false) => {
    if (!Api.getToken()) return;
    const now = Date.now();
    if (!force && now - lastSyncRef.current < 15_000) return;
    lastSyncRef.current = now;
    try {
      const [wishRes, notifRes] = await Promise.all([
        Api.getWishlist().catch(() => null),
        Api.getNotifications().catch(() => null),
      ]);
      if (wishRes?.ids) setWishIds(wishRes.ids);
      if (notifRes && typeof notifRes.unreadCount === 'number') {
        setUnreadNotifs(notifRes.unreadCount);
      }
    } catch { /* abaikan */ }
  }, []);

  const syncSession = useCallback(async () => {
    if (!Api.getToken()) {
      setUser(null);
      setWishIds([]);
      setUnreadNotifs(0);
      setBooted(true);
      return;
    }
    try {
      const [{ user: me }, wishRes, notifRes] = await Promise.all([
        Api.me(),
        Api.getWishlist().catch(() => ({ ids: [] })),
        Api.getNotifications().catch(() => ({ unreadCount: 0 })),
      ]);
      setUser(me);
      setWishIds(wishRes.ids || []);
      setUnreadNotifs(notifRes.unreadCount || 0);
      lastSyncRef.current = Date.now();
    } catch {
      Api.setToken('');
      setUser(null);
      setWishIds([]);
      setUnreadNotifs(0);
    } finally {
      setBooted(true);
    }
  }, []);

  useEffect(() => {
    syncSession();
  }, [syncSession]);

  const openModal = useCallback((node) => {
    if (document.activeElement instanceof HTMLElement) {
      lastFocusedRef.current = document.activeElement;
    }
    setModal(node);
  }, []);

  const closeModal = useCallback(() => {
    setModal(null);
    const prev = lastFocusedRef.current;
    lastFocusedRef.current = null;
    if (prev?.isConnected) {
      setTimeout(() => prev.focus(), 10);
    }
  }, []);

  const openLightbox = useCallback((photos, index = 0) => {
    if (!photos?.length) return;
    const safeIdx = ((index % photos.length) + photos.length) % photos.length;
    setLightbox({ photos, index: safeIdx });
  }, []);

  const closeLightbox = useCallback(() => setLightbox(null), []);

  const stepLightbox = useCallback((delta) => {
    setLightbox((prev) => {
      if (!prev?.photos?.length) return prev;
      const len = prev.photos.length;
      return { ...prev, index: (((prev.index + delta) % len) + len) % len };
    });
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (lightbox) {
        if (e.key === 'Escape') closeLightbox();
        else if (e.key === 'ArrowLeft') stepLightbox(-1);
        else if (e.key === 'ArrowRight') stepLightbox(1);
        return;
      }
      if (e.key === 'Escape' && modal) {
        closeModal();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [lightbox, modal, closeLightbox, stepLightbox, closeModal]);

  const loginWithToken = useCallback(async (token, loggedUser) => {
    Api.setToken(token);
    setUser(loggedUser);
    setBooted(true);
    await refreshCounters(true);
  }, [refreshCounters]);

  const logout = useCallback(() => {
    Api.setToken('');
    clearPendingOtp();
    setUser(null);
    setWishIds([]);
    setUnreadNotifs(0);
    showToast('Anda telah keluar', 'log-out');
  }, [showToast]);

  const switchRole = useCallback(async (role) => {
    const { user: updated } = await Api.switchRole(role);
    setUser(updated);
    showToast(`Beralih ke mode ${role === 'seller' ? 'Penjual' : 'Pembeli'}`, 'repeat');
    return updated;
  }, [showToast]);

  const toggleWish = useCallback(async (productId, navigate) => {
    if (!user) {
      navigate('/login');
      return;
    }
    const on = wishIds.includes(productId);
    try {
      const res = on ? await Api.removeWish(productId) : await Api.addWish(productId);
      setWishIds(res.ids || []);
      showToast(on ? 'Dihapus dari wishlist' : 'Disimpan ke wishlist', 'heart');
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    }
  }, [user, wishIds, showToast]);

  const openNotificationsModal = useCallback(async () => {
    try {
      const { notifications } = await Api.getNotifications();
      openModal(<NotificationsModal notifications={notifications || []} onClose={closeModal} />);
      if (unreadNotifs > 0) {
        setUnreadNotifs(0);
        await Api.markNotificationsRead().catch(() => {});
      }
    } catch (ex) {
      showToast(ex.message, 'alert-circle');
    }
  }, [unreadNotifs, openModal, closeModal, showToast]);

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        wishIds,
        setWishIds,
        unreadNotifs,
        setUnreadNotifs,
        booted,
        toast,
        modal,
        lightbox,
        showToast,
        refreshCounters,
        openModal,
        closeModal,
        openLightbox,
        closeLightbox,
        stepLightbox,
        loginWithToken,
        logout,
        switchRole,
        toggleWish,
        openNotificationsModal,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
