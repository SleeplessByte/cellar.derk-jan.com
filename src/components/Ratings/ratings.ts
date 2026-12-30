import { actions } from "astro:actions";
import { t as texts } from "../../i18n/client";
import { $, $$, confirmPress, copyTemplate } from "../Cellar/dom";
import type { connect } from "../Cellar/store";
import { starText } from "../Cellar/text";
import type { CellarState, Rating, Wine } from "../Cellar/types";
import { toast } from "../Toast/toast";

const t = texts.ratings;

interface Options {
  getState: () => CellarState;
  send: ReturnType<typeof connect>;
}

/**
 * Set up the ratings of the wine in the dialog.
 *
 * @param dialog the dialog
 * @param options how to reach the state and the server
 * @returns the functions that show another wine and bring the list up to date
 */
export function setUpRatings(dialog: HTMLElement, { getState, send }: Options) {
  const root = $("[data-component='ratings']", dialog);
  const isOwner = "owner" in $("[data-component='cellar']").dataset;
  const list = $(".list", root);
  const form = $<HTMLFormElement>("form", root);
  const comment = $<HTMLTextAreaElement>("textarea", form);
  const message = $(".message", form);
  const starInputs = $$<HTMLInputElement>("[name='stars']", form);
  let wine: Wine | undefined;
  let isEditing = false;
  let shown = "";

  function fill(rating?: Rating) {
    for (const input of starInputs) {
      input.checked = Number(input.value) === rating?.stars;
    }
    comment.value = rating?.comment ?? "";
    message.textContent = "";
  }

  function createItem(rating: Rating) {
    const item = copyTemplate(".rating-template", root);
    $(".symbols", item).textContent = rating.stars
      ? starText(rating.stars)
      : "";
    $(".words", item).textContent = rating.stars
      ? texts.outOfFive(rating.stars)
      : t.noStars;
    $(".by", item).textContent = rating.by;
    $(".comment", item).textContent = rating.comment;
    const edit = $(".edit", item);
    edit.hidden = !rating.isMine;
    edit.onclick = () => {
      isEditing = true;
      fill(rating);
      render();
      form.scrollIntoView({ block: "center" });
      comment.focus({ preventScroll: true });
    };
    const remove = $<HTMLButtonElement>(".remove", item);
    remove.hidden = !rating.isMine && !isOwner;
    confirmPress(remove, t.confirmRemove, () => {
      void send(() => actions.removeRating({ rating: rating.id })).then(
        ({ isDone }) => {
          toast(isDone ? t.removed : texts.failed);
        },
      );
    });
    return item;
  }

  function render() {
    const ratings = getState().ratings.filter(
      (rating) => rating.wine === wine?.id,
    );
    form.hidden = !isEditing && ratings.some(({ isMine }) => isMine);
    // An unchanged list stays, so that an update does not take the focus away.
    const current = JSON.stringify([wine?.id, ratings]);
    if (current !== shown) {
      shown = current;
      list.replaceChildren(...ratings.map(createItem));
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    const rated = wine!.id;
    const checked = starInputs.find((input) => input.checked);
    const rating = {
      wine: rated,
      stars: checked ? Number(checked.value) : null,
      comment: comment.value.trim(),
    };
    if (!rating.stars && !rating.comment) {
      message.textContent = t.empty;
      return;
    }
    const button = $<HTMLButtonElement>(".--primary", form);
    button.disabled = true;
    const { isDone } = await send(() => actions.saveRating(rating));
    button.disabled = false;
    if (wine?.id !== rated) {
      return;
    }
    if (!isDone) {
      message.textContent = texts.notSaved;
      return;
    }
    isEditing = false;
    fill();
    render();
    toast(rating.stars ? t.saved(rating.stars) : t.commentSaved);
  }

  form.onsubmit = (event) => void save(event);
  $(".no-stars", form).onclick = () => {
    for (const input of starInputs) {
      input.checked = false;
    }
    starInputs[0].focus();
  };

  return {
    open(next: Wine) {
      wine = next;
      isEditing = false;
      fill();
    },
    render,
  };
}
