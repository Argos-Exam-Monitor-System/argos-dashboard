const paths = {
  back: 'M19 12H5m6-6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
  previous: 'm15 6-6 6 6 6',
  calendar:
    'M4 8h16M8 4v4m8-4v4M6 5h12a2 2 0 0 1 2 2v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a2 2 0 0 1 2-2Zm2 8h2m4 0h2m-8 3h2',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3 2',
  history: 'M3 12a9 9 0 1 1 2.5 6.2M3 5v7h7m2-5v5l3 2',
  report: 'M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  refresh: 'M20 4v6h-6M4 20v-6h6M5 9a8 8 0 0 1 13-4l2 5M4 14l2 5a8 8 0 0 0 13-4',
  volume: 'M3 9v6h4l5 4V5L7 9H3m13 0a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12',
  mute: 'M3 9v6h4l5 4V5L7 9H3m13 1 4 4m0-4-4 4',
  down: 'm6 9 6 6 6-6',
  edit: 'M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16v4Zm9.5-13.5 4 4',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  close: 'M6 6l12 12M18 6 6 18',
  trash: 'M4 7h16M10 11v6m4-6v6M6 7l1 13h10l1-13M9 7V4h6v3',
  exit: 'M10 17l5-5-5-5m5 5H3m11-8h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5',
}

export function InterfaceIcon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
