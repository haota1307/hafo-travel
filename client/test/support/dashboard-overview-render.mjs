import { readFileSync } from "node:fs";
import { register } from "node:module";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const client = new URL("../../", import.meta.url);

register("./dashboard-overview-loader.mjs", import.meta.url);

const { DashboardLayoutProvider } =
  await import("../../features/dashboard/components/dashboard-layout-context.tsx");

export function renderOverview(
  Component,
  props,
  {
    locale = "vi",
    destinations = [],
    queryClient = new QueryClient(),
    now,
  } = {},
) {
  const messages = JSON.parse(
    readFileSync(new URL(`messages/${locale}.json`, client), "utf8"),
  );

  return renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale, messages, timeZone: "Asia/Ho_Chi_Minh", now },
      createElement(
        QueryClientProvider,
        { client: queryClient },
        createElement(
          DashboardLayoutProvider,
          { container: null, destinations, navigation: [] },
          createElement(Component, props),
        ),
      ),
    ),
  );
}
