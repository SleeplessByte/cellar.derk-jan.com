import { actions } from "astro:actions";
import { lang, t as texts } from "../../i18n/client";
import { labelImage, loadFront, loadLabel } from "../Bottle/labels";
import { keepDrawn } from "../Bottle/redraw";
import { makeTurnable } from "../Bottle/turnable";
import { $, $$, copyTemplate, makeClosable } from "../Cellar/dom";
import type { connect } from "../Cellar/store";
import { formatDay } from "../Cellar/text";
import type { CellarState, Wine } from "../Cellar/types";
import { bottlesLeft, isFinished } from "../Cellar/views";
import { setUpRatings } from "../Ratings/ratings";
import { toast } from "../Toast/toast";

const EMPTIED_SHOWN = 5;
const { wine: t } = texts;

interface Fact {
  term: string;
  value: string;
  note?: string;
}

interface Options {
  getState: () => CellarState;
  /** The wines to step through. */
  getShown: () => Wine[];
  onClose: () => void;
  send: ReturnType<typeof connect>;
}

/**
 * Set up the dialog that shows one wine.
 *
 * @param options how to reach the rest of the page
 * @returns the functions that open the dialog and bring it up to date
 */
export function setUpWineDialog({
  getState,
  getShown,
  onClose,
  send,
}: Options) {
  const dialog = $<HTMLDialogElement>("[data-component='wine-dialog']");
  const viewer = $(".viewer", dialog);
  const canvas = $<HTMLCanvasElement>(".canvas", viewer);
  const placeholder = $(".bottle-placeholder", viewer);
  const zoomButton = $(".zoom", viewer);
  // Only the owner has these two.
  const addButton = dialog.querySelector<HTMLButtonElement>(".add-bottle");
  const removeButton =
    dialog.querySelector<HTMLButtonElement>(".remove-bottle");
  const sideButtons = $$("[data-side]", viewer);
  const ratings = setUpRatings(dialog, { getState, send });
  let openWine: Wine | undefined;
  let isZoomed = false;

  const turner = makeTurnable(canvas, () => openWine!, {
    footer: 74,
    onSide(side) {
      for (const button of sideButtons) {
        button.ariaPressed = String(button.dataset.side === side);
      }
      canvas.ariaValueNow = side === "back" ? "1" : "0";
      canvas.ariaValueText = side === "back" ? t.back : t.front;
    },
  });

  function setZoom(zoomed: boolean) {
    isZoomed = zoomed;
    viewer.classList.toggle("--zoomed", zoomed);
    zoomButton.textContent = zoomed ? t.zoomOut : t.zoomIn;
    zoomButton.ariaPressed = String(zoomed);
    turner.zoomTo(zoomed ? 1 : 0);
  }

  function showFacts(selector: string, facts: Fact[]) {
    $(selector, dialog).replaceChildren(
      ...facts.map(({ term, value, note = "" }) => {
        const fact = copyTemplate(".fact-template", dialog);
        $("dt", fact).textContent = term;
        $(".value", fact).textContent = value;
        $(".note", fact).textContent = note;
        return fact;
      }),
    );
  }

  function showList(selector: string, items: (string | Node)[]) {
    $(selector, dialog).replaceChildren(
      ...items.map((item) => {
        const element = document.createElement("li");
        element.append(item);
        return element;
      }),
    );
  }

  function open(wine: Wine) {
    openWine = wine;
    $("#wine-name").textContent = wine.name;
    $(".maker", dialog).textContent =
      `${wine.producer}, ${wine.vintage ?? t.noVintage}`;
    $(".kind .wine-dot", dialog).className =
      `wine-dot --${wine.colour.toLowerCase()}`;
    $(".kind-text", dialog).textContent = t.origin(
      wine.kind,
      wine.region,
      wine.country,
    );

    const notes: string[] = [];
    if (!wine.isReady) {
      notes.push(wine.condition);
    }
    if (wine.basis === "Estimate") {
      notes.push(t.estimate);
    }
    showFacts(".facts", [
      {
        term: wine.daysLeft < 0 ? t.openedBy : t.openBy,
        value: formatDay(wine.safeUntil, lang),
        note: notes.join(". "),
      },
      { term: t.bestMoment, value: wine.bestMoment },
      { term: t.grape, value: wine.grape ?? t.noGrape },
      { term: t.serveAt, value: wine.serveAt },
      {
        term: t.alcohol,
        value: wine.alcohol
          ? wine.alcohol.toLocaleString(lang, {
              style: "percent",
              maximumFractionDigits: 1,
            })
          : t.noAlcohol,
      },
      {
        term: t.bottle,
        value: wine.size < 700 ? t.halfBottle(wine.size) : `${wine.size} ml`,
      },
    ]);
    $(".why", dialog).textContent = wine.why;
    showList(".pairings", wine.pairings);
    $(".pairings-note", dialog).hidden = !wine.pairingsFromLabel;
    showFacts(".certainty", [
      { term: t.certainty, value: t.basis[wine.basis] },
      { term: t.lot, value: wine.lot ?? t.noLot },
    ]);
    showList(
      ".sources",
      wine.sources.map(({ text, url }) => {
        const link = document.createElement("a");
        link.href = url;
        link.textContent = text;
        return link;
      }),
    );
    $<HTMLDetailsElement>(".more", dialog).open = false;

    placeholder.className = `bottle-placeholder --${wine.look.shape}`;
    placeholder.classList.toggle("--half", wine.size < 700);
    // Before the dialog opens, because the bottle would fade in otherwise.
    viewer.classList.toggle("--drawn", Boolean(labelImage(wine, "front")));
    if (!dialog.open) {
      dialog.showModal();
    }
    ratings.open(wine);
    render();
    $(".details", dialog).scrollTop = 0;
    $(".layout", dialog).scrollTop = 0;
    setZoom(false);
    void loadFront(wine).then(() => {
      if (openWine === wine) {
        turner.reset();
        viewer.classList.add("--drawn");
      }
    });
    void loadLabel(wine, "back").then(() => {
      if (openWine === wine) {
        turner.draw();
      }
    });
  }

  function render() {
    if (!dialog.open || !openWine) {
      return;
    }
    const wine = openWine;
    const count = bottlesLeft(getState(), wine);
    $(".count", dialog).textContent = isFinished(getState(), wine)
      ? t.noneLeft
      : t.left(count);
    $<HTMLButtonElement>(".empty-bottle", dialog).disabled = !count;
    if (removeButton) {
      removeButton.disabled = !count;
    }

    const emptied = getState().bottles[wine.id]?.emptied ?? [];
    const undoable = emptied.find(({ isMine }) => isMine);
    $(".emptied", dialog).replaceChildren(
      ...emptied.slice(0, EMPTIED_SHOWN).map((change) => {
        const item = copyTemplate(".emptied-template", dialog);
        $(".text", item).textContent = t.emptied(
          change.by,
          formatDay(change.at, lang),
        );
        const undoButton = $(".undo", item);
        undoButton.hidden = change !== undoable;
        undoButton.onclick = () => undo(wine);
        return item;
      }),
    );

    const shown = getShown();
    const index = shown.indexOf(wine);
    $(".position", dialog).textContent =
      index < 0 ? "" : t.position(index + 1, shown.length);
    for (const button of $$<HTMLButtonElement>(".previous, .next", dialog)) {
      button.disabled = !shown.length;
    }
    ratings.render();
  }

  function step(by: number) {
    const shown = getShown();
    const index = openWine ? shown.indexOf(openWine) : -1;
    open(shown[index < 0 ? 0 : (index + by + shown.length) % shown.length]);
  }

  async function emptyBottle(wine: Wine) {
    const { isDone, code } = await send(() =>
      actions.emptyBottle({ wine: wine.id }),
    );
    if (isDone && !bottlesLeft(getState(), wine)) {
      toast(t.lastOne, () => undo(wine));
    } else if (code === "CONFLICT") {
      toast(t.tooLate);
      void send(() => actions.readState());
    } else if (!isDone) {
      toast(texts.notSaved);
    }
  }

  async function addBottle(wine: Wine) {
    const { isDone } = await send(() => actions.addBottle({ wine: wine.id }));
    return isDone;
  }

  async function takeAway(wine: Wine) {
    const { isDone } = await send(() =>
      actions.removeBottle({ wine: wine.id }),
    );
    if (!isDone) {
      toast(texts.notSaved);
      return;
    }
    toast(t.takenAway, () => {
      void addBottle(wine).then((isBack) => {
        toast(isBack ? t.isBack : texts.failed);
      });
    });
  }

  function undo(wine: Wine) {
    void send(() => actions.undoEmpty({ wine: wine.id })).then(({ isDone }) => {
      toast(isDone ? t.isBack : texts.failed);
    });
  }

  for (const button of sideButtons) {
    button.onclick = () =>
      turner.turnTo(button.dataset.side === "back" ? Math.PI : 0);
  }
  const toggleZoom = () => setZoom(!isZoomed);
  zoomButton.onclick = toggleZoom;
  canvas.ondblclick = toggleZoom;
  canvas.onkeydown = (event) => {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      turner.turnBy(event.key === "ArrowLeft" ? -0.4 : 0.4);
    }
  };
  $(".previous", dialog).onclick = () => step(-1);
  $(".next", dialog).onclick = () => step(1);
  $(".empty-bottle", dialog).onclick = () => {
    void emptyBottle(openWine!);
  };
  addButton?.addEventListener("click", () => {
    void addBottle(openWine!).then((isDone) => {
      if (!isDone) {
        toast(texts.notSaved);
      }
    });
  });
  removeButton?.addEventListener("click", () => {
    void takeAway(openWine!);
  });
  makeClosable(dialog);
  dialog.addEventListener("close", onClose);
  keepDrawn(canvas, () => turner.draw());

  return {
    open,
    render,
    isOpen: () => dialog.open,
  };
}
