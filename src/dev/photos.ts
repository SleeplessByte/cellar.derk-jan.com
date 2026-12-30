import { $ } from "../components/Cellar/dom";

const LONGEST_SIDE = 2200;
const QUALITY = 0.86;
const EXISTS = 409;

const form = $<HTMLFormElement>("[data-component='photos'] form");
const drop = $(".drop", form);
const input = $<HTMLInputElement>("[name='files']", form);
const message = $(".message", form);

/** Draw a photo again in a smaller size, which also drops its location. */
async function shrink(file: File) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("The browser could not save the photo."));
        }
      },
      "image/jpeg",
      QUALITY,
    );
  });
}

async function save(file: File, name: string) {
  const address = `/dev/photos/${name}.jpg`;
  const body = await shrink(file);
  let response = await fetch(address, { method: "PUT", body });
  if (response.status === EXISTS) {
    if (!confirm(`There is already a photo ${name}. Replace it?`)) {
      return false;
    }
    response = await fetch(`${address}?replace`, { method: "PUT", body });
  }
  if (!response.ok) {
    throw new Error(`The server answered ${response.status}.`);
  }
  return true;
}

async function add(files: File[]) {
  const fields = new FormData(form);
  const wine = fields.get("wine") as string;
  if (wine && files.length > 1) {
    message.textContent = "Choose one photo for each side of a wine.";
    return;
  }
  let saved = 0;
  try {
    for (const [index, file] of files.entries()) {
      message.textContent = `Saving ${index + 1} of ${files.length}.`;
      const name = wine
        ? `${wine}${fields.get("side") as string}`
        : `new-${Date.now()}`;
      if (await save(file, name)) {
        saved += 1;
      }
    }
  } catch (error) {
    message.textContent = `${saved} of ${files.length} saved. ${String(error)}`;
    return;
  }
  if (saved) {
    location.reload();
  } else {
    message.textContent = "Nothing was changed.";
  }
}

input.onchange = () => {
  const files = [...(input.files ?? [])];
  input.value = "";
  void add(files);
};
drop.ondragover = () => drop.classList.add("--over");
drop.ondragleave = () => drop.classList.remove("--over");
drop.ondrop = (event) => {
  drop.classList.remove("--over");
  void add([...(event.dataTransfer?.files ?? [])]);
};
// A photo dropped next to the box would otherwise replace the page.
for (const type of ["dragover", "drop"] as const) {
  addEventListener(type, (event) => event.preventDefault());
}
