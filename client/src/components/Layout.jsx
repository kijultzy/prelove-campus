import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import Topbar from './Topbar.jsx';
import BottomNav from './BottomNav.jsx';
import Footer from './Footer.jsx';
import Icon from './Icon.jsx';
import { useApp } from '../context/AppContext.jsx';

export default function Layout({ children }) {
  const { user, modal, closeModal, lightbox, closeLightbox, stepLightbox, toast, refreshCounters } = useApp();
  const location = useLocation();
  const modalBodyRef = useRef(null);

  const isAuth = location.pathname === '/login' || location.pathname === '/daftar';

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (user) refreshCounters();
  }, [location.pathname, user, refreshCounters]);

  useEffect(() => {
    if (!modal || !modalBodyRef.current) return;
    const focusEl = modalBodyRef.current.querySelector('input:not([type=hidden]), select, textarea, button[type="submit"]');
    if (focusEl) setTimeout(() => focusEl.focus(), 10);
  }, [modal]);

  return (
    <>
      <Topbar />
      <main id="app">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </main>
      {!isAuth && <Footer />}
      <BottomNav />

      {/* Modal Host */}
      <AnimatePresence>
        {modal && (
          <motion.div
            className="modal-backdrop"
            id="modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target.id === 'modal') closeModal();
            }}
          >
            <motion.div
              ref={modalBodyRef}
              className="modal"
              role="dialog"
              aria-modal="true"
              id="modalBody"
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
            >
              {modal}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lightbox Host */}
      <AnimatePresence>
        {lightbox && (
          <motion.div
            id="lightbox"
            className="lightbox"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => {
              if (e.target.id === 'lightbox') closeLightbox();
            }}
          >
            <button
              type="button"
              className="lightbox-btn lightbox-close"
              onClick={closeLightbox}
              aria-label="Tutup pratinjau"
            >
              <Icon name="x" /> Tutup
            </button>
            <motion.div
              className="lightbox-inner"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              <img
                className="lightbox-img"
                src={lightbox.photos[lightbox.index]}
                alt={`Pratinjau foto ${lightbox.index + 1}`}
              />
              <div className="lightbox-bar">
                {lightbox.photos.length > 1 && (
                  <button type="button" className="lightbox-btn" onClick={() => stepLightbox(-1)}>
                    <Icon name="chevron-left" /> Sebelumnya
                  </button>
                )}
                <span>
                  Foto {lightbox.index + 1} / {lightbox.photos.length}
                </span>
                {lightbox.photos.length > 1 && (
                  <button type="button" className="lightbox-btn" onClick={() => stepLightbox(1)}>
                    Berikutnya <Icon name="chevron-right" />
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Host */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            className="toast"
            id="toast"
            initial={{ opacity: 0, y: 16, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 16, x: '-50%' }}
            transition={{ duration: 0.2 }}
          >
            <Icon name={toast.icon || 'check-circle-2'} />
            <span>{toast.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
