const timeZone = "Asia/Ho_Chi_Minh";

const time = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const date = new Intl.DateTimeFormat("en-GB", {
  timeZone,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatRegistrationTime(value: string) {
  const registeredAt = new Date(value);

  return `${time.format(registeredAt)} ${date.format(registeredAt)}`;
}
