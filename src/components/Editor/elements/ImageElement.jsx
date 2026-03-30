/**
 * ImageElement — renders an image asset inside the infographic canvas.
 * `fit`: 'contain' | 'cover' | 'fill' — maps to CSS object-fit.
 */
export default function ImageElement({ data, w, h }) {
  const { src, fit = 'contain' } = data || {};

  if (!src) {
    return (
      <div
        style={{
          width: w, height: h,
          background: 'rgba(148,163,184,0.12)',
          border: '1.5px dashed rgba(148,163,184,0.4)',
          borderRadius: 4,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'rgba(148,163,184,0.6)',
          fontSize: 12,
        }}
      >
        Image
      </div>
    );
  }

  return (
    <img
      src={src}
      alt=""
      draggable={false}
      style={{
        width: w,
        height: h,
        objectFit: fit,
        display: 'block',
        borderRadius: 2,
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    />
  );
}
