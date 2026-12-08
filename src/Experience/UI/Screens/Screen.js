/**
 * Classe de base des ecrans 2D (DOM par-dessus le canvas).
 * Un ecran = un <div class="screen screen--{name}"> injecte dans #ui.
 * La visibilite est geree en CSS via la classe `is-visible` (transitions dans style.css).
 *
 * Pour creer un ecran : etendre Screen, passer le HTML au super(), brancher les
 * boutons avec this.bind("[data-action=...]", "click", callback).
 */
export default class Screen {
  constructor(name, html, parent) {
    this.name = name;
    this.isVisible = false;
    this.listeners = [];

    this.element = document.createElement("div");
    this.element.className = `screen screen--${name}`;
    this.element.innerHTML = html;
    this.element.setAttribute("aria-hidden", "true");
    parent.appendChild(this.element);
  }

  $(selector) {
    return this.element.querySelector(selector);
  }

  bind(selector, eventName, callback) {
    const target = this.$(selector);
    if (!target) {
      console.warn(`[UI:${this.name}] Element introuvable : ${selector}`);
      return;
    }
    target.addEventListener(eventName, callback);
    this.listeners.push({ target, eventName, callback });
  }

  show() {
    if (this.isVisible) return;
    this.isVisible = true;
    this.element.classList.add("is-visible");
    this.element.setAttribute("aria-hidden", "false");
    this.onShow?.();
  }

  hide() {
    if (!this.isVisible) return;
    this.isVisible = false;
    this.element.classList.remove("is-visible");
    this.element.setAttribute("aria-hidden", "true");
    this.onHide?.();
  }

  destroy() {
    for (const { target, eventName, callback } of this.listeners)
      target.removeEventListener(eventName, callback);
    this.listeners = [];
    this.element.remove();
  }
}
