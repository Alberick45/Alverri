import { isReducedMotion } from "./prefs";

const colours = ["#a78bfa", "#5eead4", "#fbbf77", "#f472b6", "#60a5fa"];

/** A short burst of confetti from a point on the screen. */
export function burst(x: number, y: number) {
  if (isReducedMotion()) return;
  for (let i = 0; i < 42; i++) {
    const bit = document.createElement("span");
    bit.className = "confetti";
    bit.style.left = `${x}px`;
    bit.style.top = `${y}px`;
    bit.style.background = colours[i % colours.length];
    document.body.appendChild(bit);
    const angle = Math.random() * Math.PI * 2, speed = 60 + Math.random() * 130;
    const dx = Math.cos(angle) * speed, dy = Math.sin(angle) * speed - 70;
    bit.animate(
      [
        { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${dx}px,${dy}px) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${dx * 1.15}px,${dy + 150}px) rotate(${Math.random() * 720}deg)`, opacity: 0 },
      ],
      { duration: 900 + Math.random() * 600, easing: "cubic-bezier(.2,.7,.4,1)" },
    ).onfinish = () => bit.remove();
  }
}
