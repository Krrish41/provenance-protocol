/** Without a graphics processor some browsers let the main one do its work. That is far too slow for this. */
export function isDrawnInSoftware(context) {
  let name = context.getParameter(context.RENDERER);
  if (name === 'WebKit WebGL') { // the browsers that hide the real name there
    const info = context.getExtension('WEBGL_debug_renderer_info');
    if (info) name = context.getParameter(info.UNMASKED_RENDERER_WEBGL);
  }
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}
