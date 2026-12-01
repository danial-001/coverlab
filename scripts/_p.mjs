import { edit } from './_edit.mjs';
edit('src/ui/ExportDialog.tsx', [
  [`  const [slides, setSlides] = useState<string[]>([]);`, `  const [picked, setSlides] = useState<string[] | null>(null);`],
  [`  const live = visibleDesigns(designs);`, `  const live = visibleDesigns(designs);
  // The deck starts with the current design until the user changes it.
  const slides = picked ?? (current ? [current.id] : []);`],
  [`      if (current && (slides.length === 0 || !slides.some((id) => live.some((d) => d.id === id)))) setSlides([current.id]);
`, ``],
]);
