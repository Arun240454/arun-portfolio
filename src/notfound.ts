import { initNav } from './ui/nav';
import { initSound } from './ui/sound';
import { initTheme } from './ui/theme';

document.documentElement.dataset.scene = 'fallback';
initTheme();
initNav();
initSound();
