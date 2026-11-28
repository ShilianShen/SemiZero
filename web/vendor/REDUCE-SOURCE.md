# REDUCE WebAssembly provenance

Engine banner: REDUCE CSL revision 6496, 27 January 2023.

The WebAssembly binary and generated JavaScript were obtained from the [WebREDUCE developer repository](https://github.com/kungfooman/WebREDUCE). The [official Web REDUCE documentation](https://reduce-algebra.sourceforge.io/web-reduce/about.php@start.html) identifies this developer project as part of the browser integration work.

The original REDUCE sources and Emscripten build instructions are in [the REDUCE repository](https://github.com/reduce-algebra/reduce-algebra/tree/master/csl/new-embedded/for-emscripten), with historical revision 6496 available from [the official SVN history](https://sourceforge.net/p/reduce-algebra/code/6496/tree/). The BSD-style REDUCE redistribution notice is retained in LICENSE.reduce and embedded in the standalone application.

Modifications to the generated JavaScript: removed demo plotting and JavaScript evaluation hooks, retained the generated Emscripten runtime, and wrapped its input handler in a factory. No WebAssembly instructions were modified.

Binary SHA-256: `ca62d13a1fa50901e991d73a3aa3df3565cb58512c5c040b3640675744c5c224`.

The WebAssembly build also links CRlibm. Its GNU LGPL notice and the accompanying GPL notice are retained in LICENSE.crlibm. The CRlibm sources are part of the same official REDUCE source distribution under `libraries/crlibm/`; the upstream `README.Reduce` describes the modifications. Emscripten and musl notices are retained in LICENSE.emscripten and LICENSE.musl. All these notices are embedded in index.html.

To rebuild or replace the library, obtain REDUCE's corresponding source revision, modify `libraries/crlibm/`, and rebuild the WebAssembly target following `csl/new-embedded/for-emscripten/README` and its Makefile. Replace `reduce.wasm` and its matching runtime in this directory, then run `python3 build_standalone.py`. The REDUCE sources, build scripts, CRlibm sources, and browser glue are available from the linked upstream source distributions; SemiZero's own bridge and REDUCE procedures are supplied in this repository.
