const NUMBERS = [
  "no",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];

const inWords = (count: number) => NUMBERS[count] ?? String(count);
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const plural = (count: number, noun: string) =>
  count === 1 ? noun : `${noun}s`;
const spelled = (count: number, noun: string) =>
  `${inWords(count)} ${plural(count, noun)}`;

export const en = {
  title: "Wine cellar",
  close: "Close",
  undo: "Undo",
  notSaved: "That didn’t save. Try again.",
  failed: "That didn’t work. Try again.",
  colours: { Red: "Red", White: "White", Rosé: "Rosé", Tawny: "Tawny port" },
  styles: { Sparkling: "sparkling", Sweet: "sweet" },
  and: "and",
  bottles: (count: number) => `${count} ${plural(count, "bottle")}`,
  notInCellar: "Not in the cellar",
  finishedOn: (day: string) => `Finished ${day}`,
  outOfFive: (stars: number | string) => `${stars} out of 5 stars`,
  header: {
    views: "Views",
    cellar: "Cellar",
    archive: "Archive",
    map: "Map",
    search: "Search wines",
    closeSearch: "Close search",
    placeholder: "Search a wine, grape or dish",
    share: "Share",
    status: { live: "Live", paused: "Paused", reconnecting: "Reconnecting" },
  },
  filters: {
    label: "Filter by type",
    types: {
      All: "All",
      Red: "Red",
      White: "White",
      Rosé: "Rosé",
      Sparkling: "Sparkling",
      Sweet: "Sweet and port",
    },
    found: (count: number) => `${count} found`,
    noMatch: "No wine matches that. Try a grape, a country or a dish.",
  },
  headings: {
    empty: "The cellar is empty",
    nothingDue: "Nothing to open this month",
    next: (wine: string, day: string) =>
      `Next up is ${wine}, good until ${day}.`,
    pastDate: (count: number) =>
      `${capital(spelled(count, "bottle"))} past their date`,
    openBy: (count: number, day: string) =>
      `${capital(spelled(count, "bottle"))} to open by ${day}`,
    nothingFinished: "Nothing finished yet",
    finished: (count: number) => `${capital(spelled(count, "wine"))} finished`,
    finishedLead: "These bottles are empty. Their ratings stay.",
    map: (bottles: number, countries: number) =>
      `${bottles} ${plural(bottles, "bottle")} from ${inWords(countries)} ${countries === 1 ? "country" : "countries"}`,
  },
  shelves: {
    due: "Open first",
    archive: "Wines without bottles",
    archiveEmpty:
      "When the last bottle of a wine is empty, the wine moves here together with its ratings.",
  },
  map: {
    label: "Map of wine regions",
    furtherAway: "From further away",
    from: "from",
    failed: "The map couldn’t load. Reload to try again.",
  },
  footer: {
    labels:
      "The labels come from photos of these very bottles. Capsules and some glass shapes are typical for the style.",
    mapData: "Map data:",
    designs: "Label designs belong to their producers.",
    logOut: "Log out",
    guest: (name: string) => `You are here as ${name}.`,
  },
  wine: {
    viewer:
      "3D bottle. Drag, or use the left and right arrow keys, to turn it.",
    front: "Front",
    back: "Back",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    previous: "Previous wine",
    next: "Next wine",
    position: (index: number, total: number) => `${index} of ${total}`,
    noVintage: "no vintage",
    origin: (kind: string, region: string, country: string) =>
      `${kind} from ${region}, ${country}`,
    openBy: "Open by",
    openedBy: "Should have been opened by",
    estimate: "An estimate",
    bestMoment: "Best moment",
    grape: "Grape",
    noGrape: "Not on the label",
    serveAt: "Serve at",
    alcohol: "Alcohol",
    noAlcohol: "Not readable on the label",
    bottle: "Bottle",
    halfBottle: (size: number) => `Half bottle, ${size} ml`,
    left: (count: number) =>
      `${count} ${plural(count, "bottle")} in the cellar`,
    noneLeft: "None left, it’s in the archive",
    isEmpty: "This bottle is empty",
    add: "Add a bottle",
    takeAway: "Take a bottle away, without marking it as empty",
    takenAway: "Taken away, not marked as empty.",
    emptied: (name: string, day: string) =>
      `${name} emptied a bottle on ${day}`,
    goodWith: "Good with",
    fromLabel: "Based in part on the advice printed on the label.",
    more: "Lot code, sources and how sure the date is",
    certainty: "How sure is the date",
    basis: {
      "From source":
        "Solid: a published window or advice on the label, for this wine",
      "Adapted from source":
        "Fair: borrowed from a related wine or a general guide",
      Estimate:
        "Rough: judged from grape, style and vintage, no published window found",
    },
    lot: "Lot code",
    noLot: "None found",
    lastOne: "Last one. Moved to the archive.",
    tooLate: "Someone was faster: this wine is already finished.",
    isBack: "Back in the cellar.",
  },
  ratings: {
    title: "Ratings",
    legend: "Stars out of five",
    stars: (count: number) => `${count} ${plural(count, "star")}`,
    noStars: "No stars",
    comment: "Comment",
    save: "Save",
    edit: "Edit",
    remove: "Remove",
    confirmRemove: "Sure? Remove",
    removed: "Rating removed.",
    empty: "Give some stars, or write a comment.",
    saved: (count: number) => `Saved with ${count} ${plural(count, "star")}.`,
    commentSaved: "Comment saved.",
  },
  share: {
    title: "Share the cellar",
    lead: "Everyone with the link can look around, mark a bottle as empty, rate and comment.",
    start: "Create a link for 24 hours",
    code: "QR code of the share link",
    link: "Link",
    copy: "Copy link",
    copied: "Copied.",
    copyYourself: "Copy the selected link.",
    end: (moment: string) => `It ends on ${moment}.`,
    stop: "End access now",
    confirmStop: "Sure? End access for everyone",
    stopped: "The link and all its guests have no access any more.",
  },
  welcome: {
    title: "Welcome",
    guest: "Are you a guest? Open the link or scan the QR code that you got.",
    ended: "Your access has ended",
    endedGuest: "Are you a guest? Ask for a new link or QR code.",
    email: "Email of the owner",
    send: "Send me a login link",
    sent: "Check your email",
    sentLead:
      "If the address is right, a login link is on its way. It works for 15 minutes.",
    back: "Welcome back",
    logIn: "Log in",
    oldLink: "This link is old",
    oldLinkLead: "A login link works once, for 15 minutes.",
    newLink: "Ask for a new one",
    join: "Have a look around, open something nice, and tell us what you think of it.",
    name: "Your name",
    comeIn: "Come in",
    shareEnded: "This link has ended",
    shareEndedLead: "Ask for a new link or QR code.",
  },
  mail: {
    subject: "Log in to the wine cellar",
    text: (link: string, minutes: number) =>
      `Open this link to log in:\n\n${link}\n\nIt works once, for ${minutes} minutes. If you did not ask for it, you can ignore this email.`,
  },
};
