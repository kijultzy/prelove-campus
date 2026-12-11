import { motion } from 'motion/react';

/**
 * AnimatedContent — React Bits scroll/mount spring entrance animation.
 */
export default function AnimatedContent({
  children,
  distance = 22,
  direction = 'vertical',
  reverse = false,
  duration = 0.44,
  delay = 0,
  immediate = false,
  className = '',
  style,
}) {
  const axis = direction === 'horizontal' ? 'x' : 'y';
  const offset = reverse ? -distance : distance;

  const initial = { opacity: 0, [axis]: offset };
  const target = { opacity: 1, [axis]: 0 };

  return (
    <motion.div
      className={className}
      style={style}
      initial={initial}
      {...(immediate
        ? { animate: target }
        : { whileInView: target, viewport: { once: true, amount: 'some' } })}
      transition={{ duration, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}
