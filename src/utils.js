import { stringifyRequest } from "loader-utils";

function getDefaultFilename(filename) {
  if (typeof filename === "function") {
    return filename;
  }

  return filename.replace(/\.([a-z]+)(\?.+)?$/i, ".worker.$1$2");
}

function getDefaultChunkFilename(chunkFilename) {
  return chunkFilename.replace(/\.([a-z]+)(\?.+)?$/i, ".worker.$1$2");
}

function getExternalsType(compilerOptions) {
  // For webpack@4
  if (compilerOptions.output.libraryTarget) {
    return compilerOptions.output.libraryTarget;
  }

  // For webpack@5
  if (compilerOptions.externalsType) {
    return compilerOptions.externalsType;
  }

  if (compilerOptions.output.library) {
    return compilerOptions.output.library.type;
  }

  if (compilerOptions.output.module) {
    return "module";
  }

  return "var";
}

function workerGenerator(loaderContext, workerFilename, workerSource, options) {
  let workerConstructor;
  let workerOptions;

  if (typeof options.worker === "undefined") {
    workerConstructor = "Worker";
  } else if (typeof options.worker === "string") {
    workerConstructor = options.worker;
  } else {
    ({ type: workerConstructor, options: workerOptions } = options.worker);
  }
  if (options.forceInline === "url") {
    // A BLOB worker whose only code loads the emitted worker file: a page cannot start a worker from a script of
    // another origin (Worker() refuses it), but the worker can load that script — importScripts (classic) or import
    // (module, needs CORS). The file must be emitted: inline "fallback" (the default) keeps it.
    const InlineWorkerPath = stringifyRequest(
      loaderContext,
      `!!${require.resolve("./runtime/inline.js")}`
    );
    const isModule = workerOptions && workerOptions.type === "module";
    const loader = isModule
      ? '"import " + JSON.stringify(url) + ";"'
      : '"importScripts(" + JSON.stringify(url) + ");"';

    // A page whose workers cannot load scripts from that origin either (a VS Code webview: only the page reaches its
    // resource URLs) can hand over the script itself: self.__workerLoaderSource__(url) → source text, or undefined.
    return `import worker from ${InlineWorkerPath};
    export default function() {
      var url = new URL(__webpack_public_path__ + ${JSON.stringify(
        workerFilename
      )}, self.location.href).href;
      var source = typeof self.__workerLoaderSource__ === "function" ? self.__workerLoaderSource__(url) : undefined;
      return worker(source != null ? source : ${loader}, '${workerConstructor}', ${JSON.stringify(
      workerOptions
    )}, url);
}\n`;
  }

  if (options.forceInline) {
    const InlineWorkerPath = stringifyRequest(
      loaderContext,
      `!!${require.resolve("./runtime/inline.js")}`
    );

    return `import worker from ${InlineWorkerPath};
    export default function() {
      return worker(${JSON.stringify(
        workerSource
      )}, '${workerConstructor}', ${JSON.stringify(
      workerOptions
    )}, __webpack_public_path__ + ${JSON.stringify(workerFilename)});
}\n`;
  }

  return `export default function() {
    return new ${workerConstructor}(__webpack_public_path__ + ${JSON.stringify(
    workerFilename
  )}${workerOptions ? `, ${JSON.stringify(workerOptions)}` : ""});
}\n`;
}

// Matches only the last occurrence of sourceMappingURL
const innerRegex =
  /\s*[#@]\s*sourceMappingURL\s*=\s*(.*?(?=[\s'"]|\\n|\*\/|$)(?:\\n)?)\s*/;

/* eslint-disable prefer-template */
const sourceMappingURLRegex = RegExp(
  "(?:" +
    "/\\*" +
    "(?:\\s*\r?\n(?://)?)?" +
    "(?:" +
    innerRegex.source +
    ")" +
    "\\s*" +
    "\\*/" +
    "|" +
    "//(?:" +
    innerRegex.source +
    ")" +
    ")" +
    "\\s*"
);

const sourceURLWebpackRegex = RegExp(
  "\\/\\/#\\ssourceURL=webpack-internal:\\/\\/\\/(.*?)\\\\n"
);
/* eslint-enable prefer-template */

export {
  getDefaultFilename,
  getDefaultChunkFilename,
  getExternalsType,
  workerGenerator,
  sourceMappingURLRegex,
  sourceURLWebpackRegex,
};
