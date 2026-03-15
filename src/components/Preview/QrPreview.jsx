import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import useStore from '../../store/index.js';

export default function QrPreview({ content }) {
  const canvasRef = useRef(null);
  const [error, setError] = useState(null);
  const theme = useStore(s => s.theme); // 'dark' | 'light'

  const text = (content || '').trim();

  useEffect(() => {
    if (!text) { setError(null); return; }

    setError(null);

    const dotColor = theme === 'light' ? '#1e293b' : '#ffffff';

    QRCode.toCanvas(canvasRef.current, text, {
      width:                320,
      margin:               2,
      color:                { dark: dotColor, light: '#00000000' },
      errorCorrectionLevel: 'M',
    }).catch((err) => setError(err.message));
  }, [text, theme]);

  if (!text) {
    return (
      <div style={{ color: 'var(--color-dim)', fontSize: '12px', paddingTop: '20px', textAlign: 'center' }}>
        Enter a URL or text in the editor to generate a QR code.
      </div>
    );
  }

  return (
    <div className="qr-preview-wrap">
      {error ? (
        <div className="qr-error">{error}</div>
      ) : (
        <>
          <canvas ref={canvasRef} className="qr-canvas" />
          <p className="qr-label" title={text}>{text}</p>
        </>
      )}
    </div>
  );
}
