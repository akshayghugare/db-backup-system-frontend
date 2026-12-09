/**
 * The JARVIS Aurora Orbital sky behind every page: deep-space gradient, slowly drifting aurora light, a star field,
 * a planet with orbit rings in the corner and a film grain. Pure CSS (index.css → .aurora-sky), fixed and
 * non-interactive, so it never affects layout or behaviour. Animations stop with prefers-reduced-motion.
 */
export default function AuroraBackdrop() {
  return (
    <div className="aurora-sky" aria-hidden>
      <div className="aurora aurora-a" />
      <div className="aurora aurora-b" />
      <div className="aurora aurora-c" />
      <div className="stars" />
      <div className="stars stars-2" />
      <div className="planet">
        <span className="orbit-ring orbit-ring-1" />
        <span className="orbit-ring orbit-ring-2" />
      </div>
      <div className="grain" />
    </div>
  );
}
