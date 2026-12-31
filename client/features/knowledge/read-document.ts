export const maxContentLength = 60000;

export class ImportError extends Error {
  constructor(
    readonly code: "empty" | "tooLong" | "tooLarge" | "unsupported" | "invalid",
  ) {
    super(code);
  }
}

async function readDocx(bytes: Uint8Array) {
  const { unzipSync } = await import("fflate");
  const { DOMParser, onErrorStopParsing } = await import("@xmldom/xmldom");
  const part = "word/document.xml";
  const xml = unzipSync(bytes, {
    filter({ name, originalSize }) {
      if (name === part && originalSize > 5 * 1024 * 1024) {
        throw new ImportError("tooLarge");
      }

      return name === part;
    },
  })[part];

  if (!xml) {
    throw new ImportError("invalid");
  }

  const source = new TextDecoder("utf-8", { fatal: true }).decode(xml);

  if (source.includes("<!DOCTYPE")) {
    throw new ImportError("invalid");
  }

  const document = new DOMParser({
    onError: onErrorStopParsing,
  }).parseFromString(source, "application/xml");
  const paragraphs = document.getElementsByTagNameNS("*", "p");

  return Array.from(paragraphs, (paragraph) =>
    Array.from(
      paragraph.getElementsByTagNameNS("*", "t"),
      (run) => run.textContent,
    ).join(""),
  ).join("\n");
}

async function readPdf(bytes: Uint8Array) {
  const { getDocumentProxy, extractText } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes, { maxImageSize: 0, verbosity: 0 });

  try {
    if (pdf.numPages > 100) {
      throw new ImportError("tooLarge");
    }

    const { text } = await extractText(pdf);

    return text.join("\n\n");
  } finally {
    await pdf.loadingTask.destroy();
  }
}

async function readText(file: File) {
  switch (file.name.split(".").at(-1)?.toLowerCase()) {
    case "pdf":
      return readPdf(new Uint8Array(await file.arrayBuffer()));
    case "docx":
      return readDocx(new Uint8Array(await file.arrayBuffer()));
    case "md":
    case "markdown":
      return new TextDecoder("utf-8", { fatal: true }).decode(
        await file.arrayBuffer(),
      );
    default:
      throw new ImportError("unsupported");
  }
}

export async function readDocument(file: File) {
  if (file.size > 5 * 1024 * 1024) {
    throw new ImportError("tooLarge");
  }

  const content = (await readText(file)).replace(/\r\n?/g, "\n").trim();

  if (!content) {
    throw new ImportError("empty");
  }
  if (content.length > maxContentLength) {
    throw new ImportError("tooLong");
  }

  return {
    title: file.name
      .replace(/\.[^.]+$/, "")
      .trim()
      .slice(0, 200),
    content,
  };
}
