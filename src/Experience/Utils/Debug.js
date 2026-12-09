import { Inspector } from "three/addons/inspector/Inspector.js";

/**
 * Debug actif uniquement avec `#debug` dans l'URL (ex: http://localhost:5173/#debug).
 * Utilise l'Inspector de Three.js (WebGPU) : perfs, memoire, timeline + panneau de parametres.
 *
 * Usage dans une classe :
 *   if (this.debug.active) {
 *     const folder = this.debug.addFolder("Player");
 *     folder.add(this.speed, "value", 0, 10, 0.1).name("speed");
 *   }
 */
export default class Debug {
  constructor() {
    this.active = window.location.hash === "#debug";

    if (this.active) {
      this.inspector = new Inspector();
    }

    // Ajouter / retirer #debug dans l'URL recharge la page (le debug est lu au demarrage)
    this.onHashChange = () => {
      if ((window.location.hash === "#debug") !== this.active) window.location.reload();
    };
    window.addEventListener("hashchange", this.onHashChange);
  }

  addFolder(name, { open = false } = {}) {
    if (!this.active) return null;
    const folder = this.inspector.createParameters(name);
    if (!open) folder.close();
    return folder;
  }

  destroy() {
    window.removeEventListener("hashchange", this.onHashChange);
    this.inspector?.dispose?.();
  }
}
