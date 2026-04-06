/**
 * LegendElement — gradient or swatch color legend for InfographicCanvas.
 *
 * Typography: always DM Sans (canonical UI font). Defaults are tuned for
 * white-canvas exports — light slate defaults fail AA contrast when shipped
 * to LinkedIn.
 */

const FONT_UI = '"DM Sans", system-ui, sans-serif';
const TITLE_DEFAULT = '#374151';
const LABEL_DEFAULT = '#475569';

export default function LegendElement({ data }) {
  const style = data.style || 'gradient';

  if (style === 'swatches') {
    const items = data.items || [];
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex',
                    flexDirection: 'column', justifyContent: 'center', gap: 4, padding: '4px 0' }}>
        {data.title && (
          <div style={{ fontSize: data.titleSize || 10, fontWeight: 600,
                        color: data.titleColor || TITLE_DEFAULT, fontFamily: FONT_UI,
                        marginBottom: 2, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            {data.title}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px' }}>
          {items.map((item, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <span style={{ width: 12, height: 12, borderRadius: 2,
                             background: item.color, flexShrink: 0, display: 'inline-block' }} />
              <span style={{ fontSize: data.labelSize || 11, color: data.labelColor || LABEL_DEFAULT,
                             fontFamily: FONT_UI }}>
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Gradient bar
  const cr = data.colorRange || ['#dbeafe', '#1e3a8a'];
  const gradient = `linear-gradient(to right, ${cr[0]}, ${cr[1]})`;
  const barH = data.barHeight || 12;

  return (
    <div style={{ width: '100%', height: '100%', display: 'flex',
                  flexDirection: 'column', justifyContent: 'center', gap: 4 }}>
      {data.title && (
        <div style={{ fontSize: data.titleSize || 10, fontWeight: 600,
                      color: data.titleColor || TITLE_DEFAULT, fontFamily: FONT_UI,
                      textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {data.title}
        </div>
      )}
      <div style={{ width: '100%', height: barH, background: gradient,
                    borderRadius: barH / 2, flexShrink: 0 }} />
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: data.labelSize || 10, color: data.labelColor || LABEL_DEFAULT,
                       fontFamily: FONT_UI }}>
          {data.minLabel ?? 'Low'}
        </span>
        {data.midLabel && (
          <span style={{ fontSize: data.labelSize || 10, color: data.labelColor || LABEL_DEFAULT,
                         fontFamily: FONT_UI }}>
            {data.midLabel}
          </span>
        )}
        <span style={{ fontSize: data.labelSize || 10, color: data.labelColor || LABEL_DEFAULT,
                       fontFamily: FONT_UI }}>
          {data.maxLabel ?? 'High'}
        </span>
      </div>
    </div>
  );
}
