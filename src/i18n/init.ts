import { loadUiPrefs } from '../ui/uiPrefs';
import { getLang, setLang } from '.';

// main.ts imports this first, so module-level labels elsewhere are built in the chosen language.
try {
  setLang(loadUiPrefs(window.localStorage).lang);
} catch {
  // No storage: keep the default language.
}
document.documentElement.lang = getLang();
