// https://axis-hub.netlify.app/documentation
import { Axis } from "axis-api";
import gsap from "gsap";

// Get axis strips
const strips = [
  Axis.ledManager.getLedGroupByName("left-strip"),
  Axis.ledManager.getLedGroupByName("right-strip"),
];

let tween = null;

const GRADE_COLORS = {
  Perfect: "gold",
  Excellent: "lime",
  Good: "cyan",
  OK: "white",
  Cheater: "purple",
};

function setAll(color) {
  strips.forEach((strip) => strip.setColor(color));
}

const leds = {
  // DOC EXAMPLE
  breathe() {
    tween?.kill();
    const breath = { brightness: 0 };
    tween = gsap.to(breath, {
      brightness: 1,
      duration: 1.6,
      ease: "sine.inOut",
      repeat: -1,
      yoyo: true,
      onUpdate: () => {
        const value = Math.round(breath.brightness * 255);
        setAll(`rgb(${value}, 0, ${Math.round(value * 0.6)})`);
      },
    });
  },

  // Si on percute le mur
  hit() {
    tween?.kill();
    const blink = { brightness: 0 };
    tween = gsap.to(blink, {
      brightness: 1,
      duration: 0.1,
      ease: "none",
      repeat: 5,
      yoyo: true,
      onUpdate: () => {
        const value = Math.round(blink.brightness * 255);
        setAll(`rgb(${value}, 0, 0)`);
      },
      onComplete: () => leds.off(),
    });
  },

  onGrade(grade) {
    tween?.kill();
    const blink = { brightness: 0 };
    tween = gsap.to(blink, {
      brightness: 1,
      duration: 0.1,
      ease: "none",
      repeat: 5,
      yoyo: true,
      onUpdate: () => {
        const value = Math.round(blink.brightness * 255);
        setAll(`rgb(${value}, ${value}, ${value})`);
      },
      onComplete: () => leds.off(),
    });
  },

  wave() {
    tween?.kill();
    const wave = { head: 0 };
    tween = gsap.to(wave, {
      head: 51,
      duration: 0.8,
      onUpdate: () => {
        for (let i = 0; i < 51; i++) {
          const color = i < wave.head ? "red" : "black";
          strips.forEach((strip) => strip.leds[i].setColor(color));
        }
      },
      onComplete: () => leds.off(),
    });
  },

  flash(color = "rgb(255, 255, 255)", duration = 0.1, type) {
    // si
  },

  off() {
    tween?.kill();
    tween = null;
    setAll("rgb(0, 0, 0)");
  },
};

export default leds;
