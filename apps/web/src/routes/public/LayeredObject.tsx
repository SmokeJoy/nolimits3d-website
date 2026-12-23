/**
 * The site's signature drawing: one object seen layer by layer, still a dashed
 * outline at the top and already solid below. Computed once at module load,
 * decorative only, and complete without animation or JavaScript interaction.
 */
const LAYERS = 40;
const BUILT = 25;
const POINTS = 72;

function layerPath(index: number): string {
  const t = index / (LAYERS - 1);
  const radius = 92 + 46 * Math.sin(t * Math.PI * 1.35 + 0.35) - 26 * t;
  const twist = t * 1.5;
  const centerY = 470 - index * 10.2;
  let path = '';

  for (let point = 0; point < POINTS; point += 1) {
    const angle = (point / POINTS) * Math.PI * 2;
    const ripple = radius * (1 + 0.11 * Math.cos(7 * angle + twist * 7));
    const x = 200 + ripple * Math.cos(angle);
    const y = centerY + ripple * 0.3 * Math.sin(angle);
    path += `${point === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }

  return `${path}Z`;
}

const paths = Array.from({ length: LAYERS }, (_, index) => layerPath(index));

export function LayeredObject() {
  return (
    <svg className="layered-object" viewBox="20 20 360 500" aria-hidden="true" focusable="false">
      {paths.map((path, index) => {
        const state = index < BUILT ? 'built' : index === BUILT ? 'current' : 'planned';
        return (
          <path
            key={path}
            d={path}
            className={`layered-object__layer layered-object__layer--${state}`}
            style={{ animationDelay: `${String(index * 28)}ms` }}
          />
        );
      })}
    </svg>
  );
}
