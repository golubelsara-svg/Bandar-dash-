import React from 'react';

export function BananaIcon({ className = 'h-4 w-4', golden = false }: { className?: string; golden?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M5.5 4.2C14.8 7.5 18.8 13.8 18.2 19.6C12.8 19.4 6.8 14.5 4.8 8.2C4.2 6.4 4.5 4.9 5.5 4.2Z"
        fill={golden ? '#fef08a' : '#facc15'}
        stroke={golden ? '#b45309' : '#3f2908'}
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M7.6 7.8C11.8 10.6 14.2 13.6 15.1 16.5"
        fill="none"
        stroke={golden ? '#ffffff' : '#fef9c3'}
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <rect x="3.5" y="2.5" width="3.2" height="3.2" rx="0.8" fill={golden ? '#d97706' : '#5c340d'} />
    </svg>
  );
}

export function FeverIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12.5 2C13.6 6.2 17.5 8.1 18.2 13C18.8 17.2 15.8 21.5 12 21.5C7.9 21.5 5.2 18.2 5.7 13.8C6 11 7.6 8.8 9.2 7.5C9.1 9.6 10.3 10.8 11.4 10.8C10.9 7.8 11.3 4.8 12.5 2Z"
        fill="#f59e0b"
        stroke="#451a03"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M12 10.8C13.3 13 14.8 14.2 14.6 16.6C14.4 18.4 13.3 19.6 12 19.6C10.5 19.6 9.3 18.3 9.5 16.4C9.7 14.6 10.9 13 12 10.8Z"
        fill="#fef08a"
      />
    </svg>
  );
}
