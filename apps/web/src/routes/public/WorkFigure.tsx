import type { Work } from '../../content/site';

export function WorkFigure({ work }: { work: Work }) {
  return (
    <figure className="work">
      <img
        src={work.image}
        width={work.width}
        height={work.height}
        alt={work.alt}
        loading="lazy"
        decoding="async"
      />
      <figcaption>
        <strong>{work.title}</strong>
        <span>{work.description}</span>
      </figcaption>
    </figure>
  );
}
