import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement>;
const base = (p: P): P => ({ viewBox: '0 0 24 24', 'aria-hidden': true, focusable: false, ...p });

/** 시스템 이모지를 아이콘으로 쓰지 않는다. 일관된 SVG 하트/꽃/별/음표. */
export const HeartIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1.1 4 2.4h4C14.6 6.1 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z" fill="currentColor" />
  </svg>
);

export const StarIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z" fill="currentColor" />
  </svg>
);

export const FlowerIcon = (p: P) => (
  <svg {...base(p)}>
    <g fill="currentColor">
      <circle cx="12" cy="5.5" r="3.6" />
      <circle cx="18.2" cy="10" r="3.6" />
      <circle cx="15.8" cy="17.4" r="3.6" />
      <circle cx="8.2" cy="17.4" r="3.6" />
      <circle cx="5.8" cy="10" r="3.6" />
    </g>
    <circle cx="12" cy="12" r="3" fill="#FFE49A" />
  </svg>
);

export const NoteIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 18.5V6l10-2v12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="6.5" cy="18.5" r="3" fill="currentColor" />
    <circle cx="16.5" cy="16" r="3" fill="currentColor" />
  </svg>
);

export const DropIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 2.8c3.4 4.3 6 7.4 6 11a6 6 0 0 1-12 0c0-3.6 2.6-6.7 6-11z" fill="currentColor" />
  </svg>
);

export const BubbleIcon = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9.5" fill="rgba(255,255,255,.55)" stroke="currentColor" strokeWidth="1.6" />
    <path d="M7.5 9a5 5 0 0 1 3-3" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const GearIcon = (p: P) => (
  <svg {...base(p)}>
    <path
      d="M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8zm8.2 4.4v-2l-2.1-.6a6.4 6.4 0 0 0-.7-1.6l1.1-1.9-1.4-1.4-1.9 1.1c-.5-.3-1-.5-1.6-.7L12.9 3.8h-2l-.6 2.1c-.6.2-1.1.4-1.6.7L6.8 5.5 5.4 6.9l1.1 1.9c-.3.5-.5 1-.7 1.6l-2.1.6v2l2.1.6c.2.6.4 1.1.7 1.6l-1.1 1.9 1.4 1.4 1.9-1.1c.5.3 1 .5 1.6.7l.6 2.1h2l.6-2.1c.6-.2 1.1-.4 1.6-.7l1.9 1.1 1.4-1.4-1.1-1.9c.3-.5.5-1 .7-1.6z"
      fill="currentColor"
    />
  </svg>
);

export const SpeakerIcon = ({ muted, ...p }: P & { muted?: boolean }) => (
  <svg {...base(p)}>
    <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
    {muted ? (
      <path d="M15.5 9.5l5 5m0-5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    ) : (
      <path d="M15.5 9a4 4 0 0 1 0 6m2.2-8.4a7 7 0 0 1 0 10.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    )}
  </svg>
);

export const ShapeIcon = ({ shape, ...p }: P & { shape: 'heart' | 'star' | 'flower' | 'note' }) => {
  switch (shape) {
    case 'heart':
      return <HeartIcon {...p} />;
    case 'star':
      return <StarIcon {...p} />;
    case 'flower':
      return <FlowerIcon {...p} />;
    case 'note':
      return <NoteIcon {...p} />;
  }
};
