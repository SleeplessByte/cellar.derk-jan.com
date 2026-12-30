import { actions } from "astro:actions";
import { lang, t as texts } from "../../i18n/client";
import { $, confirmPress, makeClosable } from "../Cellar/dom";
import { formatMoment } from "../Cellar/text";

const t = texts.share;

/** Set up the dialog in which the owner shares the cellar. */
export function setUpShareDialog() {
  const dialog = $<HTMLDialogElement>("[data-component='share-dialog']");
  const link = $<HTMLInputElement>(".link", dialog);
  const message = $(".message", dialog);
  const inactive = $(".inactive", dialog);
  const active = $(".active", dialog);

  async function show(request: ReturnType<typeof actions.readShare>) {
    message.textContent = "";
    const { data, error } = await request;
    if (error) {
      message.textContent = texts.failed;
      return;
    }
    inactive.hidden = data !== null;
    active.hidden = data === null;
    if (data) {
      $<HTMLImageElement>(".code", dialog).src = data.code;
      link.value = data.link;
      $(".end", dialog).textContent = t.end(formatMoment(data.expiresAt, lang));
    }
  }

  async function stop() {
    const { error } = await actions.endShare();
    if (error) {
      message.textContent = texts.failed;
      return;
    }
    await show(actions.readShare());
    message.textContent = t.stopped;
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link.value);
      message.textContent = t.copied;
    } catch {
      // Some browsers do not allow it, and then the visitor can copy it.
      link.select();
      message.textContent = t.copyYourself;
    }
  }

  $("[data-open-share]").onclick = () => {
    inactive.hidden = true;
    active.hidden = true;
    dialog.showModal();
    void show(actions.readShare());
  };
  $(".start", dialog).onclick = () => void show(actions.startShare());
  $(".copy", dialog).onclick = () => void copy();
  confirmPress(
    $<HTMLButtonElement>(".stop", dialog),
    t.confirmStop,
    () => void stop(),
  );
  makeClosable(dialog);
}
