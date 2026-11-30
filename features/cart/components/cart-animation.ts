/** 商品添加到购物车动画 */
export function animateProductToCart(source: HTMLElement, target: HTMLElement) {
  const sourceRect = source.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const ghost = source.cloneNode(true) as HTMLElement;
  const width = Math.min(118, Math.max(76, sourceRect.width * 0.32));
  const height = Math.min(76, Math.max(52, sourceRect.height * 0.42));
  ghost.className = `${source.className} cart-flight`;
  ghost.removeAttribute("data-product-visual");
  ghost.style.setProperty(
    "--flight-start-x",
    `${sourceRect.left + sourceRect.width / 2 - width / 2}px`
  );
  ghost.style.setProperty(
    "--flight-start-y",
    `${sourceRect.top + sourceRect.height / 2 - height / 2}px`
  );
  ghost.style.setProperty(
    "--flight-x",
    `${targetRect.left + targetRect.width / 2 - (sourceRect.left + sourceRect.width / 2)}px`
  );
  ghost.style.setProperty(
    "--flight-y",
    `${targetRect.top + targetRect.height / 2 - (sourceRect.top + sourceRect.height / 2)}px`
  );
  ghost.style.setProperty("--flight-width", `${width}px`);
  ghost.style.setProperty("--flight-height", `${height}px`);
  document.body.appendChild(ghost);
  window.requestAnimationFrame(() => ghost.classList.add("cart-flight--active"));
  window.setTimeout(() => ghost.remove(), 680);
}
