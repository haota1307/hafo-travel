import { requestNavigation } from "@/hooks/use-unsaved-navigation";
import {
  CalendarCheck,
  CalendarClock,
  CreditCard,
  Headset,
  KeyRound,
  Link2,
  MessageSquareText,
  Star,
  TriangleAlert,
  UserCheck,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale, type useTranslations } from "next-intl";
import { customerBookingsQueryKeys } from "@/features/customer-bookings/customer-bookings.queries";
import { useRouter } from "@/i18n/navigation";
import { formatDateTime, formatDateOnly } from "@/lib/format-date-time";
import type { NotificationItem } from "./notifications.schema";

export function useNotificationNavigation(userId: string) {
  const client = useQueryClient();
  const locale = useLocale();
  const router = useRouter();

  return async (item: NotificationItem) => {
    if (item.type === "TOUR_REVIEW_INVITATION") {
      await client.invalidateQueries({
        queryKey: customerBookingsQueryKeys.detail(
          userId,
          locale,
          item.target.id,
        ),
      });
    }

    requestNavigation(() => router.push(notificationHref(item)));
  };
}

export function notificationHref(item: NotificationItem) {
  const { target, data } = item;

  if (item.type === "REFUND_RECORDED" || item.type === "REFUND_VOIDED") {
    return (
      "/account/bookings/" +
      target.id +
      (item.type === "REFUND_RECORDED"
        ? "#refund-" + item.data.refundCode
        : "#customer-refund-history")
    );
  }

  switch (target.kind) {
    case "SAGA":
      return "/dashboard/sagas?record=" + target.id;
    case "TRANSACTION":
      return "/dashboard/transactions?record=" + target.id;
    case "BOOKING_ADJUSTMENT":
    case "BOOKING_REFUND":
      return "/dashboard/bookings?record=" + target.id + "&mode=payments";
    case "CUSTOMER_MEETING":
      return "/account/bookings/" + target.id + "#itinerary";
    case "DEPARTURE":
      return "/dashboard/departure-operations?record=" + target.id;
    case "DEPARTURE_TASK":
    case "DEPARTURE_FINANCIAL_TASK":
      return (
        "/dashboard/departure-operations?record=" +
        target.id +
        "&mode=tasks&task=" +
        ("taskId" in data ? data.taskId : "")
      );
    case "CUSTOMER_DEPARTURE_CANCELLATION":
      return (
        "/account/bookings/" +
        target.id +
        "#cancelled-" +
        ("departureId" in data ? data.departureId : "")
      );
    case "CANCELLATION_CASE":
      return (
        "/dashboard/departure-operations?record=" +
        target.id +
        "&mode=cases&booking=" +
        ("bookingId" in data ? data.bookingId : "")
      );
    case "BOOKING":
      return "/dashboard/bookings?record=" + target.id;
    case "BOOKING_CANCELLATION":
    case "BOOKING_DEPARTURE":
      return (
        "/dashboard/bookings?record=" +
        target.id +
        "&mode=customer-requests&request=" +
        ("requestId" in data ? data.requestId : "")
      );
    case "CUSTOMER_PAYMENT":
      return `/account/bookings/${target.id}#payment`;
    case "CUSTOMER":
      return `/dashboard/customers?record=${target.id}`;
    case "INQUIRY":
      return `/dashboard/inquiries?record=${target.id}`;
    case "CUSTOMER_BOOKING":
      return `/account/bookings/${target.id}${item.type === "TOUR_REVIEW_INVITATION" ? "#review" : ""}`;
    case "ACCOUNT":
      return "/account";
  }
}

export function notificationContent(
  item: NotificationItem,
  t: ReturnType<typeof useTranslations<"notifications">>,
  locale: string,
) {
  switch (item.type) {
    case "SAGA_INTERVENTION_REQUIRED":
      return {
        Icon: TriangleAlert,
        title: t("types.SAGA_INTERVENTION_REQUIRED"),
        description: t(
          item.data.action === "verify" ? "sagaVerify" : "sagaRetry",
          {
            id: item.target.id,
          },
        ),
      };
    case "TOUR_REVIEW_INVITATION":
      return {
        Icon: Star,
        title: t("types.TOUR_REVIEW_INVITATION"),
        description: t("bookingNumber", { code: item.data.bookingCode }),
      };
    case "TRANSACTION_RECONCILIATION_REQUIRED":
      return {
        Icon: CreditCard,
        title: t("types.TRANSACTION_RECONCILIATION_REQUIRED"),
        description: t("reconciliation", {
          amount: Number(item.data.amountVnd),
        }),
      };
    case "PAYMENT_ADJUSTMENT_REQUIRED":
    case "REFUND_REQUIRED":
      return {
        Icon: CreditCard,
        title: t(`types.${item.type}`),
        description: t("bookingNumber", { code: item.data.bookingCode }),
      };
    case "REFUND_RECORDED":
    case "REFUND_VOIDED":
      return {
        Icon: CreditCard,
        title: t(`types.${item.type}`),
        description: t(
          item.type === "REFUND_RECORDED"
            ? "refundReceipt"
            : "refundCorrection",
          {
            code: item.data.bookingCode,
            refund: item.data.refundCode,
            amount: Number(item.data.amountVnd),
          },
        ),
      };
    case "DEPARTURE_ITINERARY_CHANGED":
      return {
        Icon: CalendarCheck,
        title: t("types.DEPARTURE_ITINERARY_CHANGED"),
        description: t("bookingNumber", { code: item.data.bookingCode }),
      };
    case "DEPARTURE_REMINDER":
    case "DEPARTURE_MEETING_CHANGED":
      return {
        Icon: CalendarClock,
        title: t(`types.${item.type}`),
        description: t("meeting", {
          code: item.data.bookingCode,
          date: formatDateOnly(item.data.meetingDate),
          time: item.data.meetingTime,
          location:
            (locale === "en" && item.data.locationNameEn) ||
            item.data.locationName,
        }),
      };
    case "DEPARTURE_ASSIGNED":
      return {
        Icon: UserCheck,
        title: t("types.DEPARTURE_ASSIGNED"),
        description: t("departureNumber", { code: item.data.departureCode }),
      };
    case "DEPARTURE_TASK_ASSIGNED":
    case "DEPARTURE_TASK_UPCOMING":
    case "DEPARTURE_TASK_DUE":
    case "DEPARTURE_TASK_OVERDUE":
      return {
        Icon: CalendarClock,
        title: t(`types.${item.type}`),
        description: t("dueTask", {
          code: item.data.departureCode,
          date: formatDateOnly(item.data.dueDate),
        }),
      };
    case "DEPARTURE_CANCELLED":
      return {
        Icon: CalendarClock,
        title: t("types.DEPARTURE_CANCELLED"),
        description: t(`cancellationOutcomes.${item.data.outcome}`, {
          code: item.data.bookingCode,
          departure: item.data.departureCode,
        }),
      };
    case "CANCELLATION_CASE_OPENED":
    case "CANCELLATION_CASE_ASSIGNED":
    case "CANCELLATION_CHANGE_REQUESTED":
    case "CANCELLATION_REFUND_REQUESTED":
      return {
        Icon: CalendarClock,
        title: t(`types.${item.type}`),
        description: t("bookingNumber", { code: item.data.bookingCode }),
      };
    case "BOOKING_CANCELLED":
      return {
        Icon: CalendarClock,
        title: t("types.BOOKING_CANCELLED"),
        description: t("cancelled", {
          code: item.data.bookingCode,
          reason: t(`reasons.${item.data.reason}`),
        }),
      };
    case "BOOKING_DEPARTURE_CHANGED": {
      const difference = Number(item.data.priceDifferenceVnd);

      return {
        Icon: CalendarCheck,
        title: t("types.BOOKING_DEPARTURE_CHANGED"),
        description: t(difference ? "changedPrice" : "changedDate", {
          code: item.data.bookingCode,
          date: formatDateOnly(item.data.departureDate),
          difference,
        }),
      };
    }
    case "BOOKING_CREATED":
    case "BOOKING_CANCELLATION_REQUESTED":
    case "BOOKING_DEPARTURE_REQUESTED":
    case "BOOKING_CANCELLATION_REJECTED":
    case "BOOKING_CANCELLATION_EXPIRED":
    case "BOOKING_DEPARTURE_REJECTED":
    case "BOOKING_DEPARTURE_EXPIRED":
      return {
        Icon: CalendarCheck,
        title: t(`types.${item.type}`),
        description: t("bookingNumber", { code: item.data.bookingCode }),
      };
    case "BOOKING_HOLD_EXPIRED":
      return {
        Icon: CalendarClock,
        title: t("types.BOOKING_HOLD_EXPIRED"),
        description: t("holdExpired", { code: item.data.bookingCode }),
      };
    case "PAYMENT_HOLD_REMINDER":
    case "PAYMENT_DEPARTURE_REMINDER":
    case "PAYMENT_BALANCE_REMINDER":
      return {
        Icon: CalendarClock,
        title: t(`types.${item.type}`),
        description: t(
          item.type === "PAYMENT_DEPARTURE_REMINDER"
            ? "departurePayment"
            : "paymentDeadline",
          {
            code: item.data.bookingCode,
            deadline: formatDateTime(item.data.deadline),
          },
        ),
      };
    case "BOOKING_CONFIRMED":
      return {
        Icon: CalendarCheck,
        title: t("confirmed", { code: item.data.bookingCode }),
        description: t("confirmationDetails"),
      };
    case "BOOKING_PAID":
    case "BOOKING_DEPOSIT":
    case "BOOKING_PAID_CONFIRMED":
    case "BOOKING_DEPOSIT_CONFIRMED":
      return {
        Icon: CreditCard,
        title: t(`types.${item.type}`),
        description: t("receipt", {
          code: item.data.bookingCode,
          amount: Number(item.data.amountVnd),
        }),
      };
    case "CUSTOMER_SUPPORT_ASSIGNED":
      return {
        Icon: Headset,
        title: t("support.title"),
        description: t("support.description", { name: item.data.name }),
      };
    case "INQUIRY_ASSIGNED":
      return {
        Icon: UserCheck,
        title: t("inquiryAssigned.title"),
        description: t("inquiryAssigned.description", { name: item.data.name }),
      };
    case "INQUIRY_FOLLOW_UP":
      return {
        Icon: CalendarClock,
        title: t("inquiryFollowUp.title"),
        description: t("inquiryFollowUp.description", { name: item.data.name }),
      };
    case "INQUIRY_CREATED":
      return {
        Icon: MessageSquareText,
        title: t("inquiryCreated.title"),
        description: t("inquiryCreated.description", { name: item.data.name }),
      };
    case "BOOKING_HELD":
      return {
        Icon: CalendarCheck,
        title: t("bookingHeld.title", { code: item.data.bookingCode }),
        description: t("bookingHeld.description", {
          deadline: formatDateTime(item.data.holdExpiresAt),
        }),
      };
    case "PASSWORD_CHANGED":
      return {
        Icon: KeyRound,
        title: t("passwordChanged.title"),
        description: t("passwordChanged.description"),
      };
    case "GOOGLE_LINKED":
      return {
        Icon: Link2,
        title: t("googleLinked.title"),
        description: t("googleLinked.description"),
      };
  }
}
