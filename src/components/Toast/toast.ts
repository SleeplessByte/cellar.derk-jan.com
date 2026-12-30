import { $ } from "../Cellar/dom";

const SHORT = 5000;
const LONG = 9000;

let timer = 0;

/**
 * Show a short notice.
 *
 * @param text the notice
 * @param undo what to do when someone presses "Undo"
 */
export function toast(text: string, undo?: () => void) {
  const box = $("[data-component='toast']");
  const action = $<HTMLButtonElement>(".action", box);
  clearTimeout(timer);
  // An open dialog covers the page, so the notice has to be inside it.
  (document.querySelector("dialog[open]") ?? document.body).append(box);
  box.hidden = false;
  $(".message", box).textContent = text;
  action.hidden = !undo;
  action.onclick = () => {
    box.hidden = true;
    undo?.();
  };
  timer = window.setTimeout(
    () => {
      box.hidden = true;
    },
    undo ? LONG : SHORT,
  );
}
