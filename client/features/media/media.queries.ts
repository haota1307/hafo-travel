"use client";

import { useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { mediaApiRequest } from "./media.api";

export function useUploadMedia() {
  return useMutation({
    mutationFn: (source: File | string) =>
      typeof source === "string"
        ? mediaApiRequest.confirmUpload(source)
        : mediaApiRequest.upload(source),
  });
}

export function useAvatarUpload(file?: File | null) {
  const uploaded = useRef<{ file: File; mediaId: string } | null>(null);

  return async () => {
    if (file === null) {
      return "";
    }
    if (!file) {
      return undefined;
    }
    if (uploaded.current?.file !== file) {
      const mediaId = await mediaApiRequest.uploadAvatar(file);
      uploaded.current = { file, mediaId };
    }

    return uploaded.current.mediaId;
  };
}
