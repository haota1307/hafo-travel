import { MAX_ONLINE_BOOKING_GUESTS } from '@common/constants/booking.constants';
import { updateTrip, type TripState } from '@ai-agent/agent/domain/trip-state';
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { isUUID } from 'class-validator';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import {
  TOUR_SLUG_PATTERN,
  TOUR_PAGE_LIMITS,
} from '@common/constants/tour.constants';
import type {
  AssistantReply,
  AssistantRequest,
} from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import {
  CATALOG_SERVICE_NAME,
  type CatalogServiceClient,
  type PublicDepartureQuoteRequest,
  type TourProfile,
} from '@common/interfaces/grpc/booking/v1/booking';
import { requestGrpcReadData } from '@common/utils/rpc.util';
import type { TurnBudget } from '@ai-agent/agent/services/open-ai.service';
import { KnowledgeService } from '@ai-agent/tools/services/knowledge.service';
import {
  InvalidArguments,
  passengerCounts,
  optionalDate,
  optionalInteger,
} from '@ai-agent/tools/tool-definitions';

function normalizeActivity(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function activities(value: unknown) {
  if (value == null) {
    return [];
  }
  if (
    !Array.isArray(value) ||
    value.length > 6 ||
    value.some((term) => typeof term !== 'string' || term.length > 64)
  ) {
    throw new InvalidArguments('Invalid activities');
  }

  return [
    ...new Set(value.map(normalizeActivity).filter((term) => term.length >= 2)),
  ];
}

type Criteria = TripState['needs'] & { interests: string[]; avoid: string[] };

export type Turn = {
  excerpts: number;
  state: TripState;
  request: AssistantRequest;
  reply: AssistantReply;
  budget: TurnBudget;
};

@Injectable()
export class ToolsService implements OnModuleInit {
  private catalog!: CatalogServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE) private readonly booking: ClientGrpc,
    private readonly knowledge: KnowledgeService,
  ) {}

  onModuleInit() {
    this.catalog =
      this.booking.getService<CatalogServiceClient>(CATALOG_SERVICE_NAME);
  }

  async run(name: string, args: Record<string, unknown>, turn: Turn) {
    if (name === 'search_tours' || name === 'compare_group') {
      const next = structuredClone(turn.state);
      this.filters(args);
      passengerCounts(args);
      optionalInteger(args.maxTotal, 0, Number.MAX_SAFE_INTEGER);

      if (
        (args.preference != null &&
          (typeof args.preference !== 'string' ||
            args.preference.length > 256)) ||
        (args.sort != null &&
          args.sort !== 'soonest' &&
          args.sort !== 'price-asc')
      ) {
        throw new InvalidArguments('Invalid criteria');
      }

      const interests = activities(args.interests);
      const avoid = activities(args.avoid);

      updateTrip(next, args);
      const values = next.needs;
      this.filters(values);
      passengerCounts(values);
      optionalInteger(values.maxTotal, 0, Number.MAX_SAFE_INTEGER);
      Object.assign(turn.state, next);

      if (args.newTrip === true || !args.clarifyOnly) {
        turn.reply.comparison = undefined;
      }
      if (args.newTrip === true) {
        turn.reply.tours = [];
        turn.reply.quotes = [];
      }
      if (args.clarifyOnly === true) {
        return { needs: values };
      }

      const criteria = {
        ...values,
        interests,
        avoid,
      };

      return name === 'compare_group' || values.maxTotal != null
        ? this.compare(criteria, turn)
        : this.search(criteria, turn);
    }

    if (name === 'compare_tours') {
      return this.compareChoices(args, turn);
    }

    const position = optionalInteger(args.position, 1, 3);

    if (position) {
      const choice = turn.state.choices.at(position - 1);

      if (!choice) {
        return { ask: 'Which tour do you mean?' };
      }

      args.slug = choice.slug;
      args.useSelection = false;
      args.departureId = args.date ? undefined : choice.departureId;
    }

    if (
      (name === 'quote_departure' || name === 'retrieve_knowledge') &&
      args.q != null &&
      !position &&
      !args.useSelection
    ) {
      const date = optionalDate(args.date);
      const filters = this.filters({
        q: args.q,
        departureFrom: date,
        departureTo: date,
      });

      if (!filters.q?.trim()) {
        throw new InvalidArguments('Missing destination');
      }

      const { items, total } = await requestGrpcReadData(
        this.catalog.listPublicTours,
        {
          locale: turn.request.locale,
          page: 1,
          filters: { ...filters, availableOnly: false },
        },
        turn.budget.context,
      );

      if (total !== 1 || items.length !== 1 || !items[0].publicPath) {
        return {
          ask: total
            ? 'Choose a specific tour'
            : 'No matching tour for these filters',
          titles: items.slice(0, 3).map((item) => item.title.join(' ')),
        };
      }

      args.slug = items[0].slug;
    }

    switch (name) {
      case 'retrieve_knowledge':
        return this.knowledge.retrieve(args, turn);
      case 'suggest_preference': {
        const { text } = args;

        if (
          !turn.request.userId ||
          typeof text !== 'string' ||
          !/^\p{L}[\p{L}\p{M} '-]{2,79}$/u.test(text) ||
          !turn.request.message.toLowerCase().includes(text.toLowerCase()) ||
          /giá|ngân sách|người lớn|trẻ em|em bé|chỗ|price|seats|adults|children|budget/i.test(
            text,
          )
        ) {
          throw new InvalidArguments('Invalid preference');
        }

        turn.reply.preference = { id: randomUUID(), text };

        return { status: 'awaiting confirmation' };
      }
      case 'quote_departure':
        for (const key of [
          'adultCount',
          'childCount',
          'infantCount',
        ] as const) {
          if (args.useSelection !== true && args.ages == null) {
            args[key] ??= turn.state.needs[key];
          }
        }

        return this.quote(args, turn);
      default:
        throw new Error('Unsupported tool');
    }
  }

  private async quote(
    args: Record<string, unknown>,
    { request, budget, reply, state }: Turn,
  ) {
    const selection =
      args.useSelection === true ? request.selection : undefined;
    const slug = selection?.slug ?? args.slug;
    const date = optionalDate(args.date);
    const departureId =
      args.departureId ?? (date ? undefined : selection?.departureId);
    const code =
      typeof departureId === 'string' && /^KH-\d{1,12}$/i.test(departureId)
        ? departureId.toUpperCase()
        : undefined;

    if (
      typeof slug !== 'string' ||
      slug.length > TOUR_PAGE_LIMITS.slug ||
      !TOUR_SLUG_PATTERN.test(slug) ||
      (departureId != null && !code && !isUUID(departureId, '4'))
    ) {
      throw new InvalidArguments('Invalid departure');
    }

    const locale = request.locale;
    let counts = passengerCounts(args, selection);

    if (
      typeof departureId === 'string' &&
      !code &&
      !date &&
      args.ages == null &&
      counts?.adultCount
    ) {
      updateTrip(state, counts);

      return this.verifiedQuote(
        { locale, slug, departureId, ...counts },
        budget,
        reply,
      );
    }

    const { departures, guestAgeRules } = await requestGrpcReadData(
      this.catalog.getPublicTour,
      { slug, locale },
      budget.context,
    );
    const matches = departures.filter(
      (trip) =>
        (code ? code === trip.code : !departureId || departureId === trip.id) &&
        (!date || date === trip.departureDate),
    );

    if (matches.length !== 1) {
      reply.contact = !matches.length;

      return {
        ask: matches.length
          ? 'Choose a specific departure'
          : 'No matching departure',
        departures: matches
          .slice(0, 3)
          .map(({ id, code, departureDate }) => ({ id, code, departureDate })),
      };
    }

    const trip = matches[0];

    if (args.ages != null) {
      if (
        !Array.isArray(args.ages) ||
        !args.ages.length ||
        args.ages.some((age) => optionalInteger(age, 0, 125) == null)
      ) {
        throw new InvalidArguments('Invalid ages');
      }
      if (!guestAgeRules) {
        return { ask: 'Confirm numbers of adults, children and infants' };
      }

      const { childMinAge, adultMinAge } = guestAgeRules;
      counts = {
        adultCount: optionalInteger(args.adultCount, 0, 2147483647) ?? 0,
        childCount: 0,
        infantCount: 0,
      };

      for (const age of args.ages) {
        counts[
          age >= adultMinAge
            ? 'adultCount'
            : age >= childMinAge
              ? 'childCount'
              : 'infantCount'
        ]++;
      }
    }
    if (!counts || !counts.adultCount) {
      return {
        ask: 'Confirm counts with at least one adult',
        guestAgeRules,
        remainingSeats: trip.remainingSeats,
      };
    }

    updateTrip(state, counts);

    return this.verifiedQuote(
      { locale, slug, departureId: trip.id, ...counts },
      budget,
      reply,
    );
  }

  private async verifiedQuote(
    query: PublicDepartureQuoteRequest,
    budget: TurnBudget,
    reply: AssistantReply,
  ) {
    const result = await requestGrpcReadData(
      this.catalog.quotePublicDeparture,
      query,
      budget.context,
    );

    if (result.issue || result.totalVnd == null) {
      reply.quotes = reply.quotes.filter(
        (item) => item.departureId !== query.departureId,
      );
      reply.contact = true;
      const vi = query.locale === 'vi';
      const seats = result.remainingSeats;
      const insufficient =
        seats != null &&
        seats < query.adultCount + query.childCount + query.infantCount;
      const availability =
        seats == null
          ? ''
          : vi
            ? `Chuyến này còn ${seats} chỗ${insufficient ? ', không đủ cho đoàn' : ''}. `
            : `Seats remaining: ${seats}${insufficient ? ', not enough for your group' : ''}. `;
      const large = result.issue === 'largeGroup';
      const reason = large
        ? vi
          ? `Đoàn trên ${MAX_ONLINE_BOOKING_GUESTS} khách cần báo giá riêng.`
          : `Groups over ${MAX_ONLINE_BOOKING_GUESTS} need a separate quote.`
        : vi
          ? 'Chưa thể xác nhận tổng giá chuyến này.'
          : 'The total for this departure is unavailable.';
      reply.text =
        availability +
        reason +
        (vi
          ? ' Vui lòng liên hệ nhân viên để được hỗ trợ.'
          : ' Please contact us for assistance.');

      return { issue: result.issue ?? 'missingTotal' };
    } else {
      reply.tours = [];
      reply.quotes = [
        result,
        ...reply.quotes.filter(
          (item) => item.departureId !== result.departureId,
        ),
      ].slice(0, 3);
    }

    return result;
  }

  private async compareChoices(
    args: Record<string, unknown>,
    { state, budget, request, reply }: Turn,
  ) {
    const { positions } = args;

    if (
      !Array.isArray(positions) ||
      positions.length < 2 ||
      positions.length > 3 ||
      new Set(positions).size !== positions.length
    ) {
      throw new InvalidArguments('Choose two or three different cards');
    }

    const choices = positions.map((value) => {
      const position = optionalInteger(value, 1, state.choices.length);

      if (!position) {
        throw new InvalidArguments('Unknown card');
      }

      return state.choices[position - 1];
    });
    const counts = passengerCounts(args, state.needs);
    const locale = request.locale;
    const { items: profiles } = await requestGrpcReadData(
      this.catalog.getTourProfiles,
      { locale, choices, party: counts?.adultCount ? counts : undefined },
      budget.context,
    );

    if (
      profiles.length !== choices.length ||
      profiles.some((item, index) => item.slug !== choices[index].slug)
    ) {
      return {
        issue:
          'One or more tours are no longer published. Ask to refresh the list.',
      };
    }

    const items = profiles.map((profile, index) => {
      const {
        title,
        path,
        durationDays,
        averageRating,
        reviewCount,
        highlights,
        departure,
      } = profile;
      const { departureId } = choices[index];
      const current =
        departureId && departure?.id === departureId ? departure : undefined;
      const unavailable =
        profile.issue === 'unavailableDeparture' || (departureId && !current);

      return {
        position: positions[index] as number,
        title,
        path,
        durationDays,
        averageRating: reviewCount ? averageRating : undefined,
        reviewCount,
        highlight: highlights[0]?.slice(0, 180),
        departureDate: unavailable ? undefined : current?.departureDate,
        priceVnd: unavailable ? undefined : current?.priceVnd,
        remainingSeats: unavailable ? undefined : current?.remainingSeats,
        totalVnd:
          !current || !counts?.adultCount || profile.issue
            ? undefined
            : profile.totalVnd,
        issue: unavailable ? 'unavailableDeparture' : profile.issue,
      };
    });

    if (counts?.adultCount) {
      updateTrip(state, counts);
    }

    reply.comparison = { items };

    return {
      counts,
      items: items.map((item, index) => ({
        ...item,
        path: undefined,
        more: profiles[index].highlights
          .slice(1, 3)
          .map((line) => line.slice(0, 150)),
      })),
    };
  }

  private async rank<T extends { slug: string }>(
    items: T[],
    args: Criteria,
    turn: Turn,
  ) {
    const { interests, avoid } = args;
    const profiles = new Map<string, TourProfile>();

    if (items.length && (interests.length || avoid.length || args.preference)) {
      const result = await requestGrpcReadData(
        this.catalog.getTourProfiles,
        {
          locale: turn.request.locale,
          choices: [...new Set(items.map((item) => item.slug))].map((slug) => ({
            slug,
          })),
        },
        turn.budget.context,
      );

      for (const profile of result.items) {
        profiles.set(profile.slug, profile);
      }
    }

    const ranked = items.map((item) => {
      const profile = profiles.get(item.slug);
      const lines = (profile?.highlights ?? []).map((line) => {
        const text = ' ' + normalizeActivity(line) + ' ';
        const match = (term: string) => text.includes(' ' + term + ' ');

        return {
          line,
          likes: interests.filter(match),
          dislikes: avoid.filter(match),
        };
      });
      const score =
        new Set(lines.flatMap((line) => line.likes)).size -
        new Set(lines.flatMap((line) => line.dislikes)).size;
      const highlights = lines
        .sort(
          (a, b) =>
            b.likes.length +
            b.dislikes.length -
            a.likes.length -
            a.dislikes.length,
        )
        .slice(0, 2)
        .map(({ line }) => line.slice(0, 180));

      return {
        item,
        score,
        highlights: highlights.length ? highlights : undefined,
      };
    });

    if (!args.sort) {
      ranked.sort((a, b) => b.score - a.score);
    }

    return ranked.slice(0, 3);
  }

  private async compare(args: Criteria, turn: Turn) {
    const counts = passengerCounts(args);
    const total = optionalInteger(args.maxTotal, 0, Number.MAX_SAFE_INTEGER);

    if (!counts?.adultCount || total === undefined) {
      return { ask: 'Confirm party counts and total budget' };
    }

    const {
      request: { locale },
      budget,
      reply,
    } = turn;

    if (
      counts.adultCount + counts.childCount + counts.infantCount >
      MAX_ONLINE_BOOKING_GUESTS
    ) {
      reply.contact = true;

      return { issue: 'largeGroup' };
    }

    const { quotes } = await requestGrpcReadData(
      this.catalog.compareGroupTours,
      { locale, filters: this.filters(args), ...counts, maxTotal: total },
      budget.context,
    );

    const ranked = await this.rank(quotes, args, turn);

    reply.tours = [];
    reply.quotes = ranked.map(({ item }) => item);
    reply.contact = !quotes.length;

    return quotes.length
      ? {
          quotes: ranked.map(
            ({
              highlights,
              item: {
                title,
                slug,
                departureCode,
                departureDate,
                totalVnd,
                remainingSeats,
              },
            }) => ({
              highlights,
              title,
              slug,
              departureCode,
              departureDate,
              totalVnd,
              remainingSeats,
            }),
          ),
        }
      : { issue: 'noMatch', ask: 'Ask before relaxing any constraint' };
  }

  private filters(args: Record<string, unknown>) {
    const { q } = args;
    const departureFrom = optionalDate(args.departureFrom);
    const departureTo = optionalDate(args.departureTo);

    if (
      (q != null &&
        (typeof q !== 'string' || q.length > TOUR_PAGE_LIMITS.title)) ||
      (departureTo && departureFrom && departureTo < departureFrom)
    ) {
      throw new InvalidArguments('Invalid search');
    }

    return {
      destinationIds: [],
      featuredSlugs: [],
      q: q ?? undefined,
      departureFrom,
      departureTo,
      durationDays: optionalInteger(
        args.durationDays,
        1,
        TOUR_PAGE_LIMITS.durationDays,
      ),
      maxPrice: optionalInteger(args.maxPrice),
      sort:
        args.sort === 'soonest' || args.sort === 'price-asc'
          ? args.sort
          : undefined,
      availableOnly: true,
    };
  }

  private async search(args: Criteria, turn: Turn) {
    const { request, budget, reply } = turn;
    const filters = this.filters(args);
    const result = await requestGrpcReadData(
      this.catalog.listPublicTours,
      { locale: request.locale, page: 1, filters },
      budget.context,
    );
    const ranked = await this.rank(
      result.items.filter((item) => item.publicPath).slice(0, 12),
      args,
      turn,
    );

    reply.quotes = [];
    reply.tours = ranked.map(({ item }) => ({
      title: item.title.join(' '),
      path: item.publicPath ?? '',
      slug: item.slug,
      fromPriceVnd: item.fromPriceVnd,
      departureDate: item.departureDate,
      departureId: item.departureId,
    }));

    if (!reply.tours.length) {
      reply.contact = true;

      return {
        issue: 'noAvailableDeparture',
        message:
          'No available departure matches these filters. No current starting price. The tour may still be published.',
      };
    }

    return reply.tours.map(
      ({ title, slug, fromPriceVnd, departureDate }, index) => ({
        highlights: ranked[index].highlights,
        title,
        slug,
        fromPriceVnd,
        departureDate,
      }),
    );
  }
}
