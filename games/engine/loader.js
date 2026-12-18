// Serve large Godot exports on static hosts that limit individual file sizes.
(() => {
  const files = {
    'index.wasm': {"parts": ["c63559a8cd62b090b7b1.bin", "0f82b940d80cc1997551.bin"], "size": 39514754, "type": "application/wasm"}
  };
  const engine = new URL('.', document.currentScript.src);
  const base = new URL('.', document.baseURI);
  if (window.godotPack) files['index.pck'] = window.godotPack;
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, options = {}) => {
    const url = new URL(input instanceof Request ? input.url : input, document.baseURI);
    const name = url.pathname.slice(base.pathname.length);
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || !Object.hasOwn(files, name)) {
      return originalFetch(input, options);
    }
    const {parts, size, type} = files[name];
    const signal = options.signal ?? (input instanceof Request ? input.signal : undefined);
    let index = 0;
    let reader;
    const compressed = new ReadableStream({
      async pull(controller) {
        while (index < parts.length || reader) {
          if (!reader) {
            const response = await originalFetch(new URL(parts[index++], name === 'index.wasm' ? engine : base), {signal});
            if (!response.ok) throw new Error('Game download failed: HTTP ' + response.status);
            reader = response.body.getReader();
          }
          const chunk = await reader.read();
          if (!chunk.done) {
            controller.enqueue(chunk.value);
            return;
          }
          reader.releaseLock();
          reader = undefined;
        }
        controller.close();
      },
      cancel(reason) { return reader?.cancel(reason); }
    });
    return new Response(compressed.pipeThrough(new DecompressionStream('gzip')), {
      headers: {'Content-Type': type, 'Content-Length': String(size)}
    });
  };
})();
