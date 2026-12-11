import { motion } from 'motion/react';

/**
 * BlurText — React Bits animated text blur-to-focus reveal.
 */
export default function BlurText({
  text = '',
  delay = 45,
  animateBy = 'words',
  direction = 'top',
  className = '',
  immediate = false,
}) {
  const segments = animateBy === 'letters' ? text.split('') : text.split(' ');
  const offset = direction === 'top' ? -14 : 14;

  return (
    <span className={className} style={{ display: 'inline-flex', flexWrap: 'wrap', columnGap: animateBy === 'words' ? '0.28em' : 0 }}>
      {segments.map((seg, i) => {
        const props = {
          initial: { filter: 'blur(8px)', opacity: 0, y: offset },
          transition: { duration: 0.42, delay: (i * delay) / 1000, ease: [0.22, 1, 0.36, 1] },
        };
        if (immediate) {
          props.animate = { filter: 'blur(0px)', opacity: 1, y: 0 };
        } else {
          props.whileInView = { filter: 'blur(0px)', opacity: 1, y: 0 };
          props.viewport = { once: true, amount: 'some' };
        }
        return (
          <motion.span key={`${seg}-${i}`} style={{ display: 'inline-block', willChange: 'transform, filter, opacity' }} {...props}>
            {seg === ' ' ? '\u00A0' : seg}
          </motion.span>
        );
      })}
    </span>
  );
}
