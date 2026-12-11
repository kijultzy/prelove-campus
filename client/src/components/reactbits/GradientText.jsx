/**
 * GradientText — React Bits animated flowing gradient typography.
 */
export default function GradientText({
  children,
  colors = ['#1F6F4A', '#2FA36B', '#E8833A', '#1F6F4A'],
  animationSpeed = 6,
  className = '',
}) {
  return (
    <span
      className={`rb-gradient-text ${className}`.trim()}
      style={{
        backgroundImage: `linear-gradient(90deg, ${colors.join(', ')})`,
        '--rb-grad-speed': `${animationSpeed}s`,
      }}
    >
      {children}
    </span>
  );
}
