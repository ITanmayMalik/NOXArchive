// Sizes follow the screen: fixed pixel values become rem, and the root size grows with the screen's width.
// Hairlines (4px and under) and the parts listed in `skip`, which are laid out in pixels by code, stay as written.
export default function fluidUnits({ skip } = {}) {
  return {
    postcssPlugin: 'fluid-units',
    Declaration(decl) {
      if (decl.fluid || !decl.value.includes('px') || decl.value.includes('url(')) return;
      if (skip && skip.test(decl.parent.selector || '')) return;
      decl.fluid = true;
      decl.value = decl.value.replace(/(\d*\.?\d+)px/g, (all, n) => (+n > 4 ? +(n / 16).toFixed(4) + 'rem' : all));
    },
  };
}
fluidUnits.postcss = true;
