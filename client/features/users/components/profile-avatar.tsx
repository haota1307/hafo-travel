import { UserRound } from "lucide-react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import type { MediaImage } from "@/features/media/media.schema";

export function ProfileAvatar({
  image,
  preview,
  large = false,
}: {
  image?: MediaImage;
  preview?: string;
  large?: boolean;
}) {
  return (
    <Avatar className={large ? "size-16" : "size-8"}>
      {(preview || image) && (
        <AvatarImage
          key={preview ?? image?.url}
          src={preview ?? image?.url}
          alt=""
          className="object-cover"
        />
      )}
      <AvatarFallback className="bg-accent text-accent-foreground">
        <UserRound className={large ? "size-8" : "size-5"} />
      </AvatarFallback>
    </Avatar>
  );
}
