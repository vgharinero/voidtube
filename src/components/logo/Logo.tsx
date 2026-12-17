'use client';

import styles from './Logo.module.css';

interface LogoProps {
  compact: boolean;
  onReset?: () => void;
}

export function Logo({ compact, onReset }: LogoProps) {
  return (
    <>
      <header className={`${styles.logo} ${styles.left} ${compact ? styles.leftVisible : styles.leftHidden}`}>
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

      <header
        className={`${styles.logo} ${styles.centered} ${compact ? styles.centeredHidden : styles.centeredVisible}`}
        aria-hidden={compact}
      >
        <h1 className={styles.centeredh1}>
          <span>void</span>
          <span>tube</span>
        </h1>
        <p className={styles.centeredh2}>easily get your favourite videos in mp3 or mp4 👌</p>
      </header>
    </>
  );
}
