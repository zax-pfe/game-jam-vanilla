import { Axis } from "axis-api";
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

    this.index = 0;
    // JOYSTICK
    this.onMove = (e) => this.move(e.direction);
    this.onButton = (e) => {
      if (e.key === "a") this.buttons[this.index]?.click();
    };
    // KEYBOARD
    this.onArrow = (e) => {
      if (e.key === "ArrowDown") this.move("down");
      if (e.key === "ArrowUp") this.move("up");
    };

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

    this.buttons = [...this.element.querySelectorAll("button")];
    if (this.buttons.length) {
      this.select(0);
      Axis.joystick1.addEventListener("joystick:quickmove", this.onMove);
      Axis.addEventListener("keydown", this.onButton);
      window.addEventListener("keydown", this.onArrow);
    }

    this.onShow?.();
  }

  hide() {
    if (!this.isVisible) return;
    this.isVisible = false;
    this.element.classList.remove("is-visible");
    this.element.setAttribute("aria-hidden", "true");

    Axis.joystick1.removeEventListener("joystick:quickmove", this.onMove);
    Axis.removeEventListener("keydown", this.onButton);
    window.removeEventListener("keydown", this.onArrow);

    this.onHide?.();
  }

  move(direction) {
    if (direction === "down") this.select(this.index + 1);
    if (direction === "up") this.select(this.index - 1);
  }

  select(i) {
    const total = this.buttons.length;
    this.index = (i + total) % total;
    this.buttons.forEach((bouton, n) =>
      bouton.classList.toggle("selected", n === this.index),
    );
  }

  destroy() {
    for (const { target, eventName, callback } of this.listeners)
      target.removeEventListener(eventName, callback);
    this.listeners = [];
    this.element.remove();
  }
}
