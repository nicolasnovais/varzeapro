// Monta o shell antes do primeiro quadro (script render-blocking) para a transição entre páginas não piscar.
import { mountAppShell } from '../components/app-shell.js';
mountAppShell();
