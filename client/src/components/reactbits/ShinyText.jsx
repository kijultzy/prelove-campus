/**
 * ShinyText — React Bits moving sheen highlight across text/badges.
 */
export default function ShinyText({ text = '', speed = 3.8, disabled = false, className = '' }) {
  return (
    <span
      className={`rb-shiny-text ${disabled ? 'is-disabled' : ''} ${className}`.trim()}
      style={{ '--rb-shiny-speed': `${speed}s` }}
    >
      {text}
    </span>
  );
}
