import { useRef, useState } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';

/**
 * TiltedCard — React Bits interactive 3D cursor-tilt card with subtle glare.
 */
export default function TiltedCard({
  children,
  rotateAmplitude = 7,
  scaleOnHover = 1.015,
  className = '',
}) {
  const ref = useRef(null);
  const [glare, setGlare] = useState({ x: 50, y: 50, opacity: 0 });

  const rotateX = useSpring(useMotionValue(0), { damping: 24, stiffness: 200 });
  const rotateY = useSpring(useMotionValue(0), { damping: 24, stiffness: 200 });
  const scale = useSpring(1, { damping: 24, stiffness: 220 });

  const isCoarsePointer = () =>
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;

  const handleMove = (e) => {
    if (!ref.current || isCoarsePointer()) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rotateX.set((0.5 - py) * 2 * rotateAmplitude);
    rotateY.set((px - 0.5) * 2 * rotateAmplitude);
    setGlare({ x: px * 100, y: py * 100, opacity: 0.22 });
  };

  const handleEnter = () => {
    if (!isCoarsePointer()) scale.set(scaleOnHover);
  };

  const handleLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
    scale.set(1);
    setGlare((g) => ({ ...g, opacity: 0 }));
  };

  return (
    <div ref={ref} className={`rb-tilt-wrap ${className}`.trim()} onMouseMove={handleMove} onMouseEnter={handleEnter} onMouseLeave={handleLeave}>
      <motion.div className="rb-tilt-inner" style={{ rotateX, rotateY, scale }}>
        {children}
        <div
          className="rb-tilt-glare"
          aria-hidden="true"
          style={{
            opacity: glare.opacity,
            background: `radial-gradient(320px circle at ${glare.x}% ${glare.y}%, rgba(255,255,255,0.6), transparent 65%)`,
          }}
        />
      </motion.div>
    </div>
  );
}
