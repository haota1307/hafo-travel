type SaveInput<Locale, Page> = {
  locale: Locale;
  version: number;
  page: Page;
  publish: boolean;
};

type Entry<Page> = {
  page: Page;
  version: number;
  past: Page[];
  future: Page[];
  dirty: boolean;
  publishing: boolean;
  error?: "conflict" | "saveFailed" | "pageTooLarge";
  failedPublish?: boolean;
  timer?: ReturnType<typeof setTimeout>;
  request?: Promise<boolean>;
};

export class DraftSession<Locale, Page extends object> {
  private entries = new Map<Locale, Entry<Page>>();
  private revision = 0;
  private listeners = new Set<() => void>();
  private active = true;

  constructor(
    private readonly write: (
      input: SaveInput<Locale, Page>,
    ) => Promise<{ version: number }>,
    private readonly errorStatus: (error: unknown) => number | undefined,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);

    return () => this.listeners.delete(listener);
  };

  snapshot = () => this.revision;

  private notify() {
    this.revision++;
    this.listeners.forEach((listener) => listener());
  }

  read(locale: Locale) {
    return this.entries.get(locale);
  }

  get hasUnsaved() {
    return [...this.entries.values()].some(
      (entry) => entry.dirty || entry.request || entry.publishing,
    );
  }

  private ensure(locale: Locale, page: Page, version: number) {
    let entry = this.entries.get(locale);

    if (!entry) {
      entry = {
        page,
        version,
        past: [],
        future: [],
        dirty: false,
        publishing: false,
      };
      this.entries.set(locale, entry);
    }

    return entry;
  }

  edit(locale: Locale, base: Page, version: number, next: Page) {
    const entry = this.ensure(locale, base, version);

    if (entry.publishing || entry.page === next) {
      return;
    }

    entry.past = [...entry.past.slice(-79), entry.page];
    entry.future = [];
    this.setPage(locale, entry, next);
  }

  history(locale: Locale, direction: "past" | "future") {
    const entry = this.read(locale);
    const next = entry?.[direction].at(-1);

    if (!entry || !next || entry.publishing) {
      return;
    }

    entry[direction].pop();
    entry[direction === "past" ? "future" : "past"].push(entry.page);
    this.setPage(locale, entry, next);
  }

  private setPage(locale: Locale, entry: Entry<Page>, next: Page) {
    entry.page = next;
    entry.dirty = true;

    if (entry.error === "pageTooLarge") {
      entry.error = undefined;
    }

    entry.failedPublish = false;
    this.schedule(locale, entry);
    this.notify();
  }

  private schedule(locale: Locale, entry: Entry<Page>) {
    clearTimeout(entry.timer);

    if (
      this.active &&
      entry.dirty &&
      !entry.error &&
      !entry.publishing &&
      !entry.request
    ) {
      entry.timer = setTimeout(
        () => void this.send(locale, entry, false),
        1000,
      );
    }
  }

  private send(
    locale: Locale,
    entry: Entry<Page>,
    publish: boolean,
  ): Promise<boolean> {
    clearTimeout(entry.timer);

    if (entry.request) {
      return entry.request;
    }

    const { page, version } = entry;
    const request = this.write({ locale, version, page, publish })
      .then((saved) => {
        entry.version = saved.version;
        entry.dirty = entry.page !== page;
        entry.error = undefined;
        entry.failedPublish = false;

        return true;
      })
      .catch((error: unknown) => {
        const status = this.errorStatus(error);
        entry.error =
          status === 409
            ? "conflict"
            : status === 413
              ? "pageTooLarge"
              : "saveFailed";
        entry.failedPublish = publish;

        return false;
      })
      .finally(() => {
        entry.request = undefined;
        this.schedule(locale, entry);
        this.notify();
      });
    entry.request = request;
    this.notify();

    return request;
  }

  async publish(locale: Locale, base: Page, version: number) {
    const entry = this.ensure(locale, base, version);

    if (entry.error === "conflict" || entry.publishing) {
      return false;
    }

    clearTimeout(entry.timer);
    entry.publishing = true;
    this.notify();

    try {
      if (entry.request && !(await entry.request)) {
        return false;
      }

      return await this.send(locale, entry, true);
    } finally {
      entry.publishing = false;
      this.notify();
    }
  }

  retry(locale: Locale) {
    const entry = this.read(locale);

    if (entry?.error === "saveFailed") {
      entry.error = undefined;

      if (entry.dirty) {
        void this.send(locale, entry, false);
      }

      this.notify();
    }
  }

  reset(locale: Locale) {
    clearTimeout(this.read(locale)?.timer);
    this.entries.delete(locale);
    this.notify();
  }

  setActive(active: boolean) {
    this.active = active;

    for (const [locale, entry] of this.entries) {
      this.schedule(locale, entry);
    }
  }
}
