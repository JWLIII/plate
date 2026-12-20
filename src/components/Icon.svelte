<script lang="ts">
  // Simple line icons in the spirit of SF Symbols.
  let { name, size = 22, stroke = 2 }: { name: string; size?: number; stroke?: number } = $props();
  const paths: Record<string, string> = {
    plus: 'M12 5v14M5 12h14',
    back: 'M15 5l-7 7 7 7',
    next: 'M9 5l7 7-7 7',
    close: 'M6 6l12 12M18 6L6 18',
    check: 'M5 12.5l4.5 4.5L19 7',
    search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20',
    barcode: 'M4 6v12M7 6v12M10 6v12M14 6v12M16 6v12M20 6v12M3 4h3M18 4h3M3 20h3M18 20h3',
    star: 'M12 3.8l2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 7.5v.5',
    trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12',
    edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
    repeat: 'M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4',
    calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    today: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    log: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
    recipes: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7 7 0 0 1-2.1 1.2L14.7 21h-4l-.4-2.4a7 7 0 0 1-2-1.2l-2 .7-2-3.4 1.6-1.2a7 7 0 0 1 0-2.6L4.4 9.6l2-3.4 1.9.7a7 7 0 0 1 2.1-1.2L10.7 3h4l.4 2.4a7 7 0 0 1 2 1.2l2-.7 2 3.4-1.6 1.2a7 7 0 0 1 0 2.6z',
    camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2zM18 18h2v2h-2z',
    more: 'M6 12h.01M12 12h.01M18 12h.01',
    sync: 'M4 12a8 8 0 0 1 14-5.3L20 9M20 12a8 8 0 0 1-14 5.3L4 15M20 4v5h-5M4 20v-5h5',
    copy: 'M8 8h11v11H8zM5 16V5h11',
    pantry: 'M5 3h14v18H5zM5 9h14M5 15h14M9 6h.01M9 12h.01M9 18h.01'
  };
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={stroke}
  stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d={paths[name] ?? ''} />
</svg>
