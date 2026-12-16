export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/navigation") {
    const { url } = await nextResolve("next/navigation.js", context);
    const source = `export * from ${JSON.stringify(url)}; export function useSearchParams() { return new URLSearchParams("status=confirmed"); }`;

    return {
      url: `data:text/javascript,${encodeURIComponent(source)}`,
      shortCircuit: true,
    };
  }

  return nextResolve(specifier, context);
}
