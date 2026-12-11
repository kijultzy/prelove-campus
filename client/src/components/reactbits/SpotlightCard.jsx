import { useRef } from 'react';

/**
 * SpotlightCard — React Bits cursor-tracking radial spotlight card.
 */
export default function SpotlightCard({
  children,
  spotlightColor = 'rgba(31, 111, 74, 0.11)',
  className = '',
  as: Component = 'div',
  style,
  onMouseMove,
  ...rest
}) {
  const ref = useRef(null);

  const handleMouseMove = (e) => {
    if (ref.current) {
      const rect = ref.current.getBoundingClientRect();
      ref.current.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
      ref.current.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
    }
    onMouseMove?.(e);
  };

  return (
    <Component
      ref={ref}
      className={`rb-spotlight-card ${className}`.trim()}
      style={{ '--spot-color': spotlightColor, ...style }}
      onMouseMove={handleMouseMove}
      {...rest}
    >
      {children}
    </Component>
  );
}
