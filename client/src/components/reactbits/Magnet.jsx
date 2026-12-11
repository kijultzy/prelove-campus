import { useRef } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';

/**
 * Magnet — React Bits magnetic hover pull for primary CTAs.
 */
export default function Magnet({ children, padding = 36, magnetStrength = 5, disabled = false, className = '' }) {
  const ref = useRef(null);
  const x = useSpring(useMotionValue(0), { stiffness: 260, damping: 18 });
  const y = useSpring(useMotionValue(0), { stiffness: 260, damping: 18 });

  const handleMove = (e) => {
    if (disabled || !ref.current) return;
    if (window.matchMedia?.('(pointer: coarse)').matches) return;
    const rect = ref.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = Math.abs(e.clientX - cx);
    const dy = Math.abs(e.clientY - cy);
    if (dx < rect.width / 2 + padding && dy < rect.height / 2 + padding) {
      x.set((e.clientX - cx) / magnetStrength);
      y.set((e.clientY - cy) / magnetStrength);
    }
  };

  const handleLeave = () => {
    x.set(0);
    y.set(0);
  };

  return (
    <div ref={ref} className={className} style={{ display: 'inline-block' }} onMouseMove={handleMove} onMouseLeave={handleLeave}>
      <motion.div style={{ x, y, display: 'inline-block' }}>{children}</motion.div>
    </div>
  );
}
