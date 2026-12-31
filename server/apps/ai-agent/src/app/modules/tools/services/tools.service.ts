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
} from '@common/interfaces/grpc/booking/v1/booking';
import { requestGrpcReadData } from '@common/utils/rpc.util';
import type { TurnBudget } from '@ai-agent/agent/services/open-ai.service';
import { KnowledgeService } from '@ai-agent/tools/services/knowledge.service';
import {
  passengerCounts,
  parseArguments,
  optionalDate,
  optionalInteger,
} from '@ai-agent/tools/tool-definitions';

export type Turn = {
  excerpts: number;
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

  async run(name: string, value: string, turn: Turn) {
    const args = parseArguments(name, value);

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
          throw new Error('Invalid preference');
        }

        turn.reply.preference = { id: randomUUID(), text };

        return { status: 'awaiting confirmation' };
      }
      case 'quote_departure':
        return this.quote(args, turn);
      case 'compare_group':
        return this.compare(args, turn);
      case 'search_tours':
        return this.search(args, turn);
      default:
        throw new Error('Unsupported tool');
    }
  }

  private async quote(
    args: Record<string, unknown>,
    { request, budget, reply }: Turn,
  ) {
    const selection =
      args.useSelection === true ? request.selection : undefined;
    const slug = selection?.slug ?? args.slug;
    const date = optionalDate(args.date);
    const departureId = selection?.departureId ?? args.departureId;

    if (
      typeof slug !== 'string' ||
      slug.length > TOUR_PAGE_LIMITS.slug ||
      !TOUR_SLUG_PATTERN.test(slug) ||
      (departureId != null && !isUUID(departureId, '4'))
    ) {
      throw new Error('Invalid departure');
    }

    const locale = request.locale;
    const { departures, guestAgeRules } = await requestGrpcReadData(
      this.catalog.getPublicTour,
      { slug, locale },
      budget.context,
    );
    const matches = departures.filter(
      (trip) =>
        (!departureId || departureId === trip.id) &&
        (!date || date === trip.departureDate),
    );

    if (matches.length !== 1) {
      reply.contact = !matches.length;

      return {
        ask: 'Choose a specific departure',
        departures: matches
          .slice(0, 3)
          .map(({ id, code, departureDate }) => ({ id, code, departureDate })),
      };
    }

    const trip = matches[0];
    let counts = passengerCounts(args, selection);

    if (args.ages != null) {
      if (
        !Array.isArray(args.ages) ||
        !args.ages.length ||
        args.ages.some((age) => optionalInteger(age, 0, 125) == null)
      ) {
        throw new Error('Invalid ages');
      }
      if (!guestAgeRules) {
        return { ask: 'Confirm numbers of adults, children and infants' };
      }

      const { childMinAge, adultMinAge } = guestAgeRules;
      counts = { adultCount: 0, childCount: 0, infantCount: 0 };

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

    const result = await requestGrpcReadData(
      this.catalog.quotePublicDeparture,
      { locale, slug, departureId: trip.id, ...counts },
      budget.context,
    );

    if (result.issue) {
      reply.quotes = reply.quotes.filter(
        (item) => item.departureId !== trip.id,
      );
      reply.contact = true;
    } else if (result.totalVnd != null) {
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

  private async compare(args: Record<string, unknown>, turn: Turn) {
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
    const filters = this.filters(args);
    const result = await requestGrpcReadData(
      this.catalog.listPublicTours,
      { locale, page: 1, filters },
      budget.context,
    );
    reply.tours = [];
    reply.quotes = [];
    let checked = 0;

    for (const { slug } of result.items.slice(0, 6)) {
      const { departures } = await requestGrpcReadData(
        this.catalog.getPublicTour,
        { locale, slug },
        budget.context,
      );

      for (const { id, departureDate } of departures) {
        if (
          (filters.departureFrom && departureDate < filters.departureFrom) ||
          (filters.departureTo && departureDate > filters.departureTo)
        ) {
          continue;
        }

        const quote = await requestGrpcReadData(
          this.catalog.quotePublicDeparture,
          { locale, slug, departureId: id, ...counts },
          budget.context,
        );
        checked++;

        if (!quote.issue && quote.totalVnd != null && quote.totalVnd <= total) {
          reply.quotes.push(quote);
        }
        if (reply.quotes.length === 3 || checked === 12) {
          break;
        }
      }

      if (reply.quotes.length === 3 || checked === 12) {
        break;
      }
    }

    if (!reply.quotes.length) {
      throw new Error('No verified quote within budget');
    }

    return { checked, quotes: reply.quotes };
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
      throw new Error('Invalid search');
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
      availableOnly: true,
    };
  }

  private async search(
    args: Record<string, unknown>,
    { request, budget, reply }: Turn,
  ) {
    const filters = this.filters(args);
    const result = await requestGrpcReadData(
      this.catalog.listPublicTours,
      { locale: request.locale, page: 1, filters },
      budget.context,
    );
    reply.quotes = [];
    reply.tours = result.items
      .filter((item) => item.publicPath)
      .slice(0, 3)
      .map((item) => ({
        title: item.title.join(' '),
        path: item.publicPath ?? '',
        slug: item.slug,
        fromPriceVnd: item.fromPriceVnd,
        departureDate: item.departureDate,
        departureId: item.departureId,
      }));

    if (!reply.tours.length) {
      reply.contact = true;
    }

    return reply.tours;
  }
}
