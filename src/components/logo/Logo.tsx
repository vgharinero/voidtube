'use client';

import styles from './Logo.module.css';

interface LogoProps {
  compact: boolean;
  onReset?: () => void;
}

export function CompactLogo({ compact, onReset }: LogoProps) {
  return (
    <header className={`${styles.left} ${compact ? styles.leftVisible : styles.leftHidden}`}>
      <button
        type="button"
        className={styles.leftButton}
        onClick={onReset}
        aria-label="Reset Voidtube search"
        tabIndex={compact ? 0 : -1}
      >
        <span className={styles.lefth1}>
          <span>void</span>
          <span>tube</span>
        </span>
      </button>
    </header>
  );
}

export function HeroHeader({ compact }: { compact: boolean }) {
  return (
    <header className={`${styles.hero} ${compact ? styles.heroHidden : styles.heroVisible}`} aria-hidden={compact}>
      <h1 className={styles.heroTitle}>
        <span>void</span>
        <span>tube</span>
      </h1>
      <p className={styles.heroSubtitle}>easily get your favourite videos in mp3 or mp4 👌</p>
    </header>
  );
}

export function Logo({ compact, onReset }: LogoProps) {
  return (
    <>
      <CompactLogo compact={compact} onReset={onReset} />
      <HeroHeader compact={compact} />
    </>
  );
}
