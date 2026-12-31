import { useTranslations } from "next-intl";
import { Mascot } from "page-mascot";

const directions = "/public-site/mascots/sen-directions.webp";
const reactions = "/public-site/mascots/sen-reactions.webp";

export function AssistantMascot({ size }: { size: number }) {
  const t = useTranslations("Assistant");

  return (
    <Mascot
      directions={directions}
      reactions={reactions}
      size={size}
      label={t("mascot")}
      className="rounded-full focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}

export function AssistantAvatar() {
  return (
    <span
      aria-hidden="true"
      className="block size-9 shrink-0 bg-size-[300%_300%] bg-center bg-no-repeat"
      style={{ backgroundImage: `url(${directions})` }}
    />
  );
}
