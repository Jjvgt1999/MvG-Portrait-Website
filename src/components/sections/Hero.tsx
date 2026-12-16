import { Polaroid } from '../ui/Polaroid';

export function Hero() {
  return (
    <section
      className="hero bg-section-paper"
      data-surface="paper"
      data-scene-type="quote"
    >
      <div className="scene-header-shield" aria-hidden="true" />
      <div
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -54%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '2.5rem',
        }}
      >
        <Polaroid
          src="/images/portrait/hero-mvg-portrait-v2.jpeg"
          alt="Portrait von Meinhard von Gerkan"
          rotation={-2}
          width={800}
          height={1000}
          className="hero-polaroid"
          eager
        />
        <div className="text-center" style={{ marginTop: '1rem' }}>
          <h1
            className="font-serif text-ink"
            style={{
              fontSize: 'clamp(1.75rem, 3.4vw, 3rem)',
              lineHeight: 1.1,
              fontWeight: 600,
              letterSpacing: '-0.005em',
            }}
          >
            Vielfalt in der Einheit
          </h1>
          <p
            className="font-serif italic text-dust"
            style={{
              fontSize: 'clamp(1rem, 1.3vw, 1.375rem)',
              marginTop: '0.5rem',
            }}
          >
            Meinhard von Gerkan
          </p>
        </div>
      </div>
    </section>
  );
}
