/**
 * Find an element that has to be there.
 *
 * @param selector the CSS selector
 * @param root where to look
 * @returns the first match
 */
export function $<Found extends HTMLElement = HTMLElement>(
  selector: string,
  root: ParentNode = document,
) {
  const element = root.querySelector<Found>(selector);
  if (!element) {
    throw new Error(`Nothing matches ${selector}`);
  }
  return element;
}

export const $$ = <Found extends HTMLElement = HTMLElement>(
  selector: string,
  root: ParentNode = document,
) => [...root.querySelectorAll<Found>(selector)];

/**
 * Copy the only element of a template.
 *
 * @param selector the CSS selector of the template
 * @param root where to look
 * @returns the copy
 */
export function copyTemplate(selector: string, root: ParentNode = document) {
  const template = root.querySelector<HTMLTemplateElement>(selector);
  return template!.content.firstElementChild!.cloneNode(true) as HTMLElement;
}

/**
 * Make a button ask for a second press before it does something final.
 *
 * @param button the button
 * @param question the text that asks for the second press
 * @param run what to do after it
 */
export function confirmPress(
  button: HTMLButtonElement,
  question: string,
  run: () => void,
) {
  const label = button.textContent;
  let timer = 0;
  button.onclick = () => {
    clearTimeout(timer);
    if (button.textContent === question) {
      button.textContent = label;
      run();
      return;
    }
    button.textContent = question;
    timer = window.setTimeout(() => {
      button.textContent = label;
    }, 4000);
  };
}

/**
 * Let a dialog close with its button, and with a click beside it.
 *
 * @param dialog the dialog
 */
export function makeClosable(dialog: HTMLDialogElement) {
  $(".close", dialog).onclick = () => dialog.close();
  dialog.addEventListener("click", ({ target }) => {
    if (target === dialog) {
      dialog.close();
    }
  });
  dialog.addEventListener("close", () => {
    // A notice inside a closed dialog is invisible.
    document.body.append($("[data-component='toast']"));
  });
}
