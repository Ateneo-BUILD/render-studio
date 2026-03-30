/**
 * LegendElement — gradient or swatch color legend for InfographicCanvas.
 */

export default function LegendElement({ data }) {
  const style = data.style || 'gradient';

  if (style === 'swatches') {
    const items = data.items || [];
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex',
                    flexDirection: 'column', justifyContent: 'center', gap: 4, padding: '4px 0' }}>
        {data.title && (
          <div style={{ fontSize: data.titleSize || 10, fontWeight: 600,
                        color: data.titleColor || '#94a3b8', fontFamily: 'system-ui',
                        marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {data.title}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
          {items.map((item, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 12, height: 12, borderRadius: 2,
                             background: item.color, flexShrink: 0, display: 'inline-block' }} />
              <span style={{ fontSize: data.labelSize || 11, color: data.labelColor || '#cbd5e1',
                             fontFamily: 'system-ui' }}>
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Gradient bar
  const cr = data.colorRange || ['#c6e8ff', '#08306b'];
  const gradient = `linear-gradient(to right, ${cr[0]}, ${cr[1]})`;
  const barH = data.barHeight || 12;

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex',
                  flexDirection: 'column', justifyContent: 'center', gap: 4 }}>
      {data.title && (
        <div style={{ fontSize: data.titleSize || 10, fontWeight: 600,
                      color: data.titleColor || '#94a3b8', fontFamily: 'system-ui',
                      textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {data.title}
        </div>
      )}
      <div style={{ width: '100%', height: barH, background: gradient,
                    borderRadius: barH / 2, flexShrink: 0 }} />
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: data.labelSize || 10, color: data.labelColor || '#94a3b8',
                       fontFamily: 'system-ui' }}>
          {data.minLabel ?? 'Low'}
        </span>
        {data.midLabel && (
          <span style={{ fontSize: data.labelSize || 10, color: data.labelColor || '#94a3b8',
                         fontFamily: 'system-ui' }}>
            {data.midLabel}
          </span>
        )}
        <span style={{ fontSize: data.labelSize || 10, color: data.labelColor || '#94a3b8',
                       fontFamily: 'system-ui' }}>
          {data.maxLabel ?? 'High'}
        </span>
      </div>
    </div>
  );
}
