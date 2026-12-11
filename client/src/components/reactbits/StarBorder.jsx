/**
 * StarBorder — React Bits orbiting luminous border accent for AI Partner sections.
 */
export default function StarBorder({
  children,
  color = '#5B5BD6',
  speed = '6s',
  className = '',
  innerClassName = '',
  id,
  style,
}) {
  return (
    <div
      id={id}
      className={`rb-star-border ${className}`.trim()}
      style={{ '--rb-star-color': color, '--rb-star-speed': speed, ...style }}
    >
      <div className="rb-star-border-beam" aria-hidden="true" />
      <div className={`rb-star-border-inner ${innerClassName}`.trim()}>{children}</div>
    </div>
  );
}
