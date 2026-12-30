import { $ } from "../Cellar/dom";

/**
 * Set up the search field, which takes over the whole bar on a small screen.
 *
 * @param onSearch what to do when the text changes
 * @returns the field
 */
export function setUpSearch(onSearch: () => void) {
  const bar = $("[data-component='cellar-header'] > .bar");
  const field = $<HTMLInputElement>(".search", bar);
  const openButton = $(".open-search", bar);

  function close() {
    bar.classList.remove("--searching");
    // A search that nobody can see would still hide wines.
    field.value = "";
    onSearch();
    openButton.focus();
  }

  openButton.onclick = () => {
    bar.classList.add("--searching");
    field.focus();
  };
  $(".close-search", bar).onclick = close;
  field.oninput = () => {
    // The field also stays in sight when a wide screen becomes a small one.
    bar.classList.add("--searching");
    onSearch();
  };
  field.onkeydown = ({ key }) => {
    if (key === "Escape") {
      close();
    }
  };
  return field;
}
