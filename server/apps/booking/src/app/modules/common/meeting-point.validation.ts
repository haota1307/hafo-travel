const millisecondsPerDay = 86_400_000;

export function isMeetingDateForDeparture(date: string, departureDate: string) {
  const departureDay = Date.parse(departureDate);
  const meetingDay = Date.parse(date);

  return (
    meetingDay === departureDay ||
    meetingDay === departureDay - millisecondsPerDay
  );
}

export function isGoogleMapsUrl(value: string) {
  const url = URL.parse(value);

  if (
    !url ||
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port
  ) {
    return false;
  }

  if (['maps.app.goo.gl', 'maps.google.com'].includes(url.hostname)) {
    return true;
  }

  return (
    [
      'google.com',
      'www.google.com',
      'google.com.vn',
      'www.google.com.vn',
      'goo.gl',
    ].includes(url.hostname) &&
    (url.pathname === '/maps' || url.pathname.startsWith('/maps/'))
  );
}
