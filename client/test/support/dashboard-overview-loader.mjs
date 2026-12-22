import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const client = new URL("../../", import.meta.url);

export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/image") {
    const { url } = await nextResolve("next/image.js", context);
    const source = `import image from ${JSON.stringify(url)}; export default image.default;`;

    return {
      url: `data:text/javascript,${encodeURIComponent(source)}`,
      shortCircuit: true,
    };
  }

  let source;

  if (specifier.startsWith("@/")) {
    source = new URL(specifier.slice(2), client);
  } else if (
    specifier.startsWith(".") &&
    context.parentURL?.startsWith(client.href)
  ) {
    source = new URL(specifier, context.parentURL);
  }

  if (source) {
    for (const extension of [".ts", ".tsx"]) {
      const candidate = new URL(source.href + extension);

      if (existsSync(candidate)) {
        return nextResolve(candidate.href, context);
      }
    }
  }

  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (
      specifier.startsWith("next/") &&
      error.code === "ERR_MODULE_NOT_FOUND"
    ) {
      return nextResolve(specifier + ".js", context);
    }

    throw error;
  }
}

export function load(url, context, nextLoad) {
  if (url.startsWith(client.href) && url.endsWith(".json")) {
    return {
      format: "json",
      source: readFileSync(new URL(url), "utf8"),
      shortCircuit: true,
    };
  }

  if (url.startsWith(client.href) && /\.tsx?$/.test(url)) {
    const { outputText } = ts.transpileModule(
      readFileSync(new URL(url), "utf8"),
      {
        fileName: fileURLToPath(url),
        compilerOptions: {
          target: ts.ScriptTarget.ES2022,
          module: ts.ModuleKind.ESNext,
          jsx: ts.JsxEmit.ReactJSX,
        },
      },
    );

    return { format: "module", source: outputText, shortCircuit: true };
  }

  return nextLoad(url, context);
}
