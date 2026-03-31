import { useEffect, useRef, useState } from 'react';

export default function LottiePreview({ content }) {
  const containerRef = useRef(null);
  const animRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(true);
  const [error, setError] = useState(null);
  const loopRef = useRef(true);

  useEffect(() => {
    setError(null);
    if (!content?.trim()) return;

    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      setError('Invalid JSON');
      return;
    }

    if (!parsed.layers) {
      setError('Not a valid Lottie file — missing "layers" property.');
      return;
    }

    let mounted = true;

    import('lottie-web').then(({ default: lottie }) => {
      if (!mounted || !containerRef.current) return;
      // Clear previous
      if (animRef.current) { animRef.current.destroy(); animRef.current = null; }
      containerRef.current.innerHTML = '';

      const anim = lottie.loadAnimation({
        container: containerRef.current,
        renderer: 'svg',
        loop: loopRef.current,
        autoplay: true,
        animationData: parsed,
      });
      animRef.current = anim;
      anim.setSpeed(speed);
      setIsPlaying(true);
    });

    return () => {
      mounted = false;
      if (animRef.current) { animRef.current.destroy(); animRef.current = null; }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [content, loop]);

  const togglePlay = () => {
    if (!animRef.current) return;
    if (isPlaying) { animRef.current.pause(); setIsPlaying(false); }
    else           { animRef.current.play();  setIsPlaying(true); }
  };

  const changeSpeed = (s) => {
    setSpeed(s);
    animRef.current?.setSpeed(s);
  };

  const toggleLoop = () => {
    const next = !loop;
    loopRef.current = next;
    setLoop(next);
    // lottie-web doesn't expose setLoop at runtime cleanly; the useEffect re-run handles it
  };

  if (error) {
    return (
      <div style={{ padding: 20, color: 'var(--color-muted)', fontSize: 12 }}>
        {error}
      </div>
    );
  }

  return (
    <div className="lottie-preview-wrap">
      <div ref={containerRef} className="lottie-preview-canvas" />
      <div className="lottie-preview-controls">
        <button className="lottie-ctrl-btn" onClick={togglePlay} title={isPlaying ? 'Pause' : 'Play'}>
          {isPlaying ? '⏸' : '▶'}
        </button>
        <button
          className={`lottie-ctrl-btn${loop ? ' active' : ''}`}
          onClick={toggleLoop}
          title="Toggle loop"
        >
          ↺
        </button>
        <span className="lottie-ctrl-sep" />
        {[0.5, 1, 2].map(s => (
          <button
            key={s}
            className={`lottie-ctrl-btn${speed === s ? ' active' : ''}`}
            onClick={() => changeSpeed(s)}
          >
            {s}×
          </button>
        ))}
      </div>
    </div>
  );
}
