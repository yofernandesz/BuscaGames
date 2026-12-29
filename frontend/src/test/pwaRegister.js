// O módulo virtual do vite-plugin-pwa só existe no build; os testes não registram Service Worker.
export const registerSW = () => () => {};
