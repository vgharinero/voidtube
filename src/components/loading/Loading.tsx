'use client';

import styles from './Loading.module.css';

interface LoadingProps {
  loading: boolean;
}

export function Loading({ loading }: LoadingProps) {
  if (!loading) return null;

  return <div className={styles.loading} role="status" aria-label="Loading video preview" />;
}
