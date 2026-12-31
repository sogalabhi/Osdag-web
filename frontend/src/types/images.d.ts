// Vite turns an imported image into its URL. `vite/client` declares the lower-case extensions.
declare module "*.PNG" {
  const url: string;
  export default url;
}
