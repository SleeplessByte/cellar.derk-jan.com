type NetlifyLocals = import("@astrojs/netlify").NetlifyLocals;

declare namespace App {
  interface Locals extends NetlifyLocals {
    visitor?: import("./server/visitors").Visitor;
    lang: import("./i18n").Lang;
  }
}
