/**
 * Aurora — React Bits ambient northern-lights color wave background.
 */
export default function Aurora({ variant = 'light', className = '' }) {
  return (
    <div className={`rb-aurora rb-aurora--${variant} ${className}`.trim()} aria-hidden="true">
      <div className="rb-aurora-blob b1" />
      <div className="rb-aurora-blob b2" />
      <div className="rb-aurora-blob b3" />
    </div>
  );
}
