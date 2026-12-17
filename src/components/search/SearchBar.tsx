'use client';

import { FormEvent, useEffect } from 'react';
import { SearchIcon } from '@/components/icons/SearchIcon';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import styles from './SearchBar.module.css';

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onSearch: (term: string) => void;
  onClear: () => void;
}

export function SearchBar({ value, onChange, onSearch, onClear }: SearchBarProps) {
  const debouncedValue = useDebouncedValue(value, 600);

  useEffect(() => {
    onSearch(debouncedValue.trim());
  }, [debouncedValue, onSearch]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearch(value.trim());
  };

  return (
    <form className={styles.searchBar} onSubmit={handleSubmit} role="search">
      <SearchIcon className={styles.searchIcon} color="#ffffff" />
      <input
        type="text"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Type your search or video URL..."
        aria-label="Search YouTube or paste a video URL"
        className={styles.input}
        autoComplete="off"
        spellCheck={false}
      />
      {value && (
        <button type="button" className={styles.clearButton} onClick={onClear} aria-label="Clear search">
          ×
        </button>
      )}
    </form>
  );
}
