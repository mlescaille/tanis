/// <reference types="vite/client" />

declare module "oxigraph/web.js" {
  export * from "oxigraph/web";
  export { default } from "oxigraph/web";
}

declare module "oxigraph/web_bg.wasm?url" {
  const src: string;
  export default src;
}
