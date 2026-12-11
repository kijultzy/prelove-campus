import { useEffect, useRef, useState } from 'react';
import { useInView, useMotionValue, useSpring } from 'motion/react';

/**
 * CountUp — React Bits spring-animated numerical counter.
 */
export default function CountUp({
  to = 0,
  from = 0,
  duration = 1.2,
  decimals = 0,
  suffix = '',
  className = '',
}) {
  const ref = useRef(null);
  const target = Number(to) || 0;
  const isInView = useInView(ref, { once: true, amount: 'some' });

  const formatNum = (val) => {
    const fixed = decimals > 0 ? Number(val).toFixed(decimals) : Math.round(val);
    if (decimals > 0) return String(fixed);
    return Number(fixed).toLocaleString('id-ID');
  };

  const [display, setDisplay] = useState(() => formatNum(target));
  const motionVal = useMotionValue(from);
  const spring = useSpring(motionVal, {
    damping: 24 + 14 * (1 / Math.max(duration, 0.3)),
    stiffness: 110 * (1 / Math.max(duration, 0.3)),
  });

  useEffect(() => {
    const unsub = spring.on('change', (latest) => {
      setDisplay(formatNum(latest));
    });
    return () => unsub();
  }, [spring, decimals]);

  useEffect(() => {
    if (!isInView) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(formatNum(target));
      return;
    }
    motionVal.set(from);
    const id = requestAnimationFrame(() => motionVal.set(target));
    return () => cancelAnimationFrame(id);
  }, [isInView, target, from, motionVal]);

  return (
    <span ref={ref} className={className}>
      {display}
      {suffix}
    </span>
  );
}
