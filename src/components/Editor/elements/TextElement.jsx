/**
 * TextElement — text / title / caption block for InfographicCanvas.
 */

export default function TextElement({ data }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: data.verticalAlign === 'bottom' ? 'flex-end'
                  : data.verticalAlign === 'middle'  ? 'center'
                  : 'flex-start',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          width: '100%',
          fontSize:    data.fontSize    ?? 24,
          fontWeight:  data.fontWeight  ?? '700',
          color:       data.color       ?? '#f8fafc',
          textAlign:   data.align       ?? 'left',
          fontFamily:  data.fontFamily  ?? 'system-ui, sans-serif',
          lineHeight:  data.lineHeight  ?? 1.3,
          letterSpacing: data.letterSpacing ?? 'normal',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          padding: data.padding ?? '0px',
        }}
      >
        {data.content ?? 'Text block'}
      </div>
    </div>
  );
}
